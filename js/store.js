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
 * With { silent: true } the screen is not re-rendered (used while typing in a field,
 * so the field keeps focus and a tap on a nearby button isn't lost).
 * @param {(s: State) => State} fn
 * @param {(keyof State)[]} keys
 * @param {{silent?: boolean}} [opts]
 */
export async function update(fn, keys, opts = {}) {
  state = fn(state);
  if (!opts.silent) listeners.forEach((l) => l(state));
  await saveKeys(state, keys);
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
