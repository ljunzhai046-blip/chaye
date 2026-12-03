import { t, localizedUrl, localize } from './locale.js';
import { detailCopy, spiritEntries, spiritDetailUrl, teaChapters } from './tea-spirit-data.js';
import { teaDisplayName } from './tea-labels.js';
import { slips, teaBooks } from './tea-slip-data.js';
import { installValleyEntryFx } from './valley-entry-fx.js';

const $ = selector => document.querySelector(selector);
const stage = $('#spirit-art');
$('.detail-header .brand').href = localizedUrl('./');
const valleyEntry = $('.valley-entry');
valleyEntry.href = localizedUrl(valleyEntry.getAttribute('href'));
const gsap = window.gsap;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const turn = Math.PI * 2;
const nodes = new Map();
const movers = new WeakMap();
const mansions = {
  'green-tea':'亢宿', 'red-tea':'心宿', 'puer-tea':'斗宿',
  'oolong-tea':'尾宿', 'white-tea':'昴宿', 'rock-tea':'参宿',
  'yellow-tea':'井宿', 'dark-tea':'壁宿', 'flower-tea':'张宿',
};
let selected;
let peers = [];
let angle = 0;
let drag;
let dragged = false;
let opening;
let spinning;
let exchange;
let paused = false;
let orbitWidth = 0, orbitHeight = 0;

// 每 52 秒一周。逐帧只投影外圈卡；测量留在切页、换卡与尺寸变化时。
function orbitTick(time, delta) {
  angle = (angle + turn * Math.min(delta, 64) / 52000) % turn;
  peers.forEach((entry, index) => {
    const theta = angle - Math.PI / 2 + (index + .5) * turn / peers.length;
    const height = Math.sin(theta);
    const link = nodes.get(entry);
    const move = movers.get(link);
    move.x(Math.cos(theta) * orbitWidth);
    move.y(height * orbitHeight);
    link.classList.toggle('is-upper', height < -.5);
    link.style.zIndex = height > 0 ? 3 : 2;
  });
}

function syncMotion() {
  const still = paused || reduced.matches || document.hidden || $('#card-view').hidden;
  $('#card-view').toggleAttribute('data-still', still);
  const button = $('#scene-pause');
  button.hidden = reduced.matches;
  button.textContent = paused ? '▷' : 'Ⅱ';
  button.title = t(paused ? '继续画面动效' : '暂停画面动效');
  button.setAttribute('aria-label', button.title);
  if (!gsap) return;
  if (still || drag || spinning?.isActive() || exchange?.isActive()) gsap.ticker.remove(orbitTick);
  else gsap.ticker.add(orbitTick);
}

