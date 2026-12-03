// School report card — one A4 page when printed.
import { html, nothing, svg } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { ALL_GRADES, aggregate, atLeastCPlus, normalise } from '../core/grading.js';
import { canSeeAllSchools, canViewSchool } from '../core/access.js';
import { cohortDist, cohortsFor, countedResults, offeredSubjects, subjectDist, summarise } from '../core/model.js';
import { href } from '../router.js';
import { audit, loadYears, set, state } from '../state/store.js';
import { bar, delta, downloadCSV, fmtMean, gradeChip, icon, statusChip } from '../ui/components.js';

const ui = { q: '' };
export const reportEnter = () => loadYears([state.year - 3, state.year - 2, state.year - 1, state.year]).then(() => set({}));

export function reportPickView() {
  const q = ui.q.toLowerCase();
  const list = Object.values(state.schools).filter((s) => canViewSchool(state.member, s.knec) && (!q || s.name.toLowerCase().includes(q))).sort((a, b) => a.name.localeCompare(b.name));
  return html`
  <div class="page-head"><div><h1>School report cards</h1><p class="muted">A printable one-page summary per school for KCSE ${state.year}.</p></div></div>
  <div class="card flush"><div class="card-head"><label class="search">${icon('search')}<span class="sr">Search</span><input type="search" placeholder="Search schools" .value=${live(ui.q)} @input=${(e) => { ui.q = e.target.value; set({}); }}></label></div>
    <ul class="school-list">${list.map((s) => { const r = state.results[state.year]?.[s.knec];
      return html`<li><a href=${href(`/report/${s.knec}`)}><span class="strong">${s.name}</span><span class="row-end">${statusChip(r?.status)}${icon('next')}</span></a></li>`; })}</ul></div>`;
}

