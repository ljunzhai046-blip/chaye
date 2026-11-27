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
          <div class="season-strips spirit-strips ${chapter.cards ? '' : 'botanical-strips'}" style="--entry-count:${chapter.entries.length}">${chapter.entries.map(cardMarkup).join('')}</div>
          ${treeMarkup(chapter, index)}
        </div>
        <div class="chapter-end"><span>${english ? `Tea spirits / ${chapter.entries.length} ${t(chapter.name).toLowerCase()} entries` : `茶魂长卷 / ${chapter.entries.length} 味${chapter.name}`}</span><a href="#${teaChapters[index + 1]?.id || 'brew'}">${teaChapters[index + 1] ? (english ? `Next · ${t(teaChapters[index + 1].name)}` : `下一卷 · ${teaChapters[index + 1].name}`) : t('查看冲泡参考')} ↗</a></div>
      </div>
    </section>`).join('');
  localize(root);
  startTeaScenes(root);
  mountTeaTrees(root);
  installCardHover(root);

  document.querySelector('.chapter-nav a[href="#brew"]').insertAdjacentHTML('beforebegin',
    teaChapters.map(({ id, name }) => `<a href="#${id}"><span>${t(name)}</span><i></i></a>`).join(''),
  );
}
