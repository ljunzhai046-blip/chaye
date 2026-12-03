const BUTTERFLIES = [
  {
    name: 'jade',
    size: 24,
    colors: { primary: '#3e6d5b', secondary: '#8eb89e', tip: '#ebd79e', vein: '#1e392e' },
    rxPad: 38,
    ryPad: 26,
    tilt: -0.22,
    speed: 1.05,
    phase: 0.35,
    wobbleAmp: 6.5,
    wobbleFreq: 2,
    flapSpeed: 15.5,
    delay: 0,
  },
  {
    name: 'amber',
    size: 20,
    colors: { primary: '#b58743', secondary: '#f4e6c0', tip: '#7a5226', vein: '#5d401c' },
    rxPad: 28,
    ryPad: 21,
    tilt: 0.28,
    speed: -1.32,
    phase: 2.45,
    wobbleAmp: 5,
    wobbleFreq: 3,
    flapSpeed: 18.2,
    delay: 0.08,
  },
  {
    name: 'celadon',
    size: 21,
    colors: { primary: '#547f7c', secondary: '#c1dbd3', tip: '#d49a62', vein: '#294745' },
    rxPad: 46,
    ryPad: 19,
    tilt: 0.14,
    speed: 0.88,
    phase: 4.2,
    wobbleAmp: 7.5,
    wobbleFreq: 2,
    flapSpeed: 14.2,
    delay: 0.15,
  },
  {
    name: 'cinnabar',
    size: 17,
    colors: { primary: '#a44430', secondary: '#f5dfd2', tip: '#d8b779', vein: '#67291c' },
    rxPad: 20,
    ryPad: 29,
    tilt: -0.34,
    speed: -1.55,
    phase: 5.5,
    wobbleAmp: 4.5,
    wobbleFreq: 2,
    flapSpeed: 20.5,
    delay: 0.22,
  },
];

function wingHalfMarkup() {
  return `
    <path d="M23.5 20.5 C19.5 10.5 7.5 6.5 4.8 13 C2.8 18 9.5 23 22.8 22.5 Z" fill="var(--bf-primary)" />
    <path d="M22 20.8 C18.5 13 10.5 10 8.5 14.2 C7.3 17 12.2 20.6 21.6 21.4 Z" fill="var(--bf-secondary)" opacity="0.76" />
    <path d="M7.2 12.6 C6 14 7.5 16.5 9.8 15.8 C11 15.4 10.2 12.2 7.2 12.6 Z" fill="var(--bf-tip)" opacity="0.9" />
    <path d="M22.8 22.6 C14.5 23 8.2 27.2 10.2 33.4 C11.8 38.2 19.6 34.4 23.2 26.8 Z" fill="var(--bf-primary)" />
    <path d="M21.8 23.6 C15.8 24.4 11.6 27.6 12.8 31.6 C14 34.8 19.2 32.2 22.2 26.6 Z" fill="var(--bf-secondary)" opacity="0.7" />
    <path d="M22.5 21 Q15 16 8.5 14 M22.5 22 Q15 20 9.5 20.5 M22.5 23.5 Q16.5 27 13 31.5" stroke="var(--bf-vein)" stroke-width="0.7" stroke-opacity="0.52" fill="none" />`;
}

