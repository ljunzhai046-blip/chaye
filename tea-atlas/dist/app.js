import { english, t as tr, localize } from './locale.js';
import { types, colors, profiles, provinces, teas, featured, matchTeas, articles } from './data.js';
import {
  exploreTypes,
  extraTypes,
  exploreColors,
  teaFamily,
  matchesFamily,
  orbitLayout,
} from './explore.js';
import { renderTeaChapters } from './tea-spirits.js';
import { teaDisplayName } from './tea-labels.js';
import { installChapterScroll } from './chapter-scroll.js';
import { installChapterTransitions } from './chapter-transitions.js';
import { installBrewPixel } from './brew-pixel.js';

const $ = (s) => document.querySelector(s);
const state = { type: '', province: '', query: '', limit: 4, selected: '' };
const ns = 'http://www.w3.org/2000/svg';
let geo,
  tooltipTimer,
  toastTimer,
  timerInterval,
  timerEnd,
  remaining = 20,
  orbitFrame;
let orbitNames = [],
  orbitPoint = { x: 0, y: 0 };
const safe = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const badge = (type) =>
  `<span class="tea-badge" style="--tea-color:${exploreColors[type] || colors[type]}">${tr(type)}</span>`;
const provinceLabel = name => tr(name.replace(/省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区/g, ''));
const description = tea => english ? tea.en?.desc ?? tea.desc : tea.desc;
const regionLabel = tea => english ? tea.en?.region ?? tea.region : tea.region;
const pinIcon =
  '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16 8c0 4-6 9-6 9S4 12 4 8a6 6 0 1 1 12 0Z"/><circle cx="10" cy="8" r="2"/></svg>';

// 首屏和图鉴使用同一个茶类选项。空字符串代表“全部”。
function renderFilters() {
  const filterButton = (t) =>
    `<button class="type-btn ${state.type === t ? 'active' : ''}" data-filter="${t}" aria-pressed="${state.type === t}" style="--tea-color:${exploreColors[t] || '#70905f'}">${t ? '<i></i>' : ''}${tr(t || '全部')}</button>`;
  $('#type-filters').innerHTML = ['', ...exploreTypes].map(filterButton).join('');
  $('#extra-type-filters').innerHTML = extraTypes.map(filterButton).join('');
  $('#collection-filters').innerHTML = ['', ...exploreTypes, ...extraTypes]
    .map(filterButton)
    .join('');
  $('#filter-caption').textContent = state.type
    ? (english ? `${tr(state.type)} · Hover to explore` : `只寻${state.type} · 悬停查看对应名茶`)
    : tr('山河入盏，各有风味');
  $('#province-filter').innerHTML =
    '<option value="">' + tr('全部产区') + '</option>' +
    provinces
      .map((p) => `<option value="${p.adcode}">${tr(p.name)} · ${p.teas.length}</option>`)
      .join('');
  $('#province-filter').value = state.province;
}
function card(t) {
  return `<button class="tea-card" data-action="tea" data-id="${t.id}" aria-label="${english ? `View ${teaDisplayName(t.name)} (${tr(t.type)})` : `查看${teaDisplayName(t.name)}（${t.type}）详情`}">
<div class="tea-visual" style="--tea-water:${profiles[t.type].color}">${badge(teaFamily(t))}<div class="tea-cup" aria-hidden="true">
</div>
</div>
<h3>${teaDisplayName(t.name)}</h3>
<span class="tea-region">${pinIcon}${tr(t.province)} · ${regionLabel(t)}</span>
<p class="tea-desc">${description(t)}</p>
<span class="card-bottom">
<span>${tr(profiles[t.type].flavor)}</span><b>↗</b>
</span>
</button>`;
}
function renderCollection() {
  let results = matchTeas(state);
  if (!state.type && !state.province && !state.query)
    results = [
      ...featured.map((n) => teas.find((t) => t.name === n)),
      ...results.filter((t) => !featured.includes(t.name)),
    ];
  $('#tea-grid').innerHTML = results.length
    ? results.slice(0, state.limit).map(card).join('')
    : `<div class="empty-state">
<h3>这一味，还没遇见。</h3>
<p>试试“龙井”“福建”或“花香”，也可以回到地图寻找。</p>
<button class="button secondary" data-action="reset">清除筛选，重新寻茶 ↗</button>
</div>`;
  if (!results.length) localize($('#tea-grid'));
  $('#results-count').textContent = english ? `${results.length} ${results.length === 1 ? 'tea' : 'teas'} in the guide` : `已收录 ${results.length} 款茶`;
  $('#load-more').hidden = results.length <= state.limit;
  $('#reset-filters').hidden = !(state.type || state.province || state.query);
  const current = matchTeas({ type: state.type });
  $('#province-total').textContent = new Set(current.map((t) => t.adcode)).size;
  $('#tea-total').textContent = current.length;
}
function resetFilters() {
  hideTooltip();
  state.type = '';
  state.province = '';
  state.query = '';
  state.limit = 4;
  $('#tea-search').value = '';
  renderFilters();
  renderCollection();
  updateMap();
}
function selectType(type) {
  hideTooltip();
  state.type = type;
  state.limit = 8;
  renderFilters();
  renderCollection();
  updateMap();
}

