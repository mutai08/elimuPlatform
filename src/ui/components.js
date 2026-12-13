// Shared view pieces. Everything renders through lit-html, which escapes text,
// so school names and other user data can never inject markup (defect D8).
import { html, nothing, svg } from 'lit-html';
import { bandOf } from '../core/grading.js';
import { signed } from '../core/model.js';
import { state } from '../state/store.js';

const paths = {
  logo: svg`<path d="M22 10 12 5 2 10l10 5 10-5Z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>`,
  overview: svg`<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>`,
  edit: svg`<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>`,
  chart: svg`<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>`,
  file: svg`<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/>`,
  logout: svg`<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>`,
  menu: svg`<path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/>`,
  x: svg`<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`,
  eye: svg`<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>`,
  alert: svg`<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>`,
  check: svg`<path d="M20 6 9 17l-5-5"/>`,
  back: svg`<path d="m15 18-6-6 6-6"/>`,
  next: svg`<path d="m9 18 6-6-6-6"/>`,
  download: svg`<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>`,
  print: svg`<path d="M6 9V2h12v7"/><rect x="6" y="14" width="12" height="8"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>`,
  wifiOff: svg`<path d="M1 1l22 22"/><path d="M8.5 16.4a5 5 0 0 1 7 0"/><path d="M12 20h.01"/>`,
  lock: svg`<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>`,
  search: svg`<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>`,
  users: svg`<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M19 8v6"/><path d="M22 11h-6"/>`,
  list: svg`<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>`,
  mail: svg`<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>`,
};

export const icon = (name, size = 18) => html`<svg class="icon" width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;

export const fmtMean = (m, dp = 3) => (m === null || m === undefined ? '—' : m.toFixed(dp));
export const fmtInt = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString('en-KE'));
export const fmtPct = (n) => (n === null || Number.isNaN(n) ? '—' : `${n.toFixed(1)}%`);

export const gradeChip = (grade) => grade
  ? html`<span class="chip band-${bandOf(grade)}">${grade}</span>`
  : html`<span class="chip band-none">—</span>`;

export const delta = (d, dp = 3) => d === null || d === undefined
  ? html`<span class="muted">—</span>`
  : html`<span class=${d > 0 ? 'up' : d < 0 ? 'down' : 'muted'}>${d > 0 ? '▲ ' : d < 0 ? '▼ ' : ''}${signed(d, dp)}</span>`;

const STATUS_LABEL = { approved: 'Approved', submitted: 'Submitted', draft: 'Draft', returned: 'Returned' };
export const statusChip = (status) => html`<span class="pill pill-${status || 'none'}">${STATUS_LABEL[status] || 'Not started'}</span>`;

export function syncBadge() {
  const { sync, online } = state;
  if (!online) return html`<span class="sync sync-offline" role="status">${icon('wifiOff', 14)} Offline · saved on this device</span>`;
  const t = sync.at ? sync.at.toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' }) : '';
  switch (sync.state) {
    case 'pending': case 'saving': return html`<span class="sync sync-saving" role="status"><span class="dot"></span>Saving…</span>`;
    case 'error': return html`<span class="sync sync-error" role="alert">${icon('alert', 14)} Not saved: ${sync.error}</span>`;
    case 'saved': return html`<span class="sync sync-saved" role="status"><span class="dot"></span>Saved ${t}</span>`;
    default: return html`<span class="sync sync-saved" role="status"><span class="dot"></span>All changes synced</span>`;
  }
}

/** Horizontal bar, value out of `max`. */
export const bar = (value, max = 12, tone = 'navy', tick = null) => html`
  <span class="bar" aria-hidden="true">
    <span class="bar-fill tone-${tone}" style="width:${Math.max(0, Math.min(100, ((value || 0) / max) * 100)).toFixed(1)}%"></span>
    ${tick === null || tick === undefined ? nothing : html`<span class="bar-tick" style="left:${Math.min(100, (tick / max) * 100).toFixed(1)}%"></span>`}
  </span>`;

export const kpi = (label, value, foot = nothing, extra = nothing) => html`
  <article class="card kpi"><div class="kpi-label">${label}</div><div class="kpi-value">${value}</div>${extra}<div class="kpi-foot">${foot}</div></article>`;

export const empty = (title, body = nothing, action = nothing) => html`
  <div class="empty"><h3>${title}</h3><p>${body}</p>${action}</div>`;

/** Downloads rows as CSV (opens in Excel). Cells starting with = + - @ are escaped. */
export function downloadCSV(filename, rows) {
  const cell = (v) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
