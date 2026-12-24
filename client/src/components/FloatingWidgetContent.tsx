import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Camera,
  Check,
  Globe,
  Hand,
  Link2,
  Lock,
  MonitorUp,
  RefreshCw,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import {
  LocationInfo,
  Player,
  RoomSettings,
  Submission,
  SubmissionAnnotationDraft,
  TargetItem,
  ThemeMode
} from '../types';
import { Avatar } from './Avatar';
import { formatTimeSec } from '../lib/location';
import { getActiveRuleBadges } from '../lib/geoCatalog';
import { getCompletedLinesForIndices } from '../lib/bingo';
import { buildSleekArrowPath, cropZoomedImage, extractPlayerColor } from '../lib/annotations';

export interface PendingReplaceData {
  targetId: string;
  targetText: string;
  oldImage: string;
  newImage: string;
  location: LocationInfo;
  initialAnnotations?: SubmissionAnnotationDraft[];
}

export interface PendingAnnotateData {
  targetId: string;
  targetText: string;
  imageDataUrl: string;
  location: LocationInfo;
}

interface FloatingWidgetContentProps {
  theme: ThemeMode;
  remainingSec: number;
  settings: RoomSettings;
  playerId: string;
  myAvatarColor?: string;
  isPipMode?: boolean;
  activeTargets: TargetItem[];
  selectedTargetId: string;
  mySubmissions: Submission[];
  otherPlayers: Player[];
  allPlayers: Player[];
  allSubmissions: Submission[];
  allTargets: TargetItem[];
  hasStream: boolean;
  ocrBusy: boolean;
  lastLocation: LocationInfo | null;
  shutterFlash: boolean;
  pendingReplace: PendingReplaceData | null;
  pendingAnnotate: PendingAnnotateData | null;
  onSelectTarget: (targetId: string) => void;
  onCaptureClick: () => void;
  onCaptureWithAnnotateClick: () => void;
  onBindStream: () => void;
  onPasteLinkClick: () => void;
  onUploadFileClick: () => void;
  onCancelReplace: () => void;
  onConfirmReplace: () => void;
  onCancelAnnotate: () => void;
  onConfirmAnnotate: (finalImageDataUrl: string, annotations: SubmissionAnnotationDraft[]) => void;
}

