// The app's single in-memory State, persisted to IndexedDB key by key.

import { loadAll, saveKeys } from './db.js';
import { hydrateState, defaultState } from './lib/session.js';

/** @typedef {import('./lib/types.js').State} State */

/**
 * A store over any load/save pair (IndexedDB in the app, fakes in tests).
 * @param {{load: () => object|Promise<object>, save: (state: State, keys: string[]) => void|Promise<void>}} io
 */
export function createStore({ load, save }) {
  let state = defaultState();
  const listeners = new Set();
  const errorHandlers = new Set();
  const notify = () => listeners.forEach((l) => l(state));

  const store = {
    async init() {
      state = hydrateState(await load());
      return state;
    },
    /** Swap in saved data (e.g. written by another open copy of the app) and re-render. */
    replace(partial) {
      state = hydrateState(partial);
      notify();
    },
    async reload() {
      store.replace(await load());
    },
    getState() {
      return state;
    },
    /**
     * Replace the state with fn(state), save only the listed keys, then re-render.
     * With { silent: true } the screen is not re-rendered (used while typing in a field,
     * so the field keeps focus and a tap on a nearby button isn't lost).
     * A failed save is reported to onSaveError handlers; the change stays on screen.
     */
    async update(fn, keys, opts = {}) {
      state = fn(state);
      if (!opts.silent) notify();
      try {
        await save(state, keys);
      } catch (e) {
        errorHandlers.forEach((h) => h(e));
      }
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    onSaveError(fn) {
      errorHandlers.add(fn);
    },
  };
  return store;
}

const appStore = createStore({ load: loadAll, save: saveKeys });

export const init = () => appStore.init();
export const reload = () => appStore.reload();
export const getState = () => appStore.getState();
export const update = (fn, keys, opts) => appStore.update(fn, keys, opts);
export const subscribe = (fn) => appStore.subscribe(fn);
export const onSaveError = (fn) => appStore.onSaveError(fn);