// 地图投影及 SVG 边界。南海诸岛单独投影到右下角插图。
// 个别省名在 SVG 中偏移几格，避免放大字号后挤在一起。
const provinceLabelOffsets = {
  '130000': [7, -5], // 河北
  '140000': [-6, 7], // 山西
};

function project([lon, lat]) {
  return [(lon - 73) * 9.6 + 12, (54 - lat) * 11.5 + 23];
}
function insetProject([lon, lat]) {
  return [595 + (lon - 105) * 5.1, 420 + (23 - lat) * 5.1];
}
function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(ns, tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  return el;
}
function polygonPath(rings, projector) {
  return rings
    .map(
      (ring) =>
        ring
          .map(
            (p, i) =>
              `${i ? 'L' : 'M'}${projector(p)
                .map((v) => v.toFixed(1))
                .join(',')}`,
          )
          .join('') + 'Z',
    )
    .join('');
}
function renderMap() {
  const svg = $('#china-map');
  svg.innerHTML = '';
  const labels = [];
  for (const feature of geo.features) {
    const p = feature.properties,
      code = String(p.adcode),
      record = provinces.find((x) => x.adcode === code);
    const polygons =
      feature.geometry.type === 'MultiPolygon'
        ? feature.geometry.coordinates
        : [feature.geometry.coordinates];
    const main = polygons.filter((poly) => poly[0].some((c) => c[1] >= 18));
    const southern = polygons.filter((poly) => poly[0].every((c) => c[1] < 18));
    if (main.length && !p.name) {
      svg.append(
        svgEl('path', {
          d: main.map((r) => polygonPath(r, project)).join(''),
          fill: '#c5d1b0',
          stroke: '#a8b898',
          'stroke-width': '.6',
        }),
      );
    }
    if (main.length && p.name) {
      const path = svgEl('path', {
        d: main.map((r) => polygonPath(r, project)).join(''),
        'data-code': code,
        'data-name': p.name,
        class: 'province-path',
        tabindex: p.name ? '0' : '-1',
        role: 'button',
        'aria-label': `${p.name}，${record ? record.teas.length + '款名茶' : '暂未收录茶品'}`,
      });
      path.addEventListener('click', () => selectProvince(code, p.name));
      path.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectProvince(code, p.name);
        }
      });
      path.addEventListener('pointerenter', (e) => showTooltip(e, p, record));
      path.addEventListener('pointermove', moveTooltip);
      path.addEventListener('pointerleave', hideTooltip);
      path.addEventListener('focus', () => {
        const box = path.getBoundingClientRect();
        showTooltip(
          { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 },
          p,
          record,
        );
      });
      path.addEventListener('blur', hideTooltip);
      svg.append(path);
    }
    if (southern.length)
      svg.append(
        svgEl('path', {
          d: southern.map((r) => polygonPath(r, insetProject)).join(''),
          fill: '#c5d1b0',
          stroke: '#a8b898',
          'stroke-width': '.6',
        }),
      );
    if (p.name && (p.centroid || p.center)) {
      const [x, y] = project(p.centroid || p.center);
      let name = p.name.replace(/省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区/g, '');
      if (['香港', '澳门', '天津', '上海', '北京'].includes(name)) continue;
      const [dx, dy] = provinceLabelOffsets[code] ?? [0, 0];
      labels.push({ x: x + dx, y: y + dy, name, code, record });
    }
  }
  labels.forEach(({ x, y, name, record, code }) => {
    const label = svgEl('text', {
      x,
      y,
      'text-anchor': 'middle',
      class: `province-label ${record ? '' : 'no-tea'}`,
      'data-label-code': code,
    });
    label.textContent = tr(name);
    svg.append(label);
  });
  svg.append(
    svgEl('rect', { x: 592, y: 425, width: 83, height: 113, rx: 3, class: 'map-inset-border' }),
  );
  const insetLabel = svgEl('text', {
    x: 633,
    y: 551,
    'text-anchor': 'middle',
    class: 'map-inset-label',
  });
  insetLabel.textContent = tr('南海诸岛');
  svg.append(insetLabel);
  $('#map-loading').hidden = true;
  updateMap();
}

