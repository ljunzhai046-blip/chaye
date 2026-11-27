// 每种天气的滤波频率和音量。雨声较亮，风雪声较低沉。
const tones = {
  sunny: [720, 0.07],
  cloudy: [360, 0.08],
  rain: [3200, 0.085],
  snow: [190, 0.09],
};

export function createNatureSound() {
  let context;
  let filter;
  let volume;

  async function start() {
    // 第一次点击才创建音频。同一个声源负责全部场景。
    if (!context) {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      context = new AudioContext();
      filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      volume = context.createGain();
      volume.gain.value = 0;

      // 给噪声加缓慢起伏，模拟轻微的风势或雨势变化。
      const buffer = context.createBuffer(1, context.sampleRate * 12, context.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let index = 0; index < samples.length; index += 1) {
        const phase = (2 * Math.PI * index) / samples.length;
        const envelope = 0.72 + 0.18 * Math.sin(2 * phase) + 0.1 * Math.sin(5 * phase);
        samples[index] = (Math.random() * 2 - 1) * envelope;
      }

      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(filter);
      filter.connect(volume);
      volume.connect(context.destination);
      source.start();
    }
    await context.resume();
  }

  function adjust(scene, audible) {
    if (!context) return;
    const [frequency, loudness] = tones[scene];
    const now = context.currentTime;
    // 淡入淡出，切换效果时始终只有一条音轨。
    filter.frequency.setTargetAtTime(frequency, now, 0.2);
    volume.gain.setTargetAtTime(audible ? loudness : 0, now, 0.15);
  }

  return { start, adjust };
}
