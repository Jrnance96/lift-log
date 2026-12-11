import { suite, eq, deepEq } from './harness.js';
import { historyFor, workingWeight, classify, computeTarget, itemForFreeWorkout, progressSeries } from '../js/lib/progression.js';
const test = suite('progression');

const EQ = { min: 5, max: 55, step: 2.5 };
const ITEM = { exerciseId: 'x', sets: 4, repMin: 8, repMax: 10 };
const DB = { id: 'x', name: 'Test Row', aliases: [], measure: 'reps', load: 'dumbbell' };
const PLANK = { id: 'p', name: 'Test Plank', aliases: [], measure: 'time', load: 'bodyweight' };
const PUSHUP = { id: 'u', name: 'Test Push-up', aliases: [], measure: 'reps', load: 'bodyweight' };

const sess = (weight, repsArr, done = true) => ({
  exerciseId: 'x', exerciseName: 'Test Row',
  sets: repsArr.map((reps) => ({ weight, reps, done })),
});
const mixed = (pairs) => ({ exerciseId: 'x', exerciseName: 'Test Row', sets: pairs.map(([weight, reps]) => ({ weight, reps, done: true })) });
const timed = (secs) => ({ exerciseId: 'p', exerciseName: 'Test Plank', sets: secs.map((seconds) => ({ seconds, done: true })) });
const pick = (t) => ({ kind: t.kind, weight: t.weight, reps: t.reps });

const workout = (id, finishedAt, entries) => ({ id, startedAt: '2026-11-01T10:00:00Z', finishedAt, entries });
const draftWorkout = workout('d', undefined, [sess(30, [10, 10, 10, 10])]);
const skippedWorkout = workout('s', '2026-11-02T11:00:00Z', [sess(30, [10, 10], false)]);
const doneWorkout = workout('w', '2026-11-03T11:00:00Z', [sess(30, [10, 10, 10, 10])]);

test('none without history', () => eq(computeTarget(ITEM, DB, [], EQ).kind, 'none'));
test('hit steps up', () => deepEq(pick(computeTarget(ITEM, DB, [sess(30, [10, 10, 10, 10])], EQ)), { kind: 'up', weight: 32.5, reps: [8, 8, 8, 8] }));
test('near miss holds and beats', () => deepEq(pick(computeTarget(ITEM, DB, [sess(30, [10, 10, 10, 9])], EQ)), { kind: 'hold', weight: 30, reps: [10, 10, 10, 10] }));
test('two misses same weight drop', () => deepEq(pick(computeTarget(ITEM, DB, [sess(32.5, [8, 8, 7, 8]), sess(32.5, [8, 7, 8, 8])], EQ)), { kind: 'drop', weight: 30, reps: [8, 8, 8, 8] }));
test('miss after step-up holds', () => eq(computeTarget(ITEM, DB, [sess(32.5, [7, 8, 8, 8]), sess(30, [10, 10, 10, 10])], EQ).kind, 'hold'));
test('maxed at 55', () => { const t = computeTarget(ITEM, DB, [sess(55, [10, 10, 10, 10])], EQ); deepEq(pick(t), { kind: 'maxed', weight: 55, reps: [10, 10, 10, 10, 10] }); eq(t.flag, 'maxed'); });
test('fewer done sets than prescribed is a miss', () => eq(classify(sess(30, [10, 10, 10]), ITEM, EQ), 'miss'));
test('extra sets ignored for hit', () => eq(classify(sess(30, [10, 10, 10, 10, 6]), ITEM, EQ), 'hit'));
test('typo weight snaps and clamps', () => eq(computeTarget(ITEM, DB, [sess(325, [10, 10, 10, 10])], EQ).weight, 55));
test('working weight = mode, ties heavier', () => eq(workingWeight(mixed([[30, 10], [30, 10], [32.5, 8], [32.5, 8]]), EQ), 32.5));
test('time hit adds 5 s', () => deepEq(computeTarget({ exerciseId: 'p', sets: 3, seconds: 20 }, PLANK, [timed([20, 20, 25])], EQ).seconds, [25, 25, 25]));
test('time miss holds', () => deepEq(computeTarget({ exerciseId: 'p', sets: 3, seconds: 20 }, PLANK, [timed([20, 15, 20])], EQ).seconds, [20, 20, 20]));
test('historyFor skips unfinished and all-skipped', () => eq(historyFor('x', [draftWorkout, skippedWorkout, doneWorkout]).length, 1));
test('bodyweight reps progress by one', () => {
  const last = { exerciseId: 'u', exerciseName: 'Test Push-up', sets: [{ reps: 12, done: true }, { reps: 10, done: true }] };
  deepEq(pick(computeTarget({ exerciseId: 'u', sets: 2, repMin: 6, repMax: 10 }, PUSHUP, [last], EQ)), { kind: 'up', weight: null, reps: [13, 13] });
});
test('free workout item from last session', () => deepEq(itemForFreeWorkout(DB, [sess(30, [10, 10])]), { exerciseId: 'x', sets: 2, repMin: 6, repMax: 10 }));

