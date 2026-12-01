import { suite, eq } from './harness.js';
const test = suite('weights');
import { gridWeights, snapDown, snapNearest, stepUp, dropTen, epley } from '../js/lib/weights.js';

const EQ = { min: 5, max: 55, step: 2.5 };

test('grid has 21 weights 5..55', () => { const g = gridWeights(EQ); eq(g.length, 21); eq(g[0], 5); eq(g[20], 55); });
test('snapDown floors to grid', () => { eq(snapDown(33, EQ), 32.5); eq(snapDown(32.5, EQ), 32.5); });
test('snapDown clamps typos', () => { eq(snapDown(325, EQ), 55); eq(snapDown(1, EQ), 5); });
test('snapNearest', () => { eq(snapNearest(29.25, EQ), 30); eq(snapNearest(9, EQ), 10); });
test('stepUp', () => { eq(stepUp(30, EQ), 32.5); eq(stepUp(55, EQ), 55); });
test('dropTen at least one step', () => { eq(dropTen(32.5, EQ), 30); eq(dropTen(10, EQ), 7.5); eq(dropTen(5, EQ), 5); eq(dropTen(55, EQ), 50); });
test('epley', () => { eq(epley(30, 10), 40); eq(epley(30, 13), null); eq(epley(null, 8), null); });