function createButterflyNode(spec) {
  const host = document.createElement('span');
  host.className = 'valley-butterfly';
  host.setAttribute('aria-hidden', 'true');
  host.style.width = `${spec.size}px`;
  host.style.height = `${spec.size}px`;
  host.style.setProperty('--bf-primary', spec.colors.primary);
  host.style.setProperty('--bf-secondary', spec.colors.secondary);
  host.style.setProperty('--bf-tip', spec.colors.tip);
  host.style.setProperty('--bf-vein', spec.colors.vein);
  host.innerHTML = `
    <svg viewBox="0 0 48 44" aria-hidden="true">
      <g class="bf-wing bf-wing-l">${wingHalfMarkup()}</g>
      <g class="bf-wing bf-wing-r"><g transform="translate(48 0) scale(-1 1)">${wingHalfMarkup()}</g></g>
      <path d="M24 14.5 C25 14.5 25.3 17.2 24.9 19.8 C25.2 23.5 24.8 28.5 24 30.8 C23.2 28.5 22.8 23.5 23.1 19.8 C22.7 17.2 23 14.5 24 14.5 Z" fill="var(--bf-vein)" />
      <path d="M23.6 15.2 Q21.5 10.5 18.8 9.2 M24.4 15.2 Q26.5 10.5 29.2 9.2" stroke="var(--bf-vein)" stroke-width="0.95" fill="none" stroke-linecap="round" />
    </svg>`;
  return {
    spec,
    host,
    wingL: host.querySelector('.bf-wing-l'),
    wingR: host.querySelector('.bf-wing-r'),
    progress: 0,
    prevX: null,
    prevY: null,
    angle: 0,
  };
}

function orbitPoint(spec, t, halfW, halfH, maxRightShift) {
  const rx = halfW + spec.rxPad;
  const ry = halfH + spec.ryPad;
  const theta = spec.phase + t * spec.speed;
  const u = Math.cos(theta) * rx;
  const v = Math.sin(theta) * ry + Math.sin(theta * spec.wobbleFreq + spec.phase) * spec.wobbleAmp;
  const cosT = Math.cos(spec.tilt);
  const sinT = Math.sin(spec.tilt);
  let x = u * cosT - v * sinT;
  const y = u * sinT + v * cosT;
  if (x > maxRightShift) {
    x = maxRightShift + (x - maxRightShift) * 0.25;
  }
  return { x, y, depth: Math.sin(theta) };
}

