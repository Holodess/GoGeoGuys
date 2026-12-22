import { Camera, Check, Globe, Link2, RefreshCw, Scissors, Upload } from 'lucide-react';
import { LocationInfo, Player, Submission, TargetItem, ThemeMode } from '../types';
import { Avatar } from './Avatar';
import { formatTimeSec } from '../lib/location';

export interface PendingReplaceData {
  targetId: string;
  targetText: string;
  oldImage: string;
  newImage: string;
  location: LocationInfo;
}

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
  cropHeader: boolean;
  lastLocation: LocationInfo | null;
  shutterFlash: boolean;
  pendingReplace: PendingReplaceData | null;
  onToggleCropHeader: () => void;
  onSelectTarget: (targetId: string) => void;
  onCaptureClick: () => void;
  onBindStream: () => void;
  onPasteLinkClick: () => void;
  onUploadFileClick: () => void;
  onCancelReplace: () => void;
  onConfirmReplace: () => void;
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
  cropHeader,
  lastLocation,
  shutterFlash,
  pendingReplace,
  onToggleCropHeader,
  onSelectTarget,
  onCaptureClick,
  onBindStream,
  onPasteLinkClick,
  onUploadFileClick,
  onCancelReplace,
  onConfirmReplace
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
      className={`photo-hud rounded-[26px] p-3.5 space-y-3 relative overflow-hidden w-full ${
        isDark ? 'text-slate-100' : 'text-slate-900'
      }`}
    >
      {shutterFlash && <div className="cam-flash absolute inset-0 bg-white pointer-events-none z-30" />}

      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`w-6 h-6 rounded-full flex items-center justify-center ${
              isDark ? 'bg-amber-400/20 text-amber-400' : 'btn-primary'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
          </span>
          <span className="font-bold text-xs tracking-tight">GoGeoGuys</span>
        </div>

        <span
          className={`px-2.5 py-0.5 rounded-full font-mono-num text-xs font-bold ${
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

      {/* Inline Retake Confirmation (works right inside Floating PiP window!) */}
      {pendingReplace ? (
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <RefreshCw className={`w-3.5 h-3.5 ${isDark ? 'text-amber-400' : 'text-blue-600'}`} />
            <span className="truncate">Заменить кадр: «{pendingReplace.targetText}»?</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <div className="text-[10px] text-[var(--text-muted)] font-medium">Было</div>
              <div className="rounded-xl overflow-hidden aspect-video bg-black/30 border border-[var(--border)]">
                <img src={pendingReplace.oldImage} alt="Старый" className="w-full h-full object-cover" />
              </div>
            </div>
            <div className="space-y-1">
              <div className={`text-[10px] font-semibold ${isDark ? 'text-amber-400' : 'text-blue-600'}`}>
                Новый кадр
              </div>
              <div className="rounded-xl overflow-hidden aspect-video bg-black/30 border border-[var(--accent)]">
                <img src={pendingReplace.newImage} alt="Новый" className="w-full h-full object-cover" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              onClick={onCancelReplace}
              className="btn-glass py-2 px-3 text-xs font-medium"
            >
              Оставить
            </button>
            <button
              type="button"
              onClick={onConfirmReplace}
              className="btn-primary py-2 px-3 text-xs font-semibold"
            >
              Заменить
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Target Pills */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="font-medium text-[var(--text-muted)]">Текущая цель</span>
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
                    className={`px-2.5 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition ${pillCls}${ring}`}
                    title={t.text}
                  >
                    {isDone && (
                      <span
                        className={`w-3.5 h-3.5 rounded-full inline-flex items-center justify-center ${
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

          {/* Balanced Capture CTA */}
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

            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] px-0.5">
              <span>Клик работает поверх карт</span>
              <button
                type="button"
                onClick={onToggleCropHeader}
                className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text)] transition"
                title="Автоматически обрезать верхнюю полосу поиска Google Maps со скриншота"
              >
                <Scissors className={`w-3 h-3 ${cropHeader ? 'text-emerald-400' : 'opacity-50'}`} />
                <span>Обрезка UI: {cropHeader ? 'вкл' : 'выкл'}</span>
              </button>
            </div>
          </div>

          {/* OCR Location & Quick Link Paste */}
          <div
            className={`rounded-2xl p-2 flex items-center justify-between gap-2 ${
              isDark ? 'bg-white/[0.05] border border-white/[0.08]' : 'bg-white/75 border border-white'
            }`}
          >
            <div className="min-w-0 leading-tight pl-1">
              <div className="text-[11.5px] font-medium flex items-center gap-1.5 truncate">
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
                className="btn-glass px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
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
          <div className={`pt-2 border-t space-y-1.5 ${isDark ? 'border-white/[0.10]' : 'border-slate-300/60'}`}>
            <div className="text-[11px] font-semibold text-[var(--text-muted)]">Друзья в реальном времени</div>
            {otherPlayers.length === 0 ? (
              <div className="text-[11px] text-[var(--text-muted)]">Вы пока один в комнате</div>
            ) : (
              <div className="space-y-1 max-h-24 overflow-y-auto pr-0.5">
                {otherPlayers.map((p) => {
                  const pCount = allSubmissions.filter(
                    (s) => s.playerId === p.id && activeTargetIds.has(s.targetId)
                  ).length;
                  const currentT = allTargets.find((t) => t.id === p.activeTargetId);
                  const statusText = p.finishedHunt
                    ? 'всё нашёл!'
                    : currentT
                      ? `ищет ${currentT.shortLabel}`
                      : 'в поиске';

                  return (
                    <div key={p.id} className="flex items-center justify-between gap-2 text-[11.5px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Avatar name={p.name} color={p.avatarColor} size="xs" />
                        <span className="font-semibold shrink-0">{p.name}</span>
                        <span className="text-[var(--text-muted)] truncate">• {statusText}</span>
                      </div>
                      <span
                        className={`font-mono-num font-bold shrink-0 px-2 py-0.5 rounded-full text-[10.5px] ${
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
        </>
      )}
    </div>
  );
}
