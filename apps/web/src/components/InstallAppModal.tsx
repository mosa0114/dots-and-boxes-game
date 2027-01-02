import React, { useEffect, useState } from 'react';
import { X, PlusSquare, Copy, Check, Share2, Smartphone, ArrowDown } from 'lucide-react';
import type { BoardTheme, Lang } from '../i18n';
import type { InstallPlatform } from '../hooks/usePwaInstall';

interface InstallAppModalProps {
  platform: InstallPlatform;
  theme: BoardTheme;
  lang: Lang;
  onClose: () => void;
}

/** Authentic iOS Share icon (rounded box with upward arrow) */
const IosShareIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 3v12" />
    <path d="m7 8 5-5 5 5" />
    <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
  </svg>
);

export const InstallAppModal: React.FC<InstallAppModalProps> = ({
  platform,
  theme,
  lang,
  onClose,
}) => {
  const isAr = lang === 'ar';
  const isChalk = theme === 'chalkboard';
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const cleanAppUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://mosa0114.github.io/dots-and-boxes-game/';

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(cleanAppUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback for older iOS WebViews
      const ta = document.createElement('textarea');
      ta.value = cleanAppUrl;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: isAr ? 'ألعاب الدفتر والقلم' : 'Pen & Paper Arcade',
          url: cleanAppUrl,
        });
      } catch {
        // User cancelled share sheet
      }
    }
  };

  const cardBg = isChalk
    ? 'border-amber-200/30 bg-[#1c3129] text-white'
    : 'border-slate-300 bg-[#fcfdfd] text-slate-900';
  const stepBg = isChalk
    ? 'border-white/15 bg-black/25'
    : 'border-slate-200 bg-slate-50';

  const isIosSafari = platform === 'ios-safari';
  const isIosOther = platform === 'ios-other';
  const isMacSafari = platform === 'macos-safari';
  const canWebShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'تثبيت التطبيق' : 'Install App'}
      data-testid="install-app-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-modal-in w-full max-w-md rounded-2xl border p-4 sm:p-5 shadow-2xl space-y-4 ${cardBg}`}
      >
        {/* Header with Real App Icon */}
        <div className="flex items-center justify-between gap-3 border-b border-current/10 pb-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="./apple-touch-icon.png"
              alt={isAr ? 'أيقونة ألعاب الدفتر' : 'Notebook Games Icon'}
              className="h-12 w-12 shrink-0 rounded-2xl border border-blue-500/30 shadow-xs"
            />
            <div className="min-w-0">
              <h2 className="text-base font-extrabold leading-tight">
                {isAr ? 'تثبيت التطبيق على جهازك' : 'Install App on Your Device'}
              </h2>
              <p className="mt-0.5 text-[11px] font-semibold opacity-75">
                {isIosSafari || isIosOther
                  ? isAr
                    ? 'للآيفون والآيباد — يعمل كتطبيق مستقل بملء الشاشة'
                    : 'For iPhone & iPad — runs as a full-screen app'
                  : isAr
                    ? 'تثبيت سريع بدون متجر • يعمل فوراً من الشاشة الرئيسية'
                    : 'Instant install • launches straight from Home Screen'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`rounded-lg border p-1.5 transition cursor-pointer ${
              isChalk
                ? 'border-white/20 bg-white/10 hover:bg-white/20'
                : 'border-slate-300 bg-white hover:bg-slate-100'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Platform-Specific 2-Step Visual Instructions */}
        {isIosSafari ? (
          <div className="space-y-2.5" data-testid="install-guide-ios-safari">
            <div className={`flex items-center gap-3 rounded-xl border p-3 ${stepBg}`}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
                <IosShareIcon className="h-5 w-5" />
              </span>
              <div className="text-xs sm:text-sm leading-snug">
                <span className="font-extrabold">
                  {isAr ? '1. اضغط على زر المشاركة' : '1. Tap the Share button'}
                </span>
                <p className="mt-0.5 text-[11px] opacity-80">
                  {isAr
                    ? 'المربع الذي بداخله سهم للأعلى في الشريط السفلي لمتصفح Safari.'
                    : 'The square icon with an upward arrow in Safari’s bottom bar.'}
                </p>
              </div>
            </div>

            <div className={`flex items-center gap-3 rounded-xl border p-3 ${stepBg}`}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                <PlusSquare className="h-5 w-5" />
              </span>
              <div className="text-xs sm:text-sm leading-snug">
                <span className="font-extrabold">
                  {isAr ? '2. اختر «إضافة إلى الشاشة الرئيسية»' : '2. Tap “Add to Home Screen”'}
                </span>
                <p className="mt-0.5 text-[11px] opacity-80">
                  {isAr
                    ? 'ثم اضغط «إضافة» بالأعلى — وستظهر أيقونة اللعبة مباشرة بين تطبيقاتك!'
                    : 'Then tap “Add” — the app icon will appear right on your Home Screen!'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] font-extrabold text-blue-600">
              <ArrowDown className="h-3.5 w-3.5 animate-bounce" />
              <span>
                {isAr
                  ? 'زر المشاركة بالأسفل في شريط Safari'
                  : 'Tap the Share icon at the bottom of Safari'}
              </span>
            </div>
          </div>
        ) : isIosOther ? (
          <div className="space-y-3" data-testid="install-guide-ios-other">
            <div className={`rounded-xl border p-3 text-xs leading-relaxed ${stepBg}`}>
              <div className="flex items-center gap-2 font-extrabold text-sm mb-1">
                <Smartphone className="h-4 w-4 text-blue-600 shrink-0" />
                <span>
                  {isAr
                    ? 'لتثبيت التطبيق على الآيفون:'
                    : 'To install on iPhone:'}
                </span>
              </div>
              <p className="opacity-85">
                {isAr
                  ? 'اضغط زر المشاركة (المربع بسهم للأعلى) في المتصفح واختر «إضافة إلى الشاشة الرئيسية». وإذا كنت داخل تطبيق (مثل واتساب أو إنستغرام)، انسخ الرابط وافتحه في Safari:'
                  : 'Tap Share → “Add to Home Screen”. If you opened this inside an in-app browser (WhatsApp/Instagram), copy the link and open it in Safari:'}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="install-copy-url-btn"
                onClick={handleCopyUrl}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-blue-700 cursor-pointer"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>
                  {copied
                    ? isAr
                      ? 'تم نسخ الرابط ✓ افتحه في Safari'
                      : 'Copied ✓ Open in Safari'
                    : isAr
                      ? 'نسخ رابط التطبيق لفتحه في Safari'
                      : 'Copy Link to Open in Safari'}
                </span>
              </button>

              {canWebShare && (
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-extrabold transition cursor-pointer ${
                    isChalk
                      ? 'border-white/20 bg-white/10 hover:bg-white/20'
                      : 'border-slate-300 bg-white hover:bg-slate-100'
                  }`}
                >
                  <Share2 className="h-4 w-4" />
                  <span>{isAr ? 'مشاركة' : 'Share'}</span>
                </button>
              )}
            </div>
          </div>
        ) : isMacSafari ? (
          <div className={`rounded-xl border p-3.5 text-xs leading-relaxed space-y-1.5 ${stepBg}`}>
            <div className="font-extrabold text-sm">
              {isAr ? 'تثبيت على Safari (Mac):' : 'Install on Safari (Mac):'}
            </div>
            <p className="opacity-85">
              {isAr
                ? 'من شريط القوائم بالأعلى اضغط «ملف» (File) ← «إضافة إلى شريط Dock» (Add to Dock)، أو اضغط زر المشاركة ← إضافة إلى Dock.'
                : 'Click File → Add to Dock in the menu bar, or click the Share button → Add to Dock.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3" data-testid="install-guide-generic">
            <div className={`rounded-xl border p-3.5 text-xs leading-relaxed space-y-1.5 ${stepBg}`}>
              <div className="font-extrabold text-sm">
                {isAr ? 'تثبيت التطبيق في ثوانٍ:' : 'Install in seconds:'}
              </div>
              <p className="opacity-85">
                {isAr
                  ? 'اضغط على أيقونة التثبيت في شريط العنوان أو قائمة المتصفح (⋮) ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'
                  : 'Click the Install icon in the address bar or open browser menu (⋮) and choose “Install App” or “Add to Home Screen”.'}
              </p>
            </div>
            <button
              type="button"
              data-testid="install-copy-url-btn"
              onClick={handleCopyUrl}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-500/40 bg-blue-600/10 px-3.5 py-2 text-xs font-extrabold text-blue-600 transition hover:bg-blue-600/20 cursor-pointer"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span>
                {copied
                  ? isAr
                    ? 'تم نسخ رابط التطبيق ✓'
                    : 'App link copied ✓'
                  : isAr
                    ? 'نسخ رابط التطبيق'
                    : 'Copy App Link'}
              </span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className={`w-full rounded-xl border py-2 text-xs font-bold transition cursor-pointer ${
            isChalk
              ? 'border-white/15 bg-white/10 hover:bg-white/20'
              : 'border-slate-300 bg-white hover:bg-slate-100'
          }`}
        >
          {isAr ? 'حسناً' : 'Got it'}
        </button>
      </div>
    </div>
  );
};
