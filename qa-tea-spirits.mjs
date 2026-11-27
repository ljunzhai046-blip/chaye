import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
const require = createRequire(new URL('./.qa-tools/package.json', import.meta.url));
const { JSDOM } = require('jsdom');
const read = (name) => readFile(new URL(`./tea-atlas/dist/${name}`, import.meta.url), 'utf8');

function useDocument(html, url) {
  const dom = new JSDOM(html, { url, pretendToBeVisual: true });
  globalThis.window = dom.window;
  dom.window.matchMedia = () => ({ matches: false, addEventListener() {} });
  for (const key of ['document', 'history', 'location']) globalThis[key] = dom.window[key];
  return dom;
}

const home = useDocument(await read('index.html'), 'http://localhost:4173/#green-tea');
const seen = [];
let arrivedAtChapter = false;
window.HTMLElement.prototype.scrollIntoView = function () {
  arrivedAtChapter = this.id === 'green-tea';
};
globalThis.requestAnimationFrame = (callback) => callback();
window.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.IntersectionObserver = class { observe(element) { seen.push(element.id); } };
globalThis.fetch = async () => ({ ok: true, json: async () => JSON.parse(await read('assets/china.json')) });
await import('./tea-atlas/dist/app.js');
assert.equal(document.querySelectorAll('.chapter-nav a').length, 12);
assert.equal(document.querySelectorAll('#tea-chapters > section').length, 9);
assert.equal(document.querySelector('#knowledge'), null);
assert.equal(document.querySelectorAll('.province-path').length, 34);
assert.equal(document.querySelectorAll('.spirit-card img').length, 24);
assert.equal(document.querySelectorAll('.spirit-placeholder').length, 17);
for (const section of document.querySelectorAll('#tea-chapters > section')) {
  const bg = section.style.getPropertyValue('--chapter-bg');
  assert.equal(bg, `url('assets/tea-backgrounds/${section.id}.jpg')`, `${section.id} 背景未对应`);
  await readFile(new URL(`./tea-atlas/dist/assets/tea-backgrounds/${section.id}.jpg`, import.meta.url));
}
// 每卷动效小景：名称与位置对应，装饰层对读屏隐藏，且位于内容层之前（内容在其上）。
const expectedScenes = {
  'green-tea': ['swallow:tl'], 'red-tea': ['ginkgo:tr'], 'puer-tea': ['snow:tr', 'dragonfly:bl'],
  'oolong-tea': ['rose:tr'], 'white-tea': ['lotus:bl'], 'rock-tea': ['pine:br', 'osmanthus:tl'],
  'yellow-tea': ['willow:tl'], 'dark-tea': ['plum:tr'], 'flower-tea': ['jasmine:bl'],
};
for (const [id, list] of Object.entries(expectedScenes)) {
  const scenes = [...document.querySelectorAll(`#${id} > .tea-scene`)];
  assert.deepEqual(scenes.map((s) => `${s.dataset.scene}:${[...s.classList].find((c) => c.startsWith('tea-scene--')).slice('tea-scene--'.length)}`), list, `${id} 动效小景不符`);
  for (const scene of scenes) {
    assert.equal(scene.getAttribute('aria-hidden'), 'true');
    assert(scene.querySelector('svg'), `${id} 缺少 SVG`);
    assert(scene.compareDocumentPosition(document.querySelector(`#${id} .season-inner`)) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  }
}
assert.equal(document.querySelectorAll('#puer-tea animateMotion[data-land]').length, 1, '蜻蜓落点路径缺失');
assert.equal(document.querySelectorAll('#green-tea animateMotion').length, 3, '应有三只燕子');
assert.equal(document.querySelectorAll('#white-tea animateMotion').length, 3, '应有三尾游鱼');
// 每个小景里引用的渐变（url(#id)）都必须在同一 SVG 中定义，避免雪花、花瓣因引用缺失而不显示。
for (const art of document.querySelectorAll('.tea-scene svg')) {
  const refs = new Set([...art.outerHTML.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]));
  for (const ref of refs) assert(art.querySelector(`[id="${ref}"]`), `${art.parentElement.dataset.scene} 引用了不存在的 #${ref}`);
}
// 像素茶树区：九卷各一棵，奇数卷茶树在右只能向左吹，偶数卷相反；画布在进入视口前不创建。
const zones = [...document.querySelectorAll('#tea-chapters .spirit-stage > .tea-tree-zone')];
assert.equal(zones.length, 9, '每卷应有一个茶树区');
zones.forEach((zone, i) => {
  assert.equal(zone.closest('section').id, zone.dataset.tree);
  assert.equal(Number(zone.dataset.wind), i % 2 === 0 ? -1 : 1, `${zone.dataset.tree} 风向错误`);
  assert.equal(zone.getAttribute('role'), 'button');
  assert.equal(zone.tabIndex, 0);
  assert.equal(zone.previousElementSibling.classList.contains('spirit-strips'), true);
});
assert.equal(document.querySelectorAll('.tea-tree-canvas').length, 0, '茶树画布应在进入视口后再创建');
// 九种茶树的生成：确定性、树形各异、品种特征。
const { TREE_SPECS, buildTree, fitTree } = await import('./tea-atlas/dist/pixel-tea-tree.js');
assert.equal(Object.keys(TREE_SPECS).length, 9);
// 高度系数：每个品种都有，灌木矮于乔木。
for (const [id, spec] of Object.entries(TREE_SPECS)) assert(spec.height > 0 && spec.height <= 1, `${id} 缺少高度系数`);
assert(Math.max(TREE_SPECS['green-tea'].height, TREE_SPECS['oolong-tea'].height) < Math.min(TREE_SPECS['puer-tea'].height, TREE_SPECS['white-tea'].height), '灌木应比乔木矮');
const shapes = {};
for (const [id, spec] of Object.entries(TREE_SPECS)) {
  const a = buildTree(spec, 150, 7);
  const b = buildTree(spec, 150, 7);
  assert.equal(JSON.stringify(a.bbox), JSON.stringify(b.bbox), `${id} 生成不确定`);
  assert(a.nodes.length > 20 && a.leaves.length > 500, `${id} 枝叶过少：${a.nodes.length}/${a.leaves.length}`);
  assert(a.leaves.every((l) => l.y < 0), `${id} 叶子不应长到地下`);
  const fit = fitTree(spec, 110, 150, 7);
  assert(fit.bbox.width <= 112 && fit.bbox.height <= 152, `${id} 缩放后超出区域：${fit.bbox.width}×${fit.bbox.height}`);
  shapes[id] = Math.round((a.bbox.width / a.bbox.height) * 100) / 100;
}
assert.equal(new Set(Object.values(shapes)).size, 9, `九种树形宽高比应各不相同：${JSON.stringify(shapes)}`);
assert(shapes['oolong-tea'] > shapes['yellow-tea'], '铁观音应比君山种更开张');
assert(buildTree(TREE_SPECS['rock-tea'], 150, 7).rock.length > 100, '大红袍应长在岩石上');
assert(buildTree(TREE_SPECS['white-tea'], 150, 7).leaves.filter((l) => l.color === '#f3f3ec').length > 20, '福鼎大白应有银毫');
assert(buildTree(TREE_SPECS['flower-tea'], 150, 7).leaves.filter((l) => l.color === '#fbfaf1').length > 20, '花茶应有茉莉');
assert(buildTree(TREE_SPECS['dark-tea'], 150, 7).leaves.filter((l) => l.color === '#f4f6f8').length > 10, '黑茶（冬景）应有积雪');
assert(seen.includes('flower-tea') && !seen.includes('knowledge'));
assert(arrivedAtChapter);
const greenLink = document.querySelector('#green-tea .spirit-card').href;
const rockLink = document.querySelector('#rock-tea .spirit-placeholder').href;
home.window.close();

const detailPage = await read('tea-detail.html');
globalThis.ResizeObserver = class { observe() {} };
const green = useDocument(detailPage, greenLink);
await import('./tea-atlas/dist/tea-detail.js?green');
assert.equal(document.querySelector('h1').textContent, '西湖龙井');
assert(document.querySelector('#spirit-art img').src.includes(encodeURIComponent('西湖龙井')));
assert.equal(document.querySelector('#spirit-back').hash, '#green-tea');
assert.equal(document.querySelectorAll('.dial-card:not(.is-center)').length, 5);
assert.equal(document.querySelectorAll('#slip-shelf a').length, 5);
green.window.close();

const rock = useDocument(detailPage, rockLink);
await import('./tea-atlas/dist/tea-detail.js?rock');
assert.equal(document.querySelector('h1').textContent, '武夷岩茶');
assert.equal(document.querySelector('.is-center .botanical-card').textContent, '武夷岩茶');
assert.equal(document.querySelector('#spirit-back').hash, '#rock-tea');
rock.window.close();
console.log('PASS: chapters, nav, portraits, placeholders, independent detail pages and return anchors.');
