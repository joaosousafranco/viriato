/** Lets the game open with no network once it has been loaded online. Production only, so `pnpm dev` is never cached. */
export function registerOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const register = (): void => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  };
  // after the page has loaded, so the 28 MB of models never competes with the first paint; the page may already be loaded by now
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
