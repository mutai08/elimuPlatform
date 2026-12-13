// Accepting an invite: the emailed link signs the person in, then they create a
// password so they can use the normal sign-in page from then on.
import { html, nothing } from 'lit-html';
import { activateMember, friendly, getRepo, set, state } from '../state/store.js';
import { icon } from '../ui/components.js';
import { brandBlock } from './login.js';

const ui = { step: 'email', busy: false, error: '', show: false };
const rerender = () => set({});
export const MIN_PASSWORD = 8;

/** Checks a new password pair; returns an error message or ''. Exported for tests. */
export function passwordProblem(pw, confirm) {
  if (!pw || pw.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use letters and at least one number.';
  if (pw !== confirm) return "The two passwords don't match.";
  return '';
}

async function confirmEmail(e) {
  e.preventDefault();
  const email = String(new FormData(e.target).get('email') || '').trim().toLowerCase();
  if (!email) { ui.error = 'Enter the email address the invite was sent to.'; rerender(); return; }
  ui.busy = true; ui.error = ''; rerender();
  try {
    await getRepo().acceptInvite(email, location.href);
    ui.step = 'password';
  } catch (err) {
    ui.error = err?.code === 'auth/invalid-action-code' || err?.code === 'auth/expired-action-code'
      ? 'This invite link has expired or was already used. Ask your admin to resend the invite.'
      : err?.code === 'auth/invalid-email' ? "That isn't the address the invite was sent to." : friendly(err);
  } finally { ui.busy = false; rerender(); }
}

async function savePassword(e) {
  e.preventDefault();
  const f = new FormData(e.target);
  const problem = passwordProblem(String(f.get('pw') || ''), String(f.get('pw2') || ''));
  if (problem) { ui.error = problem; rerender(); return; }
  ui.busy = true; ui.error = ''; rerender();
  try {
    await getRepo().setPassword(String(f.get('pw')));
    await waitForMember();
    await activateMember();
    finish();
  } catch (err) { ui.error = friendly(err); ui.busy = false; rerender(); }
}

const waitForMember = async () => { for (let i = 0; i < 40 && !state.member && !state.noAccess; i++) await new Promise((r) => setTimeout(r, 150)); };

function finish() {
  history.replaceState(null, '', `${location.pathname}#/overview`);
  set({ onWelcome: false });
}

export function welcomeView() {
  return html`
  <main class="auth" id="main">
    <div class="auth-card">
      ${brandBlock()}
      ${ui.step === 'email' ? html`
        <form class="auth-form" @submit=${confirmEmail} novalidate>
          <div class="auth-head"><h1>Accept your invite</h1><p class="muted">Confirm the email address this invite was sent to.</p></div>
          <div class="field"><label for="email">Work email</label><input id="email" name="email" type="email" autocomplete="username" required aria-describedby="w-msg"></div>
          <div id="w-msg" aria-live="polite">${ui.error ? html`<p class="form-error">${icon('alert', 16)}<span>${ui.error}</span></p>` : nothing}</div>
          <button class="btn btn-primary btn-lg btn-block" type="submit" ?disabled=${ui.busy}>${ui.busy ? 'Checking…' : 'Continue'}</button>
        </form>` : html`
        <form class="auth-form" @submit=${savePassword} novalidate>
          <div class="auth-head"><h1>Create your password</h1><p class="muted">You'll use it with <b>${state.user?.email || 'your email'}</b> to sign in from now on.</p></div>
          <div class="field"><label for="pw">New password</label>
            <div class="pw"><input id="pw" name="pw" type=${ui.show ? 'text' : 'password'} autocomplete="new-password" minlength=${MIN_PASSWORD} required aria-describedby="pw-hint w-msg">
              <button type="button" class="icon-btn pw-toggle" aria-label=${ui.show ? 'Hide password' : 'Show password'} aria-pressed=${ui.show} @click=${() => { ui.show = !ui.show; rerender(); }}>${icon('eye')}</button></div>
            <span id="pw-hint" class="muted tiny">At least ${MIN_PASSWORD} characters, with letters and a number.</span></div>
          <div class="field"><label for="pw2">Confirm password</label><input id="pw2" name="pw2" type=${ui.show ? 'text' : 'password'} autocomplete="new-password" required></div>
          <div id="w-msg" aria-live="polite">${ui.error ? html`<p class="form-error">${icon('alert', 16)}<span>${ui.error}</span></p>` : nothing}</div>
          <button class="btn btn-primary btn-lg btn-block" type="submit" ?disabled=${ui.busy}>${ui.busy ? 'Saving…' : 'Save and continue'}</button>
        </form>`}
    </div>
  </main>`;
}
