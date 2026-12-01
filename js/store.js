// The app's single in-memory State, persisted to IndexedDB key by key.

import { loadAll, saveKeys } from './db.js';
import { hydrateState, defaultState } from './lib/session.js';

/** @typedef {import('./lib/types.js').State} State */

let state = defaultState();
const listeners = new Set();

export async function init() {
  state = hydrateState(await loadAll());
  return state;
}

export function getState() {
  return state;
}

/**
 * Replace the state with fn(state), save only the listed keys, then re-render.
 * @param {(s: State) => State} fn
 * @param {(keyof State)[]} keys
 */
export async function update(fn, keys) {
  state = fn(state);
  listeners.forEach((l) => l(state));
  await saveKeys(state, keys);
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
