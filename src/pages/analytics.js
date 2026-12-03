// County analytics: filtered by exam year (each school once — defect D1),
// candidate-weighted means (D6), five views, CSV export per view.
import { html, nothing } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { GRADES, aggregate, atLeastCPlus, sumDists } from '../core/grading.js';
import { CATEGORIES, GENDERS, ZONES, cohortDist, countedResults, subjectDist, summarise } from '../core/model.js';
import { href } from '../router.js';
import { canSeeAnalytics } from '../core/access.js';
import { audit, loadYears, set, state } from '../state/store.js';
import { bar, delta, downloadCSV, empty, fmtInt, fmtMean, fmtPct, gradeChip, icon, kpi } from '../ui/components.js';

const ui = { zone: '', category: '', gender: '', compare: null, drafts: false, q: '', subject: '', sort: 'mean' };
const TABS = [['rankings', 'Rankings'], ['gender', 'Gender'], ['subjects', 'Subjects'], ['zones', 'Zones & categories'], ['trends', 'Trends']];
const rerender = () => set({});

export const analyticsEnter = () => loadYears([state.year - 3, state.year - 2, state.year - 1, state.year]).then(rerender);

const matches = (s) => (!ui.zone || s.zone === ui.zone) && (!ui.category || s.category === ui.category) && (!ui.gender || s.gender === ui.gender);

/** One row per school for a year, filtered. */
function rowsFor(year) {
  return countedResults(state.results[year], ui.drafts)
    .map(([knec, r]) => ({ knec, r, s: state.schools[knec] || { knec, name: knec }, ...summarise(r.overall) }))
    .filter((x) => matches(x.s) && x.entry > 0);
}

export function analyticsView(route) {
  if (!canSeeAnalytics(state.member)) return empty('Analytics is for sub-county staff', 'Your results and downloads are under “Results & downloads”.', html`<a class="btn btn-primary" href=${href('/report')}>Go to my results</a>`);
  const year = state.year;
  const compare = ui.compare && ui.compare < year ? ui.compare : year - 1;
  const rows = rowsFor(year);
  const prevRows = Object.fromEntries(rowsFor(compare).map((x) => [x.knec, x]));
  const county = aggregate(rows.map((x) => x.r.overall));
  const prevCounty = aggregate(Object.values(prevRows).map((x) => x.r.overall));
  const total = Object.values(state.schools).filter(matches).length;
  const tab = TABS.some(([k]) => k === route.tab) ? route.tab : 'rankings';
  const ctx = { year, compare, rows, prevRows, county, prevCounty };
  const sel = (id, label, key, options) => html`<label class="filter" for=${id}><span>${label}</span><select id=${id} @change=${(e) => { ui[key] = e.target.value; rerender(); }}>
    <option value="">All</option>${options.map((o) => html`<option ?selected=${ui[key] === o}>${o}</option>`)}</select></label>`;

  return html`
  <div class="filters" role="search" aria-label="Analytics filters">
    <label class="filter" for="cmp"><span>Compare with</span><select id="cmp" @change=${(e) => { ui.compare = Number(e.target.value); loadYears([ui.compare]).then(rerender); }}>
      ${state.years.filter((y) => y < year).map((y) => html`<option value=${y} ?selected=${y === compare}>KCSE ${y}</option>`)}</select></label>
    ${sel('fz', 'Zone', 'zone', ZONES)}${sel('fc', 'Category', 'category', CATEGORIES)}${sel('fg', 'School type', 'gender', GENDERS)}
    <label class="check small"><input type="checkbox" .checked=${ui.drafts} @change=${(e) => { ui.drafts = e.target.checked; rerender(); }}> Include drafts</label>
  </div>
  <div class="page-head tight">
    <div><h1>County analytics</h1><p class="muted">KCSE ${year} vs KCSE ${compare} · ${rows.length} of ${total} schools with ${ui.drafts ? 'entered' : 'submitted or approved'} results${rows.length < total ? ` · ${total - rows.length} not counted yet` : ''}</p></div>
  </div>
  <div class="tabs" role="tablist" aria-label="Analysis views">
    ${TABS.map(([k, l]) => html`<a role="tab" href=${href(`/analytics/${k}`)} aria-selected=${k === tab}>${l}</a>`)}
  </div>
  ${rows.length ? { rankings, gender, subjects: subjectsTab, zones, trends }[tab](ctx)
    : empty(`No ${ui.drafts ? '' : 'submitted '}results for KCSE ${year} yet`, 'Results appear here once schools are submitted. Tick "Include drafts" to preview work in progress.', html`<a class="btn btn-primary" href=${href('/entry')}>Enter results</a>`)}`;
}

