// Security-rules tests against the Realtime Database emulator.
// Run: npx firebase-tools emulators:exec --only database --project demo-e40 "node --test scripts/rules.test.mjs"
// (CI does this in .github/workflows/ci.yml.) Uses the emulator's REST API with unsigned test tokens.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, describe, it } from 'node:test';

const HOST = process.env.FIREBASE_DATABASE_EMULATOR_HOST || '127.0.0.1:9000';
const NS = 'demo-e40-default-rtdb';
const PROJECT = 'demo-e40';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = ({ uid, email, verified = true }) => {
  const now = Math.floor(Date.now() / 1000);
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
    iss: `https://securetoken.google.com/${PROJECT}`, aud: PROJECT, auth_time: now, iat: now, exp: now + 3600,
    sub: uid, user_id: uid, email, email_verified: verified, firebase: { sign_in_provider: 'password' },
  })}.`;
};
async function call(method, path, body, who) {
  // Owner (rules bypass) uses the admin header; users pass an ID token as ?auth=; anonymous sends neither.
  const auth = who && who !== 'owner' ? `&auth=${token(who)}` : '';
  const res = await fetch(`http://${HOST}/${path}.json?ns=${NS}${auth}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(who === 'owner' ? { Authorization: 'Bearer owner' } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (process.env.RULES_DEBUG) console.log(method, path, who?.email || who || 'anon', res.status);
  return res.status;
}
const ok = async (p) => assert.equal(await p, 200);
const denied = async (p) => assert.ok([401, 403].includes(await p), 'expected permission denied');

const admin = { uid: 'u-admin', email: 'Admin@SubCounty.go.ke' };
const officer = { uid: 'u-off', email: 'officer@subcounty.go.ke' };
const head = { uid: 'u-head', email: 'principal@gatwe.sc.ke' };
const otherHead = { uid: 'u-head2', email: 'principal@kiamaina.sc.ke' };
const viewer = { uid: 'u-view', email: 'viewer@subcounty.go.ke' };
const stranger = { uid: 'u-x', email: 'random@gmail.com' };
const unverifiedHead = { uid: 'u-fake', email: 'principal@gatwe.sc.ke', verified: false };
const disabled = { uid: 'u-dis', email: 'old@subcounty.go.ke' };
const GATWE = '09203406'; const KIAMAINA = '09203414';
const dist = { A: 1, 'B+': 2, C: 3 };

