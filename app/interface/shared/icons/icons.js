// Icons by meaning. The rest of the app writes <i data-icon="run"></i> and never
// names a Google icon, so swapping in our own set only touches this folder.
//
// Google's set: https://fonts.google.com/icons (Material Symbols, Outlined)

const ICONS = {
  run: 'play_arrow',
  play: 'play_arrow',
  stop: 'stop',
  overwrite: 'layers',
  code: 'code',
  fullscreen: 'fullscreen',
  help: 'question_mark',
  learn: 'school',
  hint: 'lightbulb',
  done: 'check',
  locked: 'lock',
  out: 'open_in_new',
  again: 'replay',
  jump: 'skip_next',
  language: 'language',
  options: 'tune',
  capture: 'photo_camera',
  link: 'link',
  close: 'close',
  new: 'add',
  back: 'chevron_left',
  next: 'chevron_right',
  copy: 'content_copy',
  search: 'search',
  load: 'input',
  file: 'draft',
  open: 'folder_open',
  save: 'save',
  share: 'share',
  phone: 'smartphone',
  send: 'qr_code',
  tape: 'voicemail',
  picture: 'image',
  hand: 'pan_tool',
  grid: 'grid_4x4',
  toolbox: 'home_repair_service',
  shake: 'vibration',
  camera: 'videocam',
  'camera-off': 'videocam_off',
  warning: 'warning',
  mic: 'mic',
  'mic-off': 'mic_off',
  person: 'person',
  edit: 'edit',
  shuffle: 'shuffle',
  remove: 'delete',
  'person-add': 'person_add',
};

export function setIcon(element, name) {
  element.dataset.icon = name;
  element.textContent = ICONS[name];
  element.className = 'icon';
  element.setAttribute('aria-hidden', 'true');
}

// The font's name for an icon, for CSS to draw (content: attr(data-glyph)), so
// that the icon adds no text to what it sits in.
export function glyph(name) {
  return ICONS[name];
}

export function drawIcons(root = document) {
  for (const element of root.querySelectorAll('[data-icon]')) setIcon(element, element.dataset.icon);
}

// Only the icons listed above are downloaded.
const sheet = document.createElement('link');
sheet.rel = 'stylesheet';
sheet.crossOrigin = 'anonymous';
sheet.href = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20,400,0,0'
  + `&icon_names=${[...new Set(Object.values(ICONS))].sort().join(',')}&display=block`;
document.head.append(sheet);
