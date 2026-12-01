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
