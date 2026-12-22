/**
 * Cross-Platform Native Bridge (Web PWA + Capacitor Android/iOS).
 * Gracefully invokes native Capacitor plugins when running inside a compiled mobile app
 * and falls back to standard Web APIs in desktop/mobile browsers.
 */

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  Plugins?: {
    Haptics?: {
      impact?: (opts: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
    };
    Share?: {
      share?: (opts: { title?: string; text?: string; url?: string }) => Promise<void>;
    };
    App?: {
      addListener?: (
        event: 'backButton' | 'appUrlOpen',
        cb: (data: { url?: string }) => void,
      ) => { remove: () => void };
    };
  };
}

function getCap(): CapacitorGlobal | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor ?? null;
}

export function isNativeMobileApp(): boolean {
  return Boolean(getCap()?.isNativePlatform?.());
}

export function triggerNativeImpact(style: 'LIGHT' | 'MEDIUM' | 'HEAVY' = 'LIGHT'): boolean {
  const haptics = getCap()?.Plugins?.Haptics;
  if (haptics?.impact) {
    haptics.impact({ style }).catch(() => {});
    return true;
  }
  return false;
}

export function registerNativeBackGuard(onBack: () => void): () => void {
  const appPlugin = getCap()?.Plugins?.App;
  if (!appPlugin?.addListener) return () => {};
  const handle = appPlugin.addListener('backButton', () => onBack());
  return () => handle?.remove?.();
}
