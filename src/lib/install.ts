// "Install app" support: Chrome/Edge/Android fire beforeinstallprompt.
type PromptEvent = Event & { prompt(): Promise<void> };
let deferred: PromptEvent | null = null;
const listeners = new Set<() => void>();

addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e as PromptEvent;
  listeners.forEach((l) => l());
});
addEventListener("appinstalled", () => {
  deferred = null;
  listeners.forEach((l) => l());
});

export const canInstall = () => deferred !== null;
export async function install() {
  if (!deferred) return;
  await deferred.prompt();
  deferred = null;
  listeners.forEach((l) => l());
}
export function onInstallChange(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
