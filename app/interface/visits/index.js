// Counts visits at https://gljch.goatcounter.com. We ask for the address of the
// counter ourselves and do not load its script, because a page that can see
// through the camera runs no code from anybody else. It says only that the page was
// opened, from which site, and how wide the screen is. Never the part after the
// #, which can have a whole program in it. index.html has to allow the address.

const COUNTER = 'https://gljch.goatcounter.com/count';
const SITE = 'gljch.com'; // copies on other computers count nothing

export function countVisit() {
  if (location.hostname !== SITE) return;
  const visit = new URLSearchParams({ p: location.pathname, t: document.title, r: document.referrer, s: screen.width });
  navigator.sendBeacon?.(`${COUNTER}?${visit}`);
}
