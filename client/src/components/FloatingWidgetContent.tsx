import { Camera, Check, Globe, Link2, Upload } from 'lucide-react';
import { LocationInfo, Player, Submission, TargetItem, ThemeMode } from '../types';
import { Avatar } from './Avatar';
import { formatTimeSec } from '../lib/location';

interface FloatingWidgetContentProps {
  theme: ThemeMode;
  remainingSec: number;
  activeTargets: TargetItem[];
  selectedTargetId: string;
  mySubmissions: Submission[];
  otherPlayers: Player[];
  allSubmissions: Submission[];
  allTargets: TargetItem[];
  hasStream: boolean;
  ocrBusy: boolean;
  lastLocation: LocationInfo | null;
  shutterFlash: boolean;
  onSelectTarget: (targetId: string) => void;
  onCaptureClick: () => void;
  onBindStream: () => void;
  onPasteLinkClick: () => void;
  onUploadFileClick: () => void;
}

export function FloatingWidgetContent({
  theme,
  remainingSec,
  activeTargets,
  selectedTargetId,
  mySubmissions,
  otherPlayers,
  allSubmissions,
  allTargets,
  hasStream,
  ocrBusy,
  lastLocation,
  shutterFlash,
  onSelectTarget,
  onCaptureClick,
  onBindStream,
  onPasteLinkClick,
  onUploadFileClick
}: FloatingWidgetContentProps) {
  const isDark = theme === 'dark';
  const myCapturedMap = new Map(mySubmissions.map((s) => [s.targetId, s]));
  const doneCount = activeTargets.filter((t) => myCapturedMap.has(t.id)).length;
  const activeTargetIds = new Set(activeTargets.map((t) => t.id));
  const selectedSub = myCapturedMap.get(selectedTargetId);
  const displayCity = ocrBusy
    ? 'Считываем адрес...'
    : selectedSub?.location?.city || lastLocation?.city || 'Локация определится при снимке';

  return (
    <div
      data-theme={theme}
      className={`photo-hud rounded-[28px] p-4 space-y-3.5 relative overflow-hidden w-full ${
        isDark ? 'text-slate-100' : 'text-slate-900'
      }`}
    >
      {shutterFlash && <div className="cam-flash absolute inset-0 bg-white pointer-events-none z-30" />}

      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`w-7 h-7 rounded-full flex items-center justify-center ${
              isDark ? 'bg-amber-400/20 text-amber-400' : 'btn-primary'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
          </span>
          <span className="font-bold text-sm tracking-tight">GoGeoGuys</span>
        </div>

        <span
          className={`px-2.5 py-1 rounded-full font-mono-num text-xs font-bold ${
            remainingSec <= 60
              ? 'bg-rose-500/20 text-rose-400 border border-rose-400/40'
              : isDark
                ? 'bg-amber-400/[0.15] text-amber-300 border border-amber-400/30'
                : 'bg-white/90 text-slate-900 border border-white'
          }`}
        >
          {formatTimeSec(remainingSec)}
        </span>
      </div>

      {/* Target Pills (Green with circular checkmark when captured!) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[var(--text-muted)]">Выберите цель для снимка</span>
          <span className={`font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
            {doneCount}/{activeTargets.length}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {activeTargets.map((t) => {
            const isDone = myCapturedMap.has(t.id);
            const isSelected = selectedTargetId === t.id;
            let pillCls = '';

            if (isDone) {
              pillCls = isDark
                ? 'bg-emerald-500/[0.20] text-emerald-300 border border-emerald-400/40'
                : 'bg-emerald-500 text-white border border-emerald-400';
            } else if (isSelected) {
              pillCls = isDark
                ? 'bg-amber-400 text-slate-950 font-semibold border border-amber-300'
                : 'bg-blue-600 text-white font-semibold border border-blue-500';
            } else {
              pillCls = isDark
                ? 'bg-white/[0.08] text-slate-200 border border-white/[0.12] hover:bg-white/[0.14]'
                : 'bg-white/85 text-slate-700 border border-slate-200/80 hover:bg-white';
            }

            const ring =
              isSelected && isDone
                ? isDark
                  ? ' ring-2 ring-amber-400'
                  : ' ring-2 ring-blue-500 ring-offset-1'
                : '';

            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTarget(t.id)}
                className={`px-2.5 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition ${pillCls}${ring}`}
                title={t.text}
              >
                {isDone && (
                  <span
                    className={`w-4 h-4 rounded-full inline-flex items-center justify-center ${
                      isDark ? 'bg-emerald-400 text-slate-950' : 'bg-white text-emerald-600'
                    }`}
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
                <span>{t.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Balanced Capture CTA + Hotkey Micro-Hint */}
      <div className="space-y-1.5">
        {hasStream ? (
          <button
            type="button"
            onClick={onCaptureClick}
            className="btn-primary w-full py-2.5 px-4 text-[12.5px] inline-flex items-center justify-center gap-2"
          >
            <Camera className="w-4 h-4" />
            <span>{selectedSub ? 'Переснять кадр' : 'Снять кадр'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onBindStream}
            className="btn-primary w-full py-2.5 px-4 text-[12.5px] inline-flex items-center justify-center gap-2"
          >
            <Camera className="w-4 h-4" />
            <span>Привязать вкладку Maps</span>
          </button>
        )}

        <div className="text-center text-[11px] text-[var(--text-muted)]">
          Быстрая клавиша:{' '}
          <span
            className={`font-mono-num font-semibold px-1.5 py-0.5 rounded-md ${
              isDark ? 'bg-white/[0.10] text-slate-200' : 'bg-white/90 text-slate-700 border border-slate-200/70'
            }`}
          >
            Alt + S
          </span>{' '}
          или <span className="font-mono-num font-semibold">Ctrl + V</span>
        </div>
      </div>

      {/* OCR Location & Quick Link Paste */}
      <div
        className={`rounded-2xl p-2.5 flex items-center justify-between gap-2 ${
          isDark ? 'bg-white/[0.05] border border-white/[0.08]' : 'bg-white/75 border border-white'
        }`}
      >
        <div className="min-w-0 leading-tight">
          <div className="text-xs font-medium flex items-center gap-1.5 truncate">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                ocrBusy
                  ? 'bg-amber-400 animate-pulse'
                  : selectedSub?.location?.city
                    ? 'bg-emerald-500'
                    : 'bg-slate-400'
              }`}
            />
            <span className="truncate">{displayCity}</span>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onPasteLinkClick}
            className="btn-glass px-2.5 py-1 text-[11.5px] inline-flex items-center gap-1"
            title="Вставить ссылку из Google Maps для точного пина"
          >
            <Link2 className="w-3 h-3" />
            <span>Ссылка</span>
          </button>
          <button
            type="button"
            onClick={onUploadFileClick}
            className="btn-glass p-1.5"
            title="Загрузить скриншот файлом"
          >
            <Upload className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Integrated Live Friends Status */}
      <div className={`pt-2.5 border-t space-y-2 ${isDark ? 'border-white/[0.10]' : 'border-slate-300/60'}`}>
        <div className="text-[11.5px] font-semibold text-[var(--text-muted)]">
          Статус друзей в реальном времени
        </div>
        {otherPlayers.length === 0 ? (
          <div className="text-xs text-[var(--text-muted)]">Вы пока один в комнате (соло-тест)</div>
        ) : (
          <div className="space-y-1.5 max-h-28 overflow-y-auto pr-0.5">
            {otherPlayers.map((p) => {
              const pCount = allSubmissions.filter(
                (s) => s.playerId === p.id && activeTargetIds.has(s.targetId)
              ).length;
              const currentT = allTargets.find((t) => t.id === p.activeTargetId);
              const statusText = p.finishedHunt
                ? 'закончил поиск!'
                : currentT
                  ? `ищет ${currentT.shortLabel}`
                  : 'в поиске';

              return (
                <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar name={p.name} color={p.avatarColor} size="xs" />
                    <span className="font-semibold shrink-0">{p.name}</span>
                    <span className="text-[var(--text-muted)] truncate">• {statusText}</span>
                  </div>
                  <span
                    className={`font-mono-num font-bold shrink-0 px-2 py-0.5 rounded-full text-[11px] ${
                      p.finishedHunt
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : isDark
                          ? 'bg-white/[0.10] text-slate-200'
                          : 'bg-white/90 text-slate-700'
                    }`}
                  >
                    {pCount}/{activeTargets.length}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
