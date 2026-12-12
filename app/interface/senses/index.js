// A button each for the camera, the microphone and the motion sensors. It shows
// whether a program is using it, and switches it off by hand. It appears when
// the first program wants it.

import { setIcon } from '../shared/icons/icons.js';

const ICONS = { camera: ['camera', 'camera-off'], mic: ['mic', 'mic-off'], motion: ['motion', 'motion-off'] };

// texts: content/permissions.js
export function createSenses(row, { texts, onToggle }) {
  const buttons = Object.fromEntries(Object.keys(ICONS).map((name) => {
    const button = document.createElement('button');
    button.className = 'button button--icon sense';
    button.append(document.createElement('i'));
    button.onclick = () => onToggle(name);
    button.hidden = true;
    row.append(button);
    return [name, button];
  }));
  for (const name of Object.keys(ICONS)) show(name, { state: 'off', isMuted: false });

  function show(name, { state, isMuted }) {
    const button = buttons[name];
    const look = isMuted ? 'muted' : ['on', 'denied', 'missing'].find((each) => each === state) ?? 'off';
    const isCrossed = look !== 'on' && look !== 'off';
    setIcon(button.firstChild, ICONS[name][isCrossed ? 1 : 0]);
    button.dataset.look = look;
    button.setAttribute('aria-pressed', look === 'on');
    button.title = look === 'missing' ? texts[name].missing : texts.buttons[look](texts[name].name);
    button.setAttribute('aria-label', button.title);
  }

  // needs: { camera: true, ... }
  function offer(needs) {
    for (const [name, button] of Object.entries(buttons)) if (needs[name]) button.hidden = false;
  }

  return { show, offer };
}
