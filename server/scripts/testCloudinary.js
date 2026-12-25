import { fileURLToPath } from 'url';
import path from 'path';
import {
  CLOUDINARY_SDK_VERSION,
  cloudinary,
  getCloudinaryDiagnostics,
  verifyCloudinaryConnection,
} from '../config/cloudinary.js';
import {
  deleteFromCloudinary,
  sanitizeCloudinaryErrorMessage,
  uploadBufferToCloudinary,
} from '../services/cloudinaryService.js';

// Valid 1x1 transparent PNG binary for live upload verification
const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

function uploadWithRawOptions(options) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (fn, val) => {
      if (settled) return;
      settled = true;
      fn(val);
    };

    try {
      const stream = cloudinary.uploader.upload_stream(options, (error, result) => {
        if (error) return done(reject, error);
        if (!result || !result.public_id) {
          return done(reject, new Error('Cloudinary returned an empty result without public_id.'));
        }
        return done(resolve, result);
      });
      stream.on('error', (err) => done(reject, err));
      stream.end(TINY_PNG_BUFFER);
    } catch (err) {
      done(reject, err);
    }
  });
}

function summarizeError(err) {
  const httpCode = Number(err?.http_code || err?.cloudinaryHttpCode || err?.statusCode || 0) || null;
  const code = err?.code || null;
  const message = sanitizeCloudinaryErrorMessage(err?.message || String(err));
  return { httpCode, code, message };
}

/**
 * Runs an independent multi-stage Cloudinary diagnostic without printing
 * secrets, API keys, cloud names, signatures, or signed private URLs.
 */
