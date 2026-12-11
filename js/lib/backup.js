// Backup file export/restore, with an in-app snapshot so a restore can be undone.

/** @typedef {import('./types.js').State} State */

const NOT_BACKUP = "This isn't a Lift Log backup file.";
const BACKUP_DUE_DAYS = 14;
const ARRAY_FIELDS = ['exercises', 'programs', 'workouts'];

const coreData = (s) => ({
  exercises: s.exercises, programs: s.programs, workouts: s.workouts, runs: s.runs ?? [], settings: s.settings, draft: s.draft,
});

export function serializeBackup(state, now) {
  return JSON.stringify({ liftlogBackup: 1, exportedAt: now.toISOString(), data: coreData(state) }, null, 1);
}

export function parseBackup(text) {
  let obj;
  try { obj = JSON.parse(text); } catch { return { ok: false, error: NOT_BACKUP }; }
  if (!obj || obj.liftlogBackup !== 1 || typeof obj.data !== 'object' || obj.data === null) {
    return { ok: false, error: NOT_BACKUP };
  }
  for (const f of ARRAY_FIELDS) {
    if (!Array.isArray(obj.data[f])) return { ok: false, error: `Backup file is damaged: ${f} is missing.` };
  }
  if (typeof obj.data.settings !== 'object' || obj.data.settings === null) {
    return { ok: false, error: 'Backup file is damaged: settings is missing.' };
  }
  return { ok: true, data: { ...coreData(obj.data), draft: obj.data.draft ?? null } };
}

/** Replace all data; keep the previous data so the restore can be undone. */
export function restoreBackup(state, data) {
  return { ...data, restoreSnapshot: { ...state, restoreSnapshot: null } };
}

export function undoRestore(state) {
  const snap = state.restoreSnapshot;
  return snap ? { ...snap, runs: snap.runs ?? [], restoreSnapshot: null } : state; // older snapshots have no runs
}

export function markBackedUp(state, now) {
  return { ...state, settings: { ...state.settings, lastBackupAt: now.toISOString() } };
}

/** True when there is data at risk: no backup for 14 days (or never, once the first workout or run is 14 days old). */
export function backupDue(state, now) {
  const finished = [...state.workouts.map((w) => w.finishedAt), ...state.runs.map((r) => r.loggedAt)].filter(Boolean).sort();
  if (finished.length === 0) return false;
  const since = state.settings.lastBackupAt || finished[0];
  return now - new Date(since) > BACKUP_DUE_DAYS * 864e5;
}