function exportBtn(name, rowsFn) {
  return html`<button class="btn btn-sm" @click=${() => { downloadCSV(`effective40-${name}-${state.year}.csv`, rowsFn()); audit('export.csv', { year: state.year, details: `Analytics: ${name}` }); }}>${icon('download', 16)} CSV</button>`;
}

function rankings({ year, compare, rows, prevRows, county, prevCounty }) {
  const withDelta = rows.map((x) => ({ ...x, prev: prevRows[x.knec]?.mean ?? null, d: prevRows[x.knec] ? x.mean - prevRows[x.knec].mean : null }));
  const ranked = [...withDelta].sort((a, b) => b.mean - a.mean).map((x, i) => ({ ...x, rank: i + 1 }));
  const sorters = { mean: (a, b) => b.mean - a.mean, entry: (a, b) => b.entry - a.entry, change: (a, b) => (b.d ?? -99) - (a.d ?? -99), name: (a, b) => a.s.name.localeCompare(b.s.name) };
  const q = ui.q.toLowerCase();
  const shown = [...ranked].sort(sorters[ui.sort]).filter((x) => !q || x.s.name.toLowerCase().includes(q) || x.knec.includes(q));
  const improved = withDelta.filter((x) => x.d !== null);
  const best = [...improved].sort((a, b) => b.d - a.d)[0];
  const cplus = atLeastCPlus(sumDists(rows.map((x) => x.r.overall)));
  const prevCplus = atLeastCPlus(sumDists(Object.values(prevRows).map((x) => x.r.overall)));
  const zoneRows = ZONES.map((z) => ({ z, now: aggregate(rows.filter((x) => x.s.zone === z).map((x) => x.r.overall)), prev: aggregate(Object.values(prevRows).filter((x) => x.s.zone === z).map((x) => x.r.overall)) })).filter((x) => x.now.entry);
  const spread = sumDists(rows.map((x) => x.r.overall));
  const bands = [['A band', ['A', 'A-'], 'A'], ['B band', ['B+', 'B', 'B-'], 'B'], ['C band', ['C+', 'C', 'C-'], 'C'], ['D band', ['D+', 'D', 'D-'], 'D'], ['E', ['E'], 'E']];
  return html`
  <section class="grid-4">
    ${kpi('County mean', fmtMean(county.mean), 'Weighted by candidates')}
    ${kpi('Change', delta(county.mean !== null && prevCounty.mean !== null ? county.mean - prevCounty.mean : null), `${improved.filter((x) => x.d > 0).length} improved · ${improved.filter((x) => x.d < 0).length} dropped`)}
    ${kpi('C+ and above', fmtPct(county.entry ? (cplus / county.entry) * 100 : null), `${fmtInt(cplus)} candidates${prevCounty.entry ? ` · ${fmtPct((prevCplus / prevCounty.entry) * 100)} in ${compare}` : ''}`)}
    ${kpi('Most improved', html`<span class="kpi-name">${best?.s.name || '—'}</span>`, best ? delta(best.d) : 'Needs last year’s results')}
  </section>
  <div class="split">
    <section class="card flush" aria-labelledby="rk">
      <div class="card-head"><h2 id="rk">School ranking</h2>
        <div class="actions">
          <label class="search sm">${icon('search', 16)}<span class="sr">Search</span><input type="search" placeholder="School or KNEC" .value=${live(ui.q)} @input=${(e) => { ui.q = e.target.value; rerender(); }}></label>
          <label class="filter inline"><span class="sr">Sort by</span><select @change=${(e) => { ui.sort = e.target.value; rerender(); }}>
            ${[['mean', 'Sort: mean'], ['change', 'Sort: change'], ['entry', 'Sort: entry'], ['name', 'Sort: name']].map(([k, l]) => html`<option value=${k} ?selected=${ui.sort === k}>${l}</option>`)}</select></label>
          ${exportBtn('ranking', () => [['Rank', 'School', 'KNEC', 'Zone', 'Category', 'Entry', 'Mean', 'Grade', `Mean ${compare}`, 'Change'],
            ...ranked.map((x) => [x.rank, x.s.name, x.knec, x.s.zone || '', x.s.category || '', x.entry, x.mean.toFixed(4), x.grade, x.prev?.toFixed(4) ?? '', x.d?.toFixed(4) ?? ''])])}
        </div></div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th scope="col">#</th><th scope="col">School</th><th scope="col" class="num">Entry</th><th scope="col" class="w-mean">Mean</th><th scope="col">Grade</th><th scope="col" class="num">vs ${compare}</th></tr></thead>
        <tbody>${shown.map((x) => html`<tr>
          <td class="muted strong">${x.rank}</td>
          <td><a class="row-link" href=${href(`/report/${x.knec}`)}>${x.s.name}</a><div class="muted small">${[x.s.category, x.s.zone].filter(Boolean).join(' · ') || x.knec}${x.r.status === 'draft' ? ' · draft' : ''}</div></td>
          <td class="num">${fmtInt(x.entry)}</td>
          <td><span class="mean-cell"><b>${fmtMean(x.mean)}</b>${bar(x.mean, 12, x.mean >= 7 ? 'blue' : 'orange')}</span></td>
          <td>${gradeChip(x.grade)}</td><td class="num">${delta(x.d)}</td></tr>`)}</tbody>
      </table></div>
    </section>
    <aside class="stack">
      <section class="card"><h2>Mean by zone</h2>
        ${zoneRows.length ? zoneRows.map((z) => html`<div class="zone-row"><div class="zone-top"><span class="strong">${z.z}</span><span><b>${fmtMean(z.now.mean)}</b> ${delta(z.prev.mean !== null ? z.now.mean - z.prev.mean : null)}</span></div>${bar(z.now.mean, 12, 'navy')}</div>`)
          : html`<p class="muted small">Add zones to schools to see this.</p>`}
      </section>
      <section class="card"><h2>Grade spread</h2><p class="muted small">Share of ${fmtInt(county.entry)} candidates</p>
        ${bands.map(([label, gs, b]) => { const n = gs.reduce((t, g) => t + spread[g], 0); const pct = county.entry ? (n / county.entry) * 100 : 0;
          return html`<div class="spread-row"><span class="spread-label">${label}</span>${bar(pct, 50, `band-${b}`)}<span class="num small">${fmtPct(pct)}</span></div>`; })}
      </section>
    </aside>
  </div>`;
}

