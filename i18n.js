(() => {
  const localeCatalogs = window.MotionLocales || {};
  const englishToIndonesian = localeCatalogs.id || {};

  const indonesianToEnglish = new Map();
  for (const [english, indonesian] of Object.entries(englishToIndonesian)) {
    if (!indonesianToEnglish.has(indonesian)) indonesianToEnglish.set(indonesian, english);
  }
  const originals = new WeakMap();
  const originalAttributes = new WeakMap();
  const supportedLocales = new Set(['en', ...Object.keys(localeCatalogs)]);
  const templateCache = new Map();

  function getLocale() {
    let locale = localStorage.getItem('me_language') || 'auto';
    if (locale === 'auto') locale = navigator.language || 'en';
    locale = locale.toLowerCase().replace('_', '-');
    if (locale === 'in') locale = 'id';
    if (supportedLocales.has(locale)) return locale;
    const baseLocale = locale.split('-')[0];
    return supportedLocales.has(baseLocale) ? baseLocale : 'en';
  }

  function getTranslationMap(locale) {
    if (locale === 'id') return englishToIndonesian;
    if (locale === 'en') return indonesianToEnglish;
    return localeCatalogs[locale] || {};
  }

  function t(source, values) {
    const locale = getLocale();
    const dictionary = getTranslationMap(locale);
    const key = locale !== 'id' && locale !== 'en' && indonesianToEnglish.has(source)
      ? indonesianToEnglish.get(source)
      : source;
    let translated = dictionary.get ? dictionary.get(key) : dictionary[key];
    let substitutions = values;
    if (!translated) {
      let templates = templateCache.get(locale);
      if (!templates) {
        const entries = dictionary instanceof Map ? Array.from(dictionary.entries()) : Object.entries(dictionary);
        templates = entries
          .filter(([key]) => key.includes('{'))
          .map(([key, value]) => {
            const names = [];
            const pattern = key.split(/(\{\w+\})/g).map(part => {
              if (/^\{\w+\}$/.test(part)) {
                names.push(part.slice(1, -1));
                return '([\\s\\S]*?)';
              }
              return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            }).join('');
            return { regex: new RegExp(`^${pattern}$`), names, value };
          });
        templateCache.set(locale, templates);
      }
      for (const template of templates) {
        const match = template.regex.exec(source);
        if (!match) continue;
        translated = template.value;
        substitutions = { ...(values || {}) };
        template.names.forEach((name, index) => {
          if (!Object.prototype.hasOwnProperty.call(substitutions, name)) substitutions[name] = match[index + 1];
        });
        break;
      }
    }
    translated = translated || source;
    if (!substitutions) return translated;
    return translated.replace(/\{(\w+)\}/g, (_, key) => String(substitutions[key] == null ? '' : substitutions[key]));
  }

  function translateText(node) {
    const source = originals.has(node) ? originals.get(node) : node.nodeValue;
    if (!originals.has(node)) originals.set(node, source);
    if (!source.trim()) return;
    const leading = source.match(/^\s*/)[0];
    const trailing = source.match(/\s*$/)[0];
    const next = `${leading}${t(source.trim())}${trailing}`;
    if (node.nodeValue !== next) node.nodeValue = next;
  }

  function translateAttributes(element) {
    const names = ['placeholder', 'title', 'aria-label', 'alt'];
    let saved = originalAttributes.get(element);
    if (!saved) {
      saved = new Map();
      originalAttributes.set(element, saved);
    }
    for (const name of names) {
      if (!element.hasAttribute(name)) continue;
      if (!saved.has(name)) saved.set(name, element.getAttribute(name));
      const next = t(saved.get(name));
      if (element.getAttribute(name) !== next) element.setAttribute(name, next);
    }
  }

  function apply(root) {
    if (!root) return;
    const start = root.nodeType === Node.TEXT_NODE ? root.parentElement : root;
    if (!start) return;
    const elements = start.nodeType === Node.ELEMENT_NODE ? [start, ...start.querySelectorAll('*')] : [];
    for (const element of elements) {
      if (!element.matches('script,style')) translateAttributes(element);
    }
    const walker = document.createTreeWalker(start, NodeFilter.SHOW_TEXT);
    for (let node; (node = walker.nextNode());) {
      if (!node.parentElement.closest('script,style')) translateText(node);
    }
  }

  function setLocale(locale) {
    if (locale !== 'auto' && !supportedLocales.has(locale)) throw new Error(`Unsupported language: ${locale}`);
    localStorage.setItem('me_language', locale);
    document.documentElement.lang = getLocale();
    document.documentElement.dir = 'ltr';
    apply(document.body);
    window.dispatchEvent(new CustomEvent('me-language-change', { detail: { locale: getLocale() } }));
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.documentElement.lang = getLocale();
    document.documentElement.dir = 'ltr';
    document.title = t(document.title);
    apply(document.body);
    const observer = new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.addedNodes) apply(node);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }, { once: true });

  window.addEventListener('storage', event => {
    if (event.key === 'me_language') {
      document.documentElement.lang = getLocale();
      apply(document.body);
    }
  });

  window.MotionI18n = { getLocale, t, apply, setLocale };
  window.MotionI18n.getSupportedLocales = () => Array.from(supportedLocales);
})();
