import { createScrollRustle } from './scroll-rustle.js';

function catalogueEntry(timeline, chapter) {
  const groups = chapter.querySelector('.chapter-inner').children;
  timeline.from(groups, { opacity: 0, y: 9, duration: 1.18, stagger: .12 }, .10);
}

function teaEntry(timeline, chapter, index, sound) {
  const right = index % 2 === 0;
  const layer = document.createElement('div');
  layer.className = 'handscroll';
  layer.dataset.direction = right ? 'right' : 'left';
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = '<div class="handscroll-paper"><i class="handscroll-roller"></i></div>';
  chapter.append(layer);
  // 木轴越过哪里，哪里的原画和文字便可见；卷末再淡去余影。
  timeline.to(layer.firstElementChild, {
    xPercent: right ? 103 : -103, duration: 1.95,
  }, .06);
  timeline.from(chapter.querySelector('.season-inner'), { opacity: 0, duration: 1.48 }, .17);
  timeline.call(sound.play, [], .07);
  return () => layer.remove();
}

function brewEntry(timeline, chapter) {
  const inner = chapter.querySelector('.brew-inner');
  const wash = document.createElement('div');
  wash.className = 'brew-ink-wash';
  wash.setAttribute('aria-hidden', 'true');
  wash.innerHTML = '<i></i><i></i>';
  inner.before(wash);
  inner.classList.add('is-ink-revealing');
  timeline.fromTo(wash.children, { scale: .03, opacity: .36 }, {
    scale: 2.8, opacity: 0, stagger: .26, duration: 1.98,
  }, 0);
  timeline.fromTo(inner, { maskSize: '1% 1%', opacity: 0 }, {
    maskSize: '520% 520%', opacity: 1, duration: 2.15,
  }, .12);
  return () => {
    inner.classList.remove('is-ink-revealing');
    wash.remove();
  };
}

export function installChapterTransitions() {
  const gsap = window.gsap;
  if (!gsap) return;
  const chapters = [...document.querySelectorAll('main .chapter')];
  const tea = chapters.filter(chapter => chapter.classList.contains('season-chapter'));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = createScrollRustle(document.querySelector('#scroll-sound'));
  const at = y => chapters.find(chapter => {
    const rect = chapter.getBoundingClientRect();
    return rect.top <= y && rect.bottom > y;
  });
  let current = at(innerHeight * .5);
  let lastY = scrollY;
  let active;
  // 锚点跳卷只在目的卷入场。直达链接、历史恢复均以完整页面开场。
  let destination = chapters.find(chapter => '#' + chapter.id === location.hash);
  if (destination) current = destination;

  function finish() {
    if (!active) return;
    const { timeline, remove } = active;
    active = null;
    timeline.revert();
    remove?.();
    sound.stop();
  }

  function enter(chapter) {
    if (chapter === current) return;
    const from = current;
    current = chapter;
    finish();
    if (!chapter || !from || reduced.matches || document.body.classList.contains('motion-paused')
        || document.hidden) return;
    const index = tea.indexOf(chapter);
    const catalogue = chapter.id === 'collection' && from.id === 'atlas';
    const scroll = index >= 0 && (from.id === 'collection' || tea.includes(from));
    const ink = chapter.id === 'brew' && from === tea.at(-1);
    if (!catalogue && !scroll && !ink) return;
    const timeline = gsap.timeline({ paused: true, defaults: { ease: 'sine.inOut' }, onComplete: finish });
    let remove;
    if (catalogue) catalogueEntry(timeline, chapter);
    if (scroll) remove = teaEntry(timeline, chapter, index, sound);
    if (ink) remove = brewEntry(timeline, chapter);
    active = { timeline, remove };
  }

  function followScroll() {
    if (scrollY === lastY) return;
    const down = scrollY > lastY;
    lastY = scrollY;
    // 上行用阅读区判卷，避开停靠时数像素的滚动锚定校正。
    const chapter = at(innerHeight * (down ? .98 : .30));
    if (destination && chapter !== destination) return;
    destination = null;
    enter(chapter);
    if (!active?.timeline.paused() || !chapter) return;
    const rect = chapter.getBoundingClientRect();
    const visible = Math.min(innerHeight, rect.bottom) - Math.max(0, rect.top);
    // 触屏可慢慢拖到卷边；待新卷进入约四分之一屏，再舒展开来。
    if (visible >= Math.min(rect.height, innerHeight) * .24) active.timeline.play();
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    const target = link && document.getElementById(link.hash.slice(1));
    if (chapters.includes(target)) destination = target;
  });
  function releaseDestination() { destination = null; }
  for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown', 'scrollend']) {
    window.addEventListener(type, releaseDestination, { passive: true });
  }
  window.addEventListener('scroll', followScroll, { passive: true });
  window.addEventListener('pagehide', finish);
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(); });
  reduced.addEventListener('change', finish);
  document.querySelector('#motion-toggle').addEventListener('click', finish);
  document.addEventListener('focusin', event => {
    if (active && current?.contains(event.target)) finish();
  });
}