function gender({ year, compare, rows, prevRows }) {
  const sideOf = (list, k) => aggregate(list.map((x) => cohortDist(x.r, x.s, k)));
  const boys = sideOf(rows, 'boys'); const girls = sideOf(rows, 'girls');
  const pb = sideOf(Object.values(prevRows), 'boys'); const pg = sideOf(Object.values(prevRows), 'girls');
  const mixed = rows.filter((x) => x.s.gender === 'Mixed' || !x.s.gender).map((x) => ({ ...x, b: summarise(cohortDist(x.r, x.s, 'boys')), g: summarise(cohortDist(x.r, x.s, 'girls')) }))
    .filter((x) => x.b.entry || x.g.entry).sort((a, b) => ((b.g.mean ?? 0) - (b.b.mean ?? 0)) - ((a.g.mean ?? 0) - (a.b.mean ?? 0)));
  const mb = aggregate(mixed.map((x) => cohortDist(x.r, x.s, 'boys'))); const mg = aggregate(mixed.map((x) => cohortDist(x.r, x.s, 'girls')));
  const gap = mb.mean !== null && mg.mean !== null ? mg.mean - mb.mean : null;
  return html`
  <section class="grid-4">
    ${kpi('Boys — county mean', html`${fmtMean(boys.mean)} <small>${boys.grade || ''}</small>`, html`${fmtInt(boys.entry)} candidates · ${delta(pb.mean !== null && boys.mean !== null ? boys.mean - pb.mean : null)}`)}
    ${kpi('Girls — county mean', html`${fmtMean(girls.mean)} <small>${girls.grade || ''}</small>`, html`${fmtInt(girls.entry)} candidates · ${delta(pg.mean !== null && girls.mean !== null ? girls.mean - pg.mean : null)}`)}
    ${kpi('Gap in mixed schools', fmtMean(gap === null ? null : Math.abs(gap)), gap === null ? 'No mixed-school data' : `${gap > 0 ? 'Girls' : 'Boys'} ahead across ${mixed.length} mixed schools`)}
    ${kpi('Single-sex schools', String(rows.length - mixed.length), 'Counted as boys or girls in full')}
  </section>
  <section class="card flush"><div class="card-head"><h2>Mixed schools: boys vs girls</h2>${exportBtn('gender', () => [['School', 'Boys entry', 'Boys mean', 'Girls entry', 'Girls mean', 'Gap (girls - boys)'], ...mixed.map((x) => [x.s.name, x.b.entry, x.b.mean?.toFixed(4) ?? '', x.g.entry, x.g.mean?.toFixed(4) ?? '', x.b.mean !== null && x.g.mean !== null ? (x.g.mean - x.b.mean).toFixed(4) : ''])])}</div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th scope="col">School</th><th scope="col" class="num">Boys</th><th scope="col" class="num">Boys mean</th><th scope="col" class="num">Girls</th><th scope="col" class="num">Girls mean</th><th scope="col" class="num">Gap</th></tr></thead>
      <tbody>${mixed.map((x) => html`<tr><td><a class="row-link" href=${href(`/report/${x.knec}`)}>${x.s.name}</a></td><td class="num">${x.b.entry}</td><td class="num strong">${fmtMean(x.b.mean)}</td><td class="num">${x.g.entry}</td><td class="num strong">${fmtMean(x.g.mean)}</td>
        <td class="num">${x.b.mean !== null && x.g.mean !== null ? html`<span class=${x.g.mean >= x.b.mean ? 'tone-girls' : 'tone-boys'}>${x.g.mean >= x.b.mean ? 'Girls' : 'Boys'} +${Math.abs(x.g.mean - x.b.mean).toFixed(3)}</span>` : '—'}</td></tr>`)}</tbody>
    </table></div></section>`;
}

