// Tiny in-browser test harness: test(), eq(), deepEq(), ok(), throws().
const results = [];
const queue = [];

export function test(name, fn) { queue.push({ name, fn }); }

function fail(msg) { throw new Error(msg); }
const show = (v) => JSON.stringify(v);

export function eq(actual, expected, msg = '') {
  if (actual !== expected) fail(`${msg} expected ${show(expected)}, got ${show(actual)}`.trim());
}
export function deepEq(actual, expected, msg = '') {
  if (show(actual) !== show(expected)) fail(`${msg} expected ${show(expected)}, got ${show(actual)}`.trim());
}
export function ok(value, msg = 'expected truthy') { if (!value) fail(msg); }
export function throws(fn, msg = 'expected an error') {
  try { fn(); } catch { return; }
  fail(msg);
}

export async function runQueued(file) {
  while (queue.length) {
    const { name, fn } = queue.shift();
    try { await fn(); results.push({ file, name, pass: true }); }
    catch (e) { results.push({ file, name, pass: false, error: e.message }); }
  }
}
export function getResults() { return results; }
