// Sign in: one centred card — logo/name and the sign-in form only.
import { html, nothing } from 'lit-html';
import { friendly, getRepo, set, state } from '../state/store.js';
import { icon } from '../ui/components.js';

const ui = { show: false, busy: false, error: '', info: '', remember: true };
const rerender = () => set({});

async function submit(e) {
  e.preventDefault();
  const f = new FormData(e.target);
  const email = String(f.get('email') || '').trim();
  const password = String(f.get('password') || '');
  if (!email || !password) { ui.error = 'Enter your email and password.'; ui.info = ''; rerender(); return; }
  ui.busy = true; ui.error = ''; ui.info = ''; rerender();
  try { await getRepo().signIn(email, password, ui.remember); }
  catch (err) { ui.error = friendly(err); }
  finally { ui.busy = false; rerender(); }
}

async function reset() {
  const email = document.getElementById('email')?.value.trim();
  if (!email) { ui.error = 'Type your work email first, then choose “Forgot password?”.'; ui.info = ''; rerender(); return; }
  try { await getRepo().resetPassword(email); ui.info = `If ${email} has an account, a reset link is on its way.`; ui.error = ''; }
  catch (err) { ui.error = friendly(err); }
  rerender();
}

export const brandBlock = () => html`
  <div class="auth-brand">
    <span class="brand-mark lg">${icon('logo', 24)}</span>
    <div class="auth-brand-copy">
      <h1 class="auth-brand-name">KCSE Results Analysis</h1>
      <p class="auth-brand-sub">Data. Innovation. Technology.</p>
    </div>
  </div>`;

export function loginView() {
  return html`
  <main class="auth" id="main">
    <div class="auth-card">
      ${brandBlock()}
      <form class="auth-form" @submit=${submit} novalidate>
        <div class="auth-head">
          <h1>Sign in</h1>
          <p class="muted">Use the account your sub-county admin created for you.</p>
        </div>
        <div class="field"><label for="email">Work email</label>
          <input id="email" name="email" type="email" autocomplete="username" required aria-invalid=${ui.error ? 'true' : 'false'} aria-describedby="login-msg"></div>
        <div class="field">
          <div class="field-row"><label for="password">Password</label><button type="button" class="link-btn" @click=${reset}>Forgot password?</button></div>
          <div class="pw">
            <input id="password" name="password" type=${ui.show ? 'text' : 'password'} autocomplete="current-password" required aria-invalid=${ui.error ? 'true' : 'false'} aria-describedby="login-msg">
            <button type="button" class="icon-btn pw-toggle" aria-label=${ui.show ? 'Hide password' : 'Show password'} aria-pressed=${ui.show} @click=${() => { ui.show = !ui.show; rerender(); }}>${icon('eye')}</button>
          </div>
        </div>
        <div id="login-msg" aria-live="polite">
          ${ui.error ? html`<p class="form-error">${icon('alert', 16)}<span>${ui.error}</span></p>` : nothing}
          ${ui.info ? html`<p class="form-info">${ui.info}</p>` : nothing}
        </div>
        <label class="check"><input type="checkbox" .checked=${ui.remember} @change=${(e) => { ui.remember = e.target.checked; }}> Keep me signed in on this device</label>
        <button class="btn btn-primary btn-lg btn-block" type="submit" ?disabled=${ui.busy}>${ui.busy ? 'Signing in…' : 'Sign in'}</button>
        <p class="auth-note">New officers are invited by an admin. Need access? Ask your sub-county admin.</p>
      </form>
    </div>
    ${state.repoKind === 'memory' ? html`<p class="auth-demo">Demo: any password. Use <b>head@…</b>, <b>officer@…</b> or <b>viewer@…</b> to try other roles; anything else signs in as admin.</p>` : nothing}
  </main>`;
}

/** Signed in, but no membership (never invited, removed or disabled). */
export function noAccessView() {
  const disabled = state.member?.status === 'disabled';
  return html`
  <main class="auth" id="main">
    <div class="auth-card">
      ${brandBlock()}
      <div class="auth-head"><h1>${disabled ? 'Access turned off' : 'No access yet'}</h1>
        <p class="muted">${disabled ? html`Access for <b>${state.user?.email}</b> has been turned off.` : html`<b>${state.user?.email}</b> hasn't been invited to Effective 40.`}
        Ask your sub-county admin to ${disabled ? 'turn it back on' : 'invite this address'}.</p></div>
      <button class="btn btn-block" @click=${() => getRepo().signOut()}>Sign out</button>
    </div>
  </main>`;
}
