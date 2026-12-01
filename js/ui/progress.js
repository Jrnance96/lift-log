// Progress: exercises you've logged, each with a chart and full history.
// Everything comes from logged workouts, so deleted programs don't hide anything.

import { h, fmtDate } from './dom.js';
import { historyFor, progressSeries } from '../lib/progression.js';
import { lineChartSvg } from '../lib/chart.js';

const setText = (s) => (s.seconds ? `${s.seconds}s` : s.weight ? `${s.weight}×${s.reps}` : `${s.reps}`);

export function render(root, state, params) {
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
  if (!rows.length) {
    root.append(h('div', { class: 'card' }, h('p', { class: 'muted' }, 'Finish a workout and your lifts will show up here.')));
    return;
  }
  root.append(h('ul', { class: 'list card' }, rows.map(({ ex, last }) => {
    const done = last.sets.filter((s) => s.done);
    const best = ex.measure === 'time'
      ? `${Math.max(...done.map((s) => s.seconds || 0))}s`
      : ex.load === 'bodyweight'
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
  const bw = ex.load === 'bodyweight';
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
