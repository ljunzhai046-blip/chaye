import { t } from './locale.js';
// 一次展卷用一段短噪声：低处是纸面摩擦，高处是疏密不匀的细纤维声。
export function createScrollRustle(button) {
  let context;
  let paper;
  let voice;
  let enabled = true;

  function unlock() {
    if (!enabled) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      context ??= new Audio();
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch { /* 声卡不可用时仍可翻卷。 */ }
  }
  window.addEventListener('pointerup', unlock, { passive: true });
  window.addEventListener('keydown', unlock);

  function stop() {
    if (!voice) return;
    const now = context.currentTime;
    voice.gain.gain.setTargetAtTime(0, now, .025);
    voice.source.stop(now + .12);
    voice = null;
  }

  function play() {
    if (!enabled || document.hidden) return;
    unlock();
    if (context?.state !== 'running') return;
    if (!paper) {
      const rate = context.sampleRate;
      paper = context.createBuffer(1, Math.floor(rate * 1.65), rate);
      const samples = paper.getChannelData(0);
      let soft = 0, grain = 0, target = 0;
      for (let i = 0; i < samples.length; i++) {
        const t = i / samples.length;
        const white = Math.random() * 2 - 1;
        soft += .105 * (white - soft);
        if (i % 479 === 0) target = Math.random() ** 3;
        grain += .009 * (target - grain);
        samples[i] = (soft * .52 + white * .11 * grain) * (.52 + grain) * Math.sin(Math.PI * t) ** 1.3;
      }
    }
    stop();
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = .7;
    source.buffer = paper;
    source.connect(gain).connect(context.destination);
    voice = { source, gain };
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (voice?.source === source) voice = null;
    };
    source.start();
  }

  button.addEventListener('click', () => {
    enabled = !enabled;
    button.setAttribute('aria-pressed', String(enabled));
    button.textContent = t(enabled ? '展卷声 · 开' : '展卷声 · 关');
    if (enabled) unlock();
    else stop();
  });
  return { play, stop };
}
