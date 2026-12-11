// Home: resume / today's session or next workout, the week's plan, free workout, recent training.

import { h, fmtDate } from './dom.js';
import { update } from '../store.js';
import { startWorkout, weekNumber, programComplete, repeatProgram } from '../lib/session.js';
import { backupDue } from '../lib/backup.js';
import { workoutMs, fmtClock } from '../lib/timing.js';
import { hasSchedule, localDay, fmtDay } from '../lib/schedule.js';
import { fmtPace } from '../lib/runs.js';
import { todayCards, weekCard } from './plan.js';

async function start(from) {
  await update((s) => startWorkout(s, from, new Date()), ['draft']);
  location.hash = '#/workout';
}

export function render(root, state) {
  const { settings } = state;
  const program = state.programs.find((p) => p.id === settings.activeProgramId);
  const today = localDay(new Date());
  root.append(h('h1', {}, 'Lift Log'));

  if (backupDue(state, new Date())) {
    root.append(h('div', { class: 'banner small' }, 'It\'s been a while since your last backup. ', h('a', { href: '#/settings' }, 'Back up now')));
  }

  if (state.draft) {
    const d = state.draft;
    const doneSets = d.entries.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
    root.append(h('div', { class: 'card hero' },
      h('div', { class: 'eyebrow' }, 'Workout in progress'),
      h('div', { class: 'big' }, d.dayName || 'Free workout'),
      h('p', { class: 'muted' }, `${doneSets} set${doneSets === 1 ? '' : 's'} logged`),
      h('a', { class: 'btn primary block', href: '#/workout' }, 'Resume workout')));
  } else if (hasSchedule(program)) {
    root.append(...todayCards(state, program, today, start));
  } else if (program && programComplete(settings, program)) {
    root.append(h('div', { class: 'card hero' },
      h('div', { class: 'eyebrow' }, program.name),
      h('div', { class: 'big' }, 'Program complete 🎉'),
      h('p', { class: 'muted' }, `You finished all ${program.weeks} weeks.`),
      h('div', { class: 'row wrap' },
        h('button', { class: 'primary', onclick: () => update(repeatProgram, ['settings']) }, 'Repeat program'),
        h('a', { class: 'btn', href: '#/settings' }, 'Ask AI for the next block'))));
  } else if (program) {
    const dayIndex = settings.nextDayIndex % program.days.length;
    const day = program.days[dayIndex];
    const week = weekNumber(settings, program);
    const other = h('select', { 'aria-label': 'Start a different day' },
      h('option', { value: '' }, 'Other day…'),
      program.days.map((d, i) => h('option', { value: String(i) }, d.name)));
    other.addEventListener('change', () => { if (other.value !== '') start({ programId: program.id, dayIndex: Number(other.value) }); });
    root.append(h('div', { class: 'card hero' },
      h('div', { class: 'eyebrow' }, 'Next up'),
      h('div', { class: 'big' }, day.name),
      h('p', { class: 'muted' }, `${program.name} · Week ${week}${program.weeks ? ` of ${program.weeks}` : ''}`),
      h('button', { class: 'primary block', onclick: () => start({ programId: program.id, dayIndex }) }, 'Start'),
      h('div', { style: 'margin-top:8px' }, other)));
  } else {
    root.append(h('div', { class: 'card' },
      h('p', {}, 'No active program.'),
      h('a', { class: 'btn primary', href: '#/import' }, 'Import a program')));
  }

  if (hasSchedule(program)) root.append(weekCard(state, program, today, start));

  root.append(h('div', { class: 'row' },
    !state.draft && h('button', { class: 'grow', onclick: () => start(null) }, 'Free workout'),
    h('a', { class: 'btn grow', href: '#/run' }, 'Log a run')));

  const recent = [
    ...state.workouts.filter((w) => w.finishedAt).map((w) => ({ day: localDay(new Date(w.finishedAt)), at: w.finishedAt, row: () => workoutRow(w) })),
    ...state.runs.map((r) => ({ day: r.date, at: r.loggedAt, row: () => runRow(r) })),
  ].sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at)).slice(0, 6);
  if (recent.length) root.append(h('h2', {}, 'Recent'), h('ul', { class: 'list card' }, recent.map((x) => h('li', {}, x.row()))));
}

function recentRow(href, title, when, info) {
  return h('a', { href },
    h('span', {}, h('strong', {}, title), h('br'), h('span', { class: 'muted small' }, when)),
    h('span', { class: 'muted small num' }, `${info} ›`));
}

function workoutRow(w) {
  const n = w.entries.filter((e) => e.sets.some((s) => s.done)).length;
  const ms = workoutMs(w);
  return recentRow(`#/summary/${w.id}`, w.dayName || 'Free workout', fmtDate(w.finishedAt), `${n} exercise${n === 1 ? '' : 's'}${ms ? ` · ${fmtClock(ms)}` : ''}`);
}

function runRow(r) {
  return recentRow(`#/run/${r.id}`, 'Run', fmtDay(r.date), [`${r.miles} mi`, fmtPace(r.seconds, r.miles)].filter(Boolean).join(' · '));
}
