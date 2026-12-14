// Captura o convite de instalação do PWA logo na inicialização (antes da tela Menu existir).
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}
export const install = { prompt: null as BeforeInstallPromptEvent | null };
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  install.prompt = e as BeforeInstallPromptEvent;
});
window.addEventListener('appinstalled', () => (install.prompt = null));
