// A pretend phone for computers, which cannot be tilted or shaken. The mouse
// tilts it too, while Shift is down.

import { $ } from '../shared/scripts/dom.js';
import { drawIcons } from '../shared/icons/icons.js';

const SLIDERS = [
  ['x', 'left / right', -1, 1, 0.01],
  ['y', 'back / forward', -1, 1, 0.01],
  ['heading', 'turn', 0, 359, 1],
];

export function createSimulator(panel, { onPose, onShake }) {
  const pose = { x: 0, y: 0, heading: 0 };
  let wasClosed = false; // then it does not come back by itself

  panel.innerHTML = `
    <div class="simulator__room" aria-hidden="true"><div class="simulator__phone"></div></div>
    ${SLIDERS.map(([id, label, min, max, step]) => `
      <label class="simulator__slider">${label}
        <input type="range" data-pose="${id}" min="${min}" max="${max}" step="${step}" value="0" title="Double-click to let go">
      </label>`).join('')}
    <button class="button" data-shake><i data-icon="shake"></i>shake</button>
    <button class="button button--icon" data-close title="Close the pretend phone" aria-label="Close the pretend phone"><i data-icon="close"></i></button>`;
  drawIcons(panel);
  const phone = $('.simulator__phone', panel);

  function set(change) {
    Object.assign(pose, change);
    for (const input of panel.querySelectorAll('[data-pose]')) input.value = pose[input.dataset.pose];
    phone.style.transform = `rotateX(${-pose.y * 60}deg) rotateY(${pose.x * 60}deg) rotateZ(${pose.heading}deg)`;
    onPose(pose);
  }

  function toggle(open = panel.hidden) {
    panel.hidden = !open;
    if (!open) wasClosed = true;
  }

  panel.addEventListener('input', ({ target }) => set({ [target.dataset.pose]: Number(target.value) }));
  panel.addEventListener('dblclick', ({ target }) => { if (target.dataset.pose) set({ [target.dataset.pose]: 0 }); });
  $('[data-close]', panel).onclick = () => toggle(false);
  $('[data-shake]', panel).onclick = () => {
    phone.animate([-8, 8, -6, 6, 0].map((x) => ({ translate: `${x}px` })), 400);
    onShake();
  };

  addEventListener('pointermove', (event) => {
    if (event.shiftKey) set({ x: (event.clientX / innerWidth) * 2 - 1, y: (event.clientY / innerHeight) * 2 - 1 });
  }, { capture: true, passive: true });

  set({});
  return { toggle, offer() { if (!wasClosed) toggle(true); } };
}
