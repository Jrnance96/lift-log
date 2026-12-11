// The workout logging screen: targets, set rows, add/swap/skip, finish.

import { h, toast } from './dom.js';
import { update } from '../store.js';
import {
  addExercise, skipExercise, swapExercise, addSet, removeSet, updateSet, tickSet, finishWorkout, discardWorkout, newId,
} from '../lib/session.js';
import { historyFor, computeTarget } from '../lib/progression.js';
import { lastSetAt, fmtClock } from '../lib/timing.js';

const ARROW = { up: '↑', hold: '→', drop: '↓', maxed: '', none: '' };

const num = (v) => {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

function lastSummary(entry) {
  const done = entry.sets.filter((s) => s.done);
  if (done[0]?.seconds) return done.map((s) => `${s.seconds}s`).join(', ');
  const weights = [...new Set(done.map((s) => s.weight ?? null))];
  if (weights.length === 1) return `${weights[0] !== null ? `${weights[0]} × ` : ''}${done.map((s) => s.reps).join(', ')}`;
  return done.map((s) => `${s.weight}×${s.reps}`).join(', ');
}

function targetText(t, units, item, load) {
  if (t.kind === 'none') {
    if (item.seconds !== undefined) return `First time — aim for ${item.seconds}s`;
    if (load === 'bodyweight') return 'First time — aim for the rep range';
    return `First time — pick a ${load === 'band' ? 'band' : 'weight'} you can do for the rep range`;
  }
  if (t.flag === 'band') return `Next band up: ${t.reps.length}×${t.reps[0]} ↑`;
  if (t.kind === 'maxed') return `${t.weight} ${units} maxed — add a set or slow the tempo`;
  if (t.seconds) return `Target: ${t.seconds.length}×${t.seconds[0]}s ${ARROW[t.kind]}`;
  const reps = new Set(t.reps).size === 1 ? `${t.reps.length}×${t.reps[0]}` : t.reps.join('/');
  return `Target: ${reps}${t.weight !== null ? ` @ ${t.weight} ${units}` : ' reps'} ${ARROW[t.kind]}`;
}

const prescription = (item) => (!item ? '' : item.seconds !== undefined ? `${item.sets} × ${item.seconds}s` : `${item.sets} × ${item.repMin === item.repMax ? item.repMin : `${item.repMin}–${item.repMax}`}`);

export function render(root, state) {
  const d = state.draft;
  if (!d) {
    root.append(h('h1', {}, 'Workout'), h('p', { class: 'muted' }, 'No workout in progress.'), h('a', { class: 'btn primary', href: '#/home' }, 'Go to Home'));
    return;
  }
  const { units, dumbbell: eq } = state.settings;
  root.append(h('h1', {}, d.dayName || 'Free workout'),
    d.week ? h('p', { class: 'muted' }, `${d.programName} · Week ${d.week}`) : '',
    timerBar(d));

  d.entries.forEach((entry, ei) => root.append(entryCard(state, entry, ei, units, eq)));

  const note = h('textarea', { id: 'note', placeholder: 'How did it go? (optional)', style: 'min-height:80px' });
  note.value = d.note || '';
  note.addEventListener('change', () => update((s) => ({ ...s, draft: { ...s.draft, note: note.value } }), ['draft'], { silent: true }));

  root.append(
    h('button', { class: 'block', onclick: () => pickExercise(state, (id) => update((s) => addExercise(s, id), ['draft'])) }, '+ Add exercise'),
    h('label', { for: 'note' }, 'Note'), note,
    h('button', { class: 'primary block', style: 'margin-top:16px', onclick: finish }, 'Finish workout'),
    h('button', {
      class: 'ghost block',
      onclick: () => { if (confirm('Discard this workout? Nothing from it will be saved.')) update(discardWorkout, ['draft']).then(() => { location.hash = '#/home'; }); },
    }, 'Discard workout'));

  function finish() {
    const unticked = state.draft.entries.some((e) => e.sets.some((s) => !s.done));
    if (unticked && !confirm('Some sets aren\'t ticked. Finish anyway? Unticked sets won\'t count.')) return;
    update((s) => finishWorkout(s, new Date()), ['draft', 'workouts', 'settings', 'restoreSnapshot']).then(() => {
      toast('Workout saved');
      location.hash = `#/summary/${d.id}`;
    });
  }
}

/** Running total and time since the last set, worked out from the clock so it's right after the screen was off. */
function timerBar(draft) {
  const total = h('strong', { class: 'num' });
  const since = h('strong', { class: 'num' });
  const bar = h('div', { class: 'timer', role: 'timer', 'aria-live': 'off' },
    h('span', {}, 'Total ', total), h('span', {}, 'Since last set ', since));
  const start = Date.parse(draft.startedAt);
  const last = lastSetAt(draft);
  const tick = () => {
    const now = Date.now();
    total.textContent = fmtClock(now - start);
    since.textContent = last === null ? '—' : fmtClock(now - last);
  };
  tick();
  // Each render makes a new bar; the old one's clock stops once it's off the page.
  const id = setInterval(() => { if (bar.isConnected) tick(); else clearInterval(id); }, 1000);
  return bar;
}

function entryCard(state, entry, ei, units, eq) {
  const ex = state.exercises.find((e) => e.id === entry.exerciseId);
  const history = historyFor(entry.exerciseId, state.workouts);
  const item = entry.item || { exerciseId: entry.exerciseId, sets: entry.sets.length, repMin: 6, repMax: 10 };
  const t = ex ? computeTarget(item, ex, history, eq) : { kind: 'none' };
  const timed = item.seconds !== undefined;
  const noWeight = Boolean(ex) && ex.load !== 'dumbbell';

  const card = h('div', { class: 'card' },
    h('div', { class: 'ex-head' },
      h('div', {}, h('h3', {}, entry.exerciseName), h('div', { class: 'muted small' }, prescription(entry.item))),
      h('div', { class: 'row' },
        h('button', { class: 'ghost', 'aria-label': `Swap ${entry.exerciseName}`, onclick: () => pickExercise(state, (id) => update((s) => swapExercise(s, ei, id), ['draft'])) }, '⇄'),
        h('button', { class: 'ghost', 'aria-label': `Skip ${entry.exerciseName}`, onclick: () => { if (confirm(`Skip ${entry.exerciseName} today?`)) update((s) => skipExercise(s, ei), ['draft']); } }, '✕'))),
    history[0] && h('div', { class: 'muted small num' }, `Last: ${lastSummary(history[0])}`),
    h('div', { class: `target small ${t.kind}` }, targetText(t, units, item, ex?.load)));

  entry.sets.forEach((set, si) => {
    const patch = (p) => update((s) => updateSet(s, ei, si, p), ['draft'], { silent: true });
    const input = (field, label, extra = {}) => {
      const el = h('input', { type: 'number', inputmode: field === 'weight' ? 'decimal' : 'numeric', min: '0', 'data-field': field, 'aria-label': `Set ${si + 1} ${label}`, ...extra });
      el.value = set[field] ?? '';
      el.addEventListener('change', () => patch({ [field]: num(el.value) }));
      return el;
    };
    const fields = timed
      ? [input('seconds', 'seconds', { placeholder: 's' })]
      : noWeight
        ? [input('reps', 'reps', { placeholder: 'reps' })]
        : [input('weight', `weight (${units})`, { step: String(eq.step), placeholder: units }), h('span', { class: 'x' }, '×'), input('reps', 'reps', { placeholder: 'reps' })];
    const row = h('div', { class: `set${timed || noWeight ? ' timed' : ''}${set.done ? ' done' : ''}` },
      h('span', { class: 'n' }, String(si + 1)),
      fields,
      h('button', {
        class: `tick${set.done ? ' on' : ''}`, 'aria-label': `Set ${si + 1} done`, 'aria-pressed': String(set.done),
        // Read the fields directly so a value typed just before the tap is never lost.
        onclick: () => {
          const values = {};
          row.querySelectorAll('input').forEach((el) => { values[el.dataset.field] = num(el.value); });
          update((s) => tickSet(s, ei, si, values, new Date()), ['draft']);
        },
      }, '✓'),
      set.done && set.doneAt && h('span', { class: 'set-time num' }, `Done at ${fmtClock(Date.parse(set.doneAt) - Date.parse(state.draft.startedAt))}`));
    card.append(row);
  });

  card.append(h('div', { class: 'row', style: 'margin-top:8px' },
    h('button', { class: 'ghost', onclick: () => update((s) => addSet(s, ei), ['draft']) }, '+ Set'),
    entry.sets.length > 0 && h('button', { class: 'ghost', onclick: () => update((s) => removeSet(s, ei, entry.sets.length - 1), ['draft']) }, '− Last set')));
  return card;
}

/** Dialog to pick an exercise (with search) or create a new one. */
function pickExercise(state, onPick) {
  const search = h('input', { type: 'search', placeholder: 'Search exercises', 'aria-label': 'Search exercises' });
  const list = h('ul', { class: 'list', style: 'max-height:45vh;overflow:auto' });
  const close = () => dlg.close();
  const drawList = () => {
    const q = search.value.trim().toLowerCase();
    list.replaceChildren(...[...state.exercises]
      .filter((e) => !q || e.name.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((e) => h('li', {}, h('a', { href: '#', onclick: (ev) => { ev.preventDefault(); close(); onPick(e.id); } }, e.name))));
  };
  search.addEventListener('input', drawList);

  const name = h('input', { placeholder: 'Exercise name', 'aria-label': 'New exercise name' });
  const measure = h('select', { 'aria-label': 'Measured in' }, h('option', { value: 'reps' }, 'Reps'), h('option', { value: 'time' }, 'Time (seconds)'));
  const load = h('select', { 'aria-label': 'Equipment' }, h('option', { value: 'dumbbell' }, 'Dumbbells'), h('option', { value: 'bodyweight' }, 'Bodyweight'), h('option', { value: 'band' }, 'Bands'));
  const create = () => {
    const n = name.value.trim();
    if (!n) { name.focus(); return; }
    const ex = { id: newId(), name: n, aliases: [], measure: measure.value, load: load.value };
    close();
    update((s) => addExercise({ ...s, exercises: [...s.exercises, ex] }, ex.id), ['exercises', 'draft']);
  };

  const dlg = h('dialog', {},
    h('h3', {}, 'Choose exercise'), search, list,
    h('details', { style: 'margin-top:12px' }, h('summary', {}, 'New exercise…'),
      name, h('div', { class: 'row', style: 'margin-top:8px' }, measure, load),
      h('button', { class: 'primary block', style: 'margin-top:8px', onclick: create }, 'Add new exercise')),
    h('button', { class: 'ghost block', style: 'margin-top:8px', onclick: close }, 'Cancel'));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  drawList();
  dlg.showModal();
}
