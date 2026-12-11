import { suite, eq, deepEq } from './harness.js';
import { lastSetAt, workoutMs, setSpacing, fmtClock, calorieRange, toKg, fromKg } from '../js/lib/timing.js';
const test = suite('timing');

const START = '2026-12-10T18:00:00.000Z';
const at = (min, sec = 0) => new Date(Date.parse(START) + (min * 60 + sec) * 1000).toISOString();
const set = (doneAt) => ({ weight: 30, reps: 10, done: true, ...(doneAt ? { doneAt } : {}) });
const wk = (entries, finishedAt) => ({ id: 'w', startedAt: START, finishedAt, entries: entries.map((sets) => ({ exerciseId: 'x', exerciseName: 'X', sets })) });

test('length ends at the last ticked set, not a late Finish', () =>
  eq(workoutMs(wk([[set(at(5)), set(at(7))], [set(at(40))]], at(180))), 40 * 60000));
test('workouts without set times use Start to Finish', () => eq(workoutMs(wk([[set()]], at(52))), 52 * 60000));
test('a workout with no finish and no set times has no length', () => eq(workoutMs(wk([[]])), null));
test('a clock moved backwards never gives a negative length', () => eq(workoutMs(wk([[set(at(-5))]], at(1))), 0));
test('last set ignores unticked sets', () =>
  eq(lastSetAt(wk([[set(at(5)), { ...set(at(9)), done: false }]])), Date.parse(at(5))));
test('no ticked sets means no last set', () => eq(lastSetAt(wk([[]])), null));
test('spacing follows tick order across exercises', () =>
  deepEq(setSpacing(wk([[set(at(5)), set(at(10))], [set(at(7))]])), [2 * 60000, 3 * 60000]));
test('clock formats', () => {
  eq(fmtClock(0), '0:00'); eq(fmtClock(65000), '1:05'); eq(fmtClock(3909000), '1:05:09'); eq(fmtClock(-10), '0:00');
});
test('calories: 100 kg for one hour at 3.5 to 5 MET', () => deepEq(calorieRange(100, 3600000), { low: 350, high: 500 }));
test('calories round to the nearest 5', () => deepEq(calorieRange(80, 47 * 60000), { low: 220, high: 315 }));
test('calories need a weight and a length', () => {
  eq(calorieRange(null, 3600000), null); eq(calorieRange(80, null), null); eq(calorieRange(80, 0), null);
});
test('weight survives lb to kg and back', () => {
  eq(fromKg(toKg(200, 'lb'), 'lb'), 200); eq(fromKg(toKg(90.5, 'kg'), 'kg'), 90.5); eq(Math.round(toKg(200, 'lb') * 100) / 100, 90.72);
});