// 按选中的茶类重算各省数量，并用颜色区分有无收录。
function updateMap() {
  document.querySelectorAll('.province-path').forEach((path) => {
    const p = provinces.find((p) => p.adcode === path.dataset.code);
    const count = p?.teas.filter((t) => matchesFamily(t, state.type)).length || 0;
    path.style.fill = count
      ? count >= 7
        ? '#91AB79'
        : count >= 4
          ? '#A8BC8C'
          : count >= 2
            ? '#BACA9F'
            : '#CFD9BA'
      : '#E4E7D7';
    if (state.type && count)
      path.style.fill = state.type === '白茶' ? 'var(--map-white-tea)' : exploreColors[state.type];
    path.dataset.count = String(count);
    path.setAttribute('aria-label', english ? `${provinceLabel(path.dataset.name)}, ${count} ${state.type ? tr(state.type) + ' entries' : 'teas'}` : `${path.dataset.name}，${count}款${state.type || '名茶'}`);
    path.classList.toggle('selected', path.dataset.code === state.selected && count > 0);
  });
  document.querySelectorAll('.province-label').forEach((label) => {
    const province = document.querySelector(`[data-code="${label.dataset.labelCode}"]`);
    label.classList.toggle(
      'white-tea-match',
      state.type === '白茶' && Number(province?.dataset.count) > 0,
    );
  });
  $('#china-map').classList.toggle('white-tea-map', state.type === '白茶');
}

