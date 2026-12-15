// Which language the help and the tooltips speak. The first time it is the
// browser's, if we have it; after that, whatever was picked last.

export { translateTips } from './tips.js';

const KEY = 'gljch.language';

export function chooseLanguage(codes) {
  let picked = null;
  try { picked = localStorage.getItem(KEY); } catch { /* nothing remembered */ }
  if (codes.includes(picked)) return picked;
  const spoken = navigator.languages?.length ? navigator.languages : [navigator.language];
  return spoken.map((tag) => tag?.split('-')[0].toLowerCase()).find((code) => codes.includes(code)) ?? 'en';
}

export function rememberLanguage(code) {
  try { localStorage.setItem(KEY, code); } catch { /* then it is forgotten */ }
}
