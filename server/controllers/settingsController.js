import { WebsiteSettings } from '../models/WebsiteSettings.js';
import { isSuperAdmin } from '../utils/permissions.js';
import { sendSuccess } from '../utils/response.js';
import { logActivity } from '../services/activityLogService.js';

export async function getSettings(_req, res) {
  let settings = await WebsiteSettings.findOne({ key: 'global' }).lean();
  if (!settings) {
    settings = await WebsiteSettings.create({ key: 'global' });
  }
  return sendSuccess(res, settings);
}

export async function updateSettings(req, res) {
  const body = req.body || {};
  let settings = await WebsiteSettings.findOne({ key: 'global' });
  if (!settings) settings = new WebsiteSettings({ key: 'global' });

  // Fields editable by ADMIN & SUPER_ADMIN
  const allowedAdminFields = [
    'groupName',
    'logoUrl',
    'tagline',
    'heroSubtitle',
    'phrases',
    'emptyStates',
    'navLabels',
    'roleLabels',
    'stickers',
    'theme',
    'allowDownloadsGlobal',
  ];

  for (const field of allowedAdminFields) {
    if (body[field] !== undefined) {
      if (field === 'emptyStates' || field === 'navLabels' || field === 'roleLabels' || field === 'theme') {
        settings[field] = { ...(settings[field]?.toObject?.() || settings[field]), ...body[field] };
      } else {
        settings[field] = body[field];
      }
    }
  }

  // Security & global permission settings strictly reserved for SUPER_ADMIN
  if (isSuperAdmin(req.user)) {
    const superFields = [
      'chatEnabled',
      'postingEnabled',
      'requirePostApproval',
      'maxUploadSizeMb',
      'requireVaultPasswordReentry',
    ];
    for (const field of superFields) {
      if (body[field] !== undefined) settings[field] = body[field];
    }
  }

  settings.updatedBy = req.user._id;
  await settings.save();

  await logActivity({
    req,
    actor: req.user,
    action: 'SETTINGS_UPDATED',
    resourceType: 'WebsiteSettings',
    resourceId: settings._id,
    summary: `${req.user.nickname} updated website settings.`,
  });
  return sendSuccess(res, settings, 'Settings saved.');
}