// 省份悬停：先生成茶名，再把文字分布在鼠标周围。
function showTooltip(event, feature, province) {
  if (event.pointerType === 'touch') return;
  clearTimeout(tooltipTimer);
  const list = province?.teas.filter((t) => matchesFamily(t, state.type)) || [];
  const orbit = $('#tea-orbit');
  orbitNames = list.length
    ? list.map((t) => teaDisplayName(t.name))
    : [state.type ? (english ? `No ${tr(state.type)} entries here yet` : `此地暂未收录${state.type}`) : tr('此地茶事，待续')];
  orbit.innerHTML = list.length
    ? list
        .map(
          (t, i) =>
            `<span class="orbit-name" data-family="${teaFamily(t)}" style="--tea-color:${exploreColors[teaFamily(t)]};animation-delay:${i * 20}ms">${safe(teaDisplayName(t.name))}</span>`,
        )
        .join('')
    : `<span class="orbit-name orbit-empty">${safe(orbitNames[0])}</span>`;
  $('#orbit-status').textContent =
    english ? `${provinceLabel(province?.name || feature.name)}: ${list.length ? orbitNames.join(', ') : tr('当前条件暂无收录')}` : `${province?.name || feature.name}：${list.length ? list.map((t) => `${teaDisplayName(t.name)}（${teaFamily(t)}）`).join('、') : '当前条件暂无收录'}`;
  moveTooltip(event);
  tooltipTimer = setTimeout(() => {
    orbit.hidden = false;
  }, 75);
}
function moveTooltip(e) {
  orbitPoint = { x: e.clientX, y: e.clientY };
  if (orbitFrame) return;
  orbitFrame = requestAnimationFrame(() => {
    const layout = orbitLayout(orbitNames, orbitPoint, { width: innerWidth, height: innerHeight });
    const orbit = $('#tea-orbit');
    orbit.style.transform = `translate3d(${layout.center.x}px,${layout.center.y}px,0)`;
    [...orbit.children].forEach((el, i) => {
      const p = layout.positions[i];
      if (p) {
        el.style.left = `${p.x}px`;
        el.style.top = `${p.y}px`;
        el.style.fontSize = `${p.fontSize}px`;
      }
    });
    orbitFrame = null;
  });
}
function hideTooltip() {
  clearTimeout(tooltipTimer);
  if (orbitFrame) cancelAnimationFrame(orbitFrame);
  orbitFrame = null;
  $('#tea-orbit').hidden = true;
}
function selectProvince(code, name) {
  hideTooltip();
  state.selected = code;
  updateMap();
  openProvince(code, name);
}

