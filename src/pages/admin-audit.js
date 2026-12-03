// Admin: audit log — who did what, when. Append-only (enforced by database rules).
import { html, nothing } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { ROLES } from '../core/access.js';
import { audit, friendly, getRepo, set, state, toast } from '../state/store.js';
import { downloadCSV, icon } from '../ui/components.js';

export const ACTION_LABEL = {
  'auth.signin': 'Signed in',
  'member.invited': 'Invited a user', 'member.resent': 'Re-sent an invite', 'member.updated': 'Changed a user',
  'member.disabled': 'Disabled a user', 'member.enabled': 'Re-enabled a user', 'member.removed': 'Removed a user',
  'member.activated': 'Accepted invite',
  'result.edited': 'Edited results', 'result.submitted': 'Submitted results', 'result.approved': 'Approved results',
  'result.returned': 'Returned results', 'result.reopened': 'Reopened results',
  'school.updated': 'Changed school details',
  'export.csv': 'Downloaded data (CSV)', 'export.pdf': 'Printed / saved report (PDF)',
};
const GROUPS = { '': 'All activity', auth: 'Sign-ins', member: 'Users & invites', result: 'Results', school: 'School details', export: 'Downloads' };

const ui = { rows: [], loading: false, done: false, group: '', q: '', school: '' };
const rerender = () => set({});

export async function auditEnter() { ui.rows = []; ui.done = false; await loadMore(); }

async function loadMore() {
  ui.loading = true; rerender();
  try {
    const before = ui.rows.length ? ui.rows[ui.rows.length - 1].id : null;
    const page = await getRepo().listAudit({ before, limit: 200 });
    ui.rows = [...ui.rows, ...page];
    ui.done = page.length < 200;
  } catch (e) { toast(`Couldn't load the audit log: ${friendly(e)}`, 'error', 0); ui.done = true; }
  finally { ui.loading = false; rerender(); }
}

const when = (t) => (t ? new Date(t).toLocaleString('en-KE', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const schoolName = (k) => (k ? state.schools[k]?.name || k : '');

export function auditView() {
  const q = ui.q.toLowerCase();
  const rows = ui.rows.filter((r) => (!ui.group || r.action?.startsWith(`${ui.group}.`)) &&
    (!ui.school || r.school === ui.school) &&
    (!q || `${r.email} ${r.details || ''} ${schoolName(r.school)}`.toLowerCase().includes(q)));
  const schoolsSeen = [...new Set(ui.rows.map((r) => r.school).filter(Boolean))].sort((a, b) => schoolName(a).localeCompare(schoolName(b)));
  const exportCsv = () => {
    downloadCSV(`effective40-audit-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['When', 'Person', 'Role', 'Action', 'School', 'KNEC', 'Exam year', 'Details'],
      ...rows.map((r) => [new Date(r.at || 0).toISOString(), r.email, r.role, ACTION_LABEL[r.action] || r.action, schoolName(r.school), r.school || '', r.year || '', r.details || '']),
    ]);
    audit('export.csv', { details: `Audit log (${rows.length} rows)` });
  };
  return html`
  <div class="page-head"><div><h1>Audit log</h1><p class="muted">Every sign-in, invite, change, approval and download. Entries can't be edited or deleted from the app.</p></div>
    <button class="btn" @click=${exportCsv} ?disabled=${!rows.length}>${icon('download', 16)} Export CSV</button></div>
  <section class="card flush">
    <div class="card-head">
      <div class="actions">
        <label class="filter inline"><span class="sr">Activity</span><select @change=${(e) => { ui.group = e.target.value; rerender(); }}>${Object.entries(GROUPS).map(([k, l]) => html`<option value=${k} ?selected=${ui.group === k}>${l}</option>`)}</select></label>
        <label class="filter inline"><span class="sr">School</span><select @change=${(e) => { ui.school = e.target.value; rerender(); }}><option value="">All schools</option>${schoolsSeen.map((k) => html`<option value=${k} ?selected=${ui.school === k}>${schoolName(k)}</option>`)}</select></label>
        <label class="search sm">${icon('search', 16)}<span class="sr">Search</span><input type="search" placeholder="Person or detail" .value=${live(ui.q)} @input=${(e) => { ui.q = e.target.value; rerender(); }}></label>
      </div>
      <span class="muted small">${rows.length} of ${ui.rows.length} loaded</span>
    </div>
    <div class="table-wrap"><table class="table audit-table">
      <thead><tr><th scope="col">When</th><th scope="col">Person</th><th scope="col">Action</th><th scope="col">School</th><th scope="col">Details</th></tr></thead>
      <tbody>${rows.length ? rows.map((r) => html`<tr>
        <td class="small nowrap">${when(r.at)}</td>
        <td><div class="strong small">${r.email}</div><div class="muted tiny">${ROLES[r.role]?.label || r.role || ''}</div></td>
        <td><span class="pill ${actionTone(r.action)}">${ACTION_LABEL[r.action] || r.action}</span></td>
        <td class="small">${schoolName(r.school)}${r.year ? html`<span class="muted tiny block">KCSE ${r.year}</span>` : nothing}</td>
        <td class="small">${r.details || ''}</td></tr>`)
        : html`<tr><td colspan="5"><div class="empty-row">${ui.loading ? 'Loading…' : 'No activity matches.'}</div></td></tr>`}</tbody>
    </table></div>
    ${!ui.done ? html`<div class="card-foot"><button class="btn btn-sm" ?disabled=${ui.loading} @click=${loadMore}>${ui.loading ? 'Loading…' : 'Load older entries'}</button></div>` : nothing}
  </section>`;
}

const actionTone = (a = '') => (a.startsWith('member') ? 'pill-demo' : a === 'result.approved' ? 'pill-approved'
  : a.startsWith('result') ? 'pill-submitted' : a.startsWith('export') ? 'pill-draft' : 'pill-none');
