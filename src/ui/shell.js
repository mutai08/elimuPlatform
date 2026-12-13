// App shell: sidebar (collapses to a top bar on phones), top bar with the
// exam-year switcher and sync state. The entry wizard uses its own focus layout.
import { html, nothing } from 'lit-html';
import { ROLES, canSeeAnalytics, isAdminM, roleOf } from '../core/access.js';
import { releaseLabel } from '../core/years.js';
import { href } from '../router.js';
import { getRepo, set, setYear, state } from '../state/store.js';
import { icon, syncBadge } from './components.js';

let menuOpen = false;

function navFor(member) {
  const role = roleOf(member);
  const head = role === 'head';
  const items = [
    { page: 'overview', path: '/overview', label: head ? 'My school' : 'Overview', icon: 'overview' },
    role !== 'viewer' && { page: 'entry', path: '/entry', label: 'Data entry', icon: 'edit' },
    canSeeAnalytics(member) && { page: 'analytics', path: '/analytics', label: 'Analytics', icon: 'chart' },
    { page: 'report', path: '/report', label: head ? 'Results & downloads' : 'Reports', icon: 'file' },
  ].filter(Boolean);
  const admin = isAdminM(member) ? [
    { page: 'users', path: '/admin/users', label: 'Users & invites', icon: 'users' },
    { page: 'audit', path: '/admin/audit', label: 'Audit log', icon: 'list' },
  ] : [];
  return { items, admin };
}

const initials = (s) => (s || '?').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

export function brand() {
  return html`<a class="brand" href=${href('/overview')}><span class="brand-mark">${icon('logo', 19)}</span><span class="brand-name">Effective 40</span></a>`;
}

export function yearSwitcher(id = 'year') {
  return html`<label class="year-switch" for=${id}><span>Exam year</span>
    <select id=${id} @change=${(e) => setYear(Number(e.target.value))}>
      ${state.years.map((y) => html`<option value=${y} ?selected=${y === state.year}>${releaseLabel(y)}</option>`)}
    </select></label>`;
}

export function shell(route, content) {
  const active = route.page === 'entry-pick' ? 'entry' : route.page;
  const name = state.member?.name || state.user?.email || '';
  const { items, admin } = navFor(state.member);
  const link = (n) => html`<a href=${href(n.path)} class="nav-link" aria-current=${active === n.page ? 'page' : 'false'} @click=${() => { menuOpen = false; }}>${icon(n.icon)}<span>${n.label}</span></a>`;
  const toggle = () => { menuOpen = !menuOpen; set({}); };
  return html`
  <a class="skip" href="#main" @click=${(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
  <div class="app ${menuOpen ? 'menu-open' : ''}">
    <nav class="sidebar" aria-label="Main">
      <div class="sidebar-top">
        ${brand()}
        <button class="icon-btn menu-btn" aria-label=${menuOpen ? 'Close menu' : 'Open menu'} aria-expanded=${menuOpen} @click=${toggle}>${icon(menuOpen ? 'x' : 'menu', 20)}</button>
      </div>
      <div class="nav-links">
        ${items.map(link)}
        ${admin.length ? html`<div class="nav-section">Admin</div>${admin.map(link)}` : nothing}
      </div>
      <div class="sidebar-user">
        <span class="avatar" aria-hidden="true">${initials(name)}</span>
        <span class="user-meta"><span class="user-name">${name}</span><span class="user-role">${roleLabel()}</span></span>
        <button class="icon-btn dark" aria-label="Sign out" title="Sign out" @click=${() => getRepo().signOut()}>${icon('logout')}</button>
      </div>
    </nav>
    <div class="main-col">
      <header class="topbar">
        ${yearSwitcher()}
        <div class="topbar-right">${state.repoKind === 'memory' ? html`<span class="pill pill-demo">Demo data</span>` : nothing}${syncBadge()}</div>
      </header>
      <main id="main" tabindex="-1" class="page">${content}</main>
    </div>
  </div>`;
}

const roleLabel = () => ROLES[roleOf(state.member)]?.label || '';
