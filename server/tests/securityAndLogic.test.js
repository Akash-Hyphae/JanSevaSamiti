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
