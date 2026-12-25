import crypto from 'crypto';
import fs from 'fs';
import { createRequire } from 'module';
// Always load env.js (dotenv) BEFORE importing cloudinary so process.env is populated first.
import { env } from './env.js';

const require = createRequire(import.meta.url);

function readCloudinarySdkVersion() {
  try {
    const pkgPath = require.resolve('cloudinary/package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    return pkg.version || 'unknown';
  } catch {
    return 'unknown';
  }
}

export const CLOUDINARY_SDK_VERSION = readCloudinarySdkVersion();

function loadCloudinaryWithoutUrlConflict() {
  const savedUrl = process.env.CLOUDINARY_URL;
  const savedAccountUrl = process.env.CLOUDINARY_ACCOUNT_URL;
  const hadUrl = Boolean(savedUrl);
  const hadAccountUrl = Boolean(savedAccountUrl);

  const restore = () => {
    if (savedUrl !== undefined) process.env.CLOUDINARY_URL = savedUrl;
    if (savedAccountUrl !== undefined) process.env.CLOUDINARY_ACCOUNT_URL = savedAccountUrl;
  };

  if (env.cloudinaryConfigured) {
    delete process.env.CLOUDINARY_URL;
    delete process.env.CLOUDINARY_ACCOUNT_URL;
  }

  return import('cloudinary')
    .then(({ v2 }) => {
      if (env.cloudinaryConfigured && (hadUrl || hadAccountUrl)) {
        console.warn(
          '[Cloudinary] Both CLOUDINARY_* credentials and CLOUDINARY_URL are set; ignoring CLOUDINARY_URL and using explicit CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'
        );
      }
      return v2;
    })
    .finally(restore);
}

const cloudinary = await loadCloudinaryWithoutUrlConflict();

let activeFingerprint = null;
const authState = {
  status: 'untested', // 'not_configured' | 'untested' | 'verified' | 'failed'
  fingerprint: null,
  verifiedAt: null,
  lastErrorCode: null,
  lastErrorMessage: null,
  lastHttpCode: null,
};

function computeCredentialFingerprint({ cloudName, apiKey, apiSecret }) {
  return crypto
    .createHash('sha256')
    .update(`${cloudName}\0${apiKey}\0${apiSecret}`)
    .digest('hex');
}

function sanitizeAuthMessage(rawMessage = '') {
  return String(rawMessage || 'Cloudinary error.')
    .replace(/Invalid Signature\s+[a-f0-9]+/gi, 'Invalid Signature [REDACTED]')
    .replace(/String to sign\s*-\s*['"][^'"]*['"]\.?/gi, 'String to sign - [REDACTED].')
    .replace(/api_secret=[^&\s]+/gi, 'api_secret=[REDACTED]')
    .replace(/cloudinary:\/\/[^\s]+/gi, 'cloudinary://[REDACTED]')
    .trim();
}

function classifyAuthFailure(error) {
  const httpCode = Number(error?.http_code || error?.error?.http_code || error?.statusCode || 0);
  const rawMessage = String(error?.message || error?.error?.message || 'Cloudinary request failed.');
  if (/timed out|timeout|ETIMEDOUT|ESOCKETTIMEDOUT/i.test(rawMessage) || httpCode === 499 || httpCode === 504) {
    return { code: 'CLOUDINARY_TIMEOUT', httpCode: httpCode || null, message: sanitizeAuthMessage(rawMessage) };
  }
  if (/invalid signature/i.test(rawMessage)) {
    return { code: 'CLOUDINARY_INVALID_SIGNATURE', httpCode: httpCode || 401, message: sanitizeAuthMessage(rawMessage) };
  }
  if (httpCode === 401 || /unknown api key|invalid api|must supply api_key|unauthorized/i.test(rawMessage)) {
    return { code: 'CLOUDINARY_AUTH_FAILED', httpCode: httpCode || 401, message: sanitizeAuthMessage(rawMessage) };
  }
  return { code: 'CLOUDINARY_AUTH_FAILED', httpCode: httpCode || null, message: sanitizeAuthMessage(rawMessage) };
}

/**
 * Ensures the Cloudinary SDK has credentials loaded from explicit
 * CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET env vars,
 * clearing any conflicting or stale CLOUDINARY_URL parameters.
 * NOTE: Returning true only means credentials are PRESENT, not authenticated.
 * Call verifyCloudinaryConnection() to test authentication.
 */
export function ensureCloudinaryConfig() {
  if (!env.cloudinaryConfigured) {
    if (activeFingerprint !== null) {
      cloudinary.config(true);
      activeFingerprint = null;
    }
    authState.status = 'not_configured';
    authState.fingerprint = null;
    authState.verifiedAt = null;
    authState.lastErrorCode = 'CLOUDINARY_NOT_CONFIGURED';
    authState.lastErrorMessage = 'Missing CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, or CLOUDINARY_API_SECRET.';
    authState.lastHttpCode = null;
    return false;
  }

  const creds = env.cloudinary;
  const nextFingerprint = computeCredentialFingerprint(creds);
  if (activeFingerprint === nextFingerprint) {
    return true;
  }

  const savedUrl = process.env.CLOUDINARY_URL;
  const savedAccountUrl = process.env.CLOUDINARY_ACCOUNT_URL;
  try {
    // Prevent cloudinary.config(true) from re-parsing a conflicting/malformed CLOUDINARY_URL
    delete process.env.CLOUDINARY_URL;
    delete process.env.CLOUDINARY_ACCOUNT_URL;

    // Reset any prior SDK config (including query params like signature_algorithm/oauth_token)
    cloudinary.config(true);
    cloudinary.config({
      cloud_name: creds.cloudName,
      api_key: creds.apiKey,
      api_secret: creds.apiSecret,
      secure: true,
    });
    activeFingerprint = nextFingerprint;

    // Credentials changed -> authentication is no longer verified until tested again
    authState.status = 'untested';
    authState.fingerprint = nextFingerprint;
    authState.verifiedAt = null;
    authState.lastErrorCode = null;
    authState.lastErrorMessage = null;
    authState.lastHttpCode = null;
  } finally {
    if (savedUrl !== undefined) process.env.CLOUDINARY_URL = savedUrl;
    if (savedAccountUrl !== undefined) process.env.CLOUDINARY_ACCOUNT_URL = savedAccountUrl;
  }

  return true;
}

/**
 * Verifies Cloudinary API authentication via cloudinary.api.ping().
 * Never throws (does not crash server startup on failure).
 * Does NOT run on every upload request — cached per credential fingerprint unless force=true.
 */
export async function verifyCloudinaryConnection({ force = false, timeoutMs = 10000 } = {}) {
  const credentialsPresent = ensureCloudinaryConfig();
  if (!credentialsPresent) {
    return {
      ok: false,
      credentialsPresent: false,
      status: 'not_configured',
      sdkVersion: CLOUDINARY_SDK_VERSION,
      errorCode: authState.lastErrorCode,
      errorMessage: authState.lastErrorMessage,
      httpCode: null,
      verifiedAt: null,
    };
  }

  if (!force && authState.status === 'verified' && authState.fingerprint === activeFingerprint) {
    return {
      ok: true,
      credentialsPresent: true,
      status: 'verified',
      sdkVersion: CLOUDINARY_SDK_VERSION,
      errorCode: null,
      errorMessage: null,
      httpCode: 200,
      verifiedAt: authState.verifiedAt,
    };
  }

  let timer = null;
  try {
    await Promise.race([
      cloudinary.api.ping(),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const timeoutErr = new Error(`Cloudinary ping timed out after ${timeoutMs}ms.`);
          timeoutErr.code = 'CLOUDINARY_TIMEOUT';
          reject(timeoutErr);
        }, timeoutMs);
      }),
    ]);

    authState.status = 'verified';
    authState.fingerprint = activeFingerprint;
    authState.verifiedAt = new Date().toISOString();
    authState.lastErrorCode = null;
    authState.lastErrorMessage = null;
    authState.lastHttpCode = 200;

    return {
      ok: true,
      credentialsPresent: true,
      status: 'verified',
      sdkVersion: CLOUDINARY_SDK_VERSION,
      errorCode: null,
      errorMessage: null,
      httpCode: 200,
      verifiedAt: authState.verifiedAt,
    };
  } catch (error) {
    const classified = classifyAuthFailure(error);
    authState.status = 'failed';
    authState.fingerprint = activeFingerprint;
    authState.verifiedAt = null;
    authState.lastErrorCode = classified.code;
    authState.lastErrorMessage = classified.message;
    authState.lastHttpCode = classified.httpCode;

    return {
      ok: false,
      credentialsPresent: true,
      status: 'failed',
      sdkVersion: CLOUDINARY_SDK_VERSION,
      errorCode: classified.code,
      errorMessage: classified.message,
      httpCode: classified.httpCode,
      verifiedAt: null,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function getCloudinaryStatus() {
  const credentialsPresent = ensureCloudinaryConfig();
  return {
    credentialsPresent,
    authStatus: authState.status, // 'not_configured' | 'untested' | 'verified' | 'failed'
    verifiedAt: authState.verifiedAt,
    lastErrorCode: authState.lastErrorCode,
    lastErrorMessage: authState.lastErrorMessage,
    lastHttpCode: authState.lastHttpCode,
    sdkVersion: CLOUDINARY_SDK_VERSION,
  };
}

/**
 * Safe non-secret diagnostics for logs/debugging (never returns credentials or URLs).
 */
export function getCloudinaryDiagnostics() {
  const creds = env.cloudinary;
  const activeCfg = cloudinary.config();
  return {
    sdkVersion: CLOUDINARY_SDK_VERSION,
    credentialsPresent: Boolean(activeCfg.cloud_name && activeCfg.api_key && activeCfg.api_secret),
    authStatus: authState.status,
    verifiedAt: authState.verifiedAt,
    cloudNameSet: Boolean(creds.cloudName),
    apiKeySet: Boolean(creds.apiKey),
    apiSecretSet: Boolean(creds.apiSecret),
    cloudNameHasWhitespace: /\s/.test(creds.cloudName),
    apiKeyNumeric: Boolean(creds.apiKey) && /^\d+$/.test(creds.apiKey),
    apiSecretHasWhitespace: /\s/.test(creds.apiSecret),
    cloudinaryUrlPresent: Boolean(process.env.CLOUDINARY_URL),
    cloudinaryAccountUrlPresent: Boolean(process.env.CLOUDINARY_ACCOUNT_URL),
    secure: Boolean(activeCfg.secure),
    signatureAlgorithm: activeCfg.signature_algorithm || 'sha1 (sdk default)',
    signatureVersion: activeCfg.signature_version || '2 (sdk default)',
    oauthTokenSet: Boolean(activeCfg.oauth_token),
  };
}

ensureCloudinaryConfig();

export { cloudinary };
export function isCloudinaryReady() {
  return ensureCloudinaryConfig();
}
