import { suite, eq, deepEq } from './harness.js';
import { createStore } from '../js/store.js';
const test = suite('store');

// The harness is synchronous; a save that throws synchronously exercises the same
// error path as a rejected IndexedDB write without waiting.
test('a failed save is reported, and the change stays visible', () => {
  const errors = [];
  const store = createStore({ load: () => ({}), save: () => { throw new Error('QuotaExceededError'); } });
  store.onSaveError((e) => errors.push(e.message));
  store.update((s) => ({ ...s, draft: { id: 'd', entries: [] } }), ['draft']);
  deepEq(errors, ['QuotaExceededError']);
  eq(store.getState().draft.id, 'd');
});
test('replace loads saved data from another open copy and re-renders', () => {
  const store = createStore({ load: () => ({}), save: () => {} });
  let renders = 0;
  store.subscribe(() => { renders += 1; });
  store.replace({ workouts: [{ id: 'a' }, { id: 'b' }] });
  eq(store.getState().workouts.length, 2); eq(store.getState().settings.units, 'lb'); eq(renders, 1);
});
