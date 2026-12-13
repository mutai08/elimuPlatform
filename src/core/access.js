// Who may do what. Mirrors database.rules.json — the rules are the real guard,
// this module only decides what the UI shows.
//
// Membership lives at members/{emailKey}, keyed by the person's email so an admin
// can invite someone before they have an account.

export const ROLES = {
  admin: { label: 'Administrator', hint: 'Everything, including users, approvals and the audit log' },
  officer: { label: 'Sub-county officer', hint: 'Enter, submit and approve results for every school' },
  head: { label: 'School head', hint: 'Enter, view and download their own school’s results' },
  viewer: { label: 'Viewer', hint: 'Read-only access to every school and county analytics' },
};
export const ROLE_KEYS = Object.keys(ROLES);
export const STATUS_LABEL = { invited: 'Invited', active: 'Active', disabled: 'Disabled' };

/** RTDB-safe key for an email (mirrors the rules: lower-case, '.' → ','). */
export const emailKey = (email) => String(email || '').trim().toLowerCase().replace(/\./g, ',');
export const normaliseEmail = (email) => String(email || '').trim().toLowerCase();
export const isValidEmail = (email) => /^[^\s@#$\[\]\/]+@[^\s@#$\[\]\/]+\.[a-z]{2,}$/i.test(String(email || '').trim());

const WEBMAIL = ['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.uk', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'aol.com', 'proton.me', 'protonmail.com', 'ymail.com', 'mail.com'];
/** True for personal webmail domains — invites to these get a warning, not a block. */
export const isWebmail = (email) => WEBMAIL.includes(normaliseEmail(email).split('@')[1] || '');

export const roleOf = (member) => (member && member.status !== 'disabled' ? member.role || null : null);
export const isStaff = (m) => ['admin', 'officer'].includes(roleOf(m));
export const isAdminM = (m) => roleOf(m) === 'admin';
export const canSeeAllSchools = (m) => ['admin', 'officer', 'viewer'].includes(roleOf(m));

/** Schools this member may open. null = every school. */
export function schoolScope(m) {
  if (canSeeAllSchools(m)) return null;
  if (roleOf(m) === 'head') return Object.keys(m.schools || {}).filter((k) => m.schools[k]);
  return [];
}

export const canViewSchool = (m, knec) => { const s = schoolScope(m); return s === null || s.includes(knec); };

/** May this member change this school's result? (Approved results: admin only.) */
export function canEditResult(m, knec, result) {
  const role = roleOf(m);
  if (role === 'admin') return true;
  if (result?.status === 'approved') return false;
  if (role === 'officer') return true;
  return role === 'head' && schoolScope(m).includes(knec);
}

export const canApprove = (m) => isStaff(m);
export const canSeeAnalytics = (m) => canSeeAllSchools(m);