function layout(animate = false) {
  if (!selected) return;
  orbitWidth = stage.clientWidth * .383;
  orbitHeight = stage.clientHeight * .377;
  if (animate && gsap && !reduced.matches) {
    gsap.ticker.remove(orbitTick);
    exchange = gsap.timeline({ onComplete() { exchange = null; syncMotion(); } });
  }
  for (const [entry, link] of nodes) {
    const center = entry === selected;
    const index = peers.indexOf(entry);
    const theta = angle - Math.PI / 2 + (index + .5) * turn / peers.length;
    const x = center ? 0 : Math.cos(theta) * orbitWidth;
    const y = center ? 0 : Math.sin(theta) * orbitHeight;
    const scale = center ? 1 : .46;
    link.classList.toggle('is-center', center);
    link.classList.toggle('is-upper', !center && y < -orbitHeight * .5);
    link.style.zIndex = center ? 4 : (y > 0 ? 3 : 2);
    if (animate && gsap && !reduced.matches) {
      exchange.to(link, { x, y, xPercent:-50, yPercent:-50, scale, duration: .76, ease: 'power2.inOut', overwrite: true }, 0);
    } else if (gsap) {
      gsap.set(link, { x, y, xPercent:-50, yPercent:-50, scale, overwrite: true });
    } else link.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
    if (center) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

function mountCards(chapter, tea) {
  nodes.forEach(node => node.remove());
  nodes.clear();
  // 星盘只展示所在卷，末卷不足六张时按实际数量排布。
  peers = chapter.volumes[tea.volume - 1].filter(entry => entry !== tea);
  $('#dial-prev').disabled = $('#dial-next').disabled = peers.length === 0;
  angle = 0;
  for (const entry of [tea, ...peers]) {
    const name = teaDisplayName(entry.name);
    const link = document.createElement('a');
    link.className = 'dial-card';
    link.href = spiritDetailUrl(entry.name);
    link.dataset.tea = entry.name;
    link.setAttribute('aria-label', name);
    link.draggable = false;
    if (entry.image) {
      const img = document.createElement('img');
      img.src = entry.image;
      img.alt = '';
      img.draggable = false;
      link.append(img);
    } else {
      const face = document.createElement('span');
      face.className = 'botanical-card';
      face.textContent = name;
      link.append(face);
    }
    const label = document.createElement('span');
    label.className = 'dial-caption';
    label.textContent = name;
    link.append(label);
    stage.append(link);
    nodes.set(entry, link);
    if (gsap) movers.set(link, { x: gsap.quickSetter(link, 'x', 'px'), y: gsap.quickSetter(link, 'y', 'px') });
  }
}

function slipLinks(tea, active = '') {
  return slips.map(([id, label]) =>
    '<a data-slip="' + id + '" href="' + spiritDetailUrl(tea.name) + '#' + id + '"' +
    (active === id ? ' aria-current="page"' : '') + '><span>' + t(label) + '</span></a>').join('');
}

function showBook(tea, id, label, animate) {
  const article = $('#bamboo-book');
  const data = teaBooks[tea.name]?.[id];
  $('#reader-nav').innerHTML = slipLinks(tea, id);
  $('#close-slip').href = spiritDetailUrl(tea.name);
  const text = $('#book-text');
  // 书稿来自本地茶谱。URL 参数仅用于查表，不拼入正文。
  text.innerHTML = '<p class="book-tea">' + t(tea.family) + ' / ' + teaDisplayName(tea.name) +
    '</p><h1 tabindex="-1" id="reader-title">' + t(label) + '</h1>' +
    (data ? '<div class="book-columns"><div class="book-copy"><h2>' + data.heading + '</h2>' +
      data.paragraphs.map(p => '<p>' + p + '</p>').join('') +
      '<a class="source-link" target="_blank" rel="noopener noreferrer" href="' + data.source[1] + '">' +
      t(data.source[0]) + ' ↗</a></div>' +
      (data.video ? '<figure><video controls playsinline preload="metadata" aria-label="信阳毛尖图解短片" poster="' +
        data.poster + '" src="' + data.video + '"></video><figcaption>信阳毛尖 · 图解短片　00:20</figcaption></figure>' : '') +
      '</div>' : '<p class="empty-book">本简待录。</p>');
  if (!data && id === 'intro' && detailCopy[tea.name]) {
    text.querySelector('.empty-book').textContent = detailCopy[tea.name];
  }
  localize(text);
  if (animate && gsap && !reduced.matches) {
    opening = gsap.timeline({defaults:{ease:'sine.inOut'}});
    opening.fromTo(article, {clipPath:'inset(0 48% 0 48%)'}, {
      clipPath:'inset(0 0% 0 0%)', duration:.88, clearProps:'clipPath',
    }).fromTo(text, {opacity:0, y:5}, {opacity:1, y:0, duration:.65, clearProps:'opacity,transform'}, .33);
  }
}

function render(animate = false) {
  opening?.progress(1).kill();
  spinning?.kill();
  exchange?.kill();
  exchange = spinning = null;
  const url = new URL(location.href);
  const tea = spiritEntries.find(entry => entry.name === url.searchParams.get('tea'));
  $('#missing-tea').hidden = Boolean(tea);
  $('#book-text').querySelector('video')?.pause();
  if (!tea) {
    $('#card-view').hidden = $('#reader').hidden = true;
    document.title = t('未找到茶魂卡 · 茶叶');
    $('#spirit-back').href = localizedUrl('./');
    syncMotion();
    return;
  }
  const topic = slips.find(([id]) => '#' + id === url.hash);
  const chapter = teaChapters.find(item => item.id === tea.chapterId);
  const previous = selected;
  $('#card-view').hidden = Boolean(topic);
  $('#reader').hidden = !topic;
  if (!nodes.has(tea)) mountCards(chapter, tea);
  else if (tea !== previous) peers[peers.indexOf(tea)] = previous;
  selected = tea;
  document.body.style.setProperty('--detail-ink', chapter.ink);
  document.body.style.setProperty('--chapter-picture', 'url("' + chapter.background + '")');
  stage.style.setProperty('--star-chart', 'url("assets/star-charts/' + chapter.id + '.webp")');
  $('#mansion-name').textContent = t(mansions[chapter.id]);
  $('#spirit-title').textContent = teaDisplayName(tea.name);
  $('#spirit-family').textContent = t(tea.family) + '  /  ' + t('茶魂人物卡');
  const volumeQuery = tea.volume > 1 ? '?' + chapter.id + '=' + tea.volume : '';
  $('#spirit-back').href = localizedUrl('./' + volumeQuery + '#' + chapter.id);
  document.title = teaDisplayName(tea.name) + (topic ? ' · ' + t(topic[1]) : '') + ' · ' + t('茶魂');
  if (topic) showBook(tea, ...topic, animate);
  else {
    $('#book-text').replaceChildren();
    $('#slip-shelf').innerHTML = slipLinks(tea);
    layout(animate && previous !== tea);
  }
  if (!exchange) syncMotion();
}

function rotate(step) {
  if (!peers.length) return;
  gsap?.ticker.remove(orbitTick);
  exchange?.kill();
  exchange = null;
  spinning?.kill();
  const target = angle + step * turn / peers.length;
  if (!gsap || reduced.matches) { angle = target; layout(); return; }
  const dial = { angle };
  spinning = gsap.to(dial, {angle:target, duration:.52, ease:'power2.out',
    onUpdate() { angle = dial.angle; layout(); },
    onComplete() { spinning = null; syncMotion(); }});
}
$('#dial-prev').addEventListener('click', () => rotate(-1));
$('#dial-next').addEventListener('click', () => rotate(1));
stage.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    rotate(event.key === 'ArrowLeft' ? -1 : 1);
  }
});
stage.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !event.isPrimary) return;
  spinning?.kill();
  exchange?.kill();
  exchange = spinning = null;
  layout();
  drag = {id:event.pointerId, x:event.clientX, y:event.clientY, angle};
  dragged = false;
  syncMotion();
});
stage.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  const dx = event.clientX - drag.x;
  if (!dragged && Math.abs(dx) < 5) return;
  if (!dragged && event.pointerType === 'touch' && Math.abs(event.clientY - drag.y) > Math.abs(dx)) return;
  if (!dragged) stage.setPointerCapture(event.pointerId);
  dragged = true;
  stage.classList.add('is-dragging');
  angle = drag.angle + dx / Math.max(1, stage.clientWidth) * turn;
  layout();
});
function endDrag(event) {
  if (drag?.id !== event.pointerId) return;
  drag = null;
  stage.classList.remove('is-dragging');
  syncMotion();
}
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);
stage.addEventListener('lostpointercapture', endDrag);

