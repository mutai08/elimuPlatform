// Firebase web config. These values are public identifiers, not secrets:
// access is controlled by database.rules.json and Firebase Auth. Restrict the
// API key to your domains in Google Cloud → Credentials.
// Override per environment with VITE_FIREBASE_* variables if needed.
const env = import.meta.env || {};

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'AIzaSyBjwM3I1afnA1hKeuhC4FndPC00suUiKHQ',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'effective40-64d24.firebaseapp.com',
  databaseURL: env.VITE_FIREBASE_DATABASE_URL || 'https://effective40-64d24-default-rtdb.firebaseio.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'effective40-64d24',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || 'effective40-64d24.firebasestorage.app',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '99811191192',
  appId: env.VITE_FIREBASE_APP_ID || '1:99811191192:web:096d9fb7d2958b875523ed',
};

/** Demo mode: ?demo in the URL or VITE_DEMO=1 at build time. Uses sample data, no Firebase. */
export const isDemo = () =>
  env.VITE_DEMO === '1' || new URLSearchParams(location.search).has('demo');

/** Address for "Request access". Set VITE_SUPPORT_EMAIL; when empty the login page says to ask an admin. */
export const SUPPORT_EMAIL = env.VITE_SUPPORT_EMAIL || '';
