#!/usr/bin/env node
// Bootstrap / repair access from the command line (the app's Users & invites page
// does the same for day-to-day use). Writes members/{email} and marks the Firebase
// account's email as verified, which the database rules require.
//
//   GOOGLE_APPLICATION_CREDENTIALS=./service-account.json node scripts/set-role.mjs you@example.com admin "Your Name"
//   ... set-role.mjs principal@school.sc.ke head "Principal" --school 09203406
//   ... add --create to create the account and print a set-password link
import { randomBytes } from 'node:crypto';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';

const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv.splice(i, 2)[1] : null; };
const create = argv.includes('--create'); if (create) argv.splice(argv.indexOf('--create'), 1);
const school = flag('--school');
const [rawEmail, role, ...nameParts] = argv;
const email = String(rawEmail || '').trim().toLowerCase();
const ROLES = ['admin', 'officer', 'head', 'viewer'];
if (!email.includes('@') || !ROLES.includes(role) || (role === 'head' && !school)) {
  console.error('Usage: node scripts/set-role.mjs <email> <admin|officer|head|viewer> [name] [--school KNEC] [--create]');
  process.exit(1);
}
initializeApp({ credential: applicationDefault(), databaseURL: process.env.FIREBASE_DATABASE_URL || 'https://effective40-64d24-default-rtdb.firebaseio.com' });
const auth = getAuth();
let user = null;
try { user = await auth.getUserByEmail(email); } catch {
  if (create) {
    user = await auth.createUser({ email, emailVerified: true, password: randomBytes(18).toString('base64url') });
    console.log(`Created ${email}. Set-password link:\n${await auth.generatePasswordResetLink(email)}`);
  }
}
if (user && !user.emailVerified) { await auth.updateUser(user.uid, { emailVerified: true }); console.log(`Marked ${email} as verified.`); }
const key = email.replace(/\./g, ',');
await getDatabase().ref(`members/${key}`).update({
  email, role, name: nameParts.join(' ') || user?.displayName || email.split('@')[0],
  status: user ? 'active' : 'invited', schools: role === 'head' ? { [school]: true } : null,
  invitedBy: 'set-role script', invitedAt: Date.now(),
});
console.log(`${email} → ${role}${school ? ` (${school})` : ''}${user ? '' : ' — no account yet; invite them from the app or re-run with --create'}`);
process.exit(0);
