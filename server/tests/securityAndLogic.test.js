import test from 'node:test';
import assert from 'node:assert/strict';

import {
  hashPassword,
  verifyPassword,
  signAccessToken,
  verifyAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  signVaultUnlockToken,
  verifyVaultUnlockToken,
} from '../utils/crypto.js';

import {
  ROLES,
  canAccessVault,
  canAccessAdminDashboard,
  canAccessPrivatePosts,
  canManageMembers,
  canViewActivityLogs,
  canManageRole,
  canDeleteOrSuspendUser,
  canViewResourceVisibility,
} from '../utils/permissions.js';

import {
  sanitizeNoSqlObject,
  sanitizeSafeUrl,
  verifyFileMagicBytes,
  escapeRegex,
} from '../utils/validators.js';

import {
  validatePollVote,
  computePollResults,
  computeRsvpSummary,
  isEventDeadlinePassed,
} from '../utils/pollLogic.js';

import {
  sanitizeDbErrorMessage,
  classifyDbError,
} from '../config/db.js';

import { EventEmitter } from 'node:events';

import {
  cloudinary,
  ensureCloudinaryConfig,
  getCloudinaryDiagnostics,
  getCloudinaryStatus,
  verifyCloudinaryConnection,
} from '../config/cloudinary.js';

import {
  CLOUDINARY_ERROR_CODES,
  buildUploadOptions,
  generateSignedPrivateUrl,
  normalizeCloudinaryError,
  sanitizeCloudinaryErrorMessage,
  serializeMediaForClient,
  uploadBufferToCloudinary,
} from '../services/cloudinaryService.js';

import { errorHandler } from '../middleware/errorHandler.js';
import { createHomeMemory, updateHomeMemory } from '../controllers/homeController.js';
import { HomeMemory } from '../models/HomeMemory.js';
import { Media } from '../models/Media.js';

test('bcrypt hashing verifies valid passwords and rejects wrong ones', async () => {
  const hash = await hashPassword('SuperStrong!Pass123');
  assert.notEqual(hash, 'SuperStrong!Pass123');
  assert.equal(await verifyPassword('SuperStrong!Pass123', hash), true);
  assert.equal(await verifyPassword('wrong-password', hash), false);
});

test('JWT access, refresh, and vault unlock tokens validate strictly', () => {
  const user = { _id: '507f1f77bcf86cd799439011', role: ROLES.ADMIN, tokenVersion: 2 };
  const access = signAccessToken(user);
  const decoded = verifyAccessToken(access);
  assert.equal(decoded.sub, user._id);
  assert.equal(decoded.role, ROLES.ADMIN);
  assert.equal(decoded.tv, 2);

  const refresh = signRefreshToken(user, 'session123');
  const refDecoded = verifyRefreshToken(refresh);
  assert.equal(refDecoded.sid, 'session123');
  assert.equal(refDecoded.type, 'refresh');
  assert.throws(() => verifyRefreshToken(access));

  const vaultToken = signVaultUnlockToken(user._id);
  assert.equal(verifyVaultUnlockToken(vaultToken, user._id), true);
  assert.equal(verifyVaultUnlockToken(vaultToken, '507f1f77bcf86cd799439099'), false);
});