export async function runCloudinaryDiagnostic() {
  const report = {
    sdkVersion: CLOUDINARY_SDK_VERSION,
    failedStage: null,
    stages: {
      envCheck: { ok: false },
      ping: { ok: false, skipped: true },
      minimalUpload: { ok: false, skipped: true },
      appUploadParams: { ok: false, skipped: true },
      legacyTransformationUpload: { ok: false, skipped: true },
      cleanup: { ok: true, deletedCount: 0, failedCount: 0 },
    },
  };

  const diag = getCloudinaryDiagnostics();
  const hasAllVars = diag.cloudNameSet && diag.apiKeySet && diag.apiSecretSet;
  report.stages.envCheck = {
    ok: hasAllVars,
    cloudNameSet: diag.cloudNameSet,
    apiKeySet: diag.apiKeySet,
    apiSecretSet: diag.apiSecretSet,
    cloudNameHasWhitespace: diag.cloudNameHasWhitespace,
    apiKeyNumeric: diag.apiKeyNumeric,
    apiSecretHasWhitespace: diag.apiSecretHasWhitespace,
    cloudinaryUrlPresent: diag.cloudinaryUrlPresent,
    cloudinaryAccountUrlPresent: diag.cloudinaryAccountUrlPresent,
    oauthTokenSet: diag.oauthTokenSet,
    signatureAlgorithm: diag.signatureAlgorithm,
    signatureVersion: diag.signatureVersion,
  };

  console.log('[Cloudinary Diagnostic] SDK version:', CLOUDINARY_SDK_VERSION);
  console.log('[Cloudinary Diagnostic] Env check:', report.stages.envCheck);

  if (!hasAllVars) {
    report.failedStage = 'envCheck';
    console.error(
      '[Cloudinary Diagnostic] FAILED at stage "envCheck": missing CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, or CLOUDINARY_API_SECRET.'
    );
    return report;
  }

  // Stage 2: Authentication ping (does NOT prove signed uploads work)
  report.stages.ping = { ok: false, skipped: false };
  const pingResult = await verifyCloudinaryConnection({ force: true });
  report.stages.ping = {
    ok: pingResult.ok,
    skipped: false,
    status: pingResult.status,
    httpCode: pingResult.httpCode,
    errorCode: pingResult.errorCode,
    errorMessage: pingResult.errorMessage,
  };
  console.log('[Cloudinary Diagnostic] Stage "ping":', report.stages.ping);

  if (!pingResult.ok) {
    report.failedStage = 'ping';
    console.error('[Cloudinary Diagnostic] FAILED at stage "ping". Stopping before upload tests.');
    return report;
  }

  const createdAssets = [];
  try {
    // Stage 3: Minimal signed upload (no folder, no overwrite/use_filename/unique_filename, no transformation)
    report.stages.minimalUpload = { ok: false, skipped: false };
    try {
      const res = await uploadWithRawOptions({ resource_type: 'image' });
      createdAssets.push({ cloudinaryPublicId: res.public_id, resourceType: 'image', cloudinaryType: 'upload' });
      report.stages.minimalUpload = { ok: true, skipped: false };
    } catch (err) {
      report.stages.minimalUpload = { ok: false, skipped: false, ...summarizeError(err) };
      if (!report.failedStage) report.failedStage = 'minimalUpload';
    }
    console.log('[Cloudinary Diagnostic] Stage "minimalUpload":', report.stages.minimalUpload);

    // Stage 4: Production uploadBufferToCloudinary() parameters (folder, type, overwrite, unique_filename, use_filename; no incoming transformation)
    report.stages.appUploadParams = { ok: false, skipped: false };
    try {
      const uploaded = await uploadBufferToCloudinary(
        {
          buffer: TINY_PNG_BUFFER,
          mimetype: 'image/png',
          originalname: 'diagnostic.png',
          size: TINY_PNG_BUFFER.length,
        },
        { scope: 'diagnostic', isPrivate: false }
      );
      createdAssets.push({
        cloudinaryPublicId: uploaded.cloudinaryPublicId,
        resourceType: uploaded.resourceType,
        cloudinaryType: uploaded.cloudinaryType,
      });
      report.stages.appUploadParams = { ok: true, skipped: false };
    } catch (err) {
      report.stages.appUploadParams = { ok: false, skipped: false, ...summarizeError(err) };
      if (!report.failedStage) report.failedStage = 'appUploadParams';
    }
    console.log('[Cloudinary Diagnostic] Stage "appUploadParams":', report.stages.appUploadParams);

    // Stage 5: Separate test with the legacy incoming transformation to isolate whether it triggers Invalid Signature
    report.stages.legacyTransformationUpload = { ok: false, skipped: false };
    try {
      const res = await uploadWithRawOptions({
        folder: 'jansevasamiti/diagnostic',
        resource_type: 'image',
        type: 'upload',
        use_filename: false,
        unique_filename: true,
        overwrite: false,
        transformation: [{ quality: 'auto:good', fetch_format: 'auto' }],
      });
      createdAssets.push({ cloudinaryPublicId: res.public_id, resourceType: 'image', cloudinaryType: 'upload' });
      report.stages.legacyTransformationUpload = { ok: true, skipped: false };
    } catch (err) {
      report.stages.legacyTransformationUpload = { ok: false, skipped: false, ...summarizeError(err) };
      // Note: legacy transformation failure is diagnostic info, not fatal if appUploadParams succeeded
      if (!report.failedStage && !report.stages.appUploadParams.ok) {
        report.failedStage = 'legacyTransformationUpload';
      }
    }
    console.log(
      '[Cloudinary Diagnostic] Stage "legacyTransformationUpload":',
      report.stages.legacyTransformationUpload
    );
  } finally {
    let deletedCount = 0;
    let failedCount = 0;
    for (const asset of createdAssets) {
      try {
        await deleteFromCloudinary(asset);
        deletedCount += 1;
      } catch {
        failedCount += 1;
      }
    }
    report.stages.cleanup = { ok: failedCount === 0, deletedCount, failedCount };
    console.log('[Cloudinary Diagnostic] Stage "cleanup":', report.stages.cleanup);
  }

  return report;
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  runCloudinaryDiagnostic()
    .then((report) => {
      const requiredPassed =
        report.stages.envCheck.ok &&
        report.stages.ping.ok &&
        report.stages.minimalUpload.ok &&
        report.stages.appUploadParams.ok;
      if (requiredPassed) {
        console.log('[Cloudinary Diagnostic] PASSED: ping, minimalUpload, and appUploadParams all succeeded.');
        process.exit(0);
      } else {
        console.error(`[Cloudinary Diagnostic] FAILED at stage "${report.failedStage}".`);
        process.exit(1);
      }
    })
    .catch((err) => {
      console.error('[Cloudinary Diagnostic] Unexpected error:', sanitizeCloudinaryErrorMessage(err?.message));
      process.exit(1);
    });
}