// 详情弹窗和分享用的地址片段。
function showDialog(html, route) {
  $('#dialog-content').innerHTML = html;
  localize($('#dialog-content'));
  if (!$('#detail-dialog').open) $('#detail-dialog').showModal();
  $('#detail-dialog').scrollTop = 0;
  if (route) history.pushState(null, '', `#${route}`);
}
function openProvince(code, name) {
  const p = provinces.find((x) => x.adcode === code),
    provinceName =
      p?.name ||
      name ||
      geo?.features.find((f) => String(f.properties.adcode) === code)?.properties.name ||
      '此产区';
  const list = p?.teas.filter((t) => matchesFamily(t, state.type)) || [];
  showDialog(
    `<div class="dialog-kicker">${english ? 'EXPLORE THE ORIGIN' : 'EXPLORE THE ORIGIN · 茶乡漫游'}</div>
<h2 class="dialog-title" id="dialog-title">${english ? `Teas of ${provinceLabel(provinceName)}` : `${provinceName}，一方茶香。`}</h2>
<p class="detail-summary">${p?.intro || '每个地方都有自己的饮茶故事。'}</p>
<p class="dialog-subtitle">${english ? `${list.length} local tea entries${state.type ? ' · ' + tr(state.type) : ''}` : `${state.type ? '当前筛选：' + state.type + ' · ' : ''}已收录 ${list.length} 款${state.type || '地方名茶'}`}</p>${
      list.length
        ? `<div class="detail-tea-list">${list
            .map(
              (
                t,
              ) => `<button class="detail-tea-row" data-action="tea" data-id="${t.id}">${badge(t.type)}<strong>${teaDisplayName(t.name)}</strong>
<span>↗</span>
</button>`,
            )
            .join('')}</div>
<div class="dialog-actions">
<button class="button primary" data-action="filter-province" data-id="${code}">在图鉴中浏览 ↗</button>
</div>`
        : `<div class="detail-empty">${p ? '这个产区暂未收录当前茶类，切换到全部茶类再看看。' : '本站暂未收录此地的代表茶品。这不等于当地完全没有种茶或制茶活动；名录会随资料核实逐步补充。'}</div>${p ? `<button class="button secondary" style="margin-top:20px" data-action="province-all" data-id="${code}">查看当地全部名茶</button>` : ''}`
    }`,
    'province/' + code,
  );
}
function openTea(id) {
  const t = teas.find((t) => t.id === id);
  if (!t) {
    notify('没有找到这款茶，试试在图鉴中搜索。');
    return;
  }
  const family = teaFamily(t);
  const brewType = Object.hasOwn(profiles, family) ? family : t.type;
  const profile = profiles[brewType],
    related = teas
      .filter((x) => x.id !== id && (x.adcode === t.adcode || x.type === t.type))
      .slice(0, 3);
  showDialog(
    `<div class="dialog-kicker">${english ? 'TEA FIELD NOTES' : 'TEA FIELD NOTES · 名茶图鉴'}</div>
<h2 class="dialog-title" id="dialog-title">${teaDisplayName(t.name)}</h2>${badge(t.type)}<p class="dialog-subtitle">⌖ ${tr(t.province)} · ${regionLabel(t)}</p>
<p class="detail-summary">${english ? `${description(t)}. A taste of ${tr(t.province)}.` : `${t.desc}。一杯茶，也是一次与${t.province}风土的相遇。`}</p>
<section class="detail-section">
<h3>一叶如何成茶</h3>
<p>${profiles[t.type].process}</p>
</section>
<section class="detail-section">
<h3>从这一泡开始</h3>
<p>${english ? `Try this starting point for brewing ${tr(brewType)} in a gaiwan. Adjust for the individual tea.` : `下面是${brewType}的盖碗冲泡参考起点，并非这款茶的固定标准。`}</p>
<div class="detail-params">
<div>建议水温<strong>${profile.temp}°C</strong>
</div>
<div>茶水用量<strong>${profile.weight}g / ${profile.water}ml</strong>
</div>
<div>首泡参考<strong>${profile.seconds} ${tr('秒')}</strong>
</div>
</div>
<p class="detail-note">茶叶嫩度、揉捻程度与器具会影响浸出速度；后续冲泡按滋味调整。</p>
</section>
<div class="dialog-actions">
<button class="button primary" data-action="brew" data-type="${brewType}">为这杯茶计时 ▷</button>
<button class="text-button" data-action="province" data-id="${t.adcode}">${english ? `More teas from ${tr(t.province)}` : `探索${t.province}更多名茶`} ↗</button>
</div>
<section class="detail-section">
<h3>下一味，也许你喜欢</h3>
<div class="detail-tea-list">${related
      .map(
        (
          r,
        ) => `<button class="detail-tea-row" data-action="tea" data-id="${r.id}">${badge(r.type)}<strong>${teaDisplayName(r.name)}</strong>
<span>↗</span>
</button>`,
      )
      .join('')}</div>
</section>`,
    'tea/' + id,
  );
}
function openArticle(id) {
  const a = articles[id];
  if (!a) return;
  showDialog(
    `<div class="dialog-kicker">TEA WISDOM · ${tr(a.tag)}</div>
<h2 class="dialog-title" id="dialog-title">${a.title}</h2>${a.body
      .map(
        ([heading, body]) => `<section class="detail-section">
<h3>${heading}</h3>
<p>${body}</p>
</section>`,
      )
      .join('')}${
      a.source
        ? `<section class="detail-section">
<p>分类参考：<a href="${a.source}" target="_blank" rel="noopener noreferrer">农业农村部 · 六大茶类</a>
</p>
</section>`
        : ''
    }`,
    'article/' + id,
  );
}
function openSources() {
  showDialog(
    `<div class="dialog-kicker">ABOUT CHAYE</div>
<h2 class="dialog-title" id="dialog-title">一叶知山川。</h2>
<p class="detail-summary">茶叶是一个面向好奇心的中国茶科普网站。先认识一片叶子，再慢慢找到自己喜欢的味道。</p>
<section class="detail-section">
<h3>名录与分类</h3>
<p>${english ? `The original catalogue draws on the Chinese Tea Education Website brief, with names and classifications checked. It currently lists ${teas.length} teas from ${provinces.length} growing regions. Some entries overlap, including Wuyi rock tea and Da Hong Pao. The count is not a tally of distinct cultivars or products.` : `初始名录依据所提供的《中国茶叶科普网站开发文档》整理，并修正名称与分类歧义。当前收录 ${provinces.length} 个产茶省区、${teas.length} 个名茶条目，数字由数据实时计算。部分条目存在大类与子类的关系，例如武夷岩茶和大红袍，统计不代表互不重叠的植物品种或独立产品总数。`}</p>
<p>分类参考 <a href="https://gjcr.moa.gov.cn/cjt/202005/t20200517_6344282.htm" target="_blank" rel="noopener noreferrer">农业农村部：六大茶类</a>。普洱熟茶归入黑茶，不把所有生普、山头茶与沱茶笼统并入黑茶；地名“横县”更新为“横州”。未收录不等于不产茶。</p>
<p>普洱生熟工艺参考 <a href="https://nync.yn.gov.cn/html/2025/yunnongkuanxun-new_0414/1418333.html" target="_blank" rel="noopener noreferrer">云南省农业农村厅：普洱茶介绍</a>。本站五张山头卡对应生茶条目，山头名称本身不限定生熟工艺。生普冲泡参数为新茶的试泡起点，陈年或粗老原料请按茶品调整。</p>
</section>
<section class="detail-section">
<h3>地图与图片</h3>
<p>交互边界来自 <a href="https://datav.aliyun.com/portal/school/atlas/area_selector" target="_blank" rel="noopener noreferrer">阿里云 DataV 地理工具</a>，保留原始数据，南海部分使用插图呈现。本版本是产区可视化示意，未取得本站地图审图号，也不冒用标准地图来源；正式公开发行前应核验标准底图及适用的地图审核要求。</p>
<p>茶园风景来自 <a href="https://unsplash.com/photos/WImHvONB9B0" target="_blank" rel="noopener noreferrer">Unsplash 摄影</a>，仅作茶园氛围意象，不指代具体中国茶区。茶汤图是程序绘制的风味示意，不是对应产品实拍。</p>
</section>
<section class="detail-section">
<h3>如何使用</h3>
<p>点击地图查看省份名录，切换茶类联动地图和图鉴，或搜索茶名、产地和风味。冲泡数值为茶类层面的参考起点，可按实际茶叶与口味调整。网站不涉及购物与商业排名。</p>
</section>`,
    'about',
  );
}
function closeDialog() {
  if ($('#detail-dialog').open) $('#detail-dialog').close();
  if (/^#(tea|province|article)\//.test(location.hash) || location.hash === '#about')
    history.replaceState(null, '', '#collection');
}
function route() {
  const [kind, id] = location.hash.slice(1).split('/');
  if (kind === 'tea') openTeaWithoutHistory(id);
  else if (kind === 'province') openProvinceWithoutHistory(id);
  else if (kind === 'article') openArticleWithoutHistory(id);
  else if (kind === 'about') withoutHistory(openSources);
  else if ($('#detail-dialog').open) $('#detail-dialog').close();
}
function withoutHistory(fn) {
  const push = history.pushState;
  history.pushState = () => {};
  try {
    fn();
  } finally {
    history.pushState = push;
  }
}
const openTeaWithoutHistory = (id) => withoutHistory(() => openTea(id));
const openProvinceWithoutHistory = (id) => withoutHistory(() => openProvince(id));
const openArticleWithoutHistory = (id) => withoutHistory(() => openArticle(id));
function notify(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = tr(message);
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => ($('#toast').hidden = true), 4000);
}

