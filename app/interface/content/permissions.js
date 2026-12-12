// Everything a child reads about the camera, the microphone and the motion
// sensors. One line each: they go where the status is.

import { isPhone } from '../shared/scripts/dom.js';
import { phone } from './phone.js';

export const permissions = {
  camera: {
    name: 'the camera',
    missing: 'no camera here, so the program sees only black',
    allow: {
      computer: 'the camera is blocked: click the icon before the address and allow it',
      android: 'the camera is blocked: tap the icon before the address, then Permissions',
      iphone: 'the camera is blocked: tap the icon in the address bar, then Website Settings',
    },
  },
  mic: {
    name: 'the microphone',
    missing: 'no microphone here, so the program hears nothing',
    allow: {
      computer: 'the microphone is blocked: click the icon before the address and allow it',
      android: 'the microphone is blocked: tap the icon before the address, then Permissions',
      iphone: 'the microphone is blocked: tap the icon in the address bar, then Website Settings',
    },
  },
  motion: {
    name: 'the motion sensors',
    missing: 'no motion sensors here',
    allow: {
      computer: 'the motion sensors are blocked: click the icon before the address and allow them',
      android: 'the motion sensors are blocked: tap the icon before the address, then Permissions',
      iphone: 'the motion sensors are blocked: close Safari completely, and open this page again',
    },
  },
  asking: (names) => `the browser asks for ${names}. No is fine too`,
  running: isPhone ? phone.running : 'running, esc to stop',
  runningWithout: (names) => `running without ${names}`,
  buttons: {
    on: (name) => `Programs can use ${name} now. Press to switch it off`,
    off: (name) => `Programs can use ${name} when they need it. Press to never let them`,
    muted: (name) => `You switched off ${name}. Press to let programs use it again`,
    denied: (name) => `The browser blocks ${name}. Press to ask again`,
  },
};
