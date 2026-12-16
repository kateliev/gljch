// The first thing that runs. The pages being made are served by sw.js, so it
// has to be there first.
//
// A page that came with gljch's isolation headers (from gljch's own service
// worker, or from the development server) cannot show them: then it loads once
// more, from sw.js, which leaves them out.

const RELOADED = 'play-html.reloaded';
const MAX_RELOADS = 2; // after a forced reload (Ctrl+Shift+R), the first one still goes past the service worker

async function getSite() {
  const { serviceWorker } = navigator;
  if (!serviceWorker) return false;
  try {
    const registration = await serviceWorker.register('sw.js');
    if (!(await isReady(registration))) return false;
  } catch {
    return false; // private windows may have no service workers
  }
  if (!crossOriginIsolated) {
    sessionStorage.removeItem(RELOADED);
    return true;
  }
  const reloads = Number(sessionStorage.getItem(RELOADED));
  if (reloads >= MAX_RELOADS) return false;
  sessionStorage.setItem(RELOADED, reloads + 1);
  location.reload();
  return null;
}

function isReady({ active, waiting, installing }) {
  if (active) return true;
  const worker = waiting ?? installing;
  return new Promise((resolve) => {
    const look = () => {
      if (worker.state === 'activated') resolve(true);
      else if (worker.state === 'redundant') resolve(false);
    };
    worker.addEventListener('statechange', look);
    look();
  });
}

const hasSite = await getSite();
if (hasSite !== null) {
  const { start } = await import('./main.js');
  start({ hasSite });
}
