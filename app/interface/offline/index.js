// The service worker (sw.js) does two jobs: it keeps the site working offline,
// and on hosts that cannot send headers, such as GitHub Pages, it adds the ones
// that make wait() a real sleep. The headers only count from the next page load
// on, so the very first visit reloads once.

const RELOADED = 'gljch-reloaded';
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);

// mayReload() says whether a reload would still lose nothing.
export async function goOffline({ mayReload }) {
  const { serviceWorker } = navigator;
  if (!serviceWorker) return;
  if (isLocal && crossOriginIsolated) return; // development server: no caching

  await serviceWorker.register('sw.js');
  if (crossOriginIsolated || sessionStorage.getItem(RELOADED)) return;
  if (!serviceWorker.controller) {
    await new Promise((resolve) => serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
  }
  if (!mayReload()) return;
  sessionStorage.setItem(RELOADED, '1');
  location.reload();
}