export function installValleyEntryFx(stage, cardView) {
  if (!stage) return;
  const link = stage.querySelector('.valley-entry');
  if (!link) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const actors = BUTTERFLIES.map(spec => {
    const actor = createButterflyNode(spec);
    stage.append(actor.host);
    return actor;
  });

  let hovered = false;
  let focused = false;
  let active = false;
  let rafId = 0;
  let lastMs = 0;
  let flightTime = 0;
  let hoverStartedAt = 0;

  function isMotionPaused() {
    return reduced.matches || document.hidden || Boolean(cardView?.hasAttribute('data-still'));
  }

  function layoutStatic() {
    const halfW = link.offsetWidth / 2 || 56;
    const halfH = link.offsetHeight / 2 || 19;
    const rect = link.getBoundingClientRect();
    const maxRightShift = Math.max(20, window.innerWidth - (rect.left + halfW) - 18);
    actors.forEach(actor => {
      const pos = orbitPoint(actor.spec, flightTime, halfW, halfH, maxRightShift);
      const opacity = active ? 0.92 : 0;
      const scale = active ? 1 : 0.45;
      actor.host.style.opacity = String(opacity);
      actor.host.style.zIndex = pos.depth >= -0.15 ? '5' : '1';
      actor.host.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${actor.angle.toFixed(1)}deg) scale(${scale})`;
      actor.wingL.style.transform = 'scaleX(0.86)';
      actor.wingR.style.transform = 'scaleX(0.86)';
    });
  }

  function tick(now) {
    rafId = 0;
    const dt = lastMs ? Math.min(0.05, (now - lastMs) / 1000) : 0.016;
    lastMs = now;

    if (!isMotionPaused()) {
      flightTime += dt;
    }

    const halfW = link.offsetWidth / 2 || 56;
    const halfH = link.offsetHeight / 2 || 19;
    const rect = link.getBoundingClientRect();
    const maxRightShift = Math.max(20, window.innerWidth - (rect.left + halfW) - 18);

    let anyVisible = false;
    const elapsedHover = (now - hoverStartedAt) / 1000;

    for (const actor of actors) {
      const { spec } = actor;
      if (active) {
        if (elapsedHover >= spec.delay) {
          actor.progress = Math.min(1, actor.progress + dt / 0.44);
        }
      } else {
        actor.progress = Math.max(0, actor.progress - dt / 0.5);
      }

      if (actor.progress > 0.001) anyVisible = true;
      const ease = 1 - Math.pow(1 - actor.progress, 3);
      const radiusFactor = active ? 0.65 + 0.35 * ease : 1 + (1 - ease) * 0.22;
      const raw = orbitPoint(spec, flightTime, halfW, halfH, maxRightShift);
      const x = raw.x * radiusFactor;
      const y = raw.y * radiusFactor;

      if (actor.prevX !== null && !isMotionPaused()) {
        const vx = x - actor.prevX;
        const vy = y - actor.prevY;
        if (vx * vx + vy * vy > 0.0008) {
          const targetAngle = (Math.atan2(vy, vx) * 180) / Math.PI + 90;
          let diff = ((targetAngle - actor.angle + 540) % 360) - 180;
          actor.angle += diff * Math.min(1, dt * 10);
        }
      }
      actor.prevX = x;
      actor.prevY = y;

      const flapWave = isMotionPaused()
        ? 0.85
        : 0.24 + 0.76 * (0.5 + 0.5 * Math.sin(flightTime * spec.flapSpeed + spec.phase * 2.1));
      const bobY = isMotionPaused() ? 0 : Math.sin(flightTime * spec.flapSpeed + spec.phase) * 1.4;
      const scale = 0.42 + 0.58 * ease;

      actor.host.style.opacity = ease.toFixed(3);
      actor.host.style.zIndex = raw.depth >= -0.15 ? '5' : '1';
      actor.host.style.transform = `translate3d(${x.toFixed(2)}px, ${(y + bobY).toFixed(2)}px, 0) translate(-50%, -50%) rotate(${actor.angle.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
      actor.wingL.style.transform = `scaleX(${flapWave.toFixed(3)})`;
      actor.wingR.style.transform = `scaleX(${flapWave.toFixed(3)})`;
    }

    if (active || anyVisible) {
      rafId = requestAnimationFrame(tick);
    } else {
      lastMs = 0;
    }
  }

  function syncActive() {
    const next = hovered || focused;
    if (next === active) return;
    active = next;
    stage.classList.toggle('is-hovered', active);
    if (active) {
      hoverStartedAt = performance.now();
      const halfW = link.offsetWidth / 2 || 56;
      const halfH = link.offsetHeight / 2 || 19;
      const rect = link.getBoundingClientRect();
      const maxRightShift = Math.max(20, window.innerWidth - (rect.left + halfW) - 18);
      for (const actor of actors) {
        const p0 = orbitPoint(actor.spec, flightTime, halfW, halfH, maxRightShift);
        const p1 = orbitPoint(actor.spec, flightTime + 0.02, halfW, halfH, maxRightShift);
        actor.angle = (Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180) / Math.PI + 90;
        actor.prevX = null;
        actor.prevY = null;
      }
      if (reduced.matches) {
        layoutStatic();
        return;
      }
    }
    if (!rafId) {
      lastMs = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  link.addEventListener('pointerenter', event => {
    if (event.pointerType === 'touch') return;
    hovered = true;
    syncActive();
  });
  link.addEventListener('pointerleave', event => {
    if (event.pointerType === 'touch') return;
    hovered = false;
    syncActive();
  });
  link.addEventListener('focusin', () => {
    focused = link.matches(':focus-visible');
    syncActive();
  });
  link.addEventListener('focusout', () => {
    focused = false;
    syncActive();
  });

  const handleMotionChange = () => {
    if (reduced.matches) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      layoutStatic();
    } else if (active && !rafId) {
      lastMs = 0;
      rafId = requestAnimationFrame(tick);
    }
  };

  reduced.addEventListener('change', handleMotionChange);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && active && !rafId && !reduced.matches) {
      lastMs = 0;
      rafId = requestAnimationFrame(tick);
    }
  });
  if (cardView) {
    new MutationObserver(() => {
      if (active && !isMotionPaused() && !rafId) {
        lastMs = 0;
        rafId = requestAnimationFrame(tick);
      }
    }).observe(cardView, { attributes: true, attributeFilter: ['data-still'] });
  }
}
