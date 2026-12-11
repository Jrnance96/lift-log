import { suite, eq, deepEq, ok } from './harness.js';
import {
  newId, tickSet, addSet, defaultState, weekNumber, programComplete, startWorkout, updateSet, finishWorkout,
  discardWorkout, deleteProgram, hydrateState, repeatProgram, setActiveProgram, addExercise, skipExercise, swapExercise,
} from '../js/lib/session.js';
import { baseState, finished, rowEntry, PROGRAM } from './fixtures.js';
const test = suite('session');

const NOW = new Date('2026-11-30T10:00:00Z');
const LATER = new Date('2026-11-30T11:00:00Z');
const dayA = { programId: 'prog1', dayIndex: 0 };

test('newId is unique', () => ok(newId() !== newId()));
test('default state uses 5–55 lb dumbbells', () => {
  const s = defaultState();
  deepEq(s.settings.dumbbell, { min: 5, max: 55, step: 2.5 });
  eq(s.settings.units, 'lb'); eq(s.draft, null); eq(s.workouts.length, 0);
});
test('start prefills targets from history', () => {
  const s = baseState({ workouts: [finished('w1', '2026-11-28T10:00:00Z', [rowEntry(30, [10, 10, 10, 10])])] });
  const set0 = startWorkout(s, dayA, NOW).draft.entries[0].sets[0];
  deepEq(set0, { weight: 32.5, reps: 8, seconds: null, done: false });
});
test('start without history leaves weight blank', () => {
  const sets = startWorkout(baseState(), dayA, NOW).draft.entries[0].sets;
  eq(sets.length, 4); eq(sets[0].weight, null); eq(sets[0].reps, null);
});
test('start snapshots names', () => {
  const d = startWorkout(baseState(), dayA, NOW).draft;
  eq(d.programName, 'Test Program'); eq(d.dayName, 'Test A'); eq(d.entries[0].exerciseName, 'Test Row'); eq(d.week, 1);
});
test('finish advances rotation and days done', () => {
  const s = finishWorkout(startWorkout(baseState(), dayA, NOW), LATER);
  eq(s.settings.nextDayIndex, 1); eq(s.settings.programDaysDone, 1); eq(s.draft, null); eq(s.workouts.length, 1);
  eq(s.workouts[0].finishedAt, LATER.toISOString());
});
test('rotation wraps', () => {
  const s = finishWorkout(startWorkout(baseState(), { programId: 'prog1', dayIndex: 1 }, NOW), LATER);
  eq(s.settings.nextDayIndex, 0);
});
test('week number and completion', () => {
  const st = (done) => ({ ...baseState().settings, programDaysDone: done });
  eq(weekNumber(st(0), PROGRAM), 1); eq(weekNumber(st(2), PROGRAM), 2);
  eq(programComplete(st(3), PROGRAM), false); eq(programComplete(st(4), PROGRAM), true);
});
test('free workout does not touch rotation', () => {
  const s = finishWorkout(startWorkout(baseState(), null, NOW), LATER);
  eq(s.settings.nextDayIndex, 0); eq(s.settings.programDaysDone, 0); eq(s.workouts.length, 1);
});
test('delete program keeps workouts and names', () => {
  const s = deleteProgram(finishWorkout(startWorkout(baseState(), dayA, NOW), LATER), 'prog1');
  eq(s.programs.length, 0); eq(s.settings.activeProgramId, null); eq(s.workouts[0].programName, 'Test Program');
});
test('updateSet does not mutate input', () => {
  const s = startWorkout(baseState(), dayA, NOW);
  const before = JSON.stringify(s);
  const after = updateSet(s, 0, 0, { weight: 30, reps: 10, done: true });
  eq(JSON.stringify(s), before);
  deepEq(after.draft.entries[0].sets[0], { weight: 30, reps: 10, seconds: null, done: true });
});
test('draft survives serialize roundtrip', () => {
  const s = updateSet(startWorkout(baseState(), dayA, NOW), 0, 1, { done: true });
  deepEq(JSON.parse(JSON.stringify(s)).draft, s.draft);
});
test('discard clears draft only', () => {
  const s = discardWorkout(startWorkout(baseState(), dayA, NOW));
  eq(s.draft, null); eq(s.settings.nextDayIndex, 0);
});
test('repeat resets progress; set active on the current program keeps it', () => {
  const s = { ...baseState(), settings: { ...baseState().settings, programDaysDone: 4, nextDayIndex: 1 } };
  eq(repeatProgram(s).settings.programDaysDone, 0); eq(repeatProgram(s).settings.nextDayIndex, 0);
  eq(setActiveProgram(s, 'prog1').settings.programDaysDone, 4); // re-activating keeps your place
});
test('add, skip, swap exercises in draft', () => {
  let s = startWorkout(baseState(), dayA, NOW);
  s = addExercise(s, 'c'); eq(s.draft.entries.length, 3); eq(s.draft.entries[2].sets.length, 3);
  s = skipExercise(s, 1); eq(s.draft.entries.length, 2);
  s = swapExercise(s, 0, 'c'); eq(s.draft.entries[0].exerciseId, 'c'); eq(s.draft.entries[0].sets.length, 4);
  eq(s.programs[0].days[0].items[0].exerciseId, 'x');
});