document.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (dragged && stage.contains(event.target) && event.detail) {
    event.preventDefault(); dragged = false; return;
  }
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey ||
      event.ctrlKey || event.shiftKey || event.altKey) return;
  if (!link.matches('.dial-card,[data-slip],#close-slip')) return;
  event.preventDefault();
  if (link.href === location.href) return;
  const closing = link.id === 'close-slip';
  if (closing && history.state?.fromShelf) { history.back(); return; }
  const reading = !$('#reader').hidden;
  const method = reading && link.dataset.slip ? 'replaceState' : 'pushState';
  history[method]({fromShelf: Boolean(link.dataset.slip && (!reading || history.state?.fromShelf))}, '', link.href);
  render(true);
  if (link.dataset.slip || closing) {
    window.scrollTo({top:0, behavior:'instant'});
    (closing ? $('#slip-shelf a') : $('#reader-title')).focus({preventScroll:true});
  }
});
window.addEventListener('popstate', () => {
  const wasReading = !$('#reader').hidden;
  const oldTopic = $('#reader-nav [aria-current]')?.dataset.slip;
  render();
  if (wasReading && $('#reader').hidden) {
    $('#slip-shelf [data-slip="' + oldTopic + '"]')?.focus({preventScroll:true});
  }
});
new ResizeObserver(() => layout()).observe(stage);
$('#scene-pause').addEventListener('click', () => { paused = !paused; syncMotion(); });
document.addEventListener('visibilitychange', syncMotion);
reduced.addEventListener('change', () => {
  opening?.progress(1); spinning?.progress(1); exchange?.progress(1); layout(); syncMotion();
});
installValleyEntryFx($('#valley-entry-stage'), $('#card-view'));
render();