// 倒计时用结束时刻计算，切回浏览器标签页时会校正时间。
function formatSeconds(n) {
  return `${Math.floor(n / 60)
    .toString()
    .padStart(2, '0')}:${(n % 60).toString().padStart(2, '0')}`;
}
function paintTimer() {
  $('#timer-display').textContent = formatSeconds(remaining);
}
function resetTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
  remaining = profiles[$('#brew-type').value].seconds;
  paintTimer();
  $('#timer-start').innerHTML = tr('开始计时') + ' <span>▷</span>';
  $('#timer-note').textContent = tr('水已备好，等你开始。');
  brewPixel?.timer({ running: false, remaining });
  brewPixel?.reset();
}
function renderBrew() {
  brewPixel?.select($('#brew-type').value);
  const p = profiles[$('#brew-type').value];
  $('#brew-params').innerHTML = `<div>建议水温<strong>${p.temp}<small>°C</small>
</strong>
</div>
<div>茶水用量<strong>${p.weight}<small>g / ${p.water} ml</small>
</strong>
</div>
<div>首泡时间<strong>${p.seconds}<small>秒</small>
</strong>
</div>`;
  localize($('#brew-params'));
  resetTimer();
}
function tickTimer() {
  remaining = Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000));
  paintTimer();
  if (remaining === 0) {
    clearInterval(timerInterval);
    timerInterval = null;
    $('#timer-start').innerHTML = tr('再泡一杯') + ' <span>↻</span>';
    $('#timer-note').textContent = tr('时间到了，出汤吧。愿这一杯，刚刚好。');
    brewPixel?.timer({ running: false, remaining: 0 });
    brewPixel?.finish();
    notify('茶汤好了，可以出汤啦。');
  }
}
document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-filter]');
  if (button) selectType(button.dataset.filter);
});
$('#tea-search').addEventListener('input', (e) => {
  state.query = e.target.value;
  state.limit = 8;
  renderCollection();
});
$('#province-filter').addEventListener('change', (e) => {
  state.province = e.target.value;
  state.limit = 8;
  renderCollection();
});
$('#reset-filters').addEventListener('click', resetFilters);
$('#load-more').addEventListener('click', () => {
  state.limit += 12;
  renderCollection();
});
$('#browse-all').addEventListener('click', () => {
  resetFilters();
  state.limit = teas.length;
  renderCollection();
  $('#tea-search').focus({ preventScroll: true });
});
// 冲泡区像素茶席：选茶即开盖投茶注水，计时最后 3 秒沸腾，结束后出汤熄火。
const brewPixel = installBrewPixel($('#brew-pixel'));
$('#brew-type').innerHTML = types.map((t) => `<option value="${t}">${tr(t)}</option>`).join('');
$('#brew-type').addEventListener('change', renderBrew);
$('#timer-reset').addEventListener('click', resetTimer);
$('#timer-start').addEventListener('click', () => {
  if (timerInterval) {
    remaining = Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000));
    clearInterval(timerInterval);
    timerInterval = null;
    paintTimer();
    $('#timer-start').innerHTML = tr('继续计时') + ' <span>▷</span>';
    $('#timer-note').textContent = tr('已暂停，准备好再继续。');
    brewPixel?.timer({ running: false, remaining });
    return;
  }
  if (!remaining) remaining = profiles[$('#brew-type').value].seconds;
  timerEnd = Date.now() + remaining * 1000;
  brewPixel?.timer({ running: true, endAt: timerEnd });
  timerInterval = setInterval(tickTimer, 200);
  $('#timer-start').innerHTML = tr('暂停计时') + ' <span>Ⅱ</span>';
  $('#timer-note').textContent = tr('茶叶正在舒展，留心眼前的这一杯。');
  tickTimer();
});
document.addEventListener('visibilitychange', () => {
  if (timerInterval) tickTimer();
});
document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-action]');
  if (!button) return;
  const { action, id, type } = button.dataset;
  if (action === 'tea') openTea(id);
  if (action === 'province') selectProvince(id);
  if (action === 'province-all') {
    selectType('');
    openProvince(id);
  }
  if (action === 'article') openArticle(id);
  if (action === 'sources') openSources();
  if (action === 'reset') resetFilters();
  if (action === 'filter-province') {
    state.province = id;
    state.query = '';
    state.limit = 12;
    $('#tea-search').value = '';
    closeDialog();
    renderFilters();
    renderCollection();
    $('#collection').scrollIntoView({ behavior: 'smooth' });
  }
  if (action === 'brew') {
    closeDialog();
    $('#brew-type').value = type;
    renderBrew();
    $('#brew').scrollIntoView({ behavior: 'smooth' });
  }
  if (action === 'search') {
    closeDialog();
    $('#collection').scrollIntoView({ behavior: 'smooth' });
    $('#tea-search').focus({ preventScroll: true });
  }
});
$('.dialog-close').addEventListener('click', closeDialog);
$('#detail-dialog').addEventListener('click', (e) => {
  if (e.target === $('#detail-dialog')) {
    const r = e.target.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      closeDialog();
  }
});
$('#detail-dialog').addEventListener('cancel', (e) => {
  e.preventDefault();
  closeDialog();
});
document.addEventListener('keydown', (e) => {
  if (
    e.key === '/' &&
    !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) &&
    !$('#detail-dialog').open
  ) {
    e.preventDefault();
    $('#collection').scrollIntoView();
    $('#tea-search').focus({ preventScroll: true });
  }
});
window.addEventListener('popstate', route);

