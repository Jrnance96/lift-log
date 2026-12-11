import { suite, eq, deepEq } from './harness.js';
import { parseTime, fmtPace, saveRun, deleteRun, describeRun } from '../js/lib/runs.js';
import { hydrateState } from '../js/lib/session.js';
import { planState } from './fixtures.js';
const test = suite('runs');

test('parse times', () => {
  eq(parseTime('31:20'), 1880); eq(parseTime('1:05:09'), 3909); eq(parseTime('0:45'), 45);
  eq(parseTime('31'), null); eq(parseTime('31:99'), null); eq(parseTime(''), null); eq(parseTime(null), null); eq(parseTime('abc'), null);
});
test('pace', () => { eq(fmtPace(2400, 4), '10:00 /mi'); eq(fmtPace(1880, 3.1), '10:06 /mi'); eq(fmtPace(null, 3), null); eq(fmtPace(1800, 0), null); });
test('save adds, then updates in place', () => {
  let s = saveRun(planState(), { id: 'a', date: '2027-03-07', miles: 4 });
  s = saveRun(s, { id: 'a', date: '2027-03-07', miles: 4.2 });
  eq(s.runs.length, 1); eq(s.runs[0].miles, 4.2);
});
test('delete', () => eq(deleteRun(planState({ runs: [{ id: 'a' }, { id: 'b' }] }), 'a').runs[0].id, 'b'));
test('describe leaves out what was not logged', () => {
  eq(describeRun({ miles: 4, seconds: 2400, avgHr: 142, effort: 3 }), '4 mi in 40:00 (10:00 /mi), avg HR 142, effort 3/10');
  eq(describeRun({ miles: 4 }), '4 mi');
});
test('data saved before runs existed still loads', () => deepEq(hydrateState({ workouts: [] }).runs, []));
