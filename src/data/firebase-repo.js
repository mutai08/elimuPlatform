// Firebase implementation of the repository. Only this file imports firebase.
// Reads/writes ONLY the v3 paths: schools/, results/, history/, members/, audit/,
// summaries/, examYears/. Legacy v2 nodes are never written.
import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence, browserSessionPersistence, getAuth, isSignInWithEmailLink,
  onAuthStateChanged, sendPasswordResetEmail, sendSignInLinkToEmail, setPersistence,
  signInWithEmailAndPassword, signInWithEmailLink, signOut, updatePassword,
} from 'firebase/auth';
import {
  endBefore, get, getDatabase, limitToLast, onValue, orderByKey, push, query, ref, remove,
  serverTimestamp, update,
} from 'firebase/database';
import { emailKey } from '../core/access.js';
import { firebaseConfig } from './config.js';

export function createFirebaseRepo() {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getDatabase(app);
  const val = async (path) => (await get(ref(db, path))).val();
  const userOf = (u) => (u ? { uid: u.uid, email: (u.email || '').toLowerCase(), emailVerified: u.emailVerified } : null);

  return {
    kind: 'firebase',
    // ---- auth
    onAuth: (cb) => onAuthStateChanged(auth, (u) => cb(userOf(u))),
    async signIn(email, password, remember) {
      await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
      await signInWithEmailAndPassword(auth, email, password);
    },
    signOut: () => signOut(auth),
    resetPassword: (email) => sendPasswordResetEmail(auth, email),
    /** Emails a one-time sign-in link (the invite). Lands on /?welcome=1. */
    sendInvite: (email) => sendSignInLinkToEmail(auth, email, {
      url: `${location.origin}/?welcome=1`, handleCodeInApp: true,
    }),
    isInviteLink: (url) => isSignInWithEmailLink(auth, url),
    async acceptInvite(email, url) {
      await setPersistence(auth, browserLocalPersistence);
      await signInWithEmailLink(auth, email, url);
    },
    setPassword: (password) => updatePassword(auth.currentUser, password),

    // ---- membership (access control)
    getMember: async (email) => val(`members/${emailKey(email)}`),
    listMembers: async () => (await val('members')) || {},
    saveMember: (email, patch) => update(ref(db, `members/${emailKey(email)}`), patch),
    removeMember: (email) => remove(ref(db, `members/${emailKey(email)}`)),

    // ---- data
    listSchools: async () => (await val('schools')) || {},
    saveSchool: (knec, patch) => update(ref(db, `schools/${knec}`), { ...patch, updatedAt: serverTimestamp() }),
    listResults: async (year) => (await val(`results/${year}`)) || {},
    async listResultsFor(year, knecs) {
      const rows = await Promise.all(knecs.map((k) => val(`results/${year}/${k}`)));
      return Object.fromEntries(knecs.map((k, i) => [k, rows[i]]).filter(([, r]) => r));
    },
    listHistory: async () => (await val('history')) || {},
    async listHistoryFor(knecs) {
      const rows = await Promise.all(knecs.map((k) => val(`history/${k}`)));
      return Object.fromEntries(knecs.map((k, i) => [k, rows[i]]).filter(([, h]) => h));
    },
    listExamYears: async () => Object.keys((await val('examYears')) || {}),
    saveResult(year, knec, patch, uid) {
      return update(ref(db, `results/${year}/${knec}`), { ...patch, updatedAt: serverTimestamp(), updatedBy: uid || null });
    },
    getSummary: async (year) => val(`summaries/${year}`),
    saveSummary: (year, summary) => update(ref(db, `summaries/${year}`), { ...summary, updatedAt: serverTimestamp() }),

    // ---- audit (append-only by rule)
    appendAudit: (entry) => push(ref(db, 'audit'), { ...entry, at: serverTimestamp() }),
    async listAudit({ before = null, limit = 200 } = {}) {
      const q = before
        ? query(ref(db, 'audit'), orderByKey(), endBefore(before), limitToLast(limit))
        : query(ref(db, 'audit'), orderByKey(), limitToLast(limit));
      const v = (await get(q)).val() || {};
      return Object.entries(v).map(([id, e]) => ({ id, ...e })).reverse();
    },

    onConnection: (cb) => onValue(ref(db, '.info/connected'), (s) => cb(s.val() === true)),
  };
}