// 跟随系统的减少动态效果设置，也可从页眉切换背景动画。
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
let motionPaused = motionPreference.matches;
function setMotion(paused) {
  motionPaused = paused;
  document.body.classList.toggle('motion-paused', paused);
  $('#motion-toggle').setAttribute('aria-pressed', String(paused));
  $('#motion-toggle').textContent = tr(paused ? '播放画卷' : '静止画卷');
  const img = $('#atlas-background');
  if (paused && img.complete && img.naturalWidth && !img.src.startsWith('data:')) {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0);
      img.src = canvas.toDataURL('image/png');
    }
  } else if (!paused && img.src.startsWith('data:')) img.src = 'assets/tea-scroll.gif';
}
$('#atlas-background').addEventListener('load', () => {
  if (motionPaused) setMotion(true);
});
$('#motion-toggle').addEventListener('click', () => setMotion(!motionPaused));
motionPreference.addEventListener('change', (e) => setMotion(e.matches));
window.addEventListener('scroll', hideTooltip, { passive: true });
window.addEventListener('blur', hideTooltip);
window.addEventListener('resize', hideTooltip);
renderTeaChapters();
const roller = $('.scroll-roller');
const chapterLinks = $('#chapter-links');
function setScrollExpanded(expanded) {
  chapterLinks.inert = !expanded;
  roller.setAttribute('aria-expanded', String(expanded));
  roller.title = tr(expanded ? '收起画卷' : '展开画卷');
  roller.setAttribute('aria-label', roller.title);
}
roller.addEventListener('click', () => {
  roller.parentElement.classList.add('scroll-operated');
  setScrollExpanded(chapterLinks.inert);
});
// 窄屏改用底部横栏，章节链接应立即恢复可用。
window.matchMedia('(max-width: 760px)').addEventListener('change', ({ matches }) => {
  if (matches) setScrollExpanded(true);
});
installChapterTransitions();
installChapterScroll();
setMotion(motionPaused);
const observer = new IntersectionObserver(
  (entries) => {
    for (const entry of entries)
      if (entry.isIntersecting) {
        document.querySelectorAll('.chapter-nav a').forEach((a) => {
          const active = a.hash === '#' + entry.target.id;
          a.classList.toggle('active', active);
          if (active) a.setAttribute('aria-current', 'location');
          else a.removeAttribute('aria-current');
        });
      }
  },
  { rootMargin: '-15% 0px -55% 0px' },
);
document.querySelectorAll('main .chapter').forEach((chapter) => observer.observe(chapter));

// 从详情页返回时，茶类章节要等渲染完成才能滚动到对应锚点。
const requestedChapter = document.getElementById(location.hash.slice(1));
if (requestedChapter?.closest('#tea-chapters')) {
  requestAnimationFrame(() => requestedChapter.scrollIntoView({ behavior: 'instant' }));
}
renderFilters();
renderCollection();
renderBrew();
updateMap();
try {
  const response = await fetch('assets/china.json');
  if (!response.ok) throw new Error('Map load failed');
  geo = await response.json();
  renderMap();
} catch {
  $('#map-loading').hidden = true;
  $('#map-canvas').insertAdjacentHTML(
    'beforeend',
    `<div class="map-fallback">
<p>地图暂时无法加载，仍可按产区探索：</p>${provinces.map((p) => `<button data-action="province" data-id="${p.adcode}">${p.name}</button>`).join('')}</div>`,
  );
  localize($('#map-canvas'));
}
route();
