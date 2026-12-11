// Progress: exercises you've logged, each with a chart and full history.
// Everything comes from logged workouts, so deleted programs don't hide anything.

import { h, fmtDate } from './dom.js';
import { historyFor, progressSeries } from '../lib/progression.js';
import { lineChartSvg } from '../lib/chart.js';
import { hasSchedule, localDay, fmtDay, weekOf, totalWeeks, weekMiles } from '../lib/schedule.js';
import { describeRun } from '../lib/runs.js';

const setText = (s) => (s.seconds ? `${s.seconds}s` : s.weight ? `${s.weight}×${s.reps}` : `${s.reps}`);

export function render(root, state, params) {
  if (params[0] === 'running') { renderRunning(root, state); return; }
  const ex = params[0] && state.exercises.find((e) => e.id === params[0]);
  if (ex) renderDetail(root, state, ex);
  else renderList(root, state);
}

function renderList(root, state) {
  root.append(h('h1', {}, 'Progress'));
  const rows = state.exercises
    .map((ex) => ({ ex, last: historyFor(ex.id, state.workouts)[0], when: lastDate(ex.id, state.workouts) }))
    .filter((r) => r.last)
    .sort((a, b) => b.when.localeCompare(a.when));
  if (state.runs.length) {
    const total = Math.round(state.runs.reduce((n, r) => n + r.miles, 0) * 10) / 10;
    root.append(h('ul', { class: 'list card' }, h('li', {}, h('a', { href: '#/progress/running' }, h('span', {}, 'Running'), h('span', { class: 'muted num' }, `${total} mi ›`)))));
  }
  if (!rows.length) {
    root.append(h('div', { class: 'card' }, h('p', { class: 'muted' }, 'Finish a workout and your lifts will show up here.')));
    return;
  }
  root.append(h('ul', { class: 'list card' }, rows.map(({ ex, last }) => {
    const done = last.sets.filter((s) => s.done);
    const best = ex.measure === 'time'
      ? `${Math.max(...done.map((s) => s.seconds || 0))}s`
      : ex.load !== 'dumbbell'
        ? `${Math.max(...done.map((s) => s.reps || 0))} reps`
        : `${Math.max(...done.map((s) => s.weight || 0))} ${state.settings.units}`;
    return h('li', {}, h('a', { href: `#/progress/${ex.id}` }, h('span', {}, ex.name), h('span', { class: 'muted num' }, `${best} ›`)));
  })));
}

function lastDate(exerciseId, workouts) {
  return workouts
    .filter((w) => w.finishedAt && w.entries.some((e) => e.exerciseId === exerciseId && e.sets.some((s) => s.done)))
    .map((w) => w.finishedAt).sort().pop() || '';
}

function renderDetail(root, state, ex) {
  const units = state.settings.units;
  const { top, e1rm } = progressSeries(ex, state.workouts);
  const timed = ex.measure === 'time';
  const bw = ex.load !== 'dumbbell';
  const series = [{ label: timed ? 'Longest hold' : bw ? 'Most reps' : 'Top set', points: top }];
  if (!timed && !bw) series.push({ label: 'Est. 1RM', points: e1rm });
  const chart = h('div', { html: lineChartSvg(series, { width: 340, height: 180, unit: timed ? 's' : bw ? 'reps' : units }) });

  root.append(
    h('a', { href: '#/progress', class: 'small' }, '← Progress'),
    h('h1', {}, ex.name),
    h('div', { class: 'card' }, chart,
      h('div', { class: 'legend' }, series.map((s, i) => h('span', {}, h('i', { style: `background:var(--chart-${i + 1})` }), s.label)))),
    h('h2', {}, 'History'));

  const sessions = state.workouts
    .filter((w) => w.finishedAt && w.entries.some((e) => e.exerciseId === ex.id && e.sets.some((s) => s.done)))
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  root.append(h('ul', { class: 'list card' }, sessions.map((w) => {
    const sets = w.entries.filter((e) => e.exerciseId === ex.id).flatMap((e) => e.sets.filter((s) => s.done));
    return h('li', {}, h('div', { class: 'item' },
      h('span', {}, h('strong', {}, fmtDate(w.finishedAt)), h('br'), h('span', { class: 'muted small' }, w.dayName || 'Free workout')),
      h('span', { class: 'num small' }, sets.map(setText).join(', '))));
  })));
}

/** Miles per week against the plan, and every run. */
function renderRunning(root, state) {
  const program = state.programs.find((p) => p.id === state.settings.activeProgramId);
  root.append(h('a', { href: '#/progress', class: 'small' }, '← Progress'), h('h1', {}, 'Running'));
  if (hasSchedule(program)) {
    const now = Math.min(totalWeeks(program), Math.max(1, weekOf(program, localDay(new Date()))));
    const weeks = Array.from({ length: now }, (_, i) => ({ x: i + 1, ...weekMiles(program, state, i + 1) }));
    const series = [
      { label: 'Miles run each week', points: weeks.map((w) => ({ x: w.x, y: w.done })) },
      { label: 'Planned', points: weeks.map((w) => ({ x: w.x, y: w.planned })) },
    ];
    root.append(h('div', { class: 'card' },
      h('div', { html: lineChartSvg(series, { width: 340, height: 180, unit: 'mi' }) }),
      h('div', { class: 'legend' }, series.map((x, i) => h('span', {}, h('i', { style: `background:var(--chart-${i + 1})` }), x.label)))));
  }
  const runs = [...state.runs].sort((a, b) => b.date.localeCompare(a.date));
  root.append(h('h2', {}, 'History'), h('ul', { class: 'list card' }, runs.map((r) => h('li', {}, h('a', { href: `#/run/${r.id}` },
    h('span', {}, h('strong', {}, fmtDay(r.date)), h('br'), h('span', { class: 'muted small num' }, describeRun(r))),
    h('span', { class: 'muted' }, '›'))))));
}
