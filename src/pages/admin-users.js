// Admin: invite school heads and staff by institutional email; manage roles,
// school assignments and access. Every change is written to the audit log.
import { html, nothing } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { ROLES, ROLE_KEYS, STATUS_LABEL, isValidEmail, isWebmail, normaliseEmail } from '../core/access.js';
import { audit, friendly, getRepo, set, state, toast } from '../state/store.js';
import { icon } from '../ui/components.js';

const blankForm = () => ({ name: '', email: '', role: 'head', schools: {}, schoolQuery: '', webmailOk: false });
const ui = { members: null, loading: false, form: blankForm(), busy: false, error: '', q: '', role: '', editing: null, edit: null, confirmRemove: null };
const rerender = () => set({});

export async function usersEnter() {
  ui.loading = true; rerender();
  try { ui.members = Object.values(await getRepo().listMembers()); }
  catch (e) { toast(`Couldn't load users: ${friendly(e)}`, 'error', 0); ui.members = []; }
  finally { ui.loading = false; rerender(); }
}

const schoolName = (k) => state.schools[k]?.name || k;
const schoolList = (schools) => Object.keys(schools || {}).filter((k) => schools[k]);
const fmtDate = (t) => (t ? new Date(t).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const me = () => normaliseEmail(state.user?.email);

function upsertLocal(email, patch) {
  const i = ui.members.findIndex((m) => normaliseEmail(m.email) === email);
  if (i >= 0) ui.members[i] = { ...ui.members[i], ...patch }; else ui.members.unshift({ email, ...patch });
}

async function sendInvite(e) {
  e.preventDefault();
  const f = ui.form;
  const email = normaliseEmail(f.email);
  const schools = schoolList(f.schools);
  ui.error = '';
  if (!f.name.trim()) ui.error = "Enter the person's name.";
  else if (!isValidEmail(email)) ui.error = 'Enter a valid email address.';
  else if (isWebmail(email) && !f.webmailOk) ui.error = 'This looks like a personal address. Use the school’s institutional email, or tick the box below to send anyway.';
  else if (f.role === 'head' && !schools.length) ui.error = 'Choose the school this head will manage.';
  else if (ui.members.some((m) => normaliseEmail(m.email) === email && m.status === 'active')) ui.error = `${email} already has access. Edit them in the list below.`;
  if (ui.error) { rerender(); return; }

  ui.busy = true; rerender();
  const record = {
    email, name: f.name.trim(), role: f.role, status: 'invited',
    schools: f.role === 'head' ? Object.fromEntries(schools.map((k) => [k, true])) : null,
    invitedBy: state.user.email, invitedAt: Date.now(),
  };
  try {
    await getRepo().saveMember(email, record);
    upsertLocal(email, record);
    audit('member.invited', { details: `${email} as ${ROLES[f.role].label}${schools.length ? ` (${schools.join(', ')})` : ''}` });
    try {
      await getRepo().sendInvite(email);
      toast(`Invite sent to ${email}.`);
    } catch (err) {
      toast(`Access saved, but the invite email failed: ${friendly(err)} Use “Resend” to try again.`, 'error', 0);
    }
    ui.form = blankForm();
  } catch (err) { ui.error = friendly(err); }
  finally { ui.busy = false; rerender(); }
}

async function resend(m) {
  try {
    await getRepo().sendInvite(m.email);
    await getRepo().saveMember(m.email, { invitedAt: Date.now() });
    upsertLocal(normaliseEmail(m.email), { invitedAt: Date.now() });
    audit('member.resent', { details: m.email });
    toast(`Invite re-sent to ${m.email}.`);
  } catch (err) { toast(`Couldn't resend: ${friendly(err)}`, 'error', 0); }
  rerender();
}

async function setStatus(m, status) {
  try {
    await getRepo().saveMember(m.email, { status });
    upsertLocal(normaliseEmail(m.email), { status });
    audit(status === 'disabled' ? 'member.disabled' : 'member.enabled', { details: m.email });
    toast(status === 'disabled' ? `${m.email} can no longer sign in to the data.` : `${m.email} has access again.`);
  } catch (err) { toast(friendly(err), 'error', 0); }
  rerender();
}

async function remove(m) {
  try {
    await getRepo().removeMember(m.email);
    ui.members = ui.members.filter((x) => x !== m);
    audit('member.removed', { details: m.email });
    toast(`${m.email} removed.`);
  } catch (err) { toast(friendly(err), 'error', 0); }
  ui.confirmRemove = null; rerender();
}

async function saveEdit(m) {
  const { role, schools, name } = ui.edit;
  const list = schoolList(schools);
  if (role === 'head' && !list.length) { toast('Choose at least one school for a school head.', 'error'); return; }
  const patch = { role, name: name.trim() || m.name, schools: role === 'head' ? Object.fromEntries(list.map((k) => [k, true])) : null };
  try {
    await getRepo().saveMember(m.email, patch);
    upsertLocal(normaliseEmail(m.email), patch);
    audit('member.updated', { details: `${m.email}: ${ROLES[role].label}${list.length ? ` (${list.join(', ')})` : ''}` });
    ui.editing = null; ui.edit = null;
    toast('Saved.');
  } catch (err) { toast(friendly(err), 'error', 0); }
  rerender();
}

/** Searchable checkbox list of schools. */
function schoolPicker(selected, query, onQuery, onToggle, id) {
  const q = query.toLowerCase();
  const all = Object.values(state.schools).sort((a, b) => a.name.localeCompare(b.name));
  const shown = all.filter((s) => !q || s.name.toLowerCase().includes(q) || s.knec.includes(q));
  const chosen = schoolList(selected);
  return html`<div class="picker">
    <label class="search sm"><span class="sr">Search schools</span>${icon('search', 16)}<input id=${id} type="search" placeholder="Search schools" .value=${live(query)} @input=${(e) => onQuery(e.target.value)}></label>
    ${chosen.length ? html`<div class="picker-chosen">${chosen.map((k) => html`<span class="pill pill-submitted">${schoolName(k)}</span>`)}</div>` : nothing}
    <div class="picker-list" role="group" aria-label="Schools">
      ${shown.map((s) => html`<label class="check"><input type="checkbox" .checked=${!!selected[s.knec]} @change=${(e) => onToggle(s.knec, e.target.checked)}> ${s.name} <span class="muted tiny">${s.knecPending ? 'KNEC pending' : s.knec}</span></label>`)}
    </div></div>`;
}

function inviteForm() {
  const f = ui.form;
  const field = (k) => (e) => { f[k] = e.target.value; if (k === 'email') f.webmailOk = false; rerender(); };
  return html`<section class="card" aria-labelledby="inv">
    <div><h2 id="inv">Invite someone</h2><p class="muted small">They get an email with a sign-in link, then create their own password.</p></div>
    <form class="invite-form" @submit=${sendInvite} novalidate>
      <div class="form-grid">
        <div class="field"><label for="iname">Full name</label><input id="iname" autocomplete="off" .value=${live(f.name)} @input=${field('name')} placeholder="e.g. Principal, Gatwe Mixed"></div>
        <div class="field"><label for="iemail">Institutional email</label><input id="iemail" type="email" autocomplete="off" .value=${live(f.email)} @input=${field('email')} placeholder="principal@school.sc.ke"></div>
        <div class="field"><label for="irole">Role</label>
          <select id="irole" @change=${field('role')}>${ROLE_KEYS.map((r) => html`<option value=${r} ?selected=${f.role === r}>${ROLES[r].label}</option>`)}</select>
          <span class="muted tiny">${ROLES[f.role].hint}</span></div>
      </div>
      ${f.role === 'head' ? html`<div class="field"><span class="label-like">School</span>${schoolPicker(f.schools, f.schoolQuery, (v) => { f.schoolQuery = v; rerender(); }, (k, on) => { f.schools = { ...f.schools, [k]: on }; rerender(); }, 'ischool')}</div>` : nothing}
      ${isWebmail(f.email) ? html`<label class="check warn-check"><input type="checkbox" .checked=${f.webmailOk} @change=${(e) => { f.webmailOk = e.target.checked; rerender(); }}> ${normaliseEmail(f.email).split('@')[1]} is a personal email service. Send the invite anyway.</label>` : nothing}
      <div aria-live="polite">${ui.error ? html`<p class="form-error">${icon('alert', 16)}<span>${ui.error}</span></p>` : nothing}</div>
      <div><button class="btn btn-primary" type="submit" ?disabled=${ui.busy}>${icon('mail', 16)} ${ui.busy ? 'Sending…' : 'Send invite'}</button></div>
    </form>
  </section>`;
}

function memberRow(m) {
  const email = normaliseEmail(m.email);
  const self = email === me();
  const editing = ui.editing === email;
  const schools = schoolList(m.schools);
  const row = html`<tr>
    <td><div class="strong">${m.name || '—'}${self ? html` <span class="muted tiny">(you)</span>` : nothing}</div><div class="muted small">${m.email}</div></td>
    <td>${ROLES[m.role]?.label || m.role}</td>
    <td class="small">${schools.length ? schools.map(schoolName).join(', ') : html`<span class="muted">${m.role === 'head' ? 'None' : 'All schools'}</span>`}</td>
    <td><span class="pill ${m.status === 'active' ? 'pill-approved' : m.status === 'disabled' ? 'pill-error' : 'pill-draft'}">${STATUS_LABEL[m.status] || m.status}</span></td>
    <td class="small">${m.status === 'invited' ? `Invited ${fmtDate(m.invitedAt)}` : `Last sign-in ${fmtDate(m.lastSignInAt)}`}</td>
    <td class="right"><div class="row-actions">
      ${m.status === 'invited' ? html`<button class="btn btn-sm" @click=${() => resend(m)}>Resend</button>` : nothing}
      ${!self ? html`<button class="btn btn-sm" aria-expanded=${editing} @click=${() => { ui.editing = editing ? null : email; ui.edit = editing ? null : { role: m.role, schools: { ...(m.schools || {}) }, name: m.name || '', q: '' }; rerender(); }}>${editing ? 'Close' : 'Edit'}</button>` : nothing}
      ${!self && m.status !== 'invited' ? html`<button class="btn btn-sm" @click=${() => setStatus(m, m.status === 'disabled' ? 'active' : 'disabled')}>${m.status === 'disabled' ? 'Enable' : 'Disable'}</button>` : nothing}
      ${!self && m.status !== 'active' ? (ui.confirmRemove === email
        ? html`<button class="btn btn-sm btn-danger" @click=${() => remove(m)}>Confirm remove</button>`
        : html`<button class="btn btn-sm" @click=${() => { ui.confirmRemove = email; rerender(); }}>Remove</button>`) : nothing}
    </div></td></tr>`;
  if (!editing) return row;
  const ed = ui.edit;
  return html`${row}<tr class="edit-row"><td colspan="6">
    <div class="form-grid">
      <div class="field"><label for="ename">Name</label><input id="ename" .value=${live(ed.name)} @input=${(e) => { ed.name = e.target.value; }}></div>
      <div class="field"><label for="erole">Role</label><select id="erole" @change=${(e) => { ed.role = e.target.value; rerender(); }}>${ROLE_KEYS.map((r) => html`<option value=${r} ?selected=${ed.role === r}>${ROLES[r].label}</option>`)}</select></div>
    </div>
    ${ed.role === 'head' ? html`<div class="field"><span class="label-like">Schools</span>${schoolPicker(ed.schools, ed.q, (v) => { ed.q = v; rerender(); }, (k, on) => { ed.schools = { ...ed.schools, [k]: on }; rerender(); }, 'eschool')}</div>` : nothing}
    <div class="actions"><button class="btn btn-primary btn-sm" @click=${() => saveEdit(m)}>Save changes</button><button class="btn btn-sm" @click=${() => { ui.editing = null; rerender(); }}>Cancel</button></div>
  </td></tr>`;
}

export function usersView() {
  const list = (ui.members || []).filter((m) => (!ui.role || m.role === ui.role) &&
    (!ui.q || `${m.name} ${m.email}`.toLowerCase().includes(ui.q.toLowerCase())))
    .sort((a, b) => ({ invited: 0, active: 1, disabled: 2 }[a.status] - { invited: 0, active: 1, disabled: 2 }[b.status]) || (a.name || '').localeCompare(b.name || ''));
  const counts = ROLE_KEYS.map((r) => [r, (ui.members || []).filter((m) => m.role === r).length]);
  return html`
  <div class="page-head"><div><h1>Users & invites</h1><p class="muted">Give school heads and staff access with their institutional email. Heads only see their own school.</p></div></div>
  ${inviteForm()}
  <section class="card flush" aria-labelledby="mem">
    <div class="card-head"><h2 id="mem">People with access</h2>
      <div class="actions">
        <label class="search sm">${icon('search', 16)}<span class="sr">Search people</span><input type="search" placeholder="Name or email" .value=${live(ui.q)} @input=${(e) => { ui.q = e.target.value; rerender(); }}></label>
        <label class="filter inline"><span class="sr">Role</span><select @change=${(e) => { ui.role = e.target.value; rerender(); }}><option value="">All roles</option>${counts.map(([r, n]) => html`<option value=${r} ?selected=${ui.role === r}>${ROLES[r].label} (${n})</option>`)}</select></label>
      </div></div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th scope="col">Person</th><th scope="col">Role</th><th scope="col">Schools</th><th scope="col">Status</th><th scope="col">Activity</th><th scope="col"><span class="sr">Actions</span></th></tr></thead>
      <tbody>${ui.loading ? html`<tr><td colspan="6"><div class="empty-row">Loading…</div></td></tr>`
        : list.length ? list.map(memberRow) : html`<tr><td colspan="6"><div class="empty-row">No one matches.</div></td></tr>`}</tbody>
    </table></div>
  </section>`;
}
