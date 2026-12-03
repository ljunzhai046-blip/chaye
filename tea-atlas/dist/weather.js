import { readWeather, rememberWeather } from './weather-selection.js';
import { english, t } from './locale.js';
import { createNatureSound } from './nature-sound.js';
import { createWeatherPicker } from './weather-picker.js';

// 每侧粒子数量。晴天和阴天的光、雾直接由 CSS 绘制。
const scenes = {
  sunny: { label: '晴天', particles: 0 },
  cloudy: { label: '阴天', particles: 0 },
  rain: { label: '雨天', particles: 18 },
  snow: { label: '雪天', particles: 27 },
};

const snowCodes = new Set([71, 73, 75, 77, 85, 86]);
const cloudCodes = new Set([2, 3, 45, 48]);
const rainCodes = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97, 99]);

// 把 Open-Meteo 的天气码映射到四种场景。雷雨也只播放雨的效果。
export function sceneForCode(code) {
  if (code === 0 || code === 1) return 'sunny';
  if (snowCodes.has(code)) return 'snow';
  if (cloudCodes.has(code)) return 'cloudy';
  if (rainCodes.has(code)) return 'rain';
  return null;
}

function createParticle(scene, index, count) {
  const snow = scene === 'snow';
  const particle = document.createElement('span');
  const duration = snow ? 6 + (index % 7) : 1.25 + (index % 5) * 0.16;
  const size = snow ? 4 + (index % 7) : 15 + (index % 5) * 3;
  const opacity = snow ? 0.64 + (index % 4) * 0.1 : 0.28 + (index % 4) * 0.11;
  particle.className = 'weather-particle';
  particle.style.setProperty('--particle-x', `${((index * 37 + 11) % 97) + 1}%`);
  particle.style.setProperty('--particle-size', `${size}px`);
  particle.style.setProperty('--particle-opacity', String(opacity));
  particle.style.setProperty('--particle-duration', `${duration}s`);
  particle.style.setProperty('--particle-delay', `${-(index / count) * duration}s`);
  return particle;
}

async function fetchRegionScene([longitude, latitude]) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', latitude);
  url.searchParams.set('longitude', longitude);
  url.searchParams.set('current', 'weather_code');
  const response = await fetch(url, {
    signal: AbortSignal.timeout(6500),
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error('Weather service unavailable');
  const data = await response.json();
  const scene = sceneForCode(data.current?.weather_code);
  if (!scene) throw new Error('Missing weather code');
  return scene;
}

function initWeather() {
  const layer = document.querySelector('#weather-layer');
  const menu = document.querySelector('#weather-menu');
  const name = document.querySelector('#weather-name');
  const choice = document.querySelector('#weather-choice');
  const locationButton = document.querySelector('#weather-location');
  const status = document.querySelector('#weather-status');
  const soundButton = document.querySelector('#weather-sound');
  const soundStatus = document.querySelector('#weather-sound-status');
  const edges = layer.querySelectorAll('.weather-edge');
  const sound = createNatureSound();
  const regionKey = 'chaye-weather-region';
  let scene = 'sunny';
  let latestRequest = 0;
  let soundOn = false;
  let heroVisible = true;

  const picker = createWeatherPicker((region) => {
    latestRequest += 1;
    locationButton.disabled = !region;
    status.textContent = t(region ? '点「记住地区并查询」应用所选地区。' : '请选择地市。');
  });

  function updateSound() {
    sound.adjust(scene, soundOn && heroVisible && !document.hidden);
  }

  function showScene(nextScene, message) {
    scene = nextScene;
    rememberWeather(scene);
    const { label, particles } = scenes[scene];
    layer.dataset.weather = scene;
    name.textContent = t(label);
    choice.value = scene;
    status.textContent = t(message);

    // 一次替换旧粒子，防止雨雪同时出现。
    for (const [side, edge] of edges.entries()) {
      const items = Array.from({ length: particles }, (_, index) =>
        createParticle(scene, index + side * 3, particles),
      );
      edge.replaceChildren(...items);
    }
    updateSound();
  }

  async function useRegion(region, saved = true) {
    const request = ++latestRequest;
    status.textContent = english ? `Getting weather for ${region.name}…` : `正在读取${region.name}天气…`;
    locationButton.disabled = true;
    try {
      const nearbyScene = await fetchRegionScene(region.center);
      const message = english ? `Showing weather for ${region.name}.${saved ? '' : ' This device could not save the area.'}` : `已按${region.name}天气切换。${saved ? '' : ' 本机存储不可用。'}`;
      if (request === latestRequest) showScene(nearbyScene, message);
    } catch {
      if (request === latestRequest) status.textContent = t('未能获取地区天气，可以手动切换。');
    } finally {
      if (request === latestRequest) locationButton.disabled = false;
    }
  }

  choice.addEventListener('change', () => {
    // 手动切换退出城市模式，并忽略尚未返回的查询。
    latestRequest += 1;
    locationButton.disabled = !picker.selection();
    saveRegion(null);
    showScene(choice.value, '当前为手动场景。');
  });

  function saveRegion(codes) {
    try {
      if (codes) window.localStorage.setItem(regionKey, JSON.stringify(codes));
      else window.localStorage.removeItem(regionKey);
      return true;
    } catch {
      return false;
    }
  }

  locationButton.addEventListener('click', () => {
    const region = picker.selection();
    if (region) void useRegion(region, saveRegion(region.codes));
  });

  function loadRegions() {
    return picker.load().catch(() => {
      status.textContent = t('地区列表暂时无法加载，可以手动切换天气。');
      return false;
    });
  }

  menu.addEventListener('toggle', () => {
    if (menu.open) void loadRegions();
  });

  // 之前保存过区县才自动查询。手动切换优先于还在加载的恢复流程。
  async function restoreRegion() {
    let codes;
    try {
      codes = JSON.parse(window.localStorage.getItem(regionKey));
    } catch {
      return;
    }
    if (!Array.isArray(codes) || codes.length !== 3) return;
    const request = latestRequest;
    if ((await loadRegions()) === false || request !== latestRequest) return;
    const region = picker.restore(codes);
    if (region) void useRegion(region);
    else locationButton.disabled = !picker.selection();
  }

  showScene(readWeather(), '当前为手动场景。');
  void restoreRegion();

  soundButton.addEventListener('click', async () => {
    soundButton.disabled = true;
    try {
      if (!soundOn) await sound.start();
      soundOn = !soundOn;
      updateSound();
      soundButton.textContent = t(soundOn ? '关闭自然声' : '播放自然声');
      soundButton.setAttribute('aria-pressed', String(soundOn));
      soundStatus.textContent = soundOn ? t('离开首页画卷时自动静音。') : '';
    } catch {
      soundStatus.textContent = t('当前无法播放自然声。');
    } finally {
      soundButton.disabled = false;
    }
  });

  // 离开首屏或切换浏览器标签页时，音量平滑归零。
  const observer = new IntersectionObserver(([entry]) => {
    heroVisible = entry.isIntersecting;
    updateSound();
  });
  observer.observe(layer);
  document.addEventListener('visibilitychange', updateSound);

  document.addEventListener('click', (event) => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    menu.open = false;
    menu.querySelector('summary').focus();
  });
}

if (typeof document !== 'undefined' && document.querySelector('#weather-layer')) initWeather();