test('RBAC isolates vault, admin dashboard, private posts, and audit logs', () => {
  const superAdmin = { _id: '1', role: ROLES.SUPER_ADMIN, isPrimarySuperAdmin: true, suspended: false };
  const admin = { _id: '2', role: ROLES.ADMIN, isPrimarySuperAdmin: false, suspended: false };
  const member = { _id: '3', role: ROLES.MEMBER, isPrimarySuperAdmin: false, suspended: false };
  const suspendedAdmin = { _id: '4', role: ROLES.ADMIN, suspended: true };

  // Member denied all privileged areas
  assert.equal(canAccessVault(member), false);
  assert.equal(canAccessAdminDashboard(member), false);
  assert.equal(canAccessPrivatePosts(member), false);
  assert.equal(canManageMembers(member), false);
  assert.equal(canViewActivityLogs(member), false);
  assert.equal(canViewResourceVisibility(member, 'admins'), false);
  assert.equal(canViewResourceVisibility(member, 'members'), true);

  // Admin allowed vault/dashboard/private posts but denied member/role/log management
  assert.equal(canAccessVault(admin), true);
  assert.equal(canAccessAdminDashboard(admin), true);
  assert.equal(canAccessPrivatePosts(admin), true);
  assert.equal(canManageMembers(admin), false);
  assert.equal(canViewActivityLogs(admin), false);
  assert.equal(canAccessVault(suspendedAdmin), false);

  // Primary Super Admin protection
  assert.equal(canManageRole(admin, member, ROLES.ADMIN).allowed, false);
  assert.equal(canManageRole(superAdmin, superAdmin, ROLES.MEMBER).allowed, false);
  assert.equal(canManageRole(superAdmin, member, ROLES.ADMIN).allowed, true);
  assert.equal(canManageRole(superAdmin, admin, ROLES.SUPER_ADMIN).allowed, false);
  assert.equal(canDeleteOrSuspendUser(superAdmin, superAdmin).allowed, false);
  assert.equal(canDeleteOrSuspendUser(admin, member).allowed, false);
  assert.equal(canDeleteOrSuspendUser(superAdmin, member).allowed, true);
});

test('NoSQL sanitizer strips MongoDB operators and prototype pollution keys', () => {
  const dirty = {
    email: 'test@example.com',
    password: { $gt: '' },
    nested: { $ne: null, 'a.b': 1, safe: 'ok' },
    __proto__: { polluted: true },
  };
  const clean = sanitizeNoSqlObject(dirty);
  assert.equal(clean.email, 'test@example.com');
  assert.deepEqual(clean.password, {});
  assert.deepEqual(clean.nested, { safe: 'ok' });
});

test('URL sanitizer blocks javascript: and data: schemes', () => {
  assert.equal(sanitizeSafeUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeSafeUrl('https://res.cloudinary.com/demo/image/upload/a.jpg'), 'https://res.cloudinary.com/demo/image/upload/a.jpg');
  assert.equal(sanitizeSafeUrl('/api/media/123/stream'), '/api/media/123/stream');
  assert.equal(escapeRegex('a+b(c)?'), 'a\\+b\\(c\\)\\?');
});

test('magic-byte validation accepts genuine headers and rejects spoofed files', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const fakeScript = Buffer.from('<html><script>alert(1)</script></html>');

  assert.equal(verifyFileMagicBytes(jpeg, 'image/jpeg'), true);
  assert.equal(verifyFileMagicBytes(png, 'image/png'), true);
  assert.equal(verifyFileMagicBytes(fakeScript, 'image/png'), false);
  assert.equal(verifyFileMagicBytes(fakeScript, 'image/svg+xml'), false);
});

test('poll voting enforces single/multi-choice, deadline, and anonymity', () => {
  const poll = {
    question: 'Agla Get-Together Kahan Karein?',
    options: ['Jaipur', 'Kota', 'Udaipur', 'Ghar Pe Hi Rehne Do'],
    allowMultiple: false,
    isAnonymous: true,
    closed: false,
    deadline: new Date(Date.now() + 60_000),
  };

  assert.equal(validatePollVote({ poll, optionIndexes: [0, 1] }).ok, false);
  assert.equal(validatePollVote({ poll, optionIndexes: [9] }).ok, false);
  assert.equal(validatePollVote({ poll, optionIndexes: [2] }).ok, true);
  assert.equal(validatePollVote({ poll: { ...poll, closed: true }, optionIndexes: [0] }).ok, false);
  assert.equal(
    validatePollVote({ poll: { ...poll, deadline: new Date(Date.now() - 1000) }, optionIndexes: [0] }).ok,
    false
  );

  const votes = [
    { user: { _id: 'u1', nickname: 'A' }, optionIndexes: [0] },
    { user: { _id: 'u2', nickname: 'B' }, optionIndexes: [0] },
    { user: { _id: 'u3', nickname: 'C' }, optionIndexes: [2] },
  ];
  const anonResults = computePollResults(poll, votes, 'u1');
  assert.equal(anonResults.totalVotes, 3);
  assert.equal(anonResults.options[0].count, 2);
  assert.equal(anonResults.options[0].percentage, 67);
  assert.deepEqual(anonResults.options[0].voters, []);
  assert.deepEqual(anonResults.myVote, [0]);

  const publicResults = computePollResults({ ...poll, isAnonymous: false }, votes, 'u1');
  assert.equal(publicResults.options[0].voters.length, 2);
});

