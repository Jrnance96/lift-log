// Programs: list, set active, delete, and edit day templates in place.

import { h, toast } from './dom.js';
import { update } from '../store.js';
import { setActiveProgram, deleteProgram } from '../lib/session.js';
import { hasSchedule, fmtDay } from '../lib/schedule.js';

const ORIGIN = { pdf: 'from PDF', ai: 'from Claude', manual: 'manual' };

export function render(root, state, params) {
  const program = params[0] && state.programs.find((p) => p.id === params[0]);
  if (program) renderDetail(root, state, program);
  else renderList(root, state);
}

function renderList(root, state) {
  root.append(
    h('div', { class: 'row spread' }, h('h1', {}, 'Programs'), h('a', { class: 'btn primary', href: '#/import' }, 'Import')),
  );
  if (!state.programs.length) {
    root.append(h('div', { class: 'card' },
      h('p', {}, 'No programs yet.'),
      h('p', { class: 'muted small' }, 'Import one from a PDF with Claude: tap Import, share the prompt to the Claude app with your PDF attached, then paste Claude\'s reply back here.')));
    return;
  }
  for (const p of state.programs) {
    const active = p.id === state.settings.activeProgramId;
    root.append(h('div', { class: `card${active ? ' hero' : ''}` },
      h('div', { class: 'row spread' }, h('h3', {}, p.name), active && h('span', { class: 'badge on' }, 'Active')),
      h('p', { class: 'muted small' }, `${p.days.length} day${p.days.length === 1 ? '' : 's'}${p.weeks ? ` · ${p.weeks} weeks` : ''} · ${ORIGIN[p.origin] || p.origin}`),
      hasSchedule(p) && h('p', { class: 'muted small' }, `Calendar: ${fmtDay(p.schedule[0].date)} to ${fmtDay(p.schedule[p.schedule.length - 1].date)}`),
      h('div', { class: 'row wrap' },
        !active && h('button', { class: 'primary', onclick: () => update((s) => setActiveProgram(s, p.id), ['settings']) }, 'Set active'),
        h('a', { class: 'btn', href: `#/programs/${p.id}` }, 'View days'),
        h('button', {
          class: 'danger',
          onclick: () => {
            if (confirm(`Delete "${p.name}"? Past workouts are kept.`)) {
              update((s) => deleteProgram(s, p.id), ['programs', 'settings']).then(() => toast('Program deleted'));
            }
          },
        }, 'Delete'))));
  }
}

const int = (v, lo, hi) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;
};

function renderDetail(root, state, program) {
  const nameOf = (id) => state.exercises.find((e) => e.id === id)?.name ?? 'Unknown exercise';
  // Template edits change future workouts only; past workouts keep their own copies.
  const editDay = (di, fn) => update((s) => ({
    ...s,
    programs: s.programs.map((p) => (p.id !== program.id ? p : { ...p, days: p.days.map((d, i) => (i === di ? fn(d) : d)) })),
  }), ['programs']);
  const editItem = (di, ii, patch) => editDay(di, (d) => ({ ...d, items: d.items.map((it, j) => (j === ii ? { ...it, ...patch } : it)) }));

  root.append(
    h('a', { href: '#/programs', class: 'small' }, '← Programs'),
    h('h1', {}, program.name),
    h('p', { class: 'muted small' }, 'Edits apply to future workouts. Past workouts are never changed.'),
  );

  program.days.forEach((day, di) => {
    const card = h('div', { class: 'card' },
      h('label', { for: `day-${di}` }, `Day ${di + 1} name`),
      h('input', { id: `day-${di}`, value: day.name, onchange: (e) => editDay(di, (d) => ({ ...d, name: e.target.value.trim() || d.name })) }));

    day.items.forEach((it, ii) => {
      const timed = it.seconds !== undefined;
      card.append(h('div', { class: 'stack', style: 'margin-top:12px' },
        h('div', { class: 'row spread' }, h('strong', {}, nameOf(it.exerciseId)),
          h('button', { class: 'ghost', 'aria-label': `Remove ${nameOf(it.exerciseId)}`, onclick: () => editDay(di, (d) => ({ ...d, items: d.items.filter((_, j) => j !== ii) })) }, '✕')),
        h('div', { class: 'row' },
          h('input', { type: 'number', inputmode: 'numeric', 'aria-label': 'Sets', value: it.sets, onchange: (e) => editItem(di, ii, { sets: int(e.target.value, 1, 10) }) }),
          h('span', { class: 'muted' }, timed ? 'sets ×' : 'sets of'),
          timed
            ? h('input', { type: 'number', inputmode: 'numeric', 'aria-label': 'Seconds', value: it.seconds, onchange: (e) => editItem(di, ii, { seconds: int(e.target.value, 1, 3600) }) })
            : [
              h('input', { type: 'number', inputmode: 'numeric', 'aria-label': 'Minimum reps', value: it.repMin, onchange: (e) => { const v = int(e.target.value, 1, 100); editItem(di, ii, { repMin: v, repMax: Math.max(v, it.repMax) }); } }),
              h('span', { class: 'muted' }, '–'),
              h('input', { type: 'number', inputmode: 'numeric', 'aria-label': 'Maximum reps', value: it.repMax, onchange: (e) => { const v = int(e.target.value, 1, 100); editItem(di, ii, { repMax: v, repMin: Math.min(v, it.repMin) }); } }),
            ],
          h('span', { class: 'muted' }, timed ? 's' : 'reps'))));
    });

    const picker = h('select', { 'aria-label': 'Add exercise' },
      h('option', { value: '' }, '+ Add exercise…'),
      [...state.exercises].sort((a, b) => a.name.localeCompare(b.name)).map((e) => h('option', { value: e.id }, e.name)));
    picker.addEventListener('change', () => {
      const ex = state.exercises.find((e) => e.id === picker.value);
      if (!ex) return;
      const item = ex.measure === 'time' ? { exerciseId: ex.id, sets: 3, seconds: 30 } : { exerciseId: ex.id, sets: 3, repMin: 6, repMax: 10 };
      editDay(di, (d) => ({ ...d, items: [...d.items, item] }));
    });
    card.append(h('div', { style: 'margin-top:12px' }, picker));
    root.append(card);
  });
}