before(async () => {
  // Load database.rules.json into this namespace explicitly (owner token bypasses rules).
  const rules = readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8');
  const res = await fetch(`http://${HOST}/.settings/rules.json?ns=${NS}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: rules });
  assert.equal(res.status, 200, `could not load rules: ${await res.text()}`);
  // Sanity check: with rules loaded, an anonymous read must be refused.
  await denied(call('GET', 'results', undefined, null));
  await ok(call('PUT', '', {
    members: {
      'admin@subcounty,go,ke': { email: 'admin@subcounty.go.ke', role: 'admin', status: 'active' },
      'officer@subcounty,go,ke': { email: 'officer@subcounty.go.ke', role: 'officer', status: 'active' },
      'principal@gatwe,sc,ke': { email: 'principal@gatwe.sc.ke', role: 'head', status: 'invited', schools: { [GATWE]: true } },
      'principal@kiamaina,sc,ke': { email: 'principal@kiamaina.sc.ke', role: 'head', status: 'active', schools: { [KIAMAINA]: true } },
      'viewer@subcounty,go,ke': { email: 'viewer@subcounty.go.ke', role: 'viewer', status: 'active' },
      'old@subcounty,go,ke': { email: 'old@subcounty.go.ke', role: 'officer', status: 'disabled' },
    },
    results: { 2025: { [GATWE]: { status: 'draft', overall: dist }, [KIAMAINA]: { status: 'approved', overall: dist } } },
    history: { [GATWE]: { 2024: { overall: 6.9 } }, [KIAMAINA]: { 2024: { overall: 5.1 } } },
    overallPerformance: { x: { entry: 1 } },
  }, 'owner'));
});

describe('school heads', () => {
  it('read only their own school', async () => {
    await ok(call('GET', `results/2025/${GATWE}`, undefined, head));
    await denied(call('GET', `results/2025/${KIAMAINA}`, undefined, head));
    await denied(call('GET', 'results/2025', undefined, head));
    await ok(call('GET', `history/${GATWE}`, undefined, head));
    await denied(call('GET', `history/${KIAMAINA}`, undefined, head));
    await denied(call('GET', 'overallPerformance', undefined, head));
  });
  it('edit and submit their own school, but cannot approve', async () => {
    await ok(call('PATCH', `results/2025/${GATWE}`, { overall: { ...dist, B: 4 }, updatedAt: { '.sv': 'timestamp' }, updatedBy: head.uid }, head));
    await ok(call('PATCH', `results/2025/${GATWE}`, { status: 'submitted' }, head));
    await denied(call('PATCH', `results/2025/${GATWE}`, { status: 'approved' }, head));
    await denied(call('PATCH', `results/2025/${KIAMAINA}`, { overall: dist }, head));
  });
  it('cannot change an approved result', async () => {
    await denied(call('PATCH', `results/2025/${KIAMAINA}`, { overall: dist }, otherHead));
  });
  it('rejects bad grade values', async () => {
    await denied(call('PATCH', `results/2025/${GATWE}`, { overall: { A: -1 } }, head));
    await denied(call('PATCH', `results/2025/${GATWE}`, { overall: { A: 1.5 } }, head));
    await denied(call('PATCH', `results/2025/${GATWE}`, { overall: { Q: 1 } }, head));
    await denied(call('PATCH', `results/2025/${GATWE}`, { extra: 1 }, head));
  });
  it('can activate their own invite but not change their role', async () => {
    await ok(call('PATCH', 'members/principal@gatwe,sc,ke', { status: 'active', uid: head.uid, activatedAt: 1, lastSignInAt: 1 }, head));
    await denied(call('PATCH', 'members/principal@gatwe,sc,ke', { role: 'admin' }, head));
    await denied(call('PATCH', 'members/principal@gatwe,sc,ke', { schools: { [KIAMAINA]: true } }, head));
    await denied(call('PATCH', 'members/principal@gatwe,sc,ke', { status: 'invited' }, head));
    await ok(call('GET', 'members/principal@gatwe,sc,ke', undefined, head));
    await denied(call('GET', 'members', undefined, head));
  });
});

describe('unverified, uninvited and disabled accounts', () => {
  it('an unverified account with a head’s email gets nothing', async () => {
    await denied(call('GET', `results/2025/${GATWE}`, undefined, unverifiedHead));
    await denied(call('PATCH', `results/2025/${GATWE}`, { overall: dist }, unverifiedHead));
  });
  it('a stranger and a disabled member get nothing', async () => {
    for (const who of [stranger, disabled, null]) {
      await denied(call('GET', 'results/2025', undefined, who));
      await denied(call('GET', 'schools', undefined, who));
      await denied(call('PATCH', `results/2025/${GATWE}`, { overall: dist }, who));
    }
  });
});

describe('staff', () => {
  it('officers read everything and approve, viewers only read', async () => {
    await ok(call('GET', 'results/2025', undefined, officer));
    await ok(call('PATCH', `results/2025/${GATWE}`, { status: 'approved' }, officer));
    await denied(call('PATCH', `results/2025/${GATWE}`, { status: 'draft' }, officer));
    await ok(call('GET', 'results/2025', undefined, viewer));
    await denied(call('PATCH', `results/2026/${GATWE}`, { overall: dist }, viewer));
    await denied(call('PUT', 'members/x@y,ke', { email: 'x@y.ke', role: 'admin', status: 'invited' }, officer));
  });
  it('admins manage members (email case-insensitive) and can reopen approved results', async () => {
    await ok(call('PUT', 'members/new@school,sc,ke', { email: 'new@school.sc.ke', role: 'head', status: 'invited', schools: { [GATWE]: true }, invitedAt: 1, invitedBy: 'admin@subcounty.go.ke' }, admin));
    await denied(call('PUT', 'members/bad@school,sc,ke', { email: 'bad@school.sc.ke', role: 'superuser', status: 'invited' }, admin));
    await ok(call('PATCH', `results/2025/${GATWE}`, { status: 'submitted' }, admin));
    await ok(call('GET', 'members', undefined, admin));
  });
  it('summaries: staff write, every member reads', async () => {
    await ok(call('PUT', 'summaries/2025', { schools: 1, overall: dist }, officer));
    await denied(call('PUT', 'summaries/2025', { schools: 9 }, head));
    await ok(call('GET', 'summaries/2025', undefined, head));
  });
});

describe('audit log', () => {
  const entry = (who, extra = {}) => ({ uid: who.uid, email: who.email.toLowerCase(), role: 'head', action: 'auth.signin', at: { '.sv': 'timestamp' }, ...extra });
  it('members append entries as themselves only', async () => {
    await ok(call('PUT', 'audit/e1', entry(otherHead), otherHead));
    await denied(call('PUT', 'audit/e2', entry(officer), otherHead));
    await denied(call('PUT', 'audit/e3', { ...entry(otherHead), at: 12345 }, otherHead));
    await denied(call('PUT', 'audit/e4', entry(stranger), stranger));
  });
  it('entries cannot be edited or deleted, and only admins read them', async () => {
    await denied(call('PUT', 'audit/e1', entry(otherHead, { details: 'changed' }), otherHead));
    await denied(call('DELETE', 'audit/e1', undefined, admin));
    await denied(call('GET', 'audit', undefined, officer));
    await ok(call('GET', 'audit', undefined, admin));
  });
});
