import { suite, eq, deepEq, ok } from './harness.js';
import { serializeBackup, parseBackup, restoreBackup, undoRestore, markBackedUp, backupDue } from '../js/lib/backup.js';
import { defaultState } from '../js/lib/session.js';
import { baseState, finished, rowEntry } from './fixtures.js';
const test = suite('backup');

const NOW = new Date('2026-11-30T10:00:00Z');
const daysAgo = (n) => new Date(NOW - n * 864e5).toISOString();
const withWorkout = baseState({ workouts: [finished('w1', daysAgo(1), [rowEntry(30, [10])])] });
const core = (s) => ({ exercises: s.exercises, programs: s.programs, workouts: s.workouts, runs: s.runs, settings: s.settings, draft: s.draft });

test('roundtrip', () => {
  const text = serializeBackup(withWorkout, NOW);
  const r = parseBackup(text);
  ok(r.ok, r.error); deepEq(r.data, core(withWorkout)); ok(!text.includes('restoreSnapshot'));
});
test('rejects non-backup', () => eq(parseBackup('{"foo":1}').error, "This isn't a Lift Log backup file."));
test('rejects garbage', () => { const r = parseBackup('%PDF-1.4'); eq(r.ok, false); eq(r.error, "This isn't a Lift Log backup file."); });
test('reports damaged field', () => {
  const obj = JSON.parse(serializeBackup(withWorkout, NOW));
  delete obj.data.workouts;
  eq(parseBackup(JSON.stringify(obj)).error, 'Backup file is damaged: workouts is missing.');
});
test('restore keeps snapshot, undo returns', () => {
  const backup = parseBackup(serializeBackup(withWorkout, NOW)).data;
  const current = { ...defaultState(), exercises: [{ id: 'z', name: 'Other', aliases: [], measure: 'reps', load: 'dumbbell' }] };
  const restored = restoreBackup(current, backup);
  deepEq(core(restored), core(withWorkout));
  eq(restored.restoreSnapshot.restoreSnapshot, null);
  const undone = undoRestore(restored);
  deepEq(core(undone), core(current)); eq(undone.restoreSnapshot, null);
});
test('undo without snapshot is a no-op', () => { const s = defaultState(); eq(undoRestore(s), s); });
test('backupDue 14 days', () => {
  const at = (d) => ({ ...withWorkout, settings: { ...withWorkout.settings, lastBackupAt: daysAgo(d) } });
  eq(backupDue(at(13), NOW), false); eq(backupDue(at(15), NOW), true);
  eq(backupDue(defaultState(), NOW), false);
  eq(backupDue(markBackedUp(withWorkout, NOW), NOW), false);
});
test('never backed up: due 14 days after the first workout', () => {
  const first = (d) => baseState({ workouts: [finished('w0', daysAgo(d), [rowEntry(30, [10])]), finished('w1', daysAgo(1), [rowEntry(30, [10])])] });
  eq(backupDue(first(13), NOW), false); eq(backupDue(first(15), NOW), true);
});
test('runs are backed up, and older backups without runs still restore', () => {
  const s = { ...withWorkout, runs: [{ id: 'r', date: '2026-11-29', miles: 3 }] };
  eq(parseBackup(serializeBackup(s, NOW)).data.runs.length, 1);
  const old = JSON.parse(serializeBackup(s, NOW)); delete old.data.runs;
  const r = parseBackup(JSON.stringify(old)); ok(r.ok, r.error); deepEq(r.data.runs, []);
});
test('runs alone can make a backup due', () =>
  eq(backupDue({ ...defaultState(), runs: [{ id: 'r', loggedAt: daysAgo(15) }] }, NOW), true));
test('undoing a restore made before runs existed still works', () => {
  const { runs, ...old } = defaultState();
  deepEq(undoRestore({ ...defaultState(), restoreSnapshot: old }).runs, []);
});
