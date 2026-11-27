import assert from 'node:assert/strict';
import { types } from '../dist/data.js';
import {
  BOIL_MS,
  Frame,
  H,
  POT_STOVE,
  POT_TABLE,
  POUR_SECONDS,
  PREP_SECONDS,
  W,
  brewPalettes,
  createBrewScene,
  hex,
} from '../dist/brew-pixel.js';

const step = (scene, seconds, now = () => 0) => {
  for (let t = 0; t < seconds; t += 1 / 30) scene.update(1 / 30, now());
};
const count = (scene, kind) => scene.state.particles.filter((p) => p.kind === kind).length;
const frame = new Frame(W, H);
const colorCount = (rgb) => {
  scene.render(frame);
  let n = 0;
  for (let i = 0; i < frame.d.length; i += 4)
    if (frame.d[i] === rgb[0] && frame.d[i + 1] === rgb[1] && frame.d[i + 2] === rgb[2]) n++;
  return n;
};

// 九种茶都有独立配色
assert.deepEqual(Object.keys(brewPalettes).sort(), [...types].sort());
assert.equal(new Set(types.map((t) => brewPalettes[t].liquor)).size, types.length);

let scene = createBrewScene();
const s = scene.state;
scene.select('绿茶');
assert.equal(s.phase, 'prep');
assert.deepEqual([s.pot.x, s.pot.y], [POT_TABLE.x, POT_TABLE.y]);

// 1. 开盖 → 投茶 → 注水 → 移上炉
step(scene, 0.9);
assert(s.lid.dx < -10 && s.lid.dy < -6, 'lid should be lifted off');
step(scene, 0.6);
assert(count(scene, 'leaf') > 0, 'leaves should fall into the pot');
step(scene, 1.8);
assert.equal(s.content, 2, 'water should be added');
assert(s.ladle, 'bamboo ladle pours the water');
assert(s.stream?.water, 'water stream into the pot');
step(scene, 1.4);
assert.equal(s.ladle, null);
assert.equal(s.phase, 'prep');
step(scene, PREP_SECONDS - 4.7 + 0.1);
assert.equal(s.phase, 'ready');
assert.deepEqual([s.pot.x, s.pot.y], [POT_STOVE.x, POT_STOVE.y]);
assert.equal(s.lid.dy, 0);

// 2. 炭火燃烧，冒烟与火星
step(scene, 4);
assert(s.fire > 0.95);
assert(count(scene, 'smoke') > 0, 'stove should smoke');
assert(colorCount(hex('#ffd35c')) > 0, 'fire should be visible');

// 3. 计时中：最后 3 秒前不沸腾，进入最后 3 秒后壶嘴冒汽、壶盖跳动
let clock = 0;
const now = () => clock;
scene.timer({ running: true, endAt: 10_000 });
clock = 5000;
step(scene, 1, now);
assert.equal(s.boil, 0);
assert.equal(count(scene, 'steam'), 0);
clock = 10_000 - BOIL_MS + 500;
let lidMoves = new Set();
for (let i = 0; i < 60; i++) {
  scene.update(1 / 30, clock);
  lidMoves.add(`${s.lid.dy}:${s.lid.ang.toFixed(2)}`);
}
assert(s.boil > 0.4, 'kettle should boil in the last 3 seconds');
assert(count(scene, 'steam') > 10, 'steam rises from spout and lid');
assert(lidMoves.size > 4, 'lid should rattle');
assert(Math.min(...[...lidMoves].map((v) => Number(v.split(':')[0]))) < 0, 'lid is pushed up');

// 暂停时保持沸腾状态，不再按真实时间推进
scene.timer({ running: false, remaining: 1 });
scene.update(1 / 30, 99_999);
assert(s.boil > 0.4);

// 4. 计时结束：倒茶入杯 → 回炉 → 熄火
scene.timer({ running: false, remaining: 0 });
scene.finish();
assert.equal(s.phase, 'pour');
step(scene, 1.6);
assert(s.pot.ang > 0.5, 'pot tilts to pour');
assert(s.stream && !s.stream.water, 'tea stream');
step(scene, 2.2);
assert.equal(s.cup, 1);
assert(colorCount(hex(brewPalettes.绿茶.liquor)) > 0, 'cup holds the selected tea colour');
step(scene, POUR_SECONDS - 3.8 + 0.1);
assert.equal(s.phase, 'out');
assert.deepEqual([s.pot.x, s.pot.y, s.pot.ang], [POT_STOVE.x, POT_STOVE.y, 0]);
assert.equal(s.boil, 0);
step(scene, 3.2);
assert.equal(s.phase, 'done');
assert.equal(s.fire, 0, 'fire is out');
assert.equal(colorCount(hex('#ffd35c')), 0);
assert.equal(s.cup, 1, 'tea stays in the cup');

// 5. 换茶重新触发，杯子清空、炉火复燃、茶汤换色
scene.select('红茶');
assert.equal(s.phase, 'prep');
assert.equal(s.cup, 0);
assert.equal(s.fireTarget, 1);
step(scene, PREP_SECONDS + 0.2);
assert.equal(s.phase, 'ready');

// 计时在准备动画尚未完成时就结束：放上炉后立即出汤
scene = createBrewScene();
scene.select('白茶');
scene.finish();
step(scene, PREP_SECONDS + 0.2);
assert.equal(scene.state.phase, 'pour');

// 减少动态效果：直接给出终态画面，不生成粒子
scene = createBrewScene({ still: () => true });
scene.select('黑茶');
scene.settle(0);
assert.equal(scene.state.phase, 'ready');
assert.equal(scene.state.particles.length, 0);
scene.finish();
scene.settle(0);
assert.equal(scene.state.phase, 'done');
assert.equal(scene.state.cup, 1);

console.log('PASS: brew pixel scene — nine palettes, prep, boil in last 3s, pour, fire out, retrigger, reduced motion.');
