import '@fontsource-variable/inter';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/700.css';
import './styles/app.css';
import { html, nothing, render } from 'lit-html';
import { registerSW } from 'virtual:pwa-register';
import { isDemo } from './data/config.js';
import { parseRoute, go } from './router.js';
import { init, set, state, subscribe } from './state/store.js';
import { shell } from './ui/shell.js';
import { icon } from './ui/components.js';
import { loginView } from './pages/login.js';
import { overviewView } from './pages/overview.js';
import { entryView, pickView } from './pages/entry.js';
import { analyticsEnter, analyticsView } from './pages/analytics.js';
import { reportEnter, reportPickView, reportView } from './pages/report.js';

const root = document.getElementById('app');
let lastKey = '';

const TITLES = { login: 'Sign in', overview: 'Overview', 'entry-pick': 'Data entry', entry: 'Enter results', analytics: 'Analytics', report: 'Report card', notfound: 'Not found' };

function view() {
  const route = parseRoute();
  if (!state.ready || (state.booting && state.user)) return html`<div class="boot" role="status">${icon('logo', 28)}<span>Loading Effective 40…</span></div>`;
  if (!state.user) { if (route.page !== 'login') { go('/login'); } return loginView(); }
  if (route.page === 'login') { go('/overview'); return nothing; }

  const key = `${route.page}:${route.knec || ''}:${route.tab || ''}:${state.year}`;
  if (key !== lastKey) {
    lastKey = key;
    document.title = `${TITLES[route.page] || 'Effective 40'} · Effective 40`;
    if (route.page === 'analytics') analyticsEnter();
    if (route.page === 'report') reportEnter();
  }
  switch (route.page) {
    case 'entry': return entryView(route);
    case 'entry-pick': return shell(route, pickView());
    case 'overview': return shell(route, overviewView());
    case 'analytics': return shell(route, analyticsView(route));
    case 'report': return shell(route, route.knec ? reportView(route) : reportPickView());
    default: return shell(route, html`<h1>Page not found</h1><p><a href="#/overview">Go to the overview</a></p>`);
  }
}

const toastView = () => state.toast ? html`<div class="toast toast-${state.toast.kind}" role=${state.toast.kind === 'error' ? 'alert' : 'status'}>
  <span>${state.toast.text}</span><button class="icon-btn" aria-label="Dismiss" @click=${() => set({ toast: null })}>${icon('x', 16)}</button></div>` : nothing;

const updateView = () => state.updateReady ? html`<div class="toast toast-update" role="status"><span>A new version of Effective 40 is ready.</span>
  <button class="btn btn-sm btn-accent" @click=${() => state.updateReady(true)}>Reload</button></div>` : nothing;

let frame = 0;
function paint() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => render(html`${view()}${toastView()}${updateView()}`, root));
}

subscribe(paint);
window.addEventListener('hashchange', () => { paint(); window.scrollTo(0, 0); });
window.addEventListener('online', () => set({ online: true }));
window.addEventListener('offline', () => set({ online: false }));
paint();

(async () => {
  const repo = isDemo()
    ? await import('./data/memory-repo.js').then(async (m) => {
      const [subjects, schools] = await Promise.all([fetch('subjects.json').then((r) => r.json()), fetch('schools.json').then((r) => r.json())]);
      return m.createMemoryRepo(m.buildDemoData(schools, subjects));
    })
    : await import('./data/firebase-repo.js').then((m) => m.createFirebaseRepo());
  await init(repo);
})().catch((e) => {
  console.error(e);
  render(html`<div class="boot error" role="alert"><b>Effective 40 couldn't start.</b><span>${e.message}</span><button class="btn" @click=${() => location.reload()}>Try again</button></div>`, root);
});

const updateSW = registerSW({ onNeedRefresh() { set({ updateReady: (reload) => updateSW(reload) }); } });
