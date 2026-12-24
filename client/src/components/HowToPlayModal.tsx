import { Camera, Check, Compass, LayoutGrid, ThumbsUp, X } from 'lucide-react';
import { ThemeMode } from '../types';

interface HowToPlayModalProps {
  open: boolean;
  theme: ThemeMode;
  onClose: () => void;
}

export function HowToPlayModal({ open, theme, onClose }: HowToPlayModalProps) {
  if (!open) return null;
  const isDark = theme === 'dark';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-panel max-w-2xl w-full p-6 sm:p-7 space-y-5 max-h-[90vh] overflow-y-auto overscroll-contain"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-xl font-extrabold tracking-tight">Как играть в GoGeoGuys</h2>
            <p className="text-[13px] text-[var(--text-muted)]">
              Всё занимает 10 секунд — игра полностью бесплатная и без регистрации
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-glass p-2 shrink-0"
            aria-label="Закрыть инструкцию"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3.5">
          {/* Step 1 */}
          <div className="sub-panel p-4 flex items-start gap-3.5">
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                isDark ? 'bg-amber-400/15 text-amber-400' : 'bg-blue-50 text-blue-600'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <div className="text-[15px] font-bold">1. Соберите цели в лобби</div>
              <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
                Выберите режим (<b>Общий список</b> или <b>Бинго</b>), страну или всю планету и нажмите на один из
                готовых паков целей — или впишите свои идеи.
              </p>
            </div>
          </div>

          {/* Step 2 — Highlighting the Yellow Pegman! */}
          <div
            className={`rounded-2xl p-4 border flex flex-col sm:flex-row items-start gap-4 ${
              isDark
                ? 'bg-amber-400/[0.07] border-amber-400/30'
                : 'bg-blue-50/80 border-blue-200'
            }`}
          >
            {/* Custom crisp SVG illustration of Yellow Pegman + Blue Street View road */}
            <div
              className={`w-full sm:w-36 h-24 rounded-xl shrink-0 flex items-center justify-center overflow-hidden border ${
                isDark ? 'bg-[#121621] border-white/10' : 'bg-white border-slate-200'
              }`}
            >
              <svg viewBox="0 0 144 96" className="w-full h-full" aria-hidden="true">
                {/* Map grid roads */}
                <path d="M 10 74 Q 55 58 134 72" fill="none" stroke="#38BDF8" strokeWidth="6" strokeLinecap="round" opacity="0.28" />
                <path d="M 10 74 Q 55 58 134 72" fill="none" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" />
                <path d="M 38 14 L 58 88" fill="none" stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" opacity="0.22" />
                {/* Dashed drag arc */}
                <path d="M 108 66 Q 94 26 62 46" fill="none" stroke="#FBBF24" strokeWidth="2" strokeDasharray="4 4" strokeLinecap="round" />
                <circle cx="57" cy="64" r="5" fill="#38BDF8" opacity="0.45" />
                <circle cx="57" cy="64" r="2.5" fill="#38BDF8" />
                {/* Yellow Pegman */}
                <g transform="translate(96, 38)">
                  <circle cx="12" cy="8" r="5.5" fill="#FBBF24" />
                  <path d="M 6 16 C 6 14 18 14 18 16 L 19 27 L 15.5 27 L 15 36 L 12.6 36 L 12 28 L 11.4 36 L 9 36 L 8.5 27 L 5 27 Z" fill="#F59E0B" />
                </g>
              </svg>
            </div>

            <div className="space-y-1.5 flex-1">
              <div className="text-[15px] font-bold flex items-center gap-2">
                <Compass className="w-4 h-4 text-amber-400 shrink-0" />
                <span>2. Спустите жёлтого человечка на карту</span>
              </div>
              <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
                Откройте плавающий виджет и Google Карты. <b>Схватите жёлтого человечка в правом нижнем углу Google Карт</b> и
                перетащите его на любую <b>синюю дорогу</b> — вы окажетесь прямо на улице и сможете гулять в 360°.
              </p>
              <p className="text-xs text-[var(--text-muted)] leading-snug">
                Совет: перетащите плавающий виджет влево вверх, чтобы он не закрывал жёлтого человечка.
              </p>
            </div>
          </div>

          {/* Step 3 */}
          <div className="sub-panel p-4 flex items-start gap-3.5">
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <Camera className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <div className="text-[15px] font-bold">3. Снимайте находки (можно сразу со стрелкой и зумом)</div>
              <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
                Увидели нужный объект — жмите <b>«Снять кадр»</b> для мгновенного сохранения или <b>«Снять и отметить»</b>,
                чтобы перед отправкой приблизить объект и указать на него стрелочкой.
              </p>
            </div>
          </div>

          {/* Step 4 */}
          <div className="sub-panel p-4 flex items-start gap-3.5">
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                isDark ? 'bg-sky-500/15 text-sky-400' : 'bg-sky-50 text-sky-600'
              }`}
            >
              <ThumbsUp className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <div className="text-[15px] font-bold">4. Оцените кадры вместе</div>
              <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
                Когда время выйдет, игра сама вернёт всех к оценке. Ставьте <b>Зачёт / Незачёт</b>, отдавайте{' '}
                <b>MVP</b> лучшему кадру и приближайте фото вместе с хостом.
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="btn-primary px-6 py-2.5 text-[13px] inline-flex items-center gap-2"
          >
            <Check className="w-4 h-4" />
            <span>Понятно, погнали</span>
          </button>
        </div>
      </div>
    </div>
  );
}