export function FloatingWidgetContent({
  theme,
  remainingSec,
  settings,
  playerId,
  myAvatarColor,
  isPipMode,
  activeTargets,
  selectedTargetId,
  mySubmissions,
  otherPlayers,
  allPlayers,
  allSubmissions,
  allTargets,
  hasStream,
  ocrBusy,
  lastLocation,
  shutterFlash,
  pendingReplace,
  pendingAnnotate,
  onSelectTarget,
  onCaptureClick,
  onCaptureWithAnnotateClick,
  onBindStream,
  onPasteLinkClick,
  onUploadFileClick,
  onCancelReplace,
  onConfirmReplace,
  onCancelAnnotate,
  onConfirmAnnotate
}: FloatingWidgetContentProps) {
  const isDark = theme === 'dark';
  const isBingo = settings.mode === 'bingo';
  const isLockout = isBingo && settings.bingoLockout;
  const myAccentHex = extractPlayerColor(myAvatarColor);

  const [dismissDragTip, setDismissDragTip] = useState(false);

  // Pre-send Annotate & Zoom editor state
  const [editTool, setEditTool] = useState<'arrow' | 'pan'>('arrow');
  const [editZoom, setEditZoom] = useState(1);
  const [editPan, setEditPan] = useState({ x: 0, y: 0 }); // normalized -0.5..0.5
  const [editArrows, setEditArrows] = useState<SubmissionAnnotationDraft[]>([]);
  const [draftArrow, setDraftArrow] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [savingAnnotate, setSavingAnnotate] = useState(false);
  const [previewSize, setPreviewSize] = useState({ w: 320, h: 180 });

  const previewBoxRef = useRef<HTMLDivElement | null>(null);
  const panStartRef = useRef<{ clientX: number; clientY: number; panX: number; panY: number } | null>(null);

  useEffect(() => {
    setEditTool('arrow');
    setEditZoom(1);
    setEditPan({ x: 0, y: 0 });
    setEditArrows([]);
    setDraftArrow(null);
    setSavingAnnotate(false);
  }, [pendingAnnotate?.imageDataUrl]);

  useEffect(() => {
    const el = previewBoxRef.current;
    if (!el) return;
    const measure = () => {
      if (el.offsetWidth > 10 && el.offsetHeight > 10) {
        setPreviewSize({ w: el.offsetWidth, h: el.offsetHeight });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pendingAnnotate]);

  const myCapturedMap = new Map(mySubmissions.map((s) => [s.targetId, s]));
  const doneCount = activeTargets.filter((t) => myCapturedMap.has(t.id)).length;
  const activeTargetIds = new Set(activeTargets.map((t) => t.id));
  const selectedTarget = activeTargets.find((t) => t.id === selectedTargetId);
  const selectedSub = myCapturedMap.get(selectedTargetId);

  const lockoutOwnerByTarget = new Map<string, Submission>();
  if (isLockout) {
    for (const sub of allSubmissions) {
      if (!lockoutOwnerByTarget.has(sub.targetId)) {
        lockoutOwnerByTarget.set(sub.targetId, sub);
      }
    }
  }

  const myOwnedIndices = new Set<number>();
  if (isBingo) {
    activeTargets.forEach((t, idx) => {
      if (myCapturedMap.has(t.id)) myOwnedIndices.add(idx);
    });
  }
  const completedLines = isBingo ? getCompletedLinesForIndices(settings.bingoSize, myOwnedIndices) : [];
  const lineCellSet = new Set(completedLines.flat());

  const ruleBadges = getActiveRuleBadges(settings);

  const selectedLockedByOther =
    isLockout &&
    Boolean(lockoutOwnerByTarget.get(selectedTargetId)) &&
    lockoutOwnerByTarget.get(selectedTargetId)?.playerId !== playerId;

  const displayCity = ocrBusy
    ? 'Считываем адрес…'
    : selectedSub?.location?.city || lastLocation?.city || 'Адрес считает OCR или вставьте ссылку';

  const gridColsClass =
    settings.bingoSize === 2 ? 'grid-cols-2' : settings.bingoSize === 4 ? 'grid-cols-4' : 'grid-cols-3';

  // Pointer handlers for pre-send editor (coordinates relative to visible cropped viewport 0..1)
  const getPreviewPt = (clientX: number, clientY: number) => {
    const el = previewBoxRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))
    };
  };

  const handleEditPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (editTool === 'arrow') {
      const pt = getPreviewPt(e.clientX, e.clientY);
      if (pt) {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        setDraftArrow({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
      }
      return;
    }
    if (editZoom > 1) {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      setIsPanning(true);
      panStartRef.current = { clientX: e.clientX, clientY: e.clientY, panX: editPan.x, panY: editPan.y };
    }
  };

  const handleEditPointerMove = (e: React.PointerEvent) => {
    if (editTool === 'arrow' && draftArrow) {
      const pt = getPreviewPt(e.clientX, e.clientY);
      if (pt) setDraftArrow((prev) => (prev ? { ...prev, x2: pt.x, y2: pt.y } : null));
      return;
    }
    if (isPanning && panStartRef.current && previewBoxRef.current) {
      const w = previewBoxRef.current.offsetWidth || 320;
      const h = previewBoxRef.current.offsetHeight || 180;
      const dx = (e.clientX - panStartRef.current.clientX) / (w * editZoom);
      const dy = (e.clientY - panStartRef.current.clientY) / (h * editZoom);
      const maxShift = (1 - 1 / editZoom) / 2;
      setEditPan({
        x: Math.max(-maxShift, Math.min(maxShift, panStartRef.current.panX + dx)),
        y: Math.max(-maxShift, Math.min(maxShift, panStartRef.current.panY + dy))
      });
    }
  };

  const handleEditPointerUp = () => {
    if (editTool === 'arrow' && draftArrow) {
      if (Math.hypot(draftArrow.x2 - draftArrow.x1, draftArrow.y2 - draftArrow.y1) > 0.04) {
        setEditArrows((prev) => [
          ...prev.slice(-4),
          { kind: 'arrow', x1: draftArrow.x1, y1: draftArrow.y1, x2: draftArrow.x2, y2: draftArrow.y2 }
        ]);
      }
      setDraftArrow(null);
    }
    setIsPanning(false);
    panStartRef.current = null;
  };

  const handleSaveAnnotated = async () => {
    if (!pendingAnnotate || savingAnnotate) return;
    setSavingAnnotate(true);
    try {
      const finalImg = await cropZoomedImage(pendingAnnotate.imageDataUrl, editZoom, editPan.x, editPan.y);
      onConfirmAnnotate(finalImg, editArrows);
    } finally {
      setSavingAnnotate(false);
    }
  };

  return (
    <div
      data-theme={theme}
      className={`photo-hud rounded-[26px] p-4 space-y-3 relative overflow-hidden w-full ${
        isDark ? 'text-slate-100' : 'text-slate-900'
      }`}
    >
      {shutterFlash && <div className="cam-flash absolute inset-0 bg-white pointer-events-none z-30" />}

      {/* Header with optically centered status pill */}
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
              isDark ? 'bg-white/10 text-slate-200' : 'btn-primary'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
          </span>
          <span className="font-bold text-[13px] tracking-tight leading-none">GoGeoGuys</span>
          <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-bold leading-none bg-emerald-500/15 text-emerald-500">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span className="translate-y-[0.5px]">ИДЁТ</span>
          </span>
        </div>

        <span
          className={`px-2.5 py-1 rounded-full font-mono-num text-xs font-bold leading-none shrink-0 ${
            remainingSec <= 60
              ? 'bg-rose-500/20 text-rose-400 border border-rose-400/40'
              : isDark
                ? 'bg-white/[0.08] text-slate-100 border border-white/[0.12]'
                : 'bg-white/90 text-slate-900 border border-slate-200'
          }`}
        >
          {formatTimeSec(remainingSec)}
        </span>
      </div>

      {/* Helpful 1-line drag tip inside PiP (so widget doesn't cover Google's yellow Pegman!) */}
      {isPipMode && !dismissDragTip && !pendingAnnotate && !pendingReplace && (
        <div
          className={`rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] leading-snug ${
            isDark ? 'bg-white/[0.05] text-slate-300' : 'bg-blue-50 text-slate-700'
          }`}
        >
          <span>Перетащите окно влево вверх, чтобы не закрывать жёлтого человечка</span>
          <button
            type="button"
            onClick={() => setDismissDragTip(true)}
            className="p-0.5 rounded-full opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            aria-label="Скрыть подсказку"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Active Geo / Challenge Reminder */}
      {(ruleBadges.length > 0 || completedLines.length > 0) && !pendingReplace && !pendingAnnotate && (
        <div
          className={`rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs ${
            isDark ? 'bg-white/[0.05] text-slate-300' : 'bg-slate-100 text-slate-700'
          }`}
        >
          <span className="truncate font-medium">
            {ruleBadges.length > 0 ? ruleBadges.join(' • ') : `Бинго ${settings.bingoSize}×${settings.bingoSize}`}
          </span>
          {completedLines.length > 0 && (
            <span className="shrink-0 font-mono-num font-bold text-emerald-500">
              ✓ {completedLines.length} {completedLines.length === 1 ? 'линия' : 'линии'}
            </span>
          )}
        </div>
      )}

      {/* PRE-SEND ZOOM & ARROW EDITOR (Draw player-colored arrow + zoom-crop right before sending!) */}
      {pendingAnnotate ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold truncate" title={pendingAnnotate.targetText}>
              Отметить: {pendingAnnotate.targetText}
            </span>
            <span className="text-[11px] font-mono-num text-[var(--text-muted)] shrink-0">
              {Math.round(editZoom * 100)}%
            </span>
          </div>

          {/* Mini toolbar */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setEditTool('arrow')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                  editTool === 'arrow'
                    ? isDark
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-blue-600 text-white'
                    : 'btn-glass'
                }`}
              >
                <ArrowUpRight className="w-3 h-3" />
                <span>Стрелка</span>
              </button>
              <button
                type="button"
                onClick={() => setEditTool('pan')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                  editTool === 'pan'
                    ? isDark
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-blue-600 text-white'
                    : 'btn-glass'
                }`}
              >
                <Hand className="w-3 h-3" />
                <span>Двигать</span>
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={editZoom <= 1}
                onClick={() => {
                  const next = Math.max(1, Math.round((editZoom - 0.5) * 10) / 10);
                  setEditZoom(next);
                  if (next <= 1) setEditPan({ x: 0, y: 0 });
                }}
                className="btn-glass p-1 disabled:opacity-35"
                title="Уменьшить"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={editZoom >= 3}
                onClick={() => {
                  const next = Math.min(3, Math.round((editZoom + 0.5) * 10) / 10);
                  setEditZoom(next);
                  setEditTool('pan');
                }}
                className="btn-glass p-1 disabled:opacity-35"
                title="Приблизить (обрежет кадр)"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              {editArrows.length > 0 && (
                <button
                  type="button"
                  onClick={() => setEditArrows([])}
                  className="btn-glass p-1 text-rose-400"
                  title="Убрать стрелки"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Interactive preview frame */}
          <div
            ref={previewBoxRef}
            onPointerDown={handleEditPointerDown}
            onPointerMove={handleEditPointerMove}
            onPointerUp={handleEditPointerUp}
            onPointerCancel={handleEditPointerUp}
            className={`relative rounded-2xl overflow-hidden aspect-video bg-black border border-[var(--border-strong)] select-none touch-none ${
              editTool === 'arrow' ? 'cursor-crosshair' : editZoom > 1 ? 'cursor-grab' : 'cursor-default'
            }`}
          >
            <img
              src={pendingAnnotate.imageDataUrl}
              alt={pendingAnnotate.targetText}
              draggable={false}
              className="w-full h-full object-cover pointer-events-none"
              style={{
                transform: `scale(${editZoom}) translate(${editPan.x * 100}%, ${editPan.y * 100}%)`,
                transformOrigin: 'center center'
              }}
            />

            <svg
              viewBox={`0 0 ${previewSize.w} ${previewSize.h}`}
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              <defs>
                <filter id="pip-arrow-shadow" x="-25%" y="-25%" width="150%" height="150%">
                  <feDropShadow dx="0" dy="1.5" stdDeviation="2" floodColor="#000" floodOpacity="0.6" />
                </filter>
              </defs>
              {editArrows.map((a, i) => {
                const d = buildSleekArrowPath(
                  a.x1 * previewSize.w,
                  a.y1 * previewSize.h,
                  (a.x2 ?? a.x1) * previewSize.w,
                  (a.y2 ?? a.y1) * previewSize.h,
                  1.3
                );
                return d ? (
                  <path
                    key={i}
                    d={d}
                    fill={myAccentHex}
                    stroke="rgba(255,255,255,0.6)"
                    strokeWidth="0.9"
                    strokeLinejoin="round"
                    filter="url(#pip-arrow-shadow)"
                  />
                ) : null;
              })}
              {draftArrow &&
                (() => {
                  const d = buildSleekArrowPath(
                    draftArrow.x1 * previewSize.w,
                    draftArrow.y1 * previewSize.h,
                    draftArrow.x2 * previewSize.w,
                    draftArrow.y2 * previewSize.h,
                    1.3
                  );
                  return d ? (
                    <path
                      d={d}
                      fill={myAccentHex}
                      fillOpacity="0.88"
                      stroke="rgba(255,255,255,0.65)"
                      strokeWidth="0.9"
                      strokeLinejoin="round"
                      filter="url(#pip-arrow-shadow)"
                    />
                  ) : null;
                })()}
            </svg>
          </div>

          <div className="text-[11px] text-[var(--text-muted)] text-center">
            {editTool === 'arrow'
              ? 'Проведите мышкой по фото, чтобы указать стрелкой'
              : 'Перетащите фото, чтобы навести зум на объект'}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={onCancelAnnotate} className="btn-glass py-2 px-3 text-xs">
              Отмена
            </button>
            <button
              type="button"
              disabled={savingAnnotate}
              onClick={handleSaveAnnotated}
              className="btn-primary py-2 px-3 text-xs"
            >
              {savingAnnotate ? 'Сохраняем…' : 'Сохранить кадр'}
            </button>
          </div>
        </div>
      ) : pendingReplace ? (
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-[13px] font-bold">
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-amber-400' : 'text-blue-600'}`} />
            <span className="truncate">Заменить кадр: «{pendingReplace.targetText}»?</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <div className="text-[11px] text-[var(--text-muted)] font-medium">Было</div>
              <div className="rounded-xl overflow-hidden aspect-video bg-black/30 border border-[var(--border)]">
                <img src={pendingReplace.oldImage} alt="Старый" className="w-full h-full object-cover" />
              </div>
            </div>
            <div className="space-y-1">
              <div className={`text-[11px] font-semibold ${isDark ? 'text-amber-400' : 'text-blue-600'}`}>
                Новый кадр
              </div>
              <div className="rounded-xl overflow-hidden aspect-video bg-black/30 border border-[var(--accent)]">
                <img src={pendingReplace.newImage} alt="Новый" className="w-full h-full object-cover" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button type="button" onClick={onCancelReplace} className="btn-glass py-2 px-3 text-xs font-medium">
              Оставить
            </button>
            <button type="button" onClick={onConfirmReplace} className="btn-primary py-2 px-3 text-xs font-semibold">
              Заменить
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Targets: Bingo Mini-Grid OR Full-Text Vertical List */}
          {isBingo ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold leading-snug truncate" title={selectedTarget?.text}>
                  {selectedTarget ? selectedTarget.text : 'Выберите клетку'}
                </span>
                <span className="font-mono-num font-bold text-emerald-500 shrink-0">
                  {doneCount}/{activeTargets.length}
                </span>
              </div>

              <div className={`grid ${gridColsClass} gap-1.5`}>
                {activeTargets.map((t, idx) => {
                  const isMine = myCapturedMap.has(t.id);
                  const lockSub = isLockout ? lockoutOwnerByTarget.get(t.id) : undefined;
                  const isOtherLocked = Boolean(lockSub && lockSub.playerId !== playerId);
                  const otherOwner = isOtherLocked ? allPlayers.find((p) => p.id === lockSub?.playerId) : null;
                  const isSelected = selectedTargetId === t.id;
                  const inLine = lineCellSet.has(idx);

                  let cellCls = isDark
                    ? 'bg-white/[0.05] border-white/[0.09] text-slate-200 hover:bg-white/[0.09]'
                    : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50';

                  if (isMine) {
                    cellCls = isDark
                      ? 'bg-emerald-500/[0.15] border-emerald-500/35 text-emerald-200'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-900';
                  } else if (isOtherLocked) {
                    cellCls = isDark
                      ? 'bg-white/[0.03] border-white/[0.06] text-slate-500 opacity-70 cursor-not-allowed'
                      : 'bg-slate-100 border-slate-200 text-slate-400 opacity-75 cursor-not-allowed';
                  }

                  const selectedRing =
                    isSelected && !isOtherLocked
                      ? isDark
                        ? ' ring-1.5 ring-amber-400 border-amber-400/70'
                        : ' ring-1.5 ring-blue-600 border-blue-600'
                      : '';

                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={isOtherLocked}
                      onClick={() => onSelectTarget(t.id)}
                      title={isOtherLocked ? `${t.text} (забрал ${otherOwner?.name || 'игрок'})` : t.text}
                      className={`p-1.5 rounded-xl border text-left transition flex flex-col justify-between min-h-[46px] cursor-pointer ${cellCls}${selectedRing}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10.5px] font-mono-num opacity-60">{idx + 1}</span>
                        {isMine && (
                          <span className="text-emerald-500 inline-flex items-center gap-0.5">
                            {inLine && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                            <Check className="w-3 h-3 stroke-[2.8]" />
                          </span>
                        )}
                        {isOtherLocked && (
                          <span className="inline-flex items-center gap-0.5">
                            {otherOwner && <Avatar name={otherOwner.name} color={otherOwner.avatarColor} size="xs" />}
                            <Lock className="w-2.5 h-2.5 opacity-70" />
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold truncate block">{t.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-muted)]">Цели охоты</span>
                <span className={`font-semibold font-mono-num ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                  {doneCount}/{activeTargets.length}
                </span>
              </div>

              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5 overscroll-contain">
                {activeTargets.map((t, idx) => {
                  const isDone = myCapturedMap.has(t.id);
                  const isSelected = selectedTargetId === t.id;

                  let rowCls = isDark
                    ? 'bg-white/[0.045] border-white/[0.08] text-slate-200 hover:bg-white/[0.09]'
                    : 'bg-white border-slate-200/90 text-slate-800 hover:bg-slate-50';

                  if (isDone) {
                    rowCls = isDark
                      ? 'bg-emerald-500/[0.14] border-emerald-500/35 text-emerald-100'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-950';
                  }

                  const selectedRing = isSelected
                    ? isDark
                      ? ' ring-1.5 ring-amber-400 border-amber-400/70'
                      : ' ring-1.5 ring-blue-600 border-blue-600'
                    : '';

                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onSelectTarget(t.id)}
                      className={`w-full px-3 py-2 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer transition ${rowCls}${selectedRing}`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-[11px] font-mono-num font-bold ${
                          isDone
                            ? 'bg-emerald-500 text-white'
                            : isSelected
                              ? isDark
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-blue-600 text-white'
                              : isDark
                                ? 'bg-white/10 text-slate-300'
                                : 'bg-slate-200/80 text-slate-600'
                        }`}
                      >
                        {isDone ? <Check className="w-3 h-3 stroke-[3]" /> : idx + 1}
                      </span>
                      <span className="text-[13px] font-medium leading-snug break-words flex-1 min-w-0">
                        {t.text}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Primary Capture Row: 1-click instant capture OR Capture + Zoom/Arrow! */}
          <div className="space-y-1">
            {hasStream ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={selectedLockedByOther}
                  onClick={onCaptureClick}
                  className="btn-primary flex-1 py-2.5 px-4 text-[13px] inline-flex items-center justify-center gap-2"
                >
                  <Camera className="w-4 h-4" />
                  <span>
                    {selectedLockedByOther
                      ? 'Клетка занята'
                      : selectedSub
                        ? 'Переснять кадр'
                        : 'Снять кадр'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={selectedLockedByOther}
                  onClick={onCaptureWithAnnotateClick}
                  className="btn-glass py-2.5 px-3 text-xs inline-flex items-center gap-1 shrink-0"
                  title="Снять кадр, приблизить и отметить стрелкой перед отправкой"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>Стрелка</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onBindStream}
                className="btn-primary w-full py-2.5 px-4 text-[13px] inline-flex items-center justify-center gap-2"
              >
                <Camera className="w-4 h-4" />
                <span>Привязать вкладку Maps</span>
              </button>
            )}
          </div>

          {/* OCR Location + Quick Link + Switch Tab */}
          <div
            className={`rounded-2xl p-2 flex items-center justify-between gap-2 ${
              isDark ? 'bg-white/[0.04] border border-white/[0.08]' : 'bg-[#f1f5f9] border border-slate-200/80'
            }`}
          >
            <div className="min-w-0 leading-tight pl-1">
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
              {hasStream && (
                <button
                  type="button"
                  onClick={onBindStream}
                  className="btn-glass p-1.5"
                  title="Выбрать другую вкладку Google Maps"
                  aria-label="Сменить привязанную вкладку"
                >
                  <MonitorUp className="w-3.5 h-3.5" />
                </button>
              )}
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
                aria-label="Загрузить скриншот файлом"
              >
                <Upload className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Live Friends */}
          <div className={`pt-2.5 border-t space-y-2 ${isDark ? 'border-white/[0.08]' : 'border-slate-300/60'}`}>
            <div className="text-xs font-semibold text-[var(--text-muted)]">Друзья</div>
            {otherPlayers.length === 0 ? (
              <div className="text-[12.5px] text-[var(--text-muted)]">Вы пока один в комнате</div>
            ) : (
              <div className="space-y-1.5 max-h-24 overflow-y-auto pr-0.5 overscroll-contain">
                {otherPlayers.map((p) => {
                  const pCount = allSubmissions.filter(
                    (s) => s.playerId === p.id && activeTargetIds.has(s.targetId)
                  ).length;
                  const currentT = allTargets.find((t) => t.id === p.activeTargetId);
                  const statusText = p.finishedHunt
                    ? 'всё нашёл'
                    : currentT
                      ? `ищет ${currentT.shortLabel}`
                      : 'в поиске';

                  return (
                    <div key={p.id} className="flex items-center justify-between gap-2 text-[13px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar name={p.name} color={p.avatarColor} size="xs" />
                        <span className="font-semibold shrink-0">{p.name}</span>
                        <span className="text-[var(--text-muted)] truncate">• {statusText}</span>
                      </div>
                      <span
                        className={`font-mono-num font-bold shrink-0 px-2.5 py-0.5 rounded-full text-xs ${
                          p.finishedHunt
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : isDark
                              ? 'bg-white/[0.08] text-slate-200'
                              : 'bg-white text-slate-700 border border-slate-200'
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
