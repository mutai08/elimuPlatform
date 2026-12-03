// In-memory repository for ?demo mode and tests: sample data, no network.
// Same interface as firebase-repo.js. Sample numbers are generated, not real results.
import { ALL_GRADES, GRADES, emptyDist, sumDists } from '../core/grading.js';
import { latestReleasedExamYear } from '../core/years.js';

// Small seeded PRNG so every visitor sees the same demo numbers.
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** A plausible distribution of `n` candidates centred on `mean` (12-point scale). */
function distFor(n, mean, rand) {
  const d = emptyDist();
  for (let i = 0; i < n; i++) {
    const score = Math.max(1, Math.min(12, Math.round(mean + (rand() + rand() + rand() - 1.5) * 3)));
    d[GRADES[12 - score]] += 1;
  }
  if (rand() < 0.3) d.X = 1;
  return d;
}

const split = (dist, rand) => {
  const a = emptyDist(); const b = emptyDist();
  for (const g of ALL_GRADES) { const k = Math.round(dist[g] * (0.4 + rand() * 0.2)); a[g] = k; b[g] = dist[g] - k; }
  return [a, b];
};

export function buildDemoData(schoolList, subjects, now = new Date()) {
  const latest = latestReleasedExamYear(now);
  const rand = rng(40);
  const zones = ['INOI', 'MUTIRA', 'GAKOIGO'];
  const cats = ['NATIONAL', 'EXTRA-COUNTY', 'EXTRA-COUNTY', 'COUNTY', 'COUNTY', 'SUB-COUNTY'];
  const schools = {}; const results = {}; const history = {};
  schoolList.forEach((s, i) => {
    const category = i < 1 ? cats[0] : i < 5 ? cats[1] : i < 12 ? cats[3] : cats[5];
    const base = { NATIONAL: 8.6, 'EXTRA-COUNTY': 7.6, COUNTY: 6.4, 'SUB-COUNTY': 5.1 }[category] + (rand() - 0.5);
    const offered = Object.fromEntries(subjects.filter((x) => x.compulsory || ['231', '233', '311', '312', '313', '443', '565'].includes(x.code) || (x.code === '232' && rand() > 0.3)).map((x) => [x.code, true]));
    schools[s.knec] = { ...s, zone: zones[i % 3], category, type: i === 35 ? 'Private' : 'Public', offeredSubjects: offered };
    const size = category === 'SUB-COUNTY' ? 50 + Math.floor(rand() * 60) : 150 + Math.floor(rand() * 260);
    for (let y = latest - 1; y <= latest; y++) {
      if (y === latest && i >= 28) {
        if (i < 32) results[y] = { ...results[y], [s.knec]: { status: 'draft', overall: distFor(size, base, rand) } };
        continue;
      }
      const mean = base + (y - latest) * (0.25 + rand() * 0.3) * -1 * -1 + (rand() - 0.5) * 0.4;
      const overall = distFor(size, mean, rand);
      const r = { status: y === latest && i % 4 === 1 ? 'submitted' : 'approved', overall, subjects: {} };
      if (s.gender === 'Mixed') { const [b, g] = split(overall, rand); r.boys = b; r.girls = g; }
      for (const code of Object.keys(offered)) {
        const bias = { 121: -1.4, 313: 1.2, 102: 0.6, 233: -0.8, 565: 0.9 }[code] || 0;
        r.subjects[code] = distFor(subjects.find((x) => x.code === code)?.compulsory ? size : Math.floor(size * (0.3 + rand() * 0.6)), mean + bias, rand);
      }
      results[y] = { ...results[y], [s.knec]: r };
    }
    history[s.knec] = {};
    for (let y = latest - 3; y <= latest - 2; y++) {
      history[s.knec][y] = { overall: +(base - (latest - y) * 0.3 + (rand() - 0.5) * 0.3).toFixed(4) };
    }
  });
  const headSchool = schoolList[33]?.knec || schoolList[0].knec;
  const now0 = Date.now();
  const members = {
    'admin@demo.ke': { email: 'admin@demo.ke', name: 'Demo Admin', role: 'admin', status: 'active', invitedAt: now0 - 9e8, lastSignInAt: now0 - 3600e3 },
    'officer@demo.ke': { email: 'officer@demo.ke', name: 'J. Wanjiru', role: 'officer', status: 'active', invitedAt: now0 - 8e8, lastSignInAt: now0 - 7200e3 },
    'head@demo.ke': { email: 'head@demo.ke', name: 'Demo Principal', role: 'head', status: 'active', schools: { [headSchool]: true }, invitedAt: now0 - 5e8, lastSignInAt: now0 - 86400e3 },
    'principal@kiamaina.sc.ke': { email: 'principal@kiamaina.sc.ke', name: 'Principal, Kiamaina', role: 'head', status: 'invited', schools: { '09203414': true }, invitedAt: now0 - 2 * 86400e3, invitedBy: 'admin@demo.ke' },
  };
  const audit = [
    { at: now0 - 2 * 86400e3, email: 'admin@demo.ke', role: 'admin', action: 'member.invited', details: 'principal@kiamaina.sc.ke as School head (09203414)' },
    { at: now0 - 86400e3, email: 'officer@demo.ke', role: 'officer', action: 'result.approved', year: latest, school: schoolList[1].knec, details: 'Approved' },
    { at: now0 - 7200e3, email: 'officer@demo.ke', role: 'officer', action: 'auth.signin' },
  ];
  return { schools, results, history, members, audit, headSchool };
}