export function reportView(route) {
  const { year } = state;
  const s = state.schools[route.knec];
  if (!s || !canViewSchool(state.member, route.knec)) return html`<p>School not found. <a href=${href('/report')}>All reports</a></p>`;
  const r = state.results[year]?.[s.knec];
  const sum = summarise(r?.overall);
  if (!sum.entry) return html`<div class="page-head"><div><h1>${s.name}</h1><p class="muted">No KCSE ${year} results entered yet.</p></div><a class="btn btn-primary" href=${href(`/entry/${s.knec}/grades`)}>Enter results</a></div>`;

  const years = [year - 3, year - 2, year - 1, year];
  const meanFor = (y) => summarise(state.results[y]?.[s.knec]?.overall).mean ?? state.history?.[s.knec]?.[y]?.overall ?? null;
  const trend = years.map((y) => ({ y, m: meanFor(y) }));
  const prev = trend[2].m;
  // Staff compute county figures from every school; school heads get them from the summary.
  const full = canSeeAllSchools(state.member);
  const counted = full ? countedResults(state.results[year]) : [];
  const summary = state.summaries?.[year];
  const ranked = counted.map(([k, x]) => [k, summarise(x.overall).mean]).filter(([, m]) => m !== null).sort((a, b) => b[1] - a[1]);
  const rank = ranked.findIndex(([k]) => k === s.knec) + 1;
  const countyMean = full ? aggregate(counted.map(([, x]) => x.overall)).mean : summarise(summary?.overall).mean;
  const subs = offeredSubjects(s, state.subjects, r).map((sub) => ({ sub, sm: summarise(subjectDist(r, sub.code)),
    county: full ? aggregate(counted.map(([, x]) => subjectDist(x, sub.code))).mean : summarise(summary?.subjects?.[sub.code]).mean,
    pm: summarise(subjectDist(state.results[year - 1]?.[s.knec], sub.code)).mean ?? state.history?.[s.knec]?.[year - 1]?.subjects?.[sub.code] ?? null }))
    .filter((x) => x.sm.entry).sort((a, b) => b.sm.mean - a.sm.mean);
  const cohorts = cohortsFor(s).length > 1 ? ['boys', 'girls'] : [];

  return html`
  <div class="no-print report-actions">
    <a class="btn" href=${href('/report')}>${icon('back', 16)} All reports</a>
    <div class="actions"><button class="btn" @click=${() => downloadSchoolResults(s.knec, year)}>${icon('download', 16)} Results (Excel / CSV)</button>
      <button class="btn btn-primary" @click=${() => { audit('export.pdf', { year, school: s.knec, details: 'Report card' }); window.print(); }}>${icon('print', 16)} Print / save PDF</button></div>
  </div>
  <article class="report">
    <header class="report-head">
      <div><div class="eyebrow orange">KCSE ${year} · School report card</div><h1>${s.name}</h1>
        <div class="muted">KNEC ${s.knecPending ? 'pending' : s.knec}${[s.zone && `${s.zone} zone`, s.category, s.type, s.gender].filter(Boolean).map((x) => ` · ${x}`).join('')}</div></div>
      <div class="report-meta muted small">Kirinyaga · Sub-County Education Office<br>Generated ${new Date().toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })} · ${statusChip(r.status)}</div>
    </header>
    <section class="grid-4 report-kpis">
      <div class="kpi-box dark"><span>Mean score</span><b>${fmtMean(sum.mean)} <em>${sum.grade}</em></b></div>
      <div class="kpi-box"><span>Change vs ${year - 1}</span><b>${delta(prev !== null ? sum.mean - prev : null)}</b></div>
      ${full ? html`<div class="kpi-box"><span>County rank</span><b>${rank ? html`${rank} <small>of ${ranked.length}</small>` : html`<small>Not ranked (${r.status || 'draft'})</small>`}</b></div>`
        : html`<div class="kpi-box"><span>County mean</span><b>${fmtMean(countyMean)}</b></div>`}
      <div class="kpi-box"><span>C+ and above</span><b>${atLeastCPlus(r.overall)} <small>of ${sum.entry}</small></b></div>
    </section>
    <div class="report-two">
      <section><h2>Mean score, last 4 years</h2>${trendChart(trend, countyMean)}</section>
      ${cohorts.length ? html`<section><h2>Boys and girls</h2>
        <table class="table compact"><thead><tr><th scope="col"></th><th scope="col" class="num">Entry</th><th scope="col" class="num">Mean</th><th scope="col">Grade</th><th scope="col" class="num">Δ</th></tr></thead>
        <tbody>${cohorts.map((k) => { const c = summarise(cohortDist(r, s, k)); const p = summarise(cohortDist(state.results[year - 1]?.[s.knec], s, k)).mean ?? state.history?.[s.knec]?.[year - 1]?.[k] ?? null;
          return html`<tr><th scope="row">${k === 'boys' ? 'Boys' : 'Girls'}</th><td class="num">${c.entry}</td><td class="num strong">${fmtMean(c.mean)}</td><td>${gradeChip(c.grade)}</td><td class="num">${delta(c.mean !== null && p !== null ? c.mean - p : null)}</td></tr>`; })}</tbody></table>
        <p class="muted tiny">Δ compares with this school's KCSE ${year - 1} cohort.</p></section>` : nothing}
    </div>
    <section><div class="row-between"><h2>Subjects, strongest to weakest</h2><span class="muted tiny">Bar = mean out of 12 · tick = county mean</span></div>
      <div class="subject-bars">${subs.map((x) => html`<div class="subject-bar"><span class="strong">${x.sub.name}</span>${bar(x.sm.mean, 12, x.county !== null && x.sm.mean >= x.county ? 'blue' : 'orange', x.county)}<b class="num">${fmtMean(x.sm.mean)}</b><span class="num">${delta(x.pm !== null ? x.sm.mean - x.pm : null)}</span></div>`)}</div>
    </section>
    <footer class="report-foot muted tiny">Means use A–E candidates only; X, Y and Z are reported separately. County figures count submitted and approved results.</footer>
  </article>`;
}

function trendChart(points, countyMean) {
  const vals = points.map((p) => p.m).filter((m) => m !== null);
  if (!vals.length) return html`<p class="muted">No history yet.</p>`;
  const lo = Math.floor(Math.min(...vals, countyMean ?? 99) - 0.5); const hi = Math.ceil(Math.max(...vals, countyMean ?? 0) + 0.5);
  const y = (m) => 190 - ((m - lo) / (hi - lo)) * 160;
  const x = (i) => 60 + i * 160;
  const drawn = points.map((p, i) => ({ ...p, i })).filter((p) => p.m !== null);
  return html`<svg viewBox="0 0 600 220" class="trend-svg" role="img" aria-label=${points.map((p) => `${p.y}: ${fmtMean(p.m)}`).join(', ')}>
    <line x1="20" y1="200" x2="590" y2="200" stroke="#CBD1DA"/>
    ${countyMean !== null ? svg`<line x1="20" x2="590" y1=${y(countyMean)} y2=${y(countyMean)} stroke="#CBD1DA" stroke-dasharray="4 4"/><text x="24" y=${y(countyMean) - 6} text-anchor="start" font-size="11" fill="#5B6472">County ${fmtMean(countyMean)}</text>` : nothing}
    <polyline points=${drawn.map((p) => `${x(p.i)},${y(p.m)}`).join(' ')} fill="none" stroke="#C25E06" stroke-width="3" stroke-linejoin="round"/>
    ${drawn.map((p) => svg`<circle cx=${x(p.i)} cy=${y(p.m)} r="5" fill=${p.i === 3 ? '#0F1B2D' : '#C25E06'}/><text x=${x(p.i)} y=${y(p.m) - 12} text-anchor="middle" font-size="12" font-weight="600" fill="#14181F">${fmtMean(p.m)}</text>`)}
    ${points.map((p, i) => svg`<text x=${x(i)} y="216" text-anchor="middle" font-size="12" fill="#5B6472">${p.y}</text>`)}
  </svg>`;
}

/** Every grade distribution for one school and year, as CSV (opens in Excel). Exported for tests. */
export function schoolResultsRows(knec, year) {
  const s = state.schools[knec] || { knec, name: knec };
  const r = state.results[year]?.[knec] || {};
  const head = ['Section', 'Code', ...ALL_GRADES, 'Entry (A-E)', 'Points', 'Mean', 'Grade'];
  const line = (label, code, dist) => { const d = normalise(dist); const m = summarise(d);
    return [label, code, ...ALL_GRADES.map((g) => d[g]), m.entry, m.points, m.mean === null ? '' : m.mean.toFixed(4), m.grade || '']; };
  const rows = [[`${s.name} (KNEC ${knec}) — KCSE ${year}`], [`Status: ${r.status || 'not started'}`], [], head,
    ...cohortsFor(s).map((c) => line(c === 'overall' ? 'Overall' : c === 'boys' ? 'Boys' : 'Girls', '', cohortDist(r, s, c)))];
  for (const sub of offeredSubjects(s, state.subjects, r)) if (r.subjects?.[sub.code]) rows.push(line(sub.name, sub.code, r.subjects[sub.code]));
  return rows;
}

export function downloadSchoolResults(knec, year) {
  const name = (state.schools[knec]?.name || knec).replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  downloadCSV(`${name}-kcse-${year}.csv`, schoolResultsRows(knec, year));
  audit('export.csv', { year, school: knec, details: 'School results' });
}
