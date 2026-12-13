// Blocking, root-only script. Subdirectories always serve their requested language.
(() => {
  if (location.pathname !== '/') return;
  const url = new URL(location.href);
  if (url.searchParams.get('lang') === 'en') {
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
    return;
  }
  const routes = JSON.parse(document.currentScript.dataset.routes);
  let saved;
  try { saved = localStorage.getItem('locale'); } catch {}
  const supported = Object.keys(routes);
  const match = tag => {
    try {
      const preferred = new Intl.Locale(tag).maximize();
      return supported.find(key => key.toLowerCase() === tag.toLowerCase())
        || supported.find(key => {
          const candidate = new Intl.Locale(key).maximize();
          return candidate.language === preferred.language && candidate.script === preferred.script;
        });
    } catch {
      return undefined;
    }
  };
  const locale = supported.includes(saved) ? saved :
    (navigator.languages || [navigator.language]).map(match).find(Boolean) || 'en';
  if (locale !== 'en') location.replace(routes[locale] + location.search + location.hash);
})();
