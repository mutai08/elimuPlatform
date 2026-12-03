// Invite-only sign in (defect D7: no public sign-up form).
import { html, nothing } from 'lit-html';
import { SUPPORT_EMAIL } from '../data/config.js';
import { friendly, getRepo, set, state } from '../state/store.js';
import { icon } from '../ui/components.js';

const ui = { show: false, busy: false, error: '', info: '', remember: true };
const rerender = () => set({});

async function submit(e) {
  e.preventDefault();
  const f = new FormData(e.target);
  const email = String(f.get('email') || '').trim();
  const password = String(f.get('password') || '');
  if (!email || !password) { ui.error = 'Enter your email and password.'; rerender(); return; }
  ui.busy = true; ui.error = ''; ui.info = ''; rerender();
  try { await getRepo().signIn(email, password, ui.remember); }
  catch (err) { ui.error = friendly(err); }
  finally { ui.busy = false; rerender(); }
}

async function reset() {
  const email = document.getElementById('email')?.value.trim();
  if (!email) { ui.error = 'Type your email above first, then choose "Forgot password".'; ui.info = ''; rerender(); return; }
  try { await getRepo().resetPassword(email); ui.info = `If ${email} has an account, a reset link is on its way.`; ui.error = ''; }
  catch (err) { ui.error = friendly(err); }
  rerender();
}

export function loginView() {
  const demo = state.repoKind === 'memory';
  return html`
  <div class="login">
    <section class="login-hero">
      <div class="login-brand"><span class="brand-mark lg">${icon('logo', 22)}</span>
        <div><div class="login-title">Effective 40</div><div class="login-sub">Kirinyaga · KCSE results analysis</div></div></div>
      <div class="login-pitch">
        <h1>Every school's results, one clear picture.</h1>
        <p>Capture KCSE grade distributions once, then compare schools, zones, gender and subjects across years.</p>
      </div>
      <svg class="login-hills" viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 120 L70 70 L120 95 L190 40 L250 85 L320 55 L380 92 L450 48 L520 88 L600 60 L600 180 L0 180 Z" fill="#17283F"/>
        <path d="M0 150 L90 105 L160 130 L240 92 L320 128 L400 100 L480 132 L560 110 L600 122 L600 180 L0 180 Z" fill="#1E3350"/>
      </svg>
      <div class="login-foot">Ministry of Education · Sub-County Office</div>
    </section>
    <section class="login-form-wrap">
      <form class="login-form" @submit=${submit} novalidate>
        <div><h2>Sign in</h2><p class="muted">Use the account your sub-county admin created for you.</p></div>
        ${demo ? html`<div class="note note-info">Demo mode: any email and password signs you in to sample data.</div>` : nothing}
        <div class="field"><label for="email">Work email</label>
          <input id="email" name="email" type="email" autocomplete="username" required aria-invalid=${ui.error ? 'true' : 'false'}></div>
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
        <button class="btn btn-primary btn-lg" type="submit" ?disabled=${ui.busy}>${ui.busy ? 'Signing in…' : 'Sign in'}</button>
        <div class="note">${icon('lock')}<span>New officers are invited by an admin.
          ${SUPPORT_EMAIL ? html`Need access? <a href=${`mailto:${SUPPORT_EMAIL}?subject=Effective%2040%20access%20request`}>Request an account</a>` : html`Need access? Ask your sub-county admin.`}</span></div>
      </form>
    </section>
  </div>`;
}
