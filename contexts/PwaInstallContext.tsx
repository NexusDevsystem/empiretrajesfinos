import React, { createContext, useContext, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __deferredPwaPrompt?: BeforeInstallPromptEvent | null;
  }
}

type PlatformType = 'ios' | 'android' | 'desktop';

interface PwaInstallContextValue {
  isStandalone: boolean;
  canNativePrompt: boolean;
  platform: PlatformType;
  triggerInstall: () => Promise<void>;
}

const PwaInstallContext = createContext<PwaInstallContextValue>({
  isStandalone: false,
  canNativePrompt: false,
  platform: 'desktop',
  triggerInstall: async () => {},
});

const detectPlatform = (): PlatformType => {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIos) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
};

const checkStandalone = (): boolean => {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true
  );
};

export function PwaInstallProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => (typeof window !== 'undefined' ? window.__deferredPwaPrompt || null : null)
  );
  const [isStandalone, setIsStandalone] = useState<boolean>(checkStandalone);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [platform] = useState<PlatformType>(detectPlatform);

  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = () => setIsStandalone(checkStandalone());

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__deferredPwaPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleAppInstalled = () => {
      window.__deferredPwaPrompt = null;
      setDeferredPrompt(null);
      setIsStandalone(true);
      setShowHelpModal(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    media.addEventListener?.('change', handleDisplayChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      media.removeEventListener?.('change', handleDisplayChange);
    };
  }, []);

  const triggerInstall = async () => {
    const promptEvent = deferredPrompt || window.__deferredPwaPrompt;
    if (promptEvent) {
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice.outcome === 'accepted') {
          window.__deferredPwaPrompt = null;
          setDeferredPrompt(null);
        }
        return;
      } catch {
        // Fallback to manual instructions modal if native prompt fails
      }
    }
    setShowHelpModal(true);
  };

  return (
    <PwaInstallContext.Provider
      value={{
        isStandalone,
        canNativePrompt: !!deferredPrompt,
        platform,
        triggerInstall,
      }}
    >
      {children}

      {showHelpModal && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowHelpModal(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-[#e5e7eb] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b border-[#f1f5f9] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="size-9 rounded-xl bg-[#111827] text-white flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">
                    {platform === 'desktop' ? 'install_desktop' : 'add_to_home_screen'}
                  </span>
                </div>
                <div>
                  <h3 className="text-[15px] font-bold text-[#111827] leading-tight">
                    Instalar Empire ERP
                  </h3>
                  <p className="text-xs text-[#6b7280] mt-0.5">
                    Adicione à tela inicial para abrir em 1 toque
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="size-8 rounded-lg flex items-center justify-center text-[#9ca3af] hover:text-[#111827] hover:bg-[#f3f4f6] transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm text-[#374151]">
              {platform === 'ios' ? (
                <ol className="space-y-3">
                  <li className="flex items-start gap-3">
                    <span className="size-6 rounded-full bg-[#f2f3f5] text-[#111827] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      Toque no botão <strong>Compartilhar</strong>{' '}
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#f2f3f5] text-[#111827] text-xs font-medium align-middle">
                        <span className="material-symbols-outlined text-[15px]">ios_share</span>
                      </span>{' '}
                      na barra inferior do Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="size-6 rounded-full bg-[#f2f3f5] text-[#111827] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      Role e selecione <strong>Adicionar à Tela de Início</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="size-6 rounded-full bg-[#f2f3f5] text-[#111827] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      Confirme em <strong>Adicionar</strong> no canto superior direito.
                    </span>
                  </li>
                </ol>
              ) : platform === 'android' ? (
                <ol className="space-y-3">
                  <li className="flex items-start gap-3">
                    <span className="size-6 rounded-full bg-[#f2f3f5] text-[#111827] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      Toque no menu <strong>⋮</strong> no canto superior direito do navegador (Chrome).
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="size-6 rounded-full bg-[#f2f3f5] text-[#111827] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      Toque em <strong>Instalar aplicativo</strong> ou{' '}
                      <strong>Adicionar à tela inicial</strong>.
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="space-y-3">
                  <li className="flex items-start gap-3">
                    <span className="size-6 rounded-full bg-[#f2f3f5] text-[#111827] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      Clique no ícone de <strong>Instalar</strong>{' '}
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#f2f3f5] text-[#111827] text-xs font-medium align-middle">
                        <span className="material-symbols-outlined text-[15px]">install_desktop</span>
                      </span>{' '}
                      no lado direito da barra de endereços do Chrome ou Edge.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="size-6 rounded-full bg-[#f2f3f5] text-[#111827] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      Ou abra o menu <strong>⋮</strong> → <strong>Salvar e compartilhar</strong> →{' '}
                      <strong>Instalar Empire Trajes Finos</strong>.
                    </span>
                  </li>
                </ol>
              )}

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowHelpModal(false)}
                  className="w-full h-10 rounded-[10px] bg-[#111827] hover:bg-[#1f2937] text-white font-semibold text-sm transition-colors"
                >
                  Entendi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </PwaInstallContext.Provider>
  );
}

export function usePwaInstall() {
  return useContext(PwaInstallContext);
}
