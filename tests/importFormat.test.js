import { suite, eq, deepEq, ok } from './harness.js';
import { extractJson, validateImport, normalizeName, planImport, applyImport, describePlan } from '../js/lib/importFormat.js';
import { baseState, finished, rowEntry } from './fixtures.js';
const test = suite('importFormat');

const NOW = new Date('2026-11-30T10:00:00Z');
const prog = (name, items) => ({ name, weeks: 2, days: [{ name: 'Day 1', items }] });
const imp = (...programs) => ({ liftlog: 1, programs });
const ROW = { exercise: 'Test Row', sets: 3, repMin: 8, repMax: 10 };

test('extract from prose + fences', () => {
  const r = extractJson('Here you go:\n```json\n{"liftlog":1,"programs":[]}\n```\nEnjoy');
  ok(r.ok); deepEq(r.value, { liftlog: 1, programs: [] });
});
test('extract fixes smart quotes and trailing commas', () => {
  const r = extractJson('{“liftlog”: 1, “programs”: [ {“name”: “A”,}, ],}');
  ok(r.ok, r.error); eq(r.value.programs[0].name, 'A');
});
test('extract ignores braces inside strings', () => {
  const r = extractJson('{"liftlog":1,"note":"a } b","programs":[]} trailing {junk}');
  ok(r.ok, r.error); eq(r.value.note, 'a } b');
});
test('extract reports missing block', () => eq(extractJson('hello').error, 'No import block found in the pasted text.'));
test('extract reports unreadable block', () => ok(extractJson('{"liftlog": 1, oops}').error.startsWith("Couldn't read the import block: ")));
test('validate accepts reps and seconds items', () => {
  const r = validateImport(imp(prog('P', [ROW, { exercise: 'Plank', sets: 3, seconds: 20, load: 'bodyweight' }])));
  ok(r.ok, (r.errors || []).join('; '));
});
test('validate rejects bad sets with path', () => {
  const r = validateImport(imp(prog('P', [{ ...ROW, sets: 0 }])));
  eq(r.ok, false); ok(r.errors[0].startsWith('programs[0].days[0].items[0]'), r.errors[0]);
});
test('validate rejects wrong version and empty programs', () => {
  eq(validateImport({ liftlog: 2, programs: [prog('P', [ROW])] }).ok, false);
  eq(validateImport({ liftlog: 1, programs: [] }).ok, false);
});
test('validate rejects reversed rep range', () => eq(validateImport(imp(prog('P', [{ ...ROW, repMin: 12, repMax: 8 }]))).ok, false));
test('normalize merges plurals', () => eq(normalizeName('Planks'), normalizeName('Plank')));
test('plan finds existing, close, new', () => {
  const s = baseState({ exercises: [...baseState().exercises, { id: 'sh', name: 'Dumbbell Shrug', aliases: [], measure: 'reps', load: 'dumbbell' }] });
  const items = ['Test Planks', 'Dumbell Shrug', 'Hip Thrust'].map((exercise) => ({ exercise, sets: 3, repMin: 8, repMax: 12 }));
  const m = planImport(imp(prog('P', items)), s).matches;
  deepEq(m.map((x) => x.status), ['existing', 'close', 'new']);
  eq(m[0].exerciseId, 'p'); eq(m[1].candidates[0].id, 'sh');
});
test('plan dedupes program names', () => {
  const plan = planImport(imp(prog('Test Program', [ROW]), prog('Test Program', [ROW])), baseState());
  deepEq(plan.programs.map((p) => p.name), ['Test Program (2)', 'Test Program (3)']);
});
test('apply leaves workouts untouched', () => {
  const before = baseState({ workouts: [finished('w1', '2026-11-28T10:00:00Z', [rowEntry(30, [10, 10])])] });
  const data = imp(prog('New', [ROW, { exercise: 'Hip Thrust', sets: 3, repMin: 8, repMax: 10 }]));
  const after = applyImport(before, planImport(data, before), {}, 'pdf', NOW);
  deepEq(after.workouts, before.workouts);
  eq(after.programs.length, 2); eq(after.programs[1].origin, 'pdf'); eq(after.programs[1].days[0].items[0].exerciseId, 'x');
});
test('apply merge adds alias', () => {
  const s = baseState();
  const data = imp(prog('New', [{ exercise: 'Test Rows Bent', sets: 3, repMin: 8, repMax: 10 }]));
  const plan = planImport(data, s);
  eq(plan.matches[0].status, 'close');
  const after = applyImport(s, plan, { 'Test Rows Bent': 'x' }, 'ai', NOW);
  ok(after.exercises.find((e) => e.id === 'x').aliases.includes('Test Rows Bent'));
  eq(after.programs[1].days[0].items[0].exerciseId, 'x');
  eq(after.exercises.length, s.exercises.length);
});
test('apply close match defaults to new', () => {
  const s = baseState();
  const data = imp(prog('New', [{ exercise: 'Test Rows Bent', sets: 3, repMin: 8, repMax: 10 }]));
  eq(applyImport(s, planImport(data, s), {}, 'ai', NOW).exercises.length, s.exercises.length + 1);
});
test('apply sets measure/load for new', () => {
  const s = baseState();
  const data = imp(prog('New', [{ exercise: 'Wall Sit', sets: 3, seconds: 30, load: 'bodyweight' }, { exercise: 'Hip Thrust', sets: 3, repMin: 8, repMax: 10 }]));
  const after = applyImport(s, planImport(data, s), {}, 'pdf', NOW);
  const wall = after.exercises.find((e) => e.name === 'Wall Sit');
  const hip = after.exercises.find((e) => e.name === 'Hip Thrust');
  eq(wall.measure, 'time'); eq(wall.load, 'bodyweight'); eq(hip.measure, 'reps'); eq(hip.load, 'dumbbell');
});
test('describe plan', () => {
  const lines = describePlan(planImport(imp(prog('New', [ROW, { exercise: 'Hip Thrust', sets: 3, repMin: 8, repMax: 10 }])), baseState()));
  eq(lines[0], 'Adds program "New" (1 day, 2 exercises)'); ok(lines.includes('1 new exercise'), lines.join(' | '));
});
test('extract keeps curly quotes inside valid JSON strings', () => {
  const r = extractJson('```json\n{"liftlog":1,"programs":[{"name":"M&S “Dumbbell Only”, 4-day","days":[]}]}\n```');
  ok(r.ok, r.error); eq(r.value.programs[0].name, 'M&S “Dumbbell Only”, 4-day');
});
test('extract tolerates non-breaking and zero-width spaces', () => {
  const r = extractJson('﻿{"liftlog": 1,​"programs":[]}');
  ok(r.ok, r.error); eq(r.value.liftlog, 1);
});
