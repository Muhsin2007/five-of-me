/// <reference types="vite-plugin-pwa/vanillajs" />
import { registerSW } from 'virtual:pwa-register';

const CHECK_MS = 60 * 60 * 1000;

/** Activates the new version, once one is waiting. */
let activate: (() => void) | null = null;

/**
 * Keeps the game playable without a network and looks for new versions: when
 * the page loads, and every hour, because at a booth it stays open all day.
 */
export function checkForUpdates(): void {
  if (import.meta.env.DEV) return;
  const update = registerSW({
    immediate: true,
    onNeedRefresh: () => { activate = () => void update(); },
    // applyWaitingUpdate reloads the page.
    onNeedReload: () => {},
    onRegisteredSW: (_url, registration) => {
      if (!registration) return;
      // Without a network the check fails, and the next one tries again.
      const check = (): void => void registration.update().catch(() => {});
      check();
      setInterval(check, CHECK_MS);
    },
    onRegisterError: (error) => console.warn('The game cannot be kept for offline use.', error),
  });
}

/** Reloads the page with the new version, if there is one. Call it only while nobody is playing. */
export function applyWaitingUpdate(): void {
  if (!activate) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  activate();
  activate = null;
}
