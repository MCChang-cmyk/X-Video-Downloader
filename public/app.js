const form = document.querySelector('#lookup');
const input = document.querySelector('#post');
const paste = document.querySelector('.paste');
const submit = document.querySelector('.submit');
const status = document.querySelector('#status');
const results = document.querySelector('#results');
let lookup;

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
  const title = element('h2', post.author ? '@' + post.author : 'Post videos');
  const summary = element('p', post.title);
  summary.className = 'post-text';
  results.replaceChildren(title, summary);
  post.videos.forEach((item, index) => {
    const clip = element('div');
    clip.className = 'clip';
    const heading = element('h3', post.videos.length > 1 ? 'Video ' + (index + 1) : 'Video preview');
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
      const link = element('a', 'Download MP4' + quality);
      link.className = 'download';
      link.href = download;
      link.download = '';
      choices.append(link);
    });
    clip.append(heading, preview, choices);
    results.append(clip);
  });
  const another = element('button', 'Download Another Video');
  another.type = 'button';
  another.className = 'another';
  another.addEventListener('click', () => {
    form.reset();
    clearResults();
    input.focus();
  });
  results.append(another);
  results.hidden = false;
}

function clearResults() {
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
      announce('Your clipboard is empty.');
      return;
    }
    input.value = value;
    input.dispatchEvent(new Event('input'));
  } catch {
    announce('Clipboard access is unavailable. Paste the link directly into the field.');
  } finally {
    input.focus();
  }
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  lookup?.abort();
  const controller = new AbortController();
  lookup = controller;
  submit.disabled = true;
  results.hidden = true;
  results.replaceChildren();
  announce('Finding videos…');
  try {
    const response = await fetch('/api/video?' + new URLSearchParams({ url: input.value.trim() }), { signal: controller.signal });
    const post = await response.json();
    if (controller.signal.aborted) return;
    if (!response.ok) {
      announce(post.error || 'Could not find videos. Please try again.', true);
      return;
    }
    render(post);
    announce(post.videos.length === 1 ? 'Found 1 downloadable video.' : 'Found ' + post.videos.length + ' downloadable videos.');
  } catch {
    if (!controller.signal.aborted) announce('Could not connect. Please try again.', true);
  } finally {
    if (lookup === controller) {
      lookup = undefined;
      submit.disabled = false;
    }
  }
});
