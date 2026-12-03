import messages from './ui-en.js';
import reading from './reading-en.js';

export function matchLanguage(languages = []) {
  for (const tag of languages) {
    const base = tag.toLowerCase().split('-')[0];
    if (base === 'zh' || base === 'en') return base;
  }
  return 'en';
}

const storageKey = 'chaye-language';
function currentLanguage() {
  if (typeof document === 'undefined') return 'zh';
  const urlLanguage = new URL(location.href).searchParams.get('lang');
  if (['zh', 'en'].includes(urlLanguage)) return urlLanguage;
  try {
    const saved = localStorage.getItem(storageKey);
    if (['zh', 'en'].includes(saved)) return saved;
  } catch { /* Browsing with storage disabled still supports language matching. */ }
  return matchLanguage(navigator.languages?.length ? navigator.languages : [navigator.language || 'en']);
}

export const language = currentLanguage();
export const english = language === 'en';
export const englishText = value => messages[value] ?? reading[value] ?? value;
export const t = value => english ? englishText(value) : value;

// Translate only displayed text and presentation attributes, never keys, inputs or URLs.
export function localize(root, translate = t) {
  if (!english || !root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return node.matches?.('script,style,[data-language-toggle]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    }
  });
  let node = root;
  do {
    if (node.nodeType === Node.TEXT_NODE) {
      const key = node.data.trim();
      const translated = translate(key);
      if (key !== translated) node.data = node.data.replace(key, () => translated);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      for (const key of ['aria-label','aria-description','alt','title','placeholder','content']) {
        if (node.hasAttribute(key)) {
          const value = node.getAttribute(key);
          const translated = translate(value);
          if (translated !== value) node.setAttribute(key, translated);
        }
      }
    }
  } while ((node = walker.nextNode()));
}

export function localizedUrl(href) {
  if (typeof location === 'undefined') return href;
  const override = new URL(location.href).searchParams.get('lang');
  if (!['en', 'zh'].includes(override)) return href;
  const [path, hash] = href.split('#');
  return path + (path.includes('?') ? '&' : '?') + 'lang=' + override + (hash ? '#' + hash : '');
}

export function followLanguagePreference() {
  window.addEventListener('storage', event => {
    if (event.key !== storageKey || !['zh', 'en'].includes(event.newValue) || event.newValue === language) return;
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(history.state, '', url);
    location.reload();
  });
}

export function initPageLanguage(translate = t) {
  document.documentElement.lang = english ? 'en' : 'zh-CN';
  localize(document.documentElement, translate);
  const button = document.querySelector('[data-language-toggle]');
  if (button) {
    const next = english ? 'zh' : 'en';
    button.lang = next === 'zh' ? 'zh-CN' : 'en';
    button.textContent = english ? '中文' : 'English';
    button.setAttribute('aria-label', english ? '切换至中文' : 'Switch to English');
    button.addEventListener('click', () => {
      const url = new URL(location.href);
      try {
        localStorage.setItem(storageKey, next);
        url.searchParams.delete('lang');
      } catch { url.searchParams.set('lang', next); }
      history.replaceState({ ...history.state, changingLanguage: true }, '');
      if (url.href === location.href) location.reload();
      else location.replace(url);
    });
  }
  window.addEventListener('pageshow', event => {
    if (event.persisted && currentLanguage() !== language) location.reload();
  });
}

