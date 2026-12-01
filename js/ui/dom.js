// Small DOM helpers shared by the screens.

/**
 * Create an element. attrs: class, on<event> handlers, boolean/string attributes, or dataset via data-*.
 * Children: strings, nodes, arrays, or null/false (skipped).
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function fmtWeight(n, units) {
  return n === null || n === undefined ? '—' : `${n} ${units}`;
}

export function fmtDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

let toastTimer = null;
export function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) {
    el = h('div', { id: 'toast', role: 'status' });
    document.body.append(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/** Share text via the Android share sheet, falling back to the clipboard. */
export async function shareText(text, copiedMsg) {
  if (navigator.share) {
    try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast(copiedMsg);
  } catch {
    showCopyDialog(text);
  }
}

/** Last resort: show the text selected in a dialog so it can be copied by hand. */
function showCopyDialog(text) {
  const area = h('textarea', { readonly: true, 'aria-label': 'Text to copy' });
  area.value = text;
  const dlg = h('dialog', {},
    h('h3', {}, 'Copy this text'),
    h('p', { class: 'muted small' }, 'Long-press to select all and copy, then paste it into Claude.'),
    area,
    h('button', { class: 'block', style: 'margin-top:12px', onclick: () => dlg.close() }, 'Done'));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  area.select();
}
