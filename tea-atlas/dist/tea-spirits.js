import { english, t, localize } from './locale.js';
import { spiritDetailUrl, teaChapters } from './tea-spirit-data.js';
import { teaDisplayName } from './tea-labels.js';
import { sceneMarkup, startTeaScenes } from './tea-scenes.js';
import { TREE_SPECS, mountTeaTrees } from './pixel-tea-tree.js';
import { slips, teaBooks } from './tea-slip-data.js';
import { installCardHover } from './tea-card-hover.js';

// 像素茶树区：奇数卷卡列挤向左、茶树在右（只能向左吹）；偶数卷相反。
function treeMarkup(chapter, index) {
  const spec = TREE_SPECS[chapter.id];
  if (!spec) return '';
  const wind = index % 2 === 0 ? -1 : 1;
  const way = wind > 0 ? '右' : '左';
  const direction = wind > 0 ? 'right' : 'left';
  const englishHint = `${t(chapter.name)} tree (${t(spec.name)}, ${t(spec.form)}). Click or press Enter to shake leaves loose. Drag or press the ${direction} arrow to blow wind.`;
  return `<div class="tea-tree-zone" data-tree="${chapter.id}" data-wind="${wind}" data-name="${chapter.name}" role="button" tabindex="0"
    aria-label="${english ? englishHint : `${chapter.name}茶树（${spec.name}，${spec.form}）：点击抖落茶叶；按住拖动让茶树弯曲，向${way}远拖起大风吹落叶子。键盘：回车抖落，方向键${way}吹风`}"></div>`;
}

function cardMarkup(tea) {
  const href = spiritDetailUrl(tea.name);
  const complete = slips.every(([id]) => teaBooks[tea.name]?.[id]?.paragraphs?.some(text => text.trim()));
  const record = complete ? ' data-record-complete aria-description="五简已录全"' : '';
  if (tea.image) {
    return `
      <a class="season-strip spirit-card" data-tea="${tea.name}"${record} href="${href}">
        <span class="spirit-card-name">${teaDisplayName(tea.name)}</span>
        <img src="${tea.image}" width="640" height="1408" loading="lazy" decoding="async" alt="" />
      </a>`;
  }
  return `
    <a class="season-strip spirit-placeholder" data-tea="${tea.name}"${record} href="${href}">
      <svg aria-hidden="true" viewBox="0 0 220 360"><use href="#tea-sprig" /></svg>
      <h3>${teaDisplayName(tea.name)}</h3>
      <b aria-hidden="true">↗</b>
    </a>`;
}

function pagerMarkup(chapter) {
  if (chapter.volumes.length < 2) return '';
  return `<div class="volume-pager">
    <button type="button" data-step="-1" aria-controls="cards-${chapter.id}">${english ? 'Previous' : '上一卷'}</button>
    <button type="button" data-step="1" aria-controls="cards-${chapter.id}">${english ? 'Next volume' : '下一卷'} <b aria-hidden="true">→</b></button>
  </div>`;
}

// 换卷只更新卡列和卷标，背景、茶树、章节导航继续沿用同一组节点。
function showVolume(section, chapter, number) {
  const entries = chapter.volumes[number - 1];
  const grid = section.querySelector('.spirit-strips');
  grid.classList.toggle('botanical-strips', entries.every(entry => !entry.image));
  grid.style.setProperty('--entry-count', entries.length);
  grid.innerHTML = entries.map(cardMarkup).join('');
  localize(grid);
  section.dataset.volume = number;
  section.querySelector('.volume-status').textContent = english
    ? `Volume ${number} / ${chapter.volumes.length} · ${chapter.entries.length} teas`
    : `第 ${number} / ${chapter.volumes.length} 卷 · 共 ${chapter.entries.length} 味`;
  if (chapter.volumes.length > 1) {
    section.querySelector('[data-step="-1"]').disabled = number === 1;
    section.querySelector('[data-step="1"]').disabled = number === chapter.volumes.length;
  }
}

export function renderTeaChapters() {
  // 卡槽高低错落（奇数卷左起、偶数卷右起，见 design.css），数据统一从茶类名录读取。
  // 每卷的循环动效小景由 tea-scenes.js 生成，位于内容层之下。
  const root = document.querySelector('#tea-chapters');
  root.innerHTML = teaChapters.map((chapter, index) => `
    <section class="season-chapter chapter" id="${chapter.id}"
      style="--season-ink:${chapter.ink}; --chapter-paper:${chapter.paper}; --chapter-cursor:url('${chapter.cursor}') 3 3; --chapter-bg:url('${chapter.background}')"
      aria-labelledby="title-${chapter.id}">
      <svg class="chapter-mountains" aria-hidden="true"><use href="#mountains" /></svg>
      ${sceneMarkup(chapter.id)}
      <div class="season-inner wrap">
        <span class="season-watermark" aria-hidden="true">${chapter.name[0]}</span>
        <div class="season-copy">
          <div><span class="season-index">CHAYE / ${String(index + 1).padStart(2, '0')}</span><h2 id="title-${chapter.id}">${t(chapter.name)}</h2></div>
          ${chapter.subtitle ? `<p class="season-subtitle">${t(chapter.subtitle)}</p>` : ''}
        </div>
        <div class="spirit-stage">
          <div class="season-strips spirit-strips" id="cards-${chapter.id}"></div>
          ${treeMarkup(chapter, index)}
        </div>
        <div class="chapter-end">
          <span class="volume-status" aria-live="polite" aria-atomic="true"></span>
          ${pagerMarkup(chapter)}
          <a href="#${teaChapters[index + 1]?.id || 'brew'}">${teaChapters[index + 1] ? (english ? `Explore ${t(teaChapters[index + 1].name)}` : `前往${teaChapters[index + 1].name}`) : t('查看冲泡参考')} ↗</a>
        </div>
      </div>
    </section>`).join('');
  localize(root);
  const params = new URLSearchParams(location.search);
  for (const chapter of teaChapters) {
    const section = document.getElementById(chapter.id);
    const initial = Number(params.get(chapter.id));
    const valid = Number.isInteger(initial) && initial >= 1 && initial <= chapter.volumes.length;
    showVolume(section, chapter, valid ? initial : 1);
    section.querySelector('.volume-pager')?.addEventListener('click', event => {
      const button = event.target.closest('button[data-step]');
      if (!button || button.disabled) return;
      const number = Number(section.dataset.volume) + Number(button.dataset.step);
      showVolume(section, chapter, number);

      // 将各茶类的卷号记入本页地址，刷新和浏览器返回时都能找到原卷。
      const url = new URL(location.href);
      if (number === 1) url.searchParams.delete(chapter.id);
      else url.searchParams.set(chapter.id, number);
      url.hash = chapter.id;
      history.replaceState(history.state, '', url);

      const first = section.querySelector('.season-strip');
      first.focus({ preventScroll: true });
      if (first.getBoundingClientRect().bottom <= 0) {
        first.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
    });
  }
  startTeaScenes(root);
  mountTeaTrees(root);
  installCardHover(root);

  document.querySelector('.chapter-nav a[href="#brew"]').insertAdjacentHTML('beforebegin',
    teaChapters.map(({ id, name }) => `<a href="#${id}"><span>${t(name)}</span><i></i></a>`).join(''),
  );
}
