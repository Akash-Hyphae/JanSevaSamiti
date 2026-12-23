export const ROLES = Object.freeze({
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  MEMBER: 'MEMBER',
});

export function isSuperAdmin(user) {
  return Boolean(user && user.role === ROLES.SUPER_ADMIN);
}

export function isAdminOrAbove(user) {
  return Boolean(user && (user.role === ROLES.SUPER_ADMIN || user.role === ROLES.ADMIN));
}

export function canAccessVault(user) {
  return isAdminOrAbove(user) && !user.suspended;
}

export function canAccessAdminDashboard(user) {
  return isAdminOrAbove(user) && !user.suspended;
}

export function canAccessPrivatePosts(user) {
  return isAdminOrAbove(user) && !user.suspended;
}

export function canManageMembers(user) {
  return isSuperAdmin(user) && !user.suspended;
}

export function canViewActivityLogs(user) {
  return isSuperAdmin(user) && !user.suspended;
}

export function canManageRole(actor, target, newRole) {
  if (!isSuperAdmin(actor)) {
    return { allowed: false, reason: 'Only the Super Admin can change roles.' };
  }
  if (!target) {
    return { allowed: false, reason: 'Target user not found.' };
  }
  if (target.isPrimarySuperAdmin && newRole !== ROLES.SUPER_ADMIN) {
    return { allowed: false, reason: 'The primary Super Admin account cannot be demoted.' };
  }
  if (!Object.values(ROLES).includes(newRole)) {
    return { allowed: false, reason: 'Invalid role specified.' };
  }
  if (newRole === ROLES.SUPER_ADMIN && !target.isPrimarySuperAdmin) {
    return { allowed: false, reason: 'Only one primary Super Admin is allowed.' };
  }
  return { allowed: true };
}

export function canDeleteOrSuspendUser(actor, target) {
  if (!isSuperAdmin(actor)) {
    return { allowed: false, reason: 'Only the Super Admin can manage member accounts.' };
  }
  if (!target) {
    return { allowed: false, reason: 'Target user not found.' };
  }
  if (target.isPrimarySuperAdmin || target.role === ROLES.SUPER_ADMIN) {
    return { allowed: false, reason: 'The primary Super Admin account is protected from deletion or suspension.' };
  }
  if (String(actor._id || actor.id) === String(target._id || target.id)) {
    return { allowed: false, reason: 'You cannot suspend or delete your own account.' };
  }
  return { allowed: true };
}

export function canModifyOwnedResource(user, ownerId, { allowAdmin = true } = {}) {
  if (!user || user.suspended) return false;
  if (String(user._id || user.id) === String(ownerId)) return true;
  if (allowAdmin && isAdminOrAbove(user)) return true;
  return false;
}

export function canViewResourceVisibility(user, visibility) {
  if (!user || user.suspended) return false;
  if (visibility === 'admins') return isAdminOrAbove(user);
  return visibility === 'members' || visibility === 'public' || !visibility;
}

export function getRoleDisplayLabel(role, settings = null) {
  const custom = settings?.roleLabels;
  if (role === ROLES.SUPER_ADMIN) return custom?.SUPER_ADMIN || 'The Supreme Bakchod';
  if (role === ROLES.ADMIN) return custom?.ADMIN || 'Chaos Manager';
  return custom?.MEMBER || 'Certified Legend';
}
