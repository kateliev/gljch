// A picture of everything on the page, as it is right now: the canvas, the code,
// the interface, and whatever a program has done to them.
//
// Browsers have no command for this that does not ask for permission every time.
// But they can draw an SVG, and an SVG can hold a page. So the page is copied
// into one. Nothing in an SVG may come from outside: styles, fonts and the
// canvas have to go along inside it.

const SVG = 'http://www.w3.org/2000/svg';
const NOT_XML = /[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu;

const styles = new Map(); // by address, so that only the first picture has to fetch them

export async function capture() {
  const width = innerWidth;
  const height = innerHeight;
  const scale = devicePixelRatio;
  const paper = getComputedStyle(document.documentElement).backgroundColor;
  const links = [...document.querySelectorAll('link[rel="stylesheet"]')].map(({ href }) => href);
  const page = copyPage(); // before anything that takes time

  const css = await Promise.all(links.map(styleOf));
  const style = document.createElement('style');
  // The page's own background would cover the canvas, which is under it here.
  style.textContent = `${css.join('\n')}\nhtml { background: none; }`;
  page.prepend(style);

  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  svg.style.cssText = page.style.cssText; // in here, :root is the svg
  const frame = document.createElementNS(SVG, 'foreignObject');
  frame.setAttribute('width', width);
  frame.setAttribute('height', height);
  frame.append(page);
  svg.append(frame);

  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg).replace(NOT_XML, ''))}`;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no picture'))), 'image/png');
  });
}

// A copy of the page, with everything that a plain copy would lose.
function copyPage() {
  const page = document.documentElement.cloneNode(true);
  const from = [document.documentElement, ...document.documentElement.querySelectorAll('*')];
  const to = [page, ...page.querySelectorAll('*')];

  for (const animation of document.getAnimations()) freeze(animation, to[from.indexOf(animation.effect.target)]);
  from.forEach((element, i) => {
    const copy = to[i];
    if (element.matches('input')) copy.setAttribute('value', element.value);
    else if (element.matches('textarea')) copy.textContent = element.value;
    else if (element.matches('canvas')) copy.replaceWith(pictureOf(element));
    else if (element.scrollTop || element.scrollLeft) scroll(copy, element.scrollLeft, element.scrollTop);
    const isScrollable = element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight;
    if (isScrollable && !hasScrollbar(element)) copy.style.scrollbarWidth = 'none';
  });
  page.querySelector('head').remove();
  return page;
}

// In the copy, an animation would start again from the beginning.
function freeze({ effect }, copy) {
  if (!copy || effect.pseudoElement) return;
  const now = getComputedStyle(effect.target);
  copy.style.animation = copy.style.transition = 'none';
  for (const frame of effect.getKeyframes()) {
    for (const property of Object.keys(frame)) if (property in now) copy.style[property] = now[property];
  }
}

function pictureOf(canvas) {
  const image = new Image();
  image.id = canvas.id;
  image.src = canvas.toDataURL();
  return image;
}

// Some browsers show none, or put them on top; then the copy may not make room for one.
function hasScrollbar(element) {
  const { borderLeftWidth, borderRightWidth, borderTopWidth, borderBottomWidth } = getComputedStyle(element);
  return element.offsetWidth - element.clientWidth > parseFloat(borderLeftWidth) + parseFloat(borderRightWidth) + 1
    || element.offsetHeight - element.clientHeight > parseFloat(borderTopWidth) + parseFloat(borderBottomWidth) + 1;
}

function scroll(copy, x, y) {
  const inside = document.createElement('div');
  inside.style.translate = `${-x}px ${-y}px`;
  inside.append(...copy.childNodes);
  copy.append(inside);
}

// A stylesheet with everything it points to inside it.
function styleOf(href) {
  if (!styles.has(href)) {
    const style = inline(href);
    style.catch(() => styles.delete(href)); // try again next time
    styles.set(href, style);
  }
  return styles.get(href);
}

async function inline(href) {
  const css = await (await get(href)).text();
  const withImports = await replaceAll(css, /@import url\("([^"]+)"\);/g, ([, url]) => styleOf(new URL(url, href).href));
  return replaceAll(withImports, /url\(["']?([^"')#][^"')]*)["']?\)/g, async ([rule, url]) => (
    url.startsWith('data:') ? rule : `url("${await dataOf(new URL(url, href).href)}")`));
}

async function replaceAll(text, pattern, replace) {
  const found = [...text.matchAll(pattern)];
  const parts = await Promise.all(found.map(replace));
  return text.replace(pattern, () => parts.shift());
}

async function dataOf(href) {
  const blob = await (await get(href)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function get(href) {
  const response = await fetch(href);
  if (!response.ok) throw new Error(`${href}: ${response.status}`);
  return response;
}