test('hydrate fills missing keys and settings from defaults', () => {
  const s = hydrateState({ workouts: [{ id: 'w' }], settings: { units: 'kg' } });
  eq(s.workouts.length, 1); eq(s.exercises.length, 0); eq(s.draft, null);
  eq(s.settings.units, 'kg'); deepEq(s.settings.dumbbell, { min: 5, max: 55, step: 2.5 }); eq(s.settings.programDaysDone, 0);
});

test('finishing a workout ends the chance to undo a restore', () => {
  const s = { ...startWorkout(baseState(), dayA, NOW), restoreSnapshot: { workouts: [] } };
  eq(finishWorkout(s, LATER).restoreSnapshot, null);
});
test('switching programs keeps each program\'s place', () => {
  const second = { ...PROGRAM, id: 'prog2', name: 'Other' };
  let s = { ...baseState({ programs: [PROGRAM, second] }) };
  s = { ...s, settings: { ...s.settings, programDaysDone: 9, nextDayIndex: 1 } };
  s = setActiveProgram(s, 'prog2');
  eq(s.settings.programDaysDone, 0); eq(s.settings.nextDayIndex, 0);
  s = setActiveProgram(s, 'prog1');
  eq(s.settings.programDaysDone, 9); eq(s.settings.nextDayIndex, 1);
});

test('ticking a set saves its values and the time', () => {
  const s = tickSet(startWorkout(baseState(), dayA, NOW), 0, 0, { weight: 30, reps: 9 }, LATER);
  deepEq(s.draft.entries[0].sets[0], { weight: 30, reps: 9, seconds: null, done: true, doneAt: LATER.toISOString() });
});
test('unticking a set clears its time', () => {
  let s = tickSet(startWorkout(baseState(), dayA, NOW), 0, 0, {}, NOW);
  s = tickSet(s, 0, 0, {}, LATER);
  eq(s.draft.entries[0].sets[0].done, false); eq(s.draft.entries[0].sets[0].doneAt, null);
});
test('an added set does not copy the previous set\'s time', () => {
  let s = tickSet(startWorkout(baseState(), dayA, NOW), 0, 3, { weight: 30, reps: 9 }, LATER);
  s = addSet(s, 0);
  eq(s.draft.entries[0].sets[4].done, false); eq(s.draft.entries[0].sets[4].doneAt, undefined);
});
test('finishing saves the body weight of the day', () => {
  const base = baseState();
  const s = startWorkout({ ...base, settings: { ...base.settings, bodyWeightKg: 80 } }, dayA, NOW);
  eq(finishWorkout(s, LATER).workouts[0].bodyWeightKg, 80);
  eq('bodyWeightKg' in finishWorkout(startWorkout(baseState(), dayA, NOW), LATER).workouts[0], false);
});
