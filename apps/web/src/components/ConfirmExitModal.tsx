import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';

interface ConfirmExitModalProps {
  theme: BoardTheme;
  lang: Lang;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmExitModal: React.FC<ConfirmExitModalProps> = ({
  theme,
  lang,
  onConfirm,
  onCancel,
}) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';

  return (
    <div
      data-testid="confirm-exit-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl space-y-4 text-center ${
          isChalk
            ? 'border-amber-200/30 bg-[#1c3129] text-white'
            : 'border-slate-300 bg-[#fcfdfd] text-slate-900'
        }`}
      >
        <div
          className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
            isChalk ? 'bg-rose-500/25 text-rose-200' : 'bg-rose-100 text-rose-600'
          }`}
        >
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h3 className="text-lg font-extrabold">{t.exitConfirmTitle}</h3>
          <p className="text-xs sm:text-sm opacity-80">{t.exitConfirmBody}</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            data-testid="confirm-exit-stay"
            onClick={onCancel}
            className={`flex-1 rounded-xl border px-4 py-2.5 text-sm font-bold transition ${
              isChalk
                ? 'border-white/20 bg-white/10 hover:bg-white/20'
                : 'border-slate-300 bg-white hover:bg-slate-100'
            }`}
          >
            {t.exitConfirmStay}
          </button>
          <button
            type="button"
            data-testid="confirm-exit-leave"
            onClick={onConfirm}
            className="flex-1 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-xs transition hover:bg-rose-700"
          >
            {t.exitConfirmLeave}
          </button>
        </div>
      </div>
    </div>
  );
};
