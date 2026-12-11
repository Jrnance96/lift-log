import { suite, ok } from './harness.js';
import { FORMAT_SPEC, COACH_SPEC, buildRunPrompt, buildImportPrompt, buildAskAiPrompt, localDate } from '../js/lib/prompts.js';
import { baseState, planState, finished, rowEntry } from './fixtures.js';
const test = suite('prompts');

const NOW = new Date('2026-11-30T10:00:00Z');
const daysAgo = (n) => new Date(NOW - n * 864e5).toISOString();
const plank = (secs) => ({ exerciseId: 'p', exerciseName: 'Test Plank', sets: secs.map((seconds) => ({ seconds, done: true })) });
const has = (text, needle) => ok(text.includes(needle), `missing: ${needle}`);
const lacks = (text, needle) => ok(!text.includes(needle), `unexpected: ${needle}`);

const state = baseState({
  settings: { ...baseState().settings, programDaysDone: 2 },
  workouts: [
    finished('old', daysAgo(50), [rowEntry(20, [10, 10])], { dayName: 'Ancient Day' }),
    finished('w1', daysAgo(10), [rowEntry(30, [10, 10]), plank([20, 20, 25])], { dayName: 'Test A' }),
    finished('w2', daysAgo(3), [{ exerciseId: 'c', exerciseName: 'Test Curl', sets: [55, 55].map((weight) => ({ weight, reps: 12, done: true })) }], { dayName: 'Test B' }),
  ],
});
const ask = buildAskAiPrompt(state, NOW);

test('ask prompt has equipment line', () => has(ask, 'Dumbbells: 5–55 lb in 2.5 lb steps; weights are per dumbbell.'));
test('ask prompt uses 6-week window', () => { lacks(ask, 'Ancient Day'); has(ask, 'Test A'); });
test('ask prompt formats sets', () => { has(ask, 'Test Row 30×10, 30×10'); has(ask, 'Test Plank 20s, 20s, 25s'); });
test('ask prompt lists maxed', () => has(ask, 'Maxed equipment: Test Curl'));
test('ask prompt shows week', () => has(ask, 'Week 2 of 2'));
test('ask prompt sessions oldest first', () => ok(ask.indexOf('Test A') < ask.indexOf('Test B:')));
test('ask prompt invites an import block', () => has(ask, FORMAT_SPEC));
test('import prompt lists names and format', () => {
  const p = buildImportPrompt(['Test Row', 'Test Plank'], state.settings);
  has(p, 'Test Row'); has(p, 'Test Plank'); has(p, '"liftlog": 1'); has(p, 'Reply with only the JSON block.');
});
test('localDate uses the local calendar day', () => {
  const d = new Date(2026, 10, 30, 23, 30); // 11:30 pm local on Nov 30
  ok(localDate(d.toISOString()) === '2026-11-30', localDate(d.toISOString()));
});

test('ask prompt gives start time and length so Claude can match the watch', () => {
  const start = new Date(2026, 10, 28, 18, 5);
  const row = rowEntry(30, [10]);
  row.sets[0].doneAt = new Date(2026, 10, 28, 18, 57).toISOString();
  const w = finished('t', new Date(2026, 10, 28, 19, 30).toISOString(), [row], { startedAt: start.toISOString(), dayName: 'Timed Day' });
  has(buildAskAiPrompt(baseState({ workouts: [w] }), NOW), '2026-11-28 18:05, 52 min, Timed Day: Test Row');
});
test('ask prompt asks for COROS data, and for a plain answer if it is missing', () => { has(ask, 'COROS'); has(ask, 'my runs'); has(ask, 'not connected'); });
test('ask prompt never includes body weight', () => {
  const p = buildAskAiPrompt({ ...state, settings: { ...state.settings, bodyWeightKg: 83.7 } }, NOW);
  lacks(p, '83.7');
});

const onPlan = planState({ runs: [{ id: 'r', date: '2027-03-07', miles: 4, seconds: 2400, avgHr: 142, effort: 3 }] });
const MON = new Date(2027, 2, 8, 9);
test('ask prompt covers the plan: last week, this week, next week', () => {
  const p = buildAskAiPrompt(onPlan, MON);
  has(p, 'Test Plan, Week 2 of 3'); has(p, 'Build');
  has(p, '2027-03-04 LIFT Test A: missed'); has(p, '2027-03-07 RUN Long run, 4 mi, Easy: done, 4 mi in 40:00 (10:00 /mi), avg HR 142, effort 3/10');
  has(p, '2027-03-08 RUN Easy run, 3 mi: not done yet'); has(p, '2027-03-16 LIFT Test A'); has(p, COACH_SPEC);
});
test('ask prompt lists runs off the plan too', () => has(buildAskAiPrompt(baseState({ runs: [{ id: 'r', date: '2026-11-20', miles: 3 }] }), NOW), '2026-11-20: 3 mi'));
test('ask prompt without runs or a calendar stays the same', () => lacks(ask, 'Runs in the last'));
test('run prompt is about that run, and starts a conversation', () => {
  const p = buildRunPrompt(onPlan, onPlan.runs[0], MON);
  has(p, 'Planned: Long run, 4 mi, Easy'); has(p, 'Logged: 4 mi in 40:00'); has(p, 'COROS'); has(p, 'ask me'); has(p, COACH_SPEC);
});
test('run prompt works for a run that was not planned', () => has(buildRunPrompt(baseState(), { id: 'r', date: '2026-11-20', miles: 3 }, NOW), 'not on my plan'));
test('import prompt explains dated plans', () => has(buildImportPrompt([], state.settings), '"schedule"'));