function subjectsTab({ year, compare, rows, prevRows }) {
  const codes = state.subjects.filter((s) => rows.some((x) => x.r.subjects?.[s.code]));
  const stats = codes.map((s) => ({ s, now: aggregate(rows.map((x) => subjectDist(x.r, s.code))), prev: aggregate(Object.values(prevRows).map((x) => subjectDist(x.r, s.code))) }))
    .filter((x) => x.now.entry).sort((a, b) => b.now.mean - a.now.mean);
  const chosen = ui.subject || stats[0]?.s.code;
  const detail = rows.map((x) => ({ ...x, sm: summarise(subjectDist(x.r, chosen)), pm: prevRows[x.knec] ? summarise(subjectDist(prevRows[x.knec].r, chosen)).mean : null }))
    .filter((x) => x.sm.entry).sort((a, b) => b.sm.mean - a.sm.mean);
  const name = state.subjects.find((s) => s.code === chosen)?.name || '';
  return html`
  <div class="split">
    <section class="card flush"><div class="card-head"><h2>Subjects, county-wide</h2>${exportBtn('subjects', () => [['Code', 'Subject', 'Entry', 'Mean', 'Grade', `Mean ${compare}`, 'Change'], ...stats.map((x) => [x.s.code, x.s.name, x.now.entry, x.now.mean.toFixed(4), x.now.grade, x.prev.mean?.toFixed(4) ?? '', x.prev.mean !== null ? (x.now.mean - x.prev.mean).toFixed(4) : ''])])}</div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th scope="col">Subject</th><th scope="col" class="num">Entry</th><th scope="col" class="w-mean">Mean</th><th scope="col">Grade</th><th scope="col" class="num">vs ${compare}</th></tr></thead>
        <tbody>${stats.map((x) => html`<tr class=${x.s.code === chosen ? 'row-selected' : ''}>
          <td><button class="row-btn" aria-pressed=${x.s.code === chosen} @click=${() => { ui.subject = x.s.code; rerender(); }}>${x.s.name}</button><div class="muted tiny">${x.s.code}</div></td>
          <td class="num">${fmtInt(x.now.entry)}</td><td><span class="mean-cell"><b>${fmtMean(x.now.mean)}</b>${bar(x.now.mean, 12, x.now.mean >= 7 ? 'blue' : 'orange')}</span></td>
          <td>${gradeChip(x.now.grade)}</td><td class="num">${delta(x.prev.mean !== null ? x.now.mean - x.prev.mean : null)}</td></tr>`)}</tbody>
      </table></div></section>
    <section class="card flush"><div class="card-head"><h2>${name}: schools</h2>${exportBtn(`subject-${chosen}`, () => [['Rank', 'School', 'Entry', 'Mean', 'Grade', `Mean ${compare}`], ...detail.map((x, i) => [i + 1, x.s.name, x.sm.entry, x.sm.mean.toFixed(4), x.sm.grade, x.pm?.toFixed(4) ?? ''])])}</div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th scope="col">#</th><th scope="col">School</th><th scope="col" class="num">Entry</th><th scope="col" class="num">Mean</th><th scope="col">Grade</th><th scope="col" class="num">vs ${compare}</th></tr></thead>
        <tbody>${detail.map((x, i) => html`<tr><td class="muted">${i + 1}</td><td><a class="row-link" href=${href(`/report/${x.knec}`)}>${x.s.name}</a></td><td class="num">${x.sm.entry}</td><td class="num strong">${fmtMean(x.sm.mean)}</td><td>${gradeChip(x.sm.grade)}</td><td class="num">${delta(x.pm !== null ? x.sm.mean - x.pm : null)}</td></tr>`)}</tbody>
      </table></div></section>
  </div>`;
}

