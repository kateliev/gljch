// A button each for the camera and the microphone. It switches it off by
// hand, and shows when it is off or blocked. They are always there, like the rest of
// the masthead. The motion sensors have none: they see and hear nothing.

import { setIcon } from '../shared/icons/icons.js';

const ICONS = { camera: ['camera', 'camera-off'], mic: ['mic', 'mic-off'] };

// texts: content/permissions.js
export function createSenses(row, { texts, onToggle }) {
  const buttons = Object.fromEntries(Object.keys(ICONS).map((name) => {
    const button = document.createElement('button');
    button.className = 'button button--icon sense';
    button.append(document.createElement('i'));
    button.onclick = () => onToggle(name);
    row.append(button);
    return [name, button];
  }));
  for (const name of Object.keys(ICONS)) show(name, { state: 'off', isMuted: false });

  function show(name, { state, isMuted }) {
    const button = buttons[name];
    if (!button) return;
    const look = isMuted ? 'muted' : ['on', 'denied', 'missing'].find((each) => each === state) ?? 'off';
    const isCrossed = look !== 'on' && look !== 'off';
    setIcon(button.firstChild, ICONS[name][isCrossed ? 1 : 0]);
    button.dataset.look = look;
    button.setAttribute('aria-pressed', look === 'on');
    button.title = look === 'missing' ? texts[name].missing : texts.buttons[look](texts[name].name);
    button.setAttribute('aria-label', button.title);
  }

  return { show };
}
