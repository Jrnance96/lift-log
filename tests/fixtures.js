// Made-up test data (never real program content).
import { defaultState } from '../js/lib/session.js';

export const EXERCISES = [
  { id: 'x', name: 'Test Row', aliases: [], measure: 'reps', load: 'dumbbell' },
  { id: 'p', name: 'Test Plank', aliases: [], measure: 'time', load: 'bodyweight' },
  { id: 'c', name: 'Test Curl', aliases: [], measure: 'reps', load: 'dumbbell' },
  { id: 'u', name: 'Test Push-up', aliases: [], measure: 'reps', load: 'bodyweight' },
];

export const PROGRAM = {
  id: 'prog1', name: 'Test Program', weeks: 2, createdAt: '2026-11-01T00:00:00Z', origin: 'manual',
  days: [
    { id: 'dA', name: 'Test A', items: [{ exerciseId: 'x', sets: 4, repMin: 8, repMax: 10 }, { exerciseId: 'p', sets: 3, seconds: 20 }] },
    { id: 'dB', name: 'Test B', items: [{ exerciseId: 'c', sets: 2, repMin: 8, repMax: 12 }, { exerciseId: 'u', sets: 2, repMin: 6, repMax: 10 }] },
  ],
};

export function baseState(extra = {}) {
  const s = defaultState();
  return {
    ...s,
    exercises: EXERCISES,
    programs: [PROGRAM],
    settings: { ...s.settings, activeProgramId: 'prog1' },
    ...extra,
  };
}

export function finished(id, finishedAt, entries, more = {}) {
  return { id, startedAt: finishedAt, finishedAt, entries, ...more };
}

export const rowEntry = (weight, reps) => ({
  exerciseId: 'x', exerciseName: 'Test Row',
  sets: reps.map((r) => ({ weight, reps: r, done: true })),
});

// A made-up dated plan. 2027-03-04 is a Thursday, so Week 1 is Mar 4–7 and Week 2 starts Monday Mar 8.
export const PLAN = {
  ...PROGRAM, id: 'plan1', name: 'Test Plan', weeks: 3, weekNotes: ['Go light', 'Build'],
  schedule: [
    { date: '2027-03-04', type: 'lift', dayId: 'dA', maxSets: 2 },
    { date: '2027-03-05', type: 'rest' },
    { date: '2027-03-07', type: 'run', title: 'Long run', miles: 4, detail: 'Easy' },
    { date: '2027-03-08', type: 'run', title: 'Easy run', miles: 3 },
    { date: '2027-03-09', type: 'lift', dayId: 'dB' },
    { date: '2027-03-14', type: 'run', title: 'Long run', miles: 5 },
    { date: '2027-03-16', type: 'lift', dayId: 'dA', halfSets: true },
  ],
};

export function planState(extra = {}) {
  const s = baseState();
  return { ...s, programs: [PLAN], settings: { ...s.settings, activeProgramId: 'plan1' }, ...extra };
}

/** Local time on a day, as ISO. */
export const onDay = (y, m, d, hr = 10) => new Date(y, m - 1, d, hr).toISOString();
