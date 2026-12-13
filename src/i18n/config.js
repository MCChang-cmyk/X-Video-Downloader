export const origin = 'https://x-video-downloader.clipdock.workers.dev';
export const locales = [
  { locale: 'en', name: 'English', og: 'en_US' },
  { locale: 'es', name: 'Español', og: 'es_ES' },
  { locale: 'pt-BR', name: 'Português (Brasil)', og: 'pt_BR' },
  { locale: 'ja', name: '日本語', og: 'ja_JP' },
  { locale: 'id', name: 'Bahasa Indonesia', og: 'id_ID' },
  { locale: 'zh-TW', name: '繁體中文', og: 'zh_TW', short: '繁中' }
].map(item => ({
  direction: 'ltr',
  path: item.locale === 'en' ? '/' : '/' + item.locale.toLowerCase() + '/',
  short: item.locale.toUpperCase(),
  ...item
}));
