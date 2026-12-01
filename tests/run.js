import './all.js';
import { runAll } from './harness.js';
import { show } from './report.js';

window.reported = true;
const params = new URLSearchParams(location.search);
show(runAll(params.get('only')));
