// Firebase implementation of the repository. Only this file imports firebase.
// Reads/writes ONLY the new paths: schools/, results/, history/, users/, examYears/.
// Legacy v2 nodes are never written.
import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence, browserSessionPersistence, getAuth, onAuthStateChanged,
  sendPasswordResetEmail, setPersistence, signInWithEmailAndPassword, signOut,
} from 'firebase/auth';
import { get, getDatabase, onValue, ref, serverTimestamp, update } from 'firebase/database';
import { firebaseConfig } from './config.js';

export function createFirebaseRepo() {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getDatabase(app);
  const val = async (path) => (await get(ref(db, path))).val();

  return {
    kind: 'firebase',
    onAuth: (cb) => onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, email: u.email } : null)),
    async signIn(email, password, remember) {
      await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
      await signInWithEmailAndPassword(auth, email, password);
    },
    signOut: () => signOut(auth),
    resetPassword: (email) => sendPasswordResetEmail(auth, email),
    getProfile: async (uid) => (await val(`users/${uid}`)) || {},
    listSchools: async () => (await val('schools')) || {},
    saveSchool: (knec, patch) => update(ref(db, `schools/${knec}`), { ...patch, updatedAt: serverTimestamp() }),
    listResults: async (year) => (await val(`results/${year}`)) || {},
    listHistory: async () => (await val('history')) || {},
    listExamYears: async () => Object.keys((await val('examYears')) || {}),
    saveResult(year, knec, patch, uid) {
      return update(ref(db, `results/${year}/${knec}`), {
        ...patch, updatedAt: serverTimestamp(), updatedBy: uid || null,
      });
    },
    onConnection: (cb) => onValue(ref(db, '.info/connected'), (s) => cb(s.val() === true)),
  };
}
