// One finished workout: how long it took, how sets were spaced, and a calorie estimate.

import { h, fmtDate } from './dom.js';
import { update } from '../store.js';
import { workoutMs, setSpacing, fmtClock, calorieRange } from '../lib/timing.js';

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

const setText = (s) => (s.seconds ? `${s.seconds}s` : s.weight ? `${s.weight}×${s.reps ?? '–'}` : `${s.reps ?? '–'} reps`);
const stat = (label, value) => h('div', {}, h('div', { class: 'eyebrow' }, label), h('div', { class: 'big num' }, value));

export function render(root, state, params) {
  const w = state.workouts.find((x) => x.id === params[0]);
  if (!w) {
    root.append(h('h1', {}, 'Workout'), h('p', { class: 'muted' }, 'That workout isn\'t here any more.'), h('a', { class: 'btn primary', href: '#/home' }, 'Go to Home'));
    return;
  }
  const ms = workoutMs(w);
  const gaps = setSpacing(w);
  const done = w.entries.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length);
  const weightKg = w.bodyWeightKg ?? state.settings.bodyWeightKg;
  const kcal = calorieRange(weightKg, ms);

  root.append(
    h('h1', {}, w.dayName || 'Free workout'),
    h('p', { class: 'muted' }, `${fmtDate(w.startedAt)}${w.programName ? ` · ${w.programName}` : ''}`),
    h('div', { class: 'card' },
      h('div', { class: 'stats' },
        stat('Total time', ms === null ? '—' : fmtClock(ms)),
        stat('Sets', String(done.reduce((n, e) => n + e.sets.length, 0))),
        stat('Between sets', gaps.length ? fmtClock(median(gaps)) : '—'),
        stat('Calories', kcal ? `${kcal.low}–${kcal.high}` : '—')),
      !weightKg && h('p', { class: 'small', style: 'margin:12px 0 0' }, h('a', { href: '#/settings' }, 'Add your weight in Settings'), ' to estimate calories.'),
      kcal && h('p', { class: 'muted small', style: 'margin:12px 0 0' }, 'Calories are a rough estimate from your weight and the total time.'),
      watchField(w)),
    h('div', { class: 'card' }, done.length ? done.map((e) => h('div', { class: 'sum-ex' },
      h('h3', {}, e.exerciseName),
      e.sets.map((s) => h('div', { class: 'row spread small num' },
        h('span', {}, setText(s)),
        s.doneAt && h('span', { class: 'muted' }, fmtClock(Date.parse(s.doneAt) - Date.parse(w.startedAt))))))) : h('p', { class: 'muted' }, 'No sets were ticked.')),
    w.note ? h('div', { class: 'card' }, h('div', { class: 'eyebrow' }, 'Note'), h('p', { style: 'margin:0' }, w.note)) : '',
    h('a', { class: 'btn primary block', href: '#/home' }, 'Done'));
}

function watchField(w) {
  const input = h('input', { id: 'watch-kcal', type: 'number', inputmode: 'numeric', min: '0', max: '9999' });
  input.value = w.watchCalories ?? '';
  input.addEventListener('change', () => {
    const n = Math.round(Number(input.value));
    const watchCalories = input.value !== '' && n > 0 && n <= 9999 ? n : null;
    input.value = watchCalories ?? '';
    update((s) => ({ ...s, workouts: s.workouts.map((x) => (x.id === w.id ? { ...x, watchCalories } : x)) }), ['workouts'], { silent: true });
  });
  return h('div', {}, h('label', { for: 'watch-kcal' }, 'Calories from your watch (optional)'), input);
}
