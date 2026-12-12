export const $ = (selector, root = document) => root.querySelector(selector);

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);

export const isTouch = matchMedia('(pointer: coarse)').matches;

// Small enough to be held in one hand. Tablets get the same page as computers.
export const isPhone = isTouch && Math.min(screen.width, screen.height) < 600;

// iPads call themselves Macs, but no Mac has a touch screen.
const isApple = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const device = isApple ? 'iphone' : isTouch ? 'android' : 'computer';