test('MongoDB diagnostic sanitizer redacts URIs and credentials', () => {
  const raw = 'Failed to connect to mongodb+srv://admin:superSecretPass@cluster0.xyz.mongodb.net/mydb password=abc';
  const safe = sanitizeDbErrorMessage(raw);
  assert.equal(safe.includes('superSecretPass'), false);
  assert.equal(safe.includes('admin:'), false);
  assert.equal(safe.includes('password=abc'), false);
  assert.equal(safe.includes('[REDACTED]'), true);
});

test('RSVP summary computes attending, maybe, unavailable, and pending members', () => {
  const members = [
    { _id: '1', fullName: 'One', nickname: 'One' },
    { _id: '2', fullName: 'Two', nickname: 'Two' },
    { _id: '3', fullName: 'Three', nickname: 'Three' },
    { _id: '4', fullName: 'Four', nickname: 'Four' },
  ];
  const rsvps = [
    { user: members[0], status: 'going' },
    { user: members[1], status: 'maybe' },
    { user: members[2], status: 'not_going' },
  ];
  const summary = computeRsvpSummary(rsvps, members);
  assert.equal(summary.counts.going, 1);
  assert.equal(summary.counts.maybe, 1);
  assert.equal(summary.counts.not_going, 1);
  assert.equal(summary.counts.pending, 1);
  assert.equal(summary.pending[0]._id, '4');
  assert.equal(isEventDeadlinePassed({ rsvpDeadline: new Date(Date.now() - 5000) }), true);
  assert.equal(isEventDeadlinePassed({ rsvpDeadline: new Date(Date.now() + 5000) }), false);
});

