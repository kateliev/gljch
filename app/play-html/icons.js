// Icons by meaning, like interface/shared/icons/icons.js, with the few that
// play-html has and gljch has not. A copy and not an import: the font only
// brings the icons in its list, and that list is asked for once.
//
// Google's set: https://fonts.google.com/icons (Material Symbols, Outlined)

const ICONS = {
  run: 'play_arrow',
  pause: 'pause',
  code: 'code',
  fullscreen: 'fullscreen',
  help: 'question_mark',
  language: 'language',
  options: 'tune',
  capture: 'photo_camera',
  close: 'close',
  new: 'add',
  back: 'chevron_left',
  next: 'chevron_right',
  copy: 'content_copy',
  search: 'search',
  load: 'input',
  insert: 'add_notes',
  open: 'folder_open',
  save: 'save',
  site: 'folder_zip',
  link: 'link',
  send: 'qr_code',
  boxes: 'select_all',
  phone: 'smartphone',
  picture: 'image',
  warning: 'warning',
};

export function setIcon(element, name) {
  element.dataset.icon = name;
  element.textContent = ICONS[name];
  element.className = 'icon';
  element.setAttribute('aria-hidden', 'true');
}

// The font's name for an icon, for CSS to draw (content: attr(data-glyph)).
export const glyph = (name) => ICONS[name];

export function drawIcons(root = document) {
  for (const element of root.querySelectorAll('[data-icon]')) setIcon(element, element.dataset.icon);
}

const sheet = document.createElement('link');
sheet.rel = 'stylesheet';
sheet.crossOrigin = 'anonymous';
sheet.href = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20,400,0,0'
  + `&icon_names=${[...new Set(Object.values(ICONS))].sort().join(',')}&display=block`;
document.head.append(sheet);