test('progress series: top set and e1RM per session, oldest first', () => {
  const ws = [
    { id: 'b', startedAt: '2026-11-10T10:00:00Z', finishedAt: '2026-11-10T11:00:00Z', entries: [sess(32.5, [8, 8])] },
    { id: 'a', startedAt: '2026-11-03T10:00:00Z', finishedAt: '2026-11-03T11:00:00Z', entries: [mixed([[30, 10], [27.5, 15]])] },
  ];
  const s = progressSeries(DB, ws);
  deepEq(s.top.map((p) => p.y), [30, 32.5]);
  deepEq(s.e1rm.map((p) => p.y), [40, 41.2]);
  eq(s.top[0].x, Date.parse('2026-11-03T11:00:00Z'));
});
test('progress series: time exercises chart max seconds only', () => {
  const ws = [{ id: 't', startedAt: '2026-11-03T10:00:00Z', finishedAt: '2026-11-03T11:00:00Z', entries: [timed([20, 25])] }];
  const s = progressSeries(PLANK, ws);
  deepEq(s.top.map((p) => p.y), [25]); eq(s.e1rm.length, 0);
});

const withItem = (entry, sets) => ({ ...entry, item: { ...ITEM, sets } });
const BAND = { id: 'b', name: 'Test Band', aliases: [], measure: 'reps', load: 'band' };
const reps = (...rs) => ({ exerciseId: 'b', exerciseName: 'Test Band', sets: rs.map((r) => ({ reps: r, done: true })) });

test('a light week is judged on the sets prescribed then', () => {
  eq(computeTarget(ITEM, DB, [withItem(sess(30, [10, 10]), 2)], EQ).kind, 'up');
  eq(computeTarget(ITEM, DB, [withItem(sess(30, [9, 9]), 2), withItem(sess(30, [9, 9]), 2)], EQ).kind, 'hold');
});
test('skipping sets in a full week is still a miss', () =>
  eq(computeTarget(ITEM, DB, [withItem(sess(30, [9, 9]), 4), withItem(sess(30, [9, 9]), 4)], EQ).kind, 'drop'));
test('a recovery week holds the weight, even after a hit', () =>
  deepEq(pick(computeTarget({ ...ITEM, sets: 2, hold: true }, DB, [sess(30, [10, 10, 10, 10])], EQ)), { kind: 'hold', weight: 30, reps: [10, 10] }));
test('a recovery week holds time and bodyweight too', () => {
  deepEq(computeTarget({ exerciseId: 'p', sets: 2, seconds: 20, hold: true }, PLANK, [timed([25, 25, 25])], EQ).seconds, [25, 25]);
  deepEq(computeTarget({ exerciseId: 'u', sets: 2, repMin: 6, repMax: 10, hold: true }, PUSHUP, [{ sets: [{ reps: 9, done: true }] }], EQ).reps, [9, 9]);
});
test('bands: add reps, then move up a band', () => {
  const item = { exerciseId: 'b', sets: 2, repMin: 10, repMax: 15 };
  deepEq(pick(computeTarget(item, BAND, [reps(12, 12)], EQ)), { kind: 'hold', weight: null, reps: [13, 12] });
  const t = computeTarget(item, BAND, [reps(15, 15)], EQ);
  deepEq(pick(t), { kind: 'up', weight: null, reps: [10, 10] }); eq(t.flag, 'band');
});
test('progress series: bands chart most reps', () =>
  deepEq(progressSeries(BAND, [{ id: 'q', startedAt: '2026-11-03T10:00:00Z', finishedAt: '2026-11-03T11:00:00Z', entries: [reps(12, 14)] }]).top.map((p) => p.y), [14]));
