// Home: resume / next workout, program completion, free workout, recent workouts.

import { h, fmtDate } from './dom.js';
import { update } from '../store.js';
import { startWorkout, weekNumber, programComplete, repeatProgram } from '../lib/session.js';
import { backupDue } from '../lib/backup.js';
import { workoutMs, fmtClock } from '../lib/timing.js';

async function start(from) {
  await update((s) => startWorkout(s, from, new Date()), ['draft']);
  location.hash = '#/workout';
}

export function render(root, state) {
  const { settings } = state;
  const program = state.programs.find((p) => p.id === settings.activeProgramId);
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

  if (!state.draft) root.append(h('button', { class: 'block', onclick: () => start(null) }, 'Free workout'));

  const recent = state.workouts.filter((w) => w.finishedAt).sort((a, b) => b.finishedAt.localeCompare(a.finishedAt)).slice(0, 5);
  if (recent.length) {
    root.append(h('h2', {}, 'Recent'), h('ul', { class: 'list card' }, recent.map((w) => {
      const n = w.entries.filter((e) => e.sets.some((s) => s.done)).length;
      const ms = workoutMs(w);
      return h('li', {}, h('a', { href: `#/summary/${w.id}` },
        h('span', {}, h('strong', {}, w.dayName || 'Free workout'), h('br'), h('span', { class: 'muted small' }, fmtDate(w.finishedAt))),
        h('span', { class: 'muted small' }, `${n} exercise${n === 1 ? '' : 's'}${ms ? ` · ${fmtClock(ms)}` : ''} ›`)));
    })));
  }
}
