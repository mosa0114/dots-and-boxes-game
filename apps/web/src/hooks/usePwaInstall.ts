import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

export type InstallPlatform =
  | 'native'
  | 'ios-safari'
  | 'ios-other'
  | 'macos-safari'
  | 'other';

// Capture beforeinstallprompt at module load so we never miss an early browser event
let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<(ev: BeforeInstallPromptEvent | null) => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    cachedDeferredPrompt = e as BeforeInstallPromptEvent;
    promptListeners.forEach((fn) => fn(cachedDeferredPrompt));
  });
  window.addEventListener('appinstalled', () => {
    cachedDeferredPrompt = null;
    promptListeners.forEach((fn) => fn(null));
  });
}

function checkStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches
  );
}

function detectInstallPlatform(hasNativePrompt: boolean): InstallPlatform {
  if (hasNativePrompt) return 'native';
  if (typeof navigator === 'undefined') return 'other';

  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (isIOS) {
    const isThirdPartyOrInApp =
      /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|FBAN|FBAV|Instagram|WhatsApp|Line|Snapchat|Telegram|GSA/i.test(
        ua,
      );
    const isSafari = /Safari/i.test(ua) && !isThirdPartyOrInApp;
    return isSafari ? 'ios-safari' : 'ios-other';
  }

  const isMacSafari =
    /Macintosh/i.test(ua) && /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/i.test(ua);
  if (isMacSafari) return 'macos-safari';

  return 'other';
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    cachedDeferredPrompt,
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => checkStandalone());
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  useEffect(() => {
    const onPromptChange = (ev: BeforeInstallPromptEvent | null) => {
      setDeferredPrompt(ev);
    };
    promptListeners.add(onPromptChange);

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowGuideModal(false);
      setJustInstalled(true);
    };

    const mql = window.matchMedia('(display-mode: standalone)');
    const onDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) setIsInstalled(true);
    };

    window.addEventListener('appinstalled', onAppInstalled);
    if (mql.addEventListener) {
      mql.addEventListener('change', onDisplayModeChange);
    }

    return () => {
      promptListeners.delete(onPromptChange);
      window.removeEventListener('appinstalled', onAppInstalled);
      if (mql.removeEventListener) {
        mql.removeEventListener('change', onDisplayModeChange);
      }
    };
  }, []);

  const platform = detectInstallPlatform(Boolean(deferredPrompt));

  const triggerInstall = useCallback(async () => {
    const promptEvent = deferredPrompt || cachedDeferredPrompt;
    if (promptEvent) {
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        cachedDeferredPrompt = null;
        setDeferredPrompt(null);
        if (choice.outcome === 'accepted') {
          setIsInstalled(true);
          setJustInstalled(true);
          return;
        }
      } catch {
        // Fallback to visual guide if browser rejects native prompt
      }
    }
    setShowGuideModal(true);
  }, [deferredPrompt]);

  return {
    isInstalled,
    canPromptNative: Boolean(deferredPrompt),
    platform,
    showGuideModal,
    setShowGuideModal,
    justInstalled,
    triggerInstall,
  };
}
