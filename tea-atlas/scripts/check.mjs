import assert from 'node:assert/strict';
import { englishText, matchLanguage } from '../dist/locale.js';
import { englishTeaNames } from '../dist/tea-catalogue.js';
import { teaBooks } from '../dist/tea-slip-data.js';
import { readFile } from 'node:fs/promises';
import { provinces, teas, types, profiles, matchTeas, articles } from '../dist/data.js';
import { exploreTypes, exploreColors, teaFamily, orbitLayout } from '../dist/explore.js';
import { spiritDetailUrl, spiritEntries, teaChapters } from '../dist/tea-spirit-data.js';
assert.equal(matchLanguage(['fr-CA', 'zh-Hant-TW', 'en']), 'zh');
assert.equal(matchLanguage(['en-GB', 'zh-CN']), 'en');
assert.equal(matchLanguage(['de', 'ja-JP']), 'en');
assert.equal(matchLanguage([]), 'en');
assert(matchTeas({ query: 'Xinyang Maojian' }).some(tea => tea.name === '信阳毛尖'));
assert(matchTeas({ query: 'chestnut', province: '410000' }).some(tea => tea.name === '信阳毛尖'));
for (const tea of teas) {
  for (const key of ['name', 'region', 'desc']) {
    assert(tea.en?.[key]?.trim() && !/\p{Script=Han}/u.test(tea.en[key]), `Missing English ${key}: ${tea.name}`);
  }
}
for (const entry of spiritEntries) assert(englishTeaNames.get(entry.name), `Missing English card: ${entry.name}`);
const prose = [
  ...provinces.map(p => p.intro),
  ...Object.values(articles).flatMap(article => [article.title, article.tag, ...article.body.flat()]),
  ...Object.values(profiles).flatMap(p => [p.flavor, p.process]).filter(Boolean),
  ...Object.values(teaBooks).flatMap(book => Object.values(book).flatMap(slip => [slip.heading, ...slip.paragraphs, slip.source[0]])),
];
for (const line of prose) assert.notEqual(englishText(line), line, `Missing English translation: ${line}`);
const loadAsset = async name => JSON.parse(await readFile(new URL('../dist/assets/' + name, import.meta.url), 'utf8'));
const regionNames = await loadAsset('weather-names-en.json');
function checkRegionName(region) {
  assert(regionNames[region.name], `Missing English weather location: ${region.name}`);
  (region.cities ?? region.districts ?? []).forEach(checkRegionName);
}
(await loadAsset('weather-regions.json')).forEach(checkRegionName);
assert.equal(new Set(teas.map((t) => t.id)).size, teas.length, 'Tea IDs must be unique');
assert.equal(provinces.length, 20);
for (const t of teas) {
  assert(types.includes(t.type));
  assert(t.name && t.region && t.desc);
  assert(profiles[t.type]);
}
assert.equal(teas.find((t) => t.name === '安吉白茶').type, '绿茶');
assert.equal(teas.find((t) => t.name === '普洱熟茶').type, '黑茶');
assert(matchTeas({ type: '白茶', province: '350000' }).length >= 3);
assert.equal(matchTeas({ type: '红茶', province: '330000' }).length, 0);
assert.equal(matchTeas({ query: '横县茉莉花茶' })[0].name, '横州茉莉花茶');
assert.equal(matchTeas({ query: '<script>' }).length, 0);
const geo = JSON.parse(
  await readFile(new URL('../dist/assets/china.json', import.meta.url), 'utf8'),
);
assert.equal(geo.features.filter((f) => f.properties.name).length, 34);
for (const p of provinces)
  assert(geo.features.some((f) => String(f.properties.adcode) === p.adcode));
assert(geo.features.some((f) => f.properties.adcode === '100000_JD'));
assert.deepEqual(
  exploreTypes.map((t) => exploreColors[t]),
  ['#A7D894', '#D8B87E', '#82573D', '#9E3B32', '#E6EADB', '#AD604B'],
);
assert.equal(matchTeas({ type: '岩茶', province: '350000' }).length, 2);
assert(matchTeas({ type: '乌龙茶' }).every((t) => teaFamily(t) !== '岩茶'));
const puerCards = teaChapters.find(({ id }) => id === 'puer-tea').entries;
const puerCatalogue = matchTeas({ type: '普洱', province: '530000' });
assert.deepEqual(new Set(puerCatalogue.map(t => t.name)), new Set(puerCards.map(t => t.name)));
assert.equal(puerCatalogue.filter(t => t.type === '普洱生茶').length, 5);
assert.equal(matchTeas({ type: '普洱', query: '老班章' }).length, 1);
assert.equal(matchTeas({ query: '生普洱' }).length, 5);
assert.equal(matchTeas({ query: '熟普' }).length, 1);
assert.equal(matchTeas({ query: '（生）老班章' })[0].name, '老班章');
assert.equal(teas.find(t => t.name === '普洱熟茶').id, '530000-1');
assert(!matchTeas({ type: '黑茶' }).some(t => t.type === '普洱生茶'));
assert(!matchTeas({ type: '绿茶' }).some(t => t.type === '普洱生茶'));
assert.notEqual(profiles['普洱生茶'], profiles['黑茶']);
assert.equal(new Set(teaChapters.map(({ id }) => id)).size, 9);
assert.equal(new Set(spiritEntries.map(({ name }) => name)).size, spiritEntries.length);
assert.equal(spiritEntries.filter(({ image }) => Boolean(image)).length, 24);
for (const chapter of teaChapters) {
  if (chapter.cards) assert.equal(chapter.entries.length, 6);
  for (const entry of chapter.entries) {
    const url = new URL(spiritDetailUrl(entry.name), 'http://localhost/');
    assert.equal(url.searchParams.get('tea'), entry.name);
    if (entry.image) {
      const image = await readFile(new URL(`../dist/${entry.image}`, import.meta.url));
      if (entry.image.endsWith('.png')) {
        assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', entry.name);
      } else {
        assert(entry.image.endsWith('.webp'), entry.name);
        assert.equal(image.toString('ascii', 8, 12), 'WEBP', entry.name);
      }
    } else {
      assert(teas.some((tea) => tea.name === entry.name && teaFamily(tea) === chapter.name));
    }
  }
}
for (const width of [320, 390, 768, 1440])
  for (const point of [
    { x: 0, y: 0 },
    { x: width, y: 800 },
  ]) {
    const names = provinces.reduce(
      (a, p) => (p.teas.length > a.length ? p.teas.map((t) => t.name) : a),
      [],
    );
    const layout = orbitLayout(names, point, { width, height: 800 });
    layout.positions.forEach((p, i) => {
      const half = ([...names[i]].length * p.fontSize) / 2;
      assert(layout.center.x + p.x - half >= 0);
      assert(layout.center.x + p.x + half <= width);
      assert(layout.center.y + p.y >= 0 && layout.center.y + p.y <= 800);
    });
  }
console.log(
  `PASS: ${teas.length} teas, ${provinces.length} tea regions, 34 map regions; classification, combined filters, search, empty results, and geographic joins verified.`,
);
console.log(
  'PASS: nine tea chapters, 24 WebP/PNG portraits, named placeholder cards, detail URLs, and orbit bounds.',
);