test('classifyDbError categorizes common MongoDB Atlas connection failures', () => {
  const prev = process.env.MONGODB_URI;
  try {
    delete process.env.MONGODB_URI;
    assert.equal(classifyDbError(new Error('bad auth')), 'MISSING_URI');
    process.env.MONGODB_URI = 'mongodb+srv://placeholder.mongodb.net/test';
    assert.equal(classifyDbError(new Error('bad auth : authentication failed')), 'AUTH_FAILED');
    assert.equal(classifyDbError(new Error('querySrv ENOTFOUND _mongodb._tcp.x.mongodb.net')), 'DNS_RESOLUTION_FAILED');
    assert.equal(classifyDbError(new Error('Server selection timed out after 10000 ms')), 'NETWORK_OR_IP_WHITELIST');
    assert.equal(classifyDbError(new Error('Invalid scheme, expected connection string')), 'INVALID_URI_FORMAT');
  } finally {
    if (prev === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = prev;
  }
});

function withTestCloudinaryEnv(fn) {
  const prev = {
    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
    CLOUDINARY_URL: process.env.CLOUDINARY_URL,
  };
  return Promise.resolve()
    .then(async () => {
      process.env.CLOUDINARY_CLOUD_NAME = 'goodcloud';
      process.env.CLOUDINARY_API_KEY = '1234567890';
      process.env.CLOUDINARY_API_SECRET = 'test_secret_value';
      delete process.env.CLOUDINARY_URL;
      ensureCloudinaryConfig();
      await fn();
    })
    .finally(() => {
      for (const [k, v] of Object.entries(prev)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      ensureCloudinaryConfig();
    });
}

function createFakeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('Cloudinary config prioritizes explicit env vars over conflicting CLOUDINARY_URL and separates presence from auth verification', async () => {
  await withTestCloudinaryEnv(async () => {
    process.env.CLOUDINARY_URL = 'cloudinary://999:badsecret@wrongcloud?signature_algorithm=sha256&oauth_token=bad';
    process.env.CLOUDINARY_CLOUD_NAME = '  "goodcloud"  ';
    ensureCloudinaryConfig();

    const active = cloudinary.config();
    assert.equal(active.cloud_name, 'goodcloud');
    assert.equal(active.api_key, '1234567890');
    assert.equal(active.api_secret, 'test_secret_value');
    assert.equal(active.secure, true);
    assert.equal(active.signature_algorithm, undefined);
    assert.equal(active.oauth_token, undefined);

    // Credentials present does NOT mean auth is verified
    assert.equal(getCloudinaryStatus().credentialsPresent, true);
    assert.equal(getCloudinaryStatus().authStatus, 'untested');

    // Mock api.ping() success then failure without making network calls
    const origPing = cloudinary.api.ping;
    try {
      cloudinary.api.ping = async () => ({ status: 'ok' });
      const okRes = await verifyCloudinaryConnection({ force: true });
      assert.equal(okRes.ok, true);
      assert.equal(okRes.status, 'verified');
      assert.equal(getCloudinaryStatus().authStatus, 'verified');

      cloudinary.api.ping = async () => {
        const err = new Error('Invalid Signature abc123def');
        err.http_code = 401;
        throw err;
      };
      const failRes = await verifyCloudinaryConnection({ force: true });
      assert.equal(failRes.ok, false);
      assert.equal(failRes.status, 'failed');
      assert.equal(failRes.errorCode, CLOUDINARY_ERROR_CODES.INVALID_SIGNATURE);
      assert.equal(failRes.errorMessage.includes('abc123def'), false);
    } finally {
      cloudinary.api.ping = origPing;
    }

    const diag = getCloudinaryDiagnostics();
    assert.equal(diag.credentialsPresent, true);
    assert.equal(diag.cloudinaryUrlPresent, true);
    assert.equal(diag.apiKeyNumeric, true);
    assert.equal(diag.oauthTokenSet, false);
    assert.equal(JSON.stringify(diag).includes('test_secret_value'), false);
    assert.equal(JSON.stringify(diag).includes('1234567890'), false);
  });
});

test('Successful Cloudinary upload preserves media object shape and never invokes ping', async () => {
  await withTestCloudinaryEnv(async () => {
    const origUploadStream = cloudinary.uploader.upload_stream;
    const origPing = cloudinary.api.ping;
    let pingCalled = false;
    let capturedOptions = null;

    cloudinary.api.ping = async () => {
      pingCalled = true;
      return { status: 'ok' };
    };
    cloudinary.uploader.upload_stream = (options, cb) => {
      capturedOptions = options;
      const stream = new EventEmitter();
      stream.end = () => {
        queueMicrotask(() =>
          cb(null, {
            public_id: 'jansevasamiti/home/polaroid1',
            secure_url: 'https://res.cloudinary.com/goodcloud/image/upload/v1/jansevasamiti/home/polaroid1.jpg',
            width: 1200,
            height: 900,
            bytes: 45678,
          })
        );
      };
      return stream;
    };

    try {
      const uploaded = await uploadBufferToCloudinary(
        { buffer: Buffer.from([1, 2, 3]), mimetype: 'image/jpeg', originalname: 'trip.jpg', size: 45678 },
        { scope: 'home', isPrivate: false }
      );
      assert.equal(pingCalled, false);
      assert.equal('transformation' in capturedOptions, false);
      assert.equal('signature' in capturedOptions, false);
      assert.equal(capturedOptions.folder, 'jansevasamiti/home');
      assert.equal(capturedOptions.type, 'upload');
      assert.deepEqual(Object.keys(uploaded).sort(), [
        'cloudinaryPublicId',
        'cloudinaryType',
        'duration',
        'height',
        'resourceType',
        'sizeBytes',
        'thumbnailUrl',
        'url',
        'width',
      ]);
      assert.equal(uploaded.cloudinaryPublicId, 'jansevasamiti/home/polaroid1');
      assert.equal(uploaded.url, 'https://res.cloudinary.com/goodcloud/image/upload/v1/jansevasamiti/home/polaroid1.jpg');
      assert.match(uploaded.thumbnailUrl, /q_auto/);
    } finally {
      cloudinary.uploader.upload_stream = origUploadStream;
      cloudinary.api.ping = origPing;
    }
  });
});

test('Missing Cloudinary credentials fail with CLOUDINARY_NOT_CONFIGURED (503)', async () => {
  const prev = {
    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
  };
  try {
    delete process.env.CLOUDINARY_CLOUD_NAME;
    delete process.env.CLOUDINARY_API_KEY;
    delete process.env.CLOUDINARY_API_SECRET;
    ensureCloudinaryConfig();

    await assert.rejects(
      () => uploadBufferToCloudinary({ buffer: Buffer.from([1]), mimetype: 'image/png' }, { scope: 'home' }),
      (err) => err.code === CLOUDINARY_ERROR_CODES.NOT_CONFIGURED && err.statusCode === 503
    );
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    ensureCloudinaryConfig();
  }
});

test('Cloudinary upload handles stream failure, missing result, invalid signature, and auth failure', async () => {
  await withTestCloudinaryEnv(async () => {
    const origUploadStream = cloudinary.uploader.upload_stream;
    const origConsoleError = console.error;
    const logged = [];
    console.error = (...args) => logged.push(args);
    try {
      // 1) Stream error
      cloudinary.uploader.upload_stream = (_options, _cb) => {
        const stream = new EventEmitter();
        stream.end = () => queueMicrotask(() => stream.emit('error', new Error('socket hang up')));
        return stream;
      };
      await assert.rejects(
        () => uploadBufferToCloudinary({ buffer: Buffer.from([1, 2]), mimetype: 'image/png' }, { scope: 'home' }),
        (err) => err.code === CLOUDINARY_ERROR_CODES.UPLOAD_FAILED && err.statusCode === 502
      );

      // 2) Missing upload result (no error, no public_id)
      cloudinary.uploader.upload_stream = (_options, cb) => {
        const stream = new EventEmitter();
        stream.end = () => queueMicrotask(() => cb(null, null));
        return stream;
      };
      await assert.rejects(
        () => uploadBufferToCloudinary({ buffer: Buffer.from([1, 2]), mimetype: 'image/png' }, { scope: 'home' }),
        (err) => err.code === CLOUDINARY_ERROR_CODES.UPLOAD_FAILED && err.statusCode === 502
      );

      // 3) Invalid signature
      const sigRaw =
        "Invalid Signature deadbeef0123456789. String to sign - 'folder=jansevasamiti/home&timestamp=1700000000'.";
      assert.equal(sanitizeCloudinaryErrorMessage(sigRaw).includes('deadbeef0123456789'), false);
      assert.equal(sanitizeCloudinaryErrorMessage(sigRaw).includes('folder=jansevasamiti/home'), false);

      cloudinary.uploader.upload_stream = (_options, cb) => {
        const stream = new EventEmitter();
        stream.end = () => queueMicrotask(() => cb({ message: sigRaw, http_code: 401 }));
        return stream;
      };
      await assert.rejects(
        () => uploadBufferToCloudinary({ buffer: Buffer.from([1, 2]), mimetype: 'image/png' }, { scope: 'home' }),
        (err) => err.code === CLOUDINARY_ERROR_CODES.INVALID_SIGNATURE && err.statusCode === 502
      );

      // 4) Auth failure (unknown API key)
      cloudinary.uploader.upload_stream = (_options, cb) => {
        const stream = new EventEmitter();
        stream.end = () => queueMicrotask(() => cb({ message: 'Unknown API key', http_code: 401 }));
        return stream;
      };
      await assert.rejects(
        () => uploadBufferToCloudinary({ buffer: Buffer.from([1, 2]), mimetype: 'image/png' }, { scope: 'home' }),
        (err) => err.code === CLOUDINARY_ERROR_CODES.AUTH_FAILED && err.statusCode === 502
      );

      assert.equal(logged.length, 4);
      assert.equal(JSON.stringify(logged).includes('deadbeef0123456789'), false);
      assert.equal(JSON.stringify(logged).includes('test_secret_value'), false);
    } finally {
      console.error = origConsoleError;
      cloudinary.uploader.upload_stream = origUploadStream;
    }
  });
});

test('Private authenticated uploads enforce expiration via private_download_url and never expose public URLs', async () => {
  await withTestCloudinaryEnv(async () => {
    const vaultOpts = buildUploadOptions({ scope: 'vault', isPrivate: true, resourceType: 'audio' });
    assert.equal(vaultOpts.folder, 'jansevasamiti/vault');
    assert.equal(vaultOpts.type, 'authenticated');
    assert.equal(vaultOpts.resource_type, 'video');

    const signedUrl = generateSignedPrivateUrl(
      {
        isPrivateAsset: true,
        cloudinaryPublicId: 'jansevasamiti/vault/abc',
        cloudinaryType: 'authenticated',
        resourceType: 'image',
        mimeType: 'image/jpeg',
      },
      { expiresInSeconds: 180 }
    );
    assert.match(signedUrl, /^https:\/\/api\.cloudinary\.com\/v1_1\/goodcloud\/image\/download\?/);
    assert.match(signedUrl, /type=authenticated/);
    assert.match(signedUrl, /expires_at=\d+/);
    assert.match(signedUrl, /signature=[a-f0-9]{40}/);
    assert.equal(signedUrl.includes('test_secret_value'), false);

    const serialized = serializeMediaForClient(
      {
        _id: '507f1f77bcf86cd799439011',
        isPrivateAsset: true,
        cloudinaryPublicId: 'jansevasamiti/vault/abc',
        cloudinaryType: 'authenticated',
        resourceType: 'image',
        url: '',
      },
      { includeSignedUrl: false }
    );
    assert.equal(serialized.url, '/api/media/507f1f77bcf86cd799439011/stream');
  });
});

test('homeController cleans up uploaded Cloudinary asset & orphaned Media doc on DB failure and preserves old image on failed replace', async () => {
  await withTestCloudinaryEnv(async () => {
    const origUploadStream = cloudinary.uploader.upload_stream;
    const origDestroy = cloudinary.uploader.destroy;
    const origMediaCreate = Media.create;
    const origMediaDelete = Media.findByIdAndDelete;
    const origHomeFindOne = HomeMemory.findOne;
    const origHomeFindById = HomeMemory.findById;
    const origHomeCreate = HomeMemory.create;

    const destroyedPublicIds = [];
    const deletedMediaIds = [];

    cloudinary.uploader.upload_stream = (_opts, cb) => {
      const stream = new EventEmitter();
      stream.end = () =>
        queueMicrotask(() =>
          cb(null, {
            public_id: 'jansevasamiti/home/new_asset',
            secure_url: 'https://res.cloudinary.com/goodcloud/image/upload/new_asset.jpg',
            width: 800,
            height: 600,
            bytes: 1234,
          })
        );
      return stream;
    };
    cloudinary.uploader.destroy = async (publicId) => {
      destroyedPublicIds.push(publicId);
      return { result: 'ok' };
    };
    Media.create = async (doc) => ({ _id: 'media_new_1', ...doc });
    Media.findByIdAndDelete = async (id) => {
      deletedMediaIds.push(id);
      return null;
    };
    HomeMemory.findOne = () => ({ sort: () => ({ select: () => ({ lean: async () => ({ order: 1 }) }) }) });
    HomeMemory.create = async () => {
      throw new Error('DB write failure');
    };

    try {
      // createHomeMemory DB failure rolls back both orphaned Media doc and Cloudinary upload
      await assert.rejects(
        () =>
          createHomeMemory(
            {
              file: { buffer: Buffer.from([1, 2]), mimetype: 'image/jpeg', originalname: 'a.jpg', size: 2 },
              body: { caption: 'Test polaroid' },
              user: { _id: 'user_1' },
            },
            createFakeRes()
          ),
        /DB write failure/
      );
      assert.deepEqual(deletedMediaIds, ['media_new_1']);
      assert.deepEqual(destroyedPublicIds, ['jansevasamiti/home/new_asset']);

      // updateHomeMemory save failure deletes NEW upload and does NOT delete OLD media
      deletedMediaIds.length = 0;
      destroyedPublicIds.length = 0;
      const oldMedia = { _id: 'media_old_1', cloudinaryPublicId: 'jansevasamiti/home/old_asset', resourceType: 'image', cloudinaryType: 'upload' };
      HomeMemory.findById = () => ({
        populate: async () => ({
          _id: 'home_1',
          media: oldMedia,
          visibility: 'members',
          caption: 'Old caption',
          save: async () => {
            throw new Error('DB save failure');
          },
          populate: async function () {
            return this;
          },
        }),
      });

      await assert.rejects(
        () =>
          updateHomeMemory(
            {
              params: { id: '507f1f77bcf86cd799439011' },
              file: { buffer: Buffer.from([1, 2]), mimetype: 'image/jpeg', originalname: 'b.jpg', size: 2 },
              body: { caption: 'Updated caption' },
              user: { _id: 'user_1' },
            },
            createFakeRes()
          ),
        /DB save failure/
      );
      assert.deepEqual(deletedMediaIds, ['media_new_1']);
      assert.deepEqual(destroyedPublicIds, ['jansevasamiti/home/new_asset']);
    } finally {
      cloudinary.uploader.upload_stream = origUploadStream;
      cloudinary.uploader.destroy = origDestroy;
      Media.create = origMediaCreate;
      Media.findByIdAndDelete = origMediaDelete;
      HomeMemory.findOne = origHomeFindOne;
      HomeMemory.findById = origHomeFindById;
      HomeMemory.create = origHomeCreate;
    }
  });
});

test('errorHandler returns safe upstream 502/503 responses for Cloudinary errors (never raw 401)', () => {
  const prevEnv = process.env.NODE_ENV;
  const origConsoleError = console.error;
  const logged = [];
  console.error = (...args) => logged.push(args);
  try {
    process.env.NODE_ENV = 'production';

    const res1 = createFakeRes();
    const normalized = normalizeCloudinaryError({ message: 'Invalid Signature aabbccdd', http_code: 401 }, { scope: 'home' });
    errorHandler(normalized, {}, res1, () => {});
    assert.equal(res1.statusCode, 502);
    assert.equal(res1.body.code, CLOUDINARY_ERROR_CODES.INVALID_SIGNATURE);
    assert.equal(res1.body.message.includes('aabbccdd'), false);
    assert.notEqual(res1.body.message, 'Internal server error.');

    // Even a raw Cloudinary error bypassing the service is normalized safely
    const res2 = createFakeRes();
    errorHandler({ message: 'Unknown API key', http_code: 401 }, {}, res2, () => {});
    assert.equal(res2.statusCode, 502);
    assert.equal(res2.body.code, CLOUDINARY_ERROR_CODES.AUTH_FAILED);

    assert.equal(logged.length, 2);
    assert.equal(JSON.stringify(logged).includes('aabbccdd'), false);
  } finally {
    console.error = origConsoleError;
    process.env.NODE_ENV = prevEnv;
  }
});
