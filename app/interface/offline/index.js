// The service worker (sw.js) does three jobs: it keeps the whole site on this
// device, so that it opens fast and works offline; on hosts that cannot send
// headers, such as GitHub Pages, it adds the ones that make wait() a real sleep
// and sensors possible; and it keeps programs away from the network. The headers
// only count from the next page load on, so the very first visit reloads once.

const RELOADED = 'gljch-reloaded';
const MAX_RELOADS = 2; // after a forced reload (Ctrl+Shift+R), the first one still goes past the service worker
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
const WORKER = new URL('../../sw.js', import.meta.url); // at the top of the site, so that it looks after every page in it

// Gives true if the page is about to load again.
export async function goOffline() {
  const { serviceWorker } = navigator;
  if (!serviceWorker) return false;
  if (crossOriginIsolated) {
    sessionStorage.removeItem(RELOADED); // it worked: next time it may try again
    if (isLocal && !serviceWorker.controller) return false; // development server: no caching
    serviceWorker.register(WORKER).catch(() => {}); // looks for a newer one; nobody has to wait for that
    return false;
  }
  const reloads = Number(sessionStorage.getItem(RELOADED));
  if (reloads >= MAX_RELOADS) return false;
  if (!(await isReady(await serviceWorker.register(WORKER)))) return false;
  sessionStorage.setItem(RELOADED, reloads + 1);
  location.reload();
  return true;
}

// Whether the service worker gets to work. It does not if the network fails
// while it collects its files.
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

// Tells when there is a newer gljch than the one on the screen. It is already
// on the device then, and the next load brings it.
export function onNewer(callback) {
  const { serviceWorker } = navigator;
  if (!serviceWorker?.controller) return;
  serviceWorker.addEventListener('message', ({ data }) => { if (data === 'there is a newer one') callback(); });
  serviceWorker.controller.postMessage('is there a newer one?');
}
