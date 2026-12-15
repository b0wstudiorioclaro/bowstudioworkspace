/**
 * Instalação como aplicativo (PWA): guarda o convite de instalação do navegador (Chrome e Edge)
 * para o botão em Configurações, e registra o service worker sem cache do aplicativo.
 */
interface InstallPrompt extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let deferred: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach(listener => listener());

export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches
  || (navigator as Navigator & { standalone?: boolean }).standalone === true;
export const canPrompt = () => deferred !== null;
export function onInstallChange(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

/** Abre o convite do navegador. Devolve true se a pessoa aceitou. */
export async function promptInstall() {
  if (!deferred) return false;
  const event = deferred;
  deferred = null;
  await event.prompt();
  const { outcome } = await event.userChoice;
  changed();
  return outcome === 'accepted';
}

export function setupInstall() {
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); deferred = event as InstallPrompt; changed(); });
  window.addEventListener('appinstalled', () => { deferred = null; changed(); });
  // Só no site publicado: no desenvolvimento o service worker atrapalharia a atualização automática.
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => { void navigator.serviceWorker.register('./app-sw.js', { scope: './' }).catch(() => {}); });
  }
}
