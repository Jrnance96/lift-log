// Tiny in-browser test harness. Each test file starts with
//   const test = suite('<file name>');
// and is imported from tests/all.js. Tests are synchronous so the whole run
// finishes before the page's load event (the headless runner relies on that).
const registered = [];

export function suite(file) {
  return (name, fn) => registered.push({ file, name, fn });
}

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

/** Run registered tests (optionally one file) and return summary lines. */
export function runAll(only) {
  const results = registered
    .filter((t) => !only || t.file === only)
    .map(({ file, name, fn }) => {
      try { fn(); return { file, name, pass: true }; }
      catch (e) { return { file, name, pass: false, error: e.message }; }
    });
  const failed = results.filter((r) => !r.pass);
  return [`PASS ${results.length - failed.length} / FAIL ${failed.length}`,
    ...failed.map((r) => `FAIL ${r.file} › ${r.name}: ${r.error}`)];
}
