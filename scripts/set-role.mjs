#!/usr/bin/env node
// Gives an existing Firebase Auth user a role in users/{uid}. Run once per officer
// BEFORE publishing database.rules.json, or they will lose write access.
//
//   GOOGLE_APPLICATION_CREDENTIALS=./service-account.json node scripts/set-role.mjs officer@example.com admin "Jane Wanjiru"
//   ... --create   also creates the account with a random password and prints a reset link (invite flow)
import { randomBytes } from 'node:crypto';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';

const [email, role, ...rest] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const create = process.argv.includes('--create');
if (!email || !['admin', 'officer', 'viewer'].includes(role)) {
  console.error('Usage: node scripts/set-role.mjs <email> <admin|officer|viewer> [display name] [--create]');
  process.exit(1);
}
initializeApp({ credential: applicationDefault(), databaseURL: process.env.FIREBASE_DATABASE_URL || 'https://effective40-64d24-default-rtdb.firebaseio.com' });
const auth = getAuth();
let user;
try { user = await auth.getUserByEmail(email); } catch (e) {
  if (!create) { console.error(`${email} has no account. Add --create to invite them.`); process.exit(1); }
  user = await auth.createUser({ email, password: randomBytes(18).toString('base64url'), displayName: rest.join(' ') || undefined });
  console.log(`Created ${email}. Send them this link to set a password:\n${await auth.generatePasswordResetLink(email)}`);
}
await getDatabase().ref(`users/${user.uid}`).update({ email, role, name: rest.join(' ') || user.displayName || email.split('@')[0] });
console.log(`${email} → ${role}`);
process.exit(0);
