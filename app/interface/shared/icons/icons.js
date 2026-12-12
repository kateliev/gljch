// Icons by meaning. The rest of the app writes <i data-icon="run"></i> and never
// names a Google icon, so swapping in our own set only touches this folder.
//
// Google's set: https://fonts.google.com/icons (Material Symbols, Sharp)

const ICONS = {
  run: 'play_arrow',
  stop: 'stop',
  overwrite: 'layers',
  code: 'code',
  fullscreen: 'fullscreen',
  help: 'question_mark',
  capture: 'photo_camera',
  link: 'link',
  close: 'close',
  new: 'add',
  back: 'chevron_left',
  next: 'chevron_right',
  copy: 'content_copy',
  load: 'input',
  open: 'folder_open',
  save: 'save',
  share: 'share',
  phone: 'smartphone',
  send: 'qr_code_2',
  shake: 'vibration',
  camera: 'videocam',
  'camera-off': 'videocam_off',
  mic: 'mic',
  'mic-off': 'mic_off',
  motion: 'screen_rotation',
  'motion-off': 'screen_lock_rotation',
};

export function setIcon(element, name) {
  element.dataset.icon = name;
  element.textContent = ICONS[name];
  element.className = 'icon';
  element.setAttribute('aria-hidden', 'true');
}

export function drawIcons(root = document) {
  for (const element of root.querySelectorAll('[data-icon]')) setIcon(element, element.dataset.icon);
}

// Only the icons listed above are downloaded.
const sheet = document.createElement('link');
sheet.rel = 'stylesheet';
sheet.crossOrigin = 'anonymous';
sheet.href = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Sharp:opsz,wght,FILL,GRAD@24,400,0,0'
  + `&icon_names=${[...new Set(Object.values(ICONS))].sort().join(',')}&display=block`;
document.head.append(sheet);
