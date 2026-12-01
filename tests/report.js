// Shows the summary on the page and, when ?report= is set, POSTs it to the
// headless runner synchronously (so it lands before Firefox exits).
export function show(lines) {
  const out = document.getElementById('out');
  out.textContent = lines.join('\n');
  out.className = lines[0].endsWith('FAIL 0') ? 'pass' : 'fail';
  console.log(lines.join('\n'));
  if (new URLSearchParams(location.search).get('report')) {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', './__report', false);
    try { xhr.send(lines.join('\n')); } catch { /* runner gone */ }
  }
}
