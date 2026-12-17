// Puts play-html together, like gljch's main.js: the editor and its tabs, the
// site and the page that shows it, the help, and the buttons and keys.

import { $ } from '../interface/shared/scripts/dom.js';
import { download } from '../interface/shared/scripts/download.js';
import { capture } from '../interface/capture/index.js';
import { glyph, drawIcons, setIcon } from './icons.js';
import { problemOf } from './check.js';
import { createComplete } from './complete.js';
import { createEditor } from './editor.js';
import { createHelp } from './help.js';
import { createSend, makeSiteLink, takeSiteLink } from './link.js';
import { createSite, isPage } from './site.js';
import { createTabs } from './tabs.js';
import { makeZip, readZip } from './zip.js';

const LIVE_DELAY_MS = 250; // the page follows the code this long after the last letter
const NARROW = 1100; // below this, help covers the code
const MAX_PICTURE_BYTES = 5_000_000;
const MAX_PAGE_BYTES = 1_000_000;
const TEXT = /\.(?:html?|css|txt)$/i;
const PICTURE = /\.(?:png|jpe?g|gif|webp|svg)$/i;

export async function start({ hasSite }) {
  const status = $('#status');
  const frame = $('#page');
  let isLive = true;
  let hints = new Map(); // 'tag:h1': what it is, for the suggestions
  let isVisiting = false; // a link in the page opened a tab: it is already showing

  const complete = createComplete($('#complete'), {
    files: () => tabs.files.map(({ name }) => name),
    hintOf: (kind, name) => hints.get(`${kind}:${name}`) ?? '',
    isCss: () => /\.css$/i.test(tabs.current?.name ?? ''),
  });
  const editor = createEditor($('#stage'), { onInput, complete });
  const site = createSite(frame, { hasSite, onVisit, onPick, onKey: (event) => onKey(event) });
  const sendPanel = createSend($('#send-panel'), {
    onCopy: (href) => copyText(href, 'copied a link to your site'),
  });
  const tabs = createTabs($('#tabs'), {
    editor,
    onOpen(file) {
      if (isVisiting) return;
      show(file);
    },
    onChange(file, before) {
      if (before) site.remove(before);
      queue(async () => {
        await site.write(file.name, file.kind === 'picture' ? file.blob : file.code);
        if (tabs.current && (file === tabs.current || file.kind === 'picture')) site.show(file === tabs.current ? file : tabs.current, { how: 'reload' });
      });
    },
    onClose(file) {
      site.remove(file.name);
      setStatus(`closed ${file.name}, it is not in the site any more.`, '', { label: 'bring it back', onClick: () => { tabs.reopen(); setStatus('ready'); } });
    },
    onNew: () => newPage(),
    onProblem: (message) => setStatus(message, 'error'),
  });

  // --- the page follows the code

  // One write at a time, in order: the page must never show an older one.
  let line = Promise.resolve();
  const queue = (job) => { line = line.then(job).catch(() => {}); return line; };

  let timer = 0;
  function onInput() {
    tabs.changed();
    clearTimeout(timer);
    if (isLive) timer = setTimeout(render, LIVE_DELAY_MS);
  }

  // Writes the page in front to the site, and shows it: changed in place,
  // or loaded fresh (Ctrl+Enter).
  function render({ fresh = false } = {}) {
    clearTimeout(timer);
    const file = tabs.current;
    if (!file || file.kind === 'picture') return show(file);
    const { code } = file;
    queue(async () => {
      await site.write(file.name, code);
      if (file === tabs.current) site.show(file, { how: fresh ? 'reload' : 'update', code });
    });
    sayHow(file);
  }

  // Another tab, without writing anything: what the site has is shown.
  function show(file) {
    if (!file) return;
    queue(() => site.show(file, { how: 'open' }));
    sayHow(file);
  }

  function sayHow(file) {
    if (file.kind === 'picture') return setStatus(`${file.name} is in the site: <img src="${file.name}"> shows it`);
    if (!hasSite) return setStatus('only this page shows here: this browser window allows no links between pages', 'running');
    const problem = isPage(file.name) ? problemOf(file.code) : null;
    if (!isLive) setStatus('paused: the page waits for play, or Ctrl+Enter');
    else if (problem) setStatus(problem);
    else setStatus(`live: ${file.name}`, 'running');
  }

  // A link in the page went to another file of the site: its tab opens too,
  // or if it is not there yet, the status line offers to make it.
  function onVisit(name, { inFrame = false } = {}) {
    const file = tabs.find(name);
    if (!file) {
      setStatus(`no ${name} yet.`, '', { label: `make ${name}`, onClick: () => makeMissing(name) });
      return;
    }
    if (inFrame || file === tabs.current) return;
    isVisiting = true;
    tabs.open(file, { showCode: false });
    isVisiting = false;
    sayHow(file);
  }

  function makeMissing(name) {
    const code = /\.css$/i.test(name) ? 'body {\n  \n}\n' : null;
    tabs.openBlank(name, code);
    render({ fresh: true });
  }

  function newPage() {
    const missing = site.shown && isPage(site.shown) && !tabs.find(site.shown) ? site.shown : null;
    if (missing) makeMissing(missing);
    else tabs.openBlank();
  }

  function onPick({ name, tag, index }) {
    const file = tabs.find(name);
    if (!file || file.kind === 'picture') return;
    if (file !== tabs.current) tabs.open(file);
    editor.show(true);
    const found = file.page.jumpToTag?.(tag, index);
    if (found) setStatus(`line ${found.line} of ${file.name}: <${tag}>`);
    else setStatus(`<${tag}>: the browser added this tag for you`);
  }

  function setLive(on) {
    isLive = on;
    const button = $('#play');
    button.classList.toggle('button--solid', on);
    button.setAttribute('aria-pressed', on);
    button.setAttribute('aria-label', on ? 'Live' : 'Paused');
    button.title = on
      ? 'Live: the page follows the code as you type. Press to pause it (Ctrl+Enter shows it now)'
      : 'Paused: the page waits. Press to make it live again (Ctrl+Enter shows it now)';
    setIcon($('i', button), on ? 'run' : 'pause');
    $('.button__label', button).textContent = on ? 'play' : 'pause';
    if (on) render();
    else if (tabs.current) sayHow(tabs.current);
  }

  // --- the status line, as in gljch's controls

  function setStatus(text, kind = '', button = null) {
    const inside = document.createElement('span');
    inside.className = 'status__text';
    inside.textContent = status.title = text;
    status.replaceChildren(inside);
    status.dataset.kind = kind;
    if (kind === 'error') {
      const icon = document.createElement('i');
      icon.className = 'icon status__icon';
      icon.dataset.glyph = glyph('warning');
      icon.setAttribute('aria-hidden', 'true');
      status.prepend(icon);
    }
    if (!button) return;
    inside.textContent = `${text} `;
    const element = document.createElement('button');
    element.className = 'status__button';
    element.textContent = button.label;
    element.onclick = button.onClick;
    status.append(element);
  }

  // --- files

  function pick(accept, onFiles) {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = accept;
    input.onchange = () => onFiles([...input.files]);
    input.click();
  }

  // Pages open in tabs; pictures join the site, and the page in front gets an
  // <img> for each. A zip is a whole site.
  async function openFiles(list) {
    const pictures = [];
    for (const file of list) {
      try {
        if (/\.zip$/i.test(file.name) || file.type === 'application/zip') await openSite(file);
        else if (PICTURE.test(file.name) || file.type.startsWith('image/')) pictures.push(addPicture(file, file.name));
        else if (TEXT.test(file.name) || file.type.startsWith('text/')) {
          if (file.size > MAX_PAGE_BYTES) throw new Error(`${file.name} is too big for a page`);
          tabs.openNew({ name: file.name, code: (await file.text()).replaceAll('\r\n', '\n') });
          setStatus(`loaded ${file.name}`);
        } else setStatus(`${file.name}: only pages (.html), pictures and sites (.zip)`, 'error');
      } catch (error) {
        setStatus(`could not load ${file.name}: ${error.message}`, 'error');
      }
    }
    const added = pictures.filter(Boolean);
    if (!added.length) return;
    const page = tabs.current?.page;
    if (page?.insert) page.insert(added.map((name) => `<img src="${name}" alt="">`).join('\n'));
    setStatus(`${added.join(', ')} ${added.length > 1 ? 'are' : 'is'} in the site${page?.insert ? ', and on this page' : ''}`);
  }

  // The name it is in the site under, or null.
  function addPicture(blob, name) {
    if (blob.size > MAX_PICTURE_BYTES) {
      setStatus(`${name} is too big a picture: 5 MB at most`, 'error');
      return null;
    }
    return tabs.add({ name: name.toLowerCase().replace(/\s+/g, '-'), kind: 'picture', blob }).name;
  }

  async function openSite(zip) {
    const files = await readZip(zip);
    const pages = [];
    for (const { name, bytes } of files) {
      if (PICTURE.test(name)) tabs.add({ name, kind: 'picture', blob: new Blob([bytes], { type: typeOfPicture(name) }) });
      else if (TEXT.test(name)) pages.push(tabs.add({ name, code: new TextDecoder().decode(bytes).replaceAll('\r\n', '\n') }));
    }
    const first = pages.find(({ name }) => name === 'index.html') ?? pages[0];
    if (first) tabs.open(first);
    setStatus(`loaded ${files.length} files from ${zip.name}`);
  }

  function save() {
    const file = tabs.current;
    if (!file) return;
    tabs.commitName();
    const name = file.name.split('/').at(-1);
    download(name, file.kind === 'picture' ? file.blob : new Blob([file.code], { type: 'text/html' }));
    tabs.setSaved(file);
    setStatus(`saved ${name}`);
  }

  async function copyText(value, message) {
    try {
      await navigator.clipboard.writeText(value);
      setStatus(message);
    } catch {
      setStatus('could not copy the link automatically', 'error');
    }
  }

  async function copySiteLink() {
    const made = await makeSiteLink(tabs.files, tabs.current);
    if (!made) return setStatus('add a page first: pictures do not travel in links', 'error');
    const note = made.skippedPictures ? ' (pictures stay on this device; use site .zip for them)' : '';
    await copyText(made.href, `copied a link to ${made.count} ${made.count === 1 ? 'page' : 'pages'}${note}`);
  }

  async function sendSite() {
    const made = await makeSiteLink(tabs.files, tabs.current);
    if (!made) return setStatus('add a page first: pictures do not travel in links', 'error');
    sendPanel.open(made.href, { skippedPictures: made.skippedPictures });
  }

  function saveSite() {
    tabs.commitName();
    const encoder = new TextEncoder();
    Promise.all(tabs.files.map(async (file) => ({
      name: file.name,
      bytes: file.kind === 'picture' ? new Uint8Array(await file.blob.arrayBuffer()) : encoder.encode(file.code),
    }))).then((files) => {
      download('my-site.zip', makeZip(files));
      for (const file of tabs.files) tabs.setSaved(file);
      setStatus(`saved my-site.zip: ${files.length} files. Unzip it and open index.html`);
    });
  }

  // Dropped anywhere, or pasted: a picture copied somewhere else.
  document.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  document.addEventListener('drop', (event) => {
    if (!event.dataTransfer?.files.length) return;
    event.preventDefault();
    openFiles([...event.dataTransfer.files]);
  });
  document.addEventListener('paste', (event) => {
    const data = event.clipboardData;
    const pictures = [...(data?.files ?? [])].filter((file) => file.type.startsWith('image/'));
    if (!pictures.length || data.types.includes('text/plain')) return;
    event.preventDefault();
    openFiles(pictures.map((file, i) => new File([file], `picture${i ? `-${i + 1}` : ''}.${file.type.split('/')[1] === 'jpeg' ? 'jpg' : file.type.split('/')[1]}`, { type: file.type })));
  });

  // --- the screen

  async function captureAll() {
    const name = `${(site.shown ?? 'page').split('/').at(-1).replace(/\.\w+$/, '')}.png`;
    try {
      const root = document.documentElement;
      root.classList.add('is-capturing'); // the interface, without the black behind it
      const interfaceOnly = capture(); // it copies the page at once
      root.classList.remove('is-capturing');
      const canvas = await site.picture();
      const ctx = canvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'destination-over'; // black wherever the page is not
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(await createImageBitmap(await interfaceOnly), 0, 0, canvas.width, canvas.height);
      download(name, await new Promise((resolve) => canvas.toBlob(resolve, 'image/png')));
      setStatus(`captured ${name}`);
    } catch (error) {
      setStatus(`could not capture: ${error.message}`, 'error');
    }
  }

  function toggleCode() { editor.show(!editor.isVisible); }

  function toggleBoxes() {
    const on = site.setBoxes();
    $('#boxes').classList.toggle('is-on', on);
    $('#boxes').setAttribute('aria-pressed', on);
    setStatus(on ? 'boxes on: dashed lines show every box (Alt+click anything to find its tag)' : 'boxes off');
  }

  function togglePhone() {
    const on = frame.classList.toggle('is-phone');
    $('#phone').classList.toggle('is-on', on);
    $('#phone').setAttribute('aria-pressed', on);
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setStatus('full screen is not allowed here');
    }
  }
  $('#fullscreen').hidden = !document.fullscreenEnabled;

  // Esc and the logo: back to the code, whatever is open.
  function backToCode() {
    if (sendPanel.isOpen) {
      sendPanel.close();
      return;
    }
    complete.close();
    editor.show(true);
    editor.focus();
  }

  // On a small screen some buttons are behind this one: options.css.
  const options = $('#options');
  const opener = $('#open-options');
  const toggleOptions = (open) => opener.setAttribute('aria-expanded', options.classList.toggle('is-open', open));
  opener.onclick = () => toggleOptions();
  addEventListener('pointerdown', ({ target }) => {
    if (!target.closest?.('#options, #open-options')) toggleOptions(false);
  }, { capture: true, passive: true });

  // --- buttons and keys

  let help = null;
  const actions = {
    render: () => render({ fresh: true }),
    toggleLive: () => setLive(!isLive),
    save,
    saveSite,
    copyLink: copySiteLink,
    send: sendSite,
    load: () => pick('.html,.htm,.zip,.css,.txt,image/*', openFiles),
    picture: () => pick('image/*', openFiles),
    capture: captureAll,
    toggleCode,
    toggleBoxes,
    togglePhone,
    toggleFullscreen,
    toggleHelp: () => help?.toggle(),
    backToCode,
    newTab: newPage,
    closeTab: () => tabs.closeCurrent(),
  };

  $('#play').onclick = actions.toggleLive;
  $('#save').onclick = actions.save;
  $('#save-site').onclick = actions.saveSite;
  $('#link').onclick = actions.copyLink;
  $('#send').onclick = actions.send;
  $('#load').onclick = actions.load;
  $('#picture').onclick = actions.picture;
  $('#capture').onclick = actions.capture;
  $('#show-code').onclick = actions.toggleCode;
  $('#boxes').onclick = actions.toggleBoxes;
  $('#phone').onclick = actions.togglePhone;
  $('#fullscreen').onclick = actions.toggleFullscreen;
  $('#open-help').onclick = actions.toggleHelp;
  $('#logo').onclick = actions.backToCode;

  addEventListener('keydown', onKey);
  function onKey(event) {
    const ctrl = event.ctrlKey || event.metaKey;
    let action = null;
    if (ctrl && event.key === 'Enter') action = actions.render;
    else if (event.key === 'Escape') action = actions.backToCode;
    else if (event.key === 'F1') action = actions.toggleHelp;
    else if (event.key === 'F2') action = actions.toggleBoxes;
    else if (ctrl && event.shiftKey && event.code === 'KeyH') action = actions.toggleCode;
    else if (ctrl && event.shiftKey && event.code === 'KeyS') action = actions.saveSite;
    else if (ctrl && !event.shiftKey && event.code === 'KeyS') action = actions.save;
    else if (ctrl && !event.shiftKey && event.code === 'KeyO') action = actions.load;
    else if (event.altKey && !ctrl && /^Digit[1-9]$/.test(event.code)) action = () => tabs.open(event.code.at(-1) - 1);
    else if (event.altKey && !ctrl && event.code === 'KeyN') action = actions.newTab;
    else if (event.altKey && !ctrl && event.code === 'KeyW') action = actions.closeTab;
    else if (event.altKey && !ctrl && event.code === 'KeyC') action = actions.capture;
    if (!action) return;
    event.preventDefault();
    if (!event.repeat) action();
  }

  // --- starting

  drawIcons();
  setStatus('loading...');
  const content = await loadContent();
  hints = new Map(content.reference.map(({ kind, name, summary }) => [`${kind}:${name}`, summary.split(/(?<=\.)\s/)[0]]));
  help = createHelp($('#help'), content, {
    onInsert({ example }) {
      const page = tabs.current?.page;
      if (!page?.insert) return setStatus('open a page first: a picture has no code', 'error');
      if (innerWidth < NARROW) help.toggle(false);
      editor.show(true);
      page.insert(example);
    },
    onLoad({ files }) {
      const clashes = tabs.openSample(files);
      if (innerWidth < NARROW) help.toggle(false);
      if (clashes.length) setStatus(`you have your own ${clashes.join(' and ')}, so the example's got a number: its links still go to yours`);
    },
  });

  const restored = await tabs.restore((name) => site.read(name));
  const shared = await takeSiteLink().catch(() => ({ broken: true }));
  if (shared?.files) {
    const clashes = tabs.openSample(shared.files, { isSample: false, active: shared.active });
    await site.keepOnly(tabs.files);
    for (const file of tabs.files) if (file.kind !== 'picture') await site.write(file.name, file.code);
    render();
    if (clashes.length) setStatus(`opened link (${clashes.join(' and ')} got a number so your own stay safe)`);
    else setStatus(`opened ${shared.files.length} ${shared.files.length === 1 ? 'page' : 'pages'} from the link`);
    return;
  }
  await site.keepOnly(tabs.files);
  if (!restored) tabs.openSample(content.examples[0].files);
  else for (const file of tabs.files) if (file.kind !== 'picture') await site.write(file.name, file.code);
  render();
  if (shared?.broken) setStatus('could not open the site in that link: it looks cut off or damaged', 'error');
}

function typeOfPicture(name) {
  const extension = name.split('.').at(-1).toLowerCase();
  return { jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml' }[extension] ?? `image/${extension}`;
}

// --- what the help says

const at = (path) => new URL(`content/${path}`, import.meta.url);
const text = async (path) => {
  const response = await fetch(at(path));
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.text();
};

async function loadContent() {
  const [guide, reference, list] = await Promise.all([
    text('guide.html'),
    text('reference.json').then(JSON.parse),
    text('examples/index.json').then(JSON.parse),
  ]);
  const examples = await Promise.all(list.map(async ({ files, ...example }) => ({
    ...example,
    files: await Promise.all(files.map(async (name) => ({ name, code: (await text(`examples/${name}`)).replaceAll('\r\n', '\n') }))),
  })));
  return { guide, reference, examples };
}
