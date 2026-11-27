import assert from 'node:assert/strict';
import { pageStops, nextStop } from '../dist/chapter-scroll.js';
import { teaDisplayName } from '../dist/tea-labels.js';

const stops = pageStops([
  { top: 0, bottom: 900 },
  { top: 900, bottom: 3600 },
  { top: 3600, bottom: 4500 },
  { top: 4500, bottom: 4700 },
], 900, 3800);
assert.deepEqual(stops, [0, 900, 1800, 2700, 3600, 3800]);
assert.equal(nextStop(stops, 0, 1), 900);
assert.equal(nextStop(stops, 900, 1), 1800, 'Do not skip expanded catalogue content');
assert.equal(nextStop(stops, 2650, -1), 1800, 'Manual scrolling still finds the previous page');
assert.equal(nextStop(stops, 3800, 1), 3800);
assert.equal(nextStop(stops, 0, -1), 0);
assert.equal(teaDisplayName('老班章'), '（生）老班章');
assert.equal(teaDisplayName('普洱熟茶'), '（熟）普洱熟茶');
assert.equal(teaDisplayName('西湖龙井'), '西湖龙井');
console.log('PASS: page boundaries, long sections, reverse scrolling, page limits and puer labels.');
