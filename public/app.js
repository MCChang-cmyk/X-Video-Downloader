const form = document.querySelector('#lookup');
const input = document.querySelector('#post');
const paste = document.querySelector('.paste');
const submit = document.querySelector('.submit');
const status = document.querySelector('#status');
const results = document.querySelector('#results');
let lookup;
let currentPost;
const locale = document.documentElement.lang;
input.addEventListener('invalid', () => {
  input.setCustomValidity(input.value ? input.dataset.invalid : input.dataset.empty);
});
input.addEventListener('input', () => input.setCustomValidity(''));

function announce(message, error = false) {
  status.textContent = message;
  status.toggleAttribute('data-error', error);
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

function render(post) {
  const title = element('h2', post.author ? '@' + post.author : messages.videos);
  const summary = element('p', post.title);
  summary.className = 'post-text';
  results.replaceChildren(title, summary);
  post.videos.forEach((item, index) => {
    const clip = element('div');
    clip.className = 'clip';
    const heading = element('h3', post.videos.length > 1 ? messages.clip.replace('{n}', index + 1) : messages.preview);
    const preview = element('video');
    preview.controls = true;
    preview.playsInline = true;
    preview.preload = 'none';
    preview.src = item.preview;
    preview.setAttribute('aria-label', heading.textContent);
    if (item.thumbnail) preview.poster = item.thumbnail;
    const choices = element('div');
    choices.className = 'choices';
    item.formats.forEach(({ width, height, download }) => {
      const quality = width && height ? ' · ' + width + ' × ' + height : '';
      const link = element('a', messages.download + quality);
      link.className = 'download';
      const target = new URL(download, location.origin);
      if (target.origin !== location.origin || !target.pathname.startsWith('/api/download/')) return;
      if (locale !== 'en') target.searchParams.set('lang', locale);
      link.href = target.href;
      link.download = '';
      choices.append(link);
    });
    clip.append(heading, preview, choices);
    results.append(clip);
  });
  const another = element('button', messages.another);
  another.type = 'button';
  another.className = 'another';
  another.addEventListener('click', () => {
    form.reset();
    clearResults();
    input.focus();
  });
  results.append(another);
  currentPost = post;
  results.hidden = false;
  announce(post.videos.length === 1 ? messages.one : messages.many.replace('{n}', post.videos.length));
}

function clearResults() {
  currentPost = undefined;
  lookup?.abort();
  lookup = undefined;
  submit.disabled = false;
  announce('');
  results.hidden = true;
  results.replaceChildren();
}

input.addEventListener('input', clearResults);

paste.addEventListener('click', async () => {
  try {
    const value = (await navigator.clipboard.readText()).trim();
    if (!value) {
      announce(messages.clipboard);
      return;
    }
    input.value = value;
    input.dispatchEvent(new Event('input'));
  } catch {
    announce(messages.denied);
  } finally {
    input.focus();
  }
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  currentPost = undefined;
  lookup?.abort();
  const controller = new AbortController();
  lookup = controller;
  submit.disabled = true;
  results.hidden = true;
  results.replaceChildren();
  announce(messages.loading);
  try {
    const response = await fetch('/api/video?' + new URLSearchParams({ url: input.value.trim() }), { signal: controller.signal });
    const post = await response.json();
    if (controller.signal.aborted) return;
    if (!response.ok) {
      announce(messages.errors[post.code] || messages.failed, true);
      return;
    }
    render(post);
  } catch {
    if (!controller.signal.aborted) announce(messages.network, true);
  } finally {
    if (lookup === controller) {
      lookup = undefined;
      submit.disabled = false;
    }
  }
});

const menu = document.querySelector('.languages');
const questions = [...document.querySelectorAll('.faq details')];
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) menu.open = false;
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.open) {
    menu.open = false;
    menu.querySelector('summary').focus();
  }
});
document.querySelectorAll('.languages a, .footer-languages a').forEach(link => {
  const target = new URL(link.href);
  target.search = location.search;
  target.hash = location.hash;
  target.searchParams.delete('lang');
  if (link.lang === 'en') target.searchParams.set('lang', 'en');
  link.href = target.href;
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    target.hash = location.hash;
    link.href = target.href;
    menu.open = false;
    try { localStorage.setItem('locale', link.lang); } catch {}
    if (link.lang === locale) {
      event.preventDefault();
      return;
    }
    try {
      sessionStorage.setItem('languageSwitch', JSON.stringify({
        to: link.lang, time: Date.now(), input: input.value, post: currentPost,
        open: questions.map(item => item.open)
      }));
    } catch {}
  });
});

try {
  const state = JSON.parse(sessionStorage.getItem('languageSwitch'));
  sessionStorage.removeItem('languageSwitch');
  if (state?.to === locale && Date.now() - state.time < 30000) {
    input.value = state.input;
    questions.forEach((item, i) => { item.open = state.open[i]; });
    if (state.post) render(state.post);
  }
} catch {
  // Storage can be disabled or full. Language links still work.
}