const DEMO_ROLE_EMAIL = (email) => {
  const e = String(email || '').toLowerCase();
  if (e.includes('head') || e.includes('principal')) return 'head@demo.ke';
  if (e.includes('officer')) return 'officer@demo.ke';
  if (e.includes('viewer')) return 'viewer@demo.ke';
  return 'admin@demo.ke';
};

export function createMemoryRepo(seedData) {
  const data = structuredClone(seedData);
  data.members ??= {}; data.audit ??= []; data.summaries ??= {};
  // County summaries as staff would have written them (school heads read these).
  for (const [y, list] of Object.entries(data.results)) {
    const rows = Object.values(list).filter((r) => r.status === 'submitted' || r.status === 'approved');
    const subjects = {};
    rows.forEach((r) => Object.entries(r.subjects || {}).forEach(([c, d]) => (subjects[c] ??= []).push(d)));
    data.summaries[y] ??= { schools: rows.length, overall: sumDists(rows.map((r) => r.overall)),
      subjects: Object.fromEntries(Object.entries(subjects).map(([c, l]) => [c, sumDists(l)])) };
  }
  data.members['viewer@demo.ke'] ??= { email: 'viewer@demo.ke', name: 'Demo Viewer', role: 'viewer', status: 'active' };
  const listeners = new Set();
  let user = null;
  const emit = () => listeners.forEach((cb) => cb(user));
  const clone = (x) => structuredClone(x ?? null);

  return {
    kind: 'memory',
    onAuth(cb) { listeners.add(cb); setTimeout(() => cb(user), 0); return () => listeners.delete(cb); },
    async signIn(email) { const e = DEMO_ROLE_EMAIL(email); user = { uid: `demo-${e}`, email: e, emailVerified: true }; emit(); },
    async sendInvite() { await new Promise((r) => setTimeout(r, 200)); },
    isInviteLink: (url) => String(url).includes('welcome'),
    async acceptInvite(email) { user = { uid: `demo-${email}`, email, emailVerified: true }; emit(); },
    async setPassword() {},
    async getMember(email) { return clone(data.members[String(email).toLowerCase()]); },
    async listMembers() { return Object.fromEntries(Object.entries(clone(data.members)).map(([k, v]) => [k.replace(/\./g, ','), v])); },
    async saveMember(email, patch) { const k = String(email).toLowerCase(); data.members[k] = { ...data.members[k], ...clone(patch) }; },
    async removeMember(email) { delete data.members[String(email).toLowerCase()]; },
    async listResultsFor(year, knecs) { return Object.fromEntries(knecs.filter((k) => data.results[year]?.[k]).map((k) => [k, clone(data.results[year][k])])); },
    async getSummary(year) { return clone(data.summaries[year]); },
    async saveSummary(year, s) { data.summaries[year] = { ...clone(s), updatedAt: Date.now() }; },
    async appendAudit(entry) { data.audit.push({ ...clone(entry), at: Date.now() }); },
    async listAudit({ before = null, limit = 200 } = {}) {
      const rows = data.audit.map((e, i) => ({ id: String(i).padStart(8, '0'), ...e })).reverse();
      const from = before ? rows.findIndex((r) => r.id < before) : 0;
      return from < 0 ? [] : rows.slice(from, from + limit);
    },
    async signOut() { user = null; emit(); },
    async resetPassword() {},
    async listSchools() { return clone(data.schools); },
    async saveSchool(knec, patch) { data.schools[knec] = { ...data.schools[knec], ...patch }; },
    async listResults(year) { return clone(data.results[year] || {}); },
    async listHistory() { return clone(data.history); },
    async listHistoryFor(knecs) { return Object.fromEntries(knecs.filter((k) => data.history[k]).map((k) => [k, clone(data.history[k])])); },
    async listExamYears() { return Object.keys(data.results); },
    async saveResult(year, knec, patch, uid) {
      data.results[year] ??= {};
      const r = (data.results[year][knec] ??= {});
      for (const [k, v] of Object.entries(patch)) {
        const parts = k.split('/');
        let node = r;
        while (parts.length > 1) { const p = parts.shift(); node = node[p] ??= {}; }
        node[parts[0]] = clone(v);
      }
      r.updatedAt = Date.now(); r.updatedBy = uid;
      await new Promise((res) => setTimeout(res, 150));
    },
    onConnection(cb) { cb(navigator.onLine !== false); return () => {}; },
  };
}