function zones({ rows, prevRows, compare }) {
  const group = (key, values) => values.map((v) => {
    const now = aggregate(rows.filter((x) => x.s[key] === v).map((x) => x.r.overall));
    const prev = aggregate(Object.values(prevRows).filter((x) => x.s[key] === v).map((x) => x.r.overall));
    return { v, now, prev, n: rows.filter((x) => x.s[key] === v).length };
  }).filter((x) => x.n);
  const table = (title, key, values) => { const g = group(key, values); return html`
    <section class="card flush"><div class="card-head"><h2>${title}</h2>${exportBtn(key, () => [[title, 'Schools', 'Entry', 'Mean', 'Grade', `Mean ${compare}`], ...g.map((x) => [x.v, x.n, x.now.entry, x.now.mean?.toFixed(4) ?? '', x.now.grade || '', x.prev.mean?.toFixed(4) ?? ''])])}</div>
      <div class="table-wrap"><table class="table"><thead><tr><th scope="col">${title}</th><th scope="col" class="num">Schools</th><th scope="col" class="num">Entry</th><th scope="col" class="w-mean">Mean</th><th scope="col">Grade</th><th scope="col" class="num">vs ${compare}</th></tr></thead>
      <tbody>${g.length ? g.map((x) => html`<tr><th scope="row">${x.v}</th><td class="num">${x.n}</td><td class="num">${fmtInt(x.now.entry)}</td><td><span class="mean-cell"><b>${fmtMean(x.now.mean)}</b>${bar(x.now.mean, 12, 'navy')}</span></td><td>${gradeChip(x.now.grade)}</td><td class="num">${delta(x.prev.mean !== null && x.now.mean !== null ? x.now.mean - x.prev.mean : null)}</td></tr>`)
        : html`<tr><td colspan="6"><div class="empty-row">Set ${title.toLowerCase()} on each school (Data entry → School details).</div></td></tr>`}</tbody></table></div></section>`; };
  return html`<div class="stack">${table('Zone', 'zone', ZONES)}${table('Category', 'category', CATEGORIES)}${table('School type', 'gender', GENDERS)}</div>`;
}

