// The service worker (sw.js) does two jobs: it keeps the site working offline,
// and on hosts that cannot send headers, such as GitHub Pages, it adds the ones
// that make wait() a real sleep. The headers only count from the next page load
// on, so the very first visit reloads once.

const RELOADED = 'gljch-reloaded';
const MAX_RELOADS = 2; // after a forced reload (Ctrl+Shift+R), the first one still goes past the service worker
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);

// alsoKeep: files that are not loaded with the page, but are needed offline
// mayReload() says whether a reload would still lose nothing. Gives true if the
// page is about to load again.
export async function goOffline({ mayReload, alsoKeep }) {
  const { serviceWorker } = navigator;
  if (!serviceWorker) return false;
  if (isLocal && crossOriginIsolated && !serviceWorker.controller) return false; // development server: no caching

  await serviceWorker.register('sw.js');
  if (crossOriginIsolated) sessionStorage.removeItem(RELOADED); // it worked: next time it may try again
  const reloads = Number(sessionStorage.getItem(RELOADED));
  if (crossOriginIsolated || reloads >= MAX_RELOADS) {
    await Promise.allSettled(alsoKeep.map((url) => fetch(url))); // through the service worker, which keeps them
    return false;
  }
  await serviceWorker.ready; // not its taking over this page: one that was here before never does that
  if (!mayReload()) return false;
  sessionStorage.setItem(RELOADED, reloads + 1);
  location.reload();
  return true;
}
