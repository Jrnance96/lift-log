import { suite, eq, deepEq, ok } from './harness.js';
import {
  isDay, localDay, weekOf, totalWeeks, sessionsInWeek, sessionsOn, nextSession, scheduleOver, doneBy, sessionStatus,
  weekMiles, adjustItem, sessionName,
} from '../js/lib/schedule.js';
import { startWorkout, finishWorkout } from '../js/lib/session.js';
import { planState, finished, rowEntry, onDay, PLAN } from './fixtures.js';
const test = suite('schedule');

const [LIFT1, REST, LONG1, EASY2, LIFT2] = PLAN.schedule;
const run = (over) => ({ id: 'r', date: '2027-03-07', miles: 4, seconds: 2400, ...over });

test('real dates only', () => { ok(isDay('2027-02-28')); eq(isDay('2027-02-29'), false); eq(isDay('3/4/2027'), false); eq(isDay(null), false); });
test('local day uses the local calendar', () => eq(localDay(new Date(2027, 2, 4, 23, 30)), '2027-03-04'));
test('weeks run Monday to Sunday from the first date', () => {
  eq(weekOf(PLAN, '2027-03-04'), 1); eq(weekOf(PLAN, '2027-03-07'), 1); eq(weekOf(PLAN, '2027-03-08'), 2); eq(weekOf(PLAN, '2027-03-14'), 2); eq(weekOf(PLAN, '2027-03-15'), 3);
});
test('weeks stay right across a clock change', () => {
  const p = { ...PLAN, schedule: [{ date: '2027-03-08', type: 'rest' }] };
  eq(weekOf(p, '2027-03-14'), 1); eq(weekOf(p, '2027-03-15'), 2); eq(weekOf(p, '2027-11-08'), 36);
});
test('total weeks', () => { eq(totalWeeks(PLAN), 3); eq(totalWeeks({ ...PLAN, weeks: undefined }), 3); });
test('sessions by week and day', () => {
  deepEq(sessionsInWeek(PLAN, 1).map((s) => s.date), ['2027-03-04', '2027-03-05', '2027-03-07']);
  deepEq(sessionsOn(PLAN, '2027-03-05'), [REST]); deepEq(sessionsOn(PLAN, '2027-03-06'), []);
});
test('next session skips rest days', () => { eq(nextSession(PLAN, '2027-03-04').date, '2027-03-07'); eq(nextSession(PLAN, '2027-03-16'), null); });
test('plan is over the day after its last session', () => { eq(scheduleOver(PLAN, '2027-03-16'), false); eq(scheduleOver(PLAN, '2027-03-17'), true); });
test('session names', () => { eq(sessionName(PLAN, LIFT1), 'Test A'); eq(sessionName(PLAN, LONG1), 'Long run'); eq(sessionName(PLAN, REST), 'Rest day'); });

test('a workout logged that day completes the lift', () => {
  const s = planState({ workouts: [finished('w1', onDay(2027, 3, 4), [rowEntry(30, [10])])] });
  eq(doneBy(LIFT1, s).id, 'w1'); eq(doneBy(LIFT2, s), null);
});
test('a lift done on another day completes the session it was started from', () => {
  const s = finishWorkout(startWorkout(planState(), { programId: 'plan1', dayIndex: 0, date: '2027-03-04' }, new Date(2027, 2, 9, 10)), new Date(2027, 2, 9, 11));
  ok(doneBy(LIFT1, s)); eq(doneBy(LIFT2, s), null);
});
test('a run logged that day, or for that session, completes it', () => {
  ok(doneBy(LONG1, planState({ runs: [run()] })));
  const late = planState({ runs: [run({ date: '2027-03-08', forDate: '2027-03-07' })] });
  ok(doneBy(LONG1, late)); eq(doneBy(EASY2, late), null);
});
test('a run does not complete a lift', () => eq(doneBy(LIFT1, planState({ runs: [run({ date: '2027-03-04' })] })), null));
test('status', () => {
  const s = planState({ runs: [run()] });
  eq(sessionStatus(LONG1, s, '2027-03-08'), 'done'); eq(sessionStatus(LIFT1, s, '2027-03-08'), 'missed');
  eq(sessionStatus(EASY2, s, '2027-03-08'), 'today'); eq(sessionStatus(LIFT2, s, '2027-03-08'), 'upcoming');
  eq(sessionStatus(REST, s, '2027-03-08'), 'rest');
});
test('week miles count every run that week', () => {
  const s = planState({ runs: [run({ id: 'a', date: '2027-03-08', miles: 3.1 }), run({ id: 'b', date: '2027-03-14', miles: 5.02 }), run({ id: 'c', date: '2027-03-15', miles: 9 })] });
  deepEq(weekMiles(PLAN, s, 2), { planned: 8, done: 8.12 });
});
test('light weeks cap sets; recovery weeks halve them and hold', () => {
  const item = { exerciseId: 'x', sets: 3, repMin: 8, repMax: 10 };
  eq(adjustItem(item, { maxSets: 2 }).sets, 2); eq(adjustItem({ ...item, sets: 1 }, { maxSets: 2 }).sets, 1);
  deepEq(adjustItem(item, { halfSets: true }), { ...item, sets: 2, hold: true }); eq(adjustItem(item, {}), item);
});
test('starting a scheduled lift applies its sets, week and date', () => {
  const d = startWorkout(planState(), { programId: 'plan1', dayIndex: 0, date: '2027-03-04' }, new Date(2027, 2, 4, 10)).draft;
  eq(d.entries[0].sets.length, 2); eq(d.week, 1); eq(d.scheduleDate, '2027-03-04');
});
