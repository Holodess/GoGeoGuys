import { RefreshCw, X } from 'lucide-react';
import { ThemeMode } from '../types';

interface ConfirmReplaceModalProps {
  open: boolean;
  targetText: string;
  oldImage: string;
  newImage: string;
  theme: ThemeMode;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmReplaceModal({
  open,
  targetText,
  oldImage,
  newImage,
  theme,
  onCancel,
  onConfirm
}: ConfirmReplaceModalProps) {
  if (!open) return null;

  const isDark = theme === 'dark';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="glass-panel max-w-lg w-full p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-base font-bold flex items-center gap-2">
              <RefreshCw className={`w-4 h-4 ${isDark ? 'text-amber-400' : 'text-blue-600'}`} />
              <span>Заменить текущий снимок?</span>
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Для цели <b className="text-[var(--text)]">«{targetText}»</b> уже сохранён кадр. Хотите заменить его на
              новый?
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            aria-label="Закрыть"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="sub-panel p-2 space-y-1.5">
            <div className="text-[11px] font-semibold text-[var(--text-muted)] px-1">Текущий кадр</div>
            <div className="rounded-xl overflow-hidden aspect-video bg-black/20">
              <img src={oldImage} alt="Текущий кадр" className="w-full h-full object-cover" />
            </div>
          </div>
          <div className="sub-panel p-2 space-y-1.5">
            <div
              className={`text-[11px] font-semibold px-1 ${
                isDark ? 'text-amber-400' : 'text-blue-600'
              }`}
            >
              Новый кадр
            </div>
            <div className="rounded-xl overflow-hidden aspect-video bg-black/20">
              <img src={newImage} alt="Новый кадр" className="w-full h-full object-cover" />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button type="button" onClick={onCancel} className="btn-glass px-4 py-2 text-[12.5px]">
            Оставить старый
          </button>
          <button type="button" onClick={onConfirm} className="btn-primary px-5 py-2 text-[12.5px]">
            Заменить кадр
          </button>
        </div>
      </div>
    </div>
  );
}
