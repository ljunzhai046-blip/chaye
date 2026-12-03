const modes = new Set(['sunny','cloudy','rain','snow']);
const key = 'chaye-weather-scene';
export function readWeather() {
  try {
    const value = localStorage.getItem(key);
    if (modes.has(value)) return value;
  } catch {}
  return 'sunny';
}
export function rememberWeather(value) {
  if (modes.has(value)) {
    try { localStorage.setItem(key,value); } catch {}
  }
}
