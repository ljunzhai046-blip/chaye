// 滚轮一次手势翻一屏。长图鉴保留中间阅读屏，弹窗、菜单和触摸滚动沿用原生行为。
export function pageStops(sections, viewport, maximum) {
  const stops = [0];
  for (const { top, bottom } of sections) {
    stops.push(Math.min(top, maximum));
    for (let y = top + viewport; y < bottom - viewport - 2; y += viewport) {
      stops.push(Math.min(y, maximum));
    }
    if (bottom - top > viewport + 2) stops.push(Math.min(bottom - viewport, maximum));
  }
  stops.push(maximum);
  return [...new Set(stops.map(y => Math.max(0, Math.round(y))))].sort((a, b) => a - b);
}

export function nextStop(stops, current, direction) {
  return direction > 0
    ? stops.find(y => y > current + 2) ?? stops.at(-1)
    : stops.findLast(y => y < current - 2) ?? stops[0];
}

export function installChapterScroll() {
  const finePointer = window.matchMedia('(any-pointer: fine)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let animating = false;
  let gestureUsed = false;
  let lastWheel = -Infinity;
  let accumulated = 0;

  function cancel() {
    cancelAnimationFrame(frame);
    animating = false;
    gestureUsed = false;
    accumulated = 0;
  }

  function moveTo(target) {
    const start = window.scrollY;
    const started = performance.now();
    if (reducedMotion.matches || document.body.classList.contains('motion-paused')) {
      window.scrollTo({ top: target, behavior: 'instant' });
      return;
    }
    animating = true;
    function tick(now) {
      const progress = Math.min(1, (now - started) / 520);
      const eased = 1 - (1 - progress) ** 3;
      window.scrollTo({ top: start + (target - start) * eased, behavior: 'instant' });
      if (progress < 1) frame = requestAnimationFrame(tick);
      else animating = false;
    }
    frame = requestAnimationFrame(tick);
  }

  function wheel(event) {
    if (!finePointer.matches || event.ctrlKey || event.metaKey || event.shiftKey
      || !event.cancelable || Math.abs(event.deltaX) > Math.abs(event.deltaY)
      || !event.deltaY || document.documentElement.classList.contains('intro-lock')
      || document.querySelector('dialog[open]')) return;

    const element = event.target instanceof Element ? event.target : null;
    if (element?.closest('input, textarea, select, [contenteditable], details[open], .chapter-nav')) return;
    // 将独立滚动容器的滚轮留给它自己，包括滚到容器边缘时。
    for (let node = element; node && node !== document.body; node = node.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)
        && node.scrollHeight > node.clientHeight + 2) return;
    }

    event.preventDefault();
    const now = performance.now();
    if (now - lastWheel > 220 && !animating) {
      gestureUsed = false;
      accumulated = 0;
    }
    lastWheel = now;
    if (animating || gestureUsed) return;
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
    if (Math.sign(delta) !== Math.sign(accumulated)) accumulated = 0;
    accumulated += delta;
    if (Math.abs(accumulated) < 12) return;

    const nav = document.querySelector('.chapter-nav');
    const bar = nav && getComputedStyle(nav).position === 'fixed'
      && nav.getBoundingClientRect().top > innerHeight / 2 ? nav.getBoundingClientRect().height : 0;
    const viewport = Math.max(200, innerHeight - bar);
    const maximum = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    const sections = [...document.querySelectorAll('main .chapter, body > footer')].map(section => {
      const rect = section.getBoundingClientRect();
      return { top: rect.top + scrollY, bottom: rect.bottom + scrollY };
    });
    const target = nextStop(pageStops(sections, viewport, maximum), scrollY, Math.sign(accumulated));
    gestureUsed = true;
    if (Math.abs(target - scrollY) > 2) moveTo(target);
  }

  window.addEventListener('wheel', wheel, { passive: false });
  // 点击锚点、键盘操作、触摸或改变窗口时，立即让出滚动控制。
  for (const type of ['pointerdown', 'keydown', 'touchstart', 'resize', 'pagehide']) {
    window.addEventListener(type, cancel, { passive: true });
  }
  return () => {
    cancel();
    window.removeEventListener('wheel', wheel);
    for (const type of ['pointerdown', 'keydown', 'touchstart', 'resize', 'pagehide']) {
      window.removeEventListener(type, cancel);
    }
  };
}
