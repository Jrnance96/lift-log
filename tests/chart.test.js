import { suite, eq, ok } from './harness.js';
import { lineChartSvg } from '../js/lib/chart.js';
const test = suite('chart');

const OPTS = { width: 320, height: 160, unit: 'lb' };
const count = (s, re) => (s.match(re) || []).length;
const clean = (s) => ok(!/NaN|Infinity/.test(s), 'found NaN/Infinity');

test('empty shows placeholder', () => { const s = lineChartSvg([], OPTS); ok(s.startsWith('<svg')); ok(s.includes('No data yet')); });
test('series with no points shows placeholder', () => ok(lineChartSvg([{ label: 'Top set', points: [] }], OPTS).includes('No data yet')));
test('one point draws a dot, no line', () => {
  const s = lineChartSvg([{ label: 'Top set', points: [{ x: 1, y: 30 }] }], OPTS);
  clean(s); eq(count(s, /<circle/g), 1); eq(count(s, /<polyline/g), 0);
});
test('two series draw two lines', () => {
  const pts = [{ x: 1, y: 30 }, { x: 2, y: 32.5 }];
  const s = lineChartSvg([{ label: 'Top set', points: pts }, { label: 'Est. 1RM', points: pts.map((p) => ({ ...p, y: p.y * 1.3 })) }], OPTS);
  clean(s); eq(count(s, /<polyline/g), 2); ok(s.includes('class="s0"')); ok(s.includes('class="s1"'));
});
test('flat values stay finite and labelled', () => {
  const s = lineChartSvg([{ label: 'Top set', points: [{ x: 1, y: 30 }, { x: 2, y: 30 }] }], OPTS);
  clean(s); ok(s.includes('lb'));
});
test('same x everywhere stays finite', () => clean(lineChartSvg([{ label: 'a', points: [{ x: 5, y: 1 }, { x: 5, y: 2 }] }], OPTS)));
