import { h } from './dom.js';

export function render(root) {
  root.append(h('h1', {}, 'programs'), h('p', { class: 'muted' }, 'Coming soon.'));
}