function trends({ year }) {
  const years = [year - 3, year - 2, year - 1, year];
  const meanFor = (y, knec) => {
    const r = state.results[y]?.[knec];
    const m = r && (r.status === 'approved' || r.status === 'submitted' || ui.drafts) ? summarise(r.overall).mean : null;
    return m ?? state.history?.[knec]?.[y]?.overall ?? null;
  };
  const countyByYear = years.map((y) => aggregate(countedResults(state.results[y], ui.drafts).filter(([k]) => matches(state.schools[k] || {})).map(([, r]) => r.overall)).mean);
  const schools = Object.values(state.schools).filter(matches).map((s) => ({ s, ms: years.map((y) => meanFor(y, s.knec)) }))
    .filter((x) => x.ms.some((m) => m !== null)).sort((a, b) => (b.ms[3] ?? -1) - (a.ms[3] ?? -1));
  return html`
  <section class="card"><h2>County mean by year</h2>
    <div class="trend-bars" role="img" aria-label=${years.map((y, i) => `${y}: ${fmtMean(countyByYear[i])}`).join(', ')}>
      ${years.map((y, i) => html`<div class="trend-col"><span class="trend-val">${fmtMean(countyByYear[i])}</span><span class="trend-bar" style="height:${((countyByYear[i] || 0) / 12) * 160}px"></span><span class="trend-year">${y}</span></div>`)}
    </div>
    <p class="muted small">Years without submitted results in the new system show “—”. Older years come from imported history when available.</p>
  </section>
  <section class="card flush"><div class="card-head"><h2>Schools over four years</h2>${exportBtn('trends', () => [['School', ...years.map(String)], ...schools.map((x) => [x.s.name, ...x.ms.map((m) => m?.toFixed(4) ?? '')])])}</div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th scope="col">School</th>${years.map((y) => html`<th scope="col" class="num">${y}</th>`)}<th scope="col">Trend</th></tr></thead>
      <tbody>${schools.map((x) => html`<tr><td><a class="row-link" href=${href(`/report/${x.s.knec}`)}>${x.s.name}</a></td>${x.ms.map((m) => html`<td class="num">${fmtMean(m)}</td>`)}<td>${spark(x.ms)}</td></tr>`)}</tbody>
    </table></div></section>`;
}

export function spark(values, w = 90, h = 26) {
  const pts = values.map((v, i) => [i, v]).filter(([, v]) => v !== null);
  if (pts.length < 2) return html`<span class="muted small">—</span>`;
  const min = Math.min(...pts.map(([, v]) => v)) - 0.2; const max = Math.max(...pts.map(([, v]) => v)) + 0.2;
  const xy = pts.map(([i, v]) => `${(i / (values.length - 1)) * (w - 4) + 2},${h - 2 - ((v - min) / (max - min)) * (h - 4)}`).join(' ');
  return html`<svg width=${w} height=${h} viewBox=${`0 0 ${w} ${h}`} aria-hidden="true"><polyline points=${xy} fill="none" stroke="#C25E06" stroke-width="2" stroke-linejoin="round"/></svg>`;
}

export { GRADES, nothing };
