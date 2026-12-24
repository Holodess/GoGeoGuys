import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock,
  Crown,
  ExternalLink,
  Eye,
  Hand,
  MapPin,
  RotateCcw,
  Target,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { RoomState, ThemeMode } from '../types';
import { socket } from '../lib/socket';
import { formatTimeSec } from '../lib/location';
import { getActiveRuleBadges } from '../lib/geoCatalog';
import { buildUniformArrow, extractPlayerColor } from '../lib/annotations';
import { Avatar } from '../components/Avatar';
import { ThemeToggle } from '../components/ThemeToggle';
import { WorldPinMap } from '../components/WorldPinMap';

interface VotingScreenProps {
  room: RoomState;
  playerId: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onCastVote: (slideId: string, value: 'up' | 'down' | null) => void;
  onToggleMvp: (slideId: string) => void;
  onAddAnnotation: (payload: {
    slideId: string;
    kind: 'arrow' | 'pin';
    x1: number;
    y1: number;
    x2?: number;
    y2?: number;
  }) => void;
  onClearAnnotations: (slideId: string, onlyMine?: boolean) => void;
  onSetSharedView: (payload: { slideId: string; zoom: number; panX: number; panY: number }) => void;
  onSendReaction: (emoji: string) => void;
  onRevealSlide: () => void;
  onNextSlide: () => void;
  onPrevSlide: () => void;
}

type ToolMode = 'pan' | 'arrow' | 'pin';

interface FloatingReaction {
  id: string;
  emoji: string;
  authorName: string;
  leftPct: number;
}

const REACTION_EMOJIS = ['😂', '🔥', '👀', '🤯', '👏'] as const;

export function VotingScreen({
  room,
  playerId,
  theme,
  onToggleTheme,
  onCastVote,
  onToggleMvp,
  onAddAnnotation,
  onClearAnnotations,
  onSetSharedView,
  onSendReaction,
  onRevealSlide,
  onNextSlide,
  onPrevSlide
}: VotingScreenProps) {
  const isDark = theme === 'dark';
  const isHost = room.hostId === playerId;
  const me = room.players.find((p) => p.id === playerId);
  const myAccentHex = extractPlayerColor(me?.avatarColor);

  const slide = room.slides[room.currentSlideIndex];
  const submission = slide ? room.submissions.find((s) => s.id === slide.submissionId) : null;
  const target = slide ? room.targets.find((t) => t.id === slide.targetId) : null;
  const author = slide ? room.players.find((p) => p.id === slide.playerId) : null;

  const [tool, setTool] = useState<ToolMode>('pan');
  const [zoom, setZoom] = useState(1);
  // Normalized pan (-0.5..0.5 of stage dimensions) so shared zoom/pan looks identical across 1080p and 2K!
  const [panNorm, setPanNorm] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [draftArrow, setDraftArrow] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [imgSize, setImgSize] = useState({ w: 800, h: 450 });

  const panStartRef = useRef<{ clientX: number; clientY: number; panX: number; panY: number } | null>(null);
  const imgBoxRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);
  const lastSyncRef = useRef<number>(0);

  // Measure real rendered image dimensions so SVG arrows have true 1:1 proportions (zero stretching!)
  useEffect(() => {
    const el = imgBoxRef.current;
    if (!el) return;
    const update = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w > 10 && h > 10) setImgSize({ w, h });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [slide?.slideId, submission?.id]);

  // Sync shared Host zoom & pan to ALL players (and reset on slide change)
  useEffect(() => {
    if (!slide) return;
    const sv = slide.sharedView;
    if (sv) {
      if (!isHost || !isPanning) {
        setZoom(sv.zoom);
        setPanNorm({ x: sv.panX, y: sv.panY });
      }
    } else {
      setZoom(1);
      setPanNorm({ x: 0, y: 0 });
    }
    setDraftArrow(null);
  }, [slide?.slideId, slide?.sharedView?.zoom, slide?.sharedView?.panX, slide?.sharedView?.panY, isHost, isPanning]);

  useEffect(() => {
    const onReaction = (payload: { id: string; emoji: string; authorName: string }) => {
      const item: FloatingReaction = {
        id: payload.id,
        emoji: payload.emoji,
        authorName: payload.authorName,
        leftPct: 16 + Math.random() * 68
      };
      setReactions((prev) => [...prev.slice(-14), item]);
      window.setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== item.id));
      }, 2200);
    };
    socket.on('voting:reaction', onReaction);
    return () => {
      socket.off('voting:reaction', onReaction);
    };
  }, []);

  const clampZoom = (z: number) => Math.max(1, Math.min(4, Math.round(z * 100) / 100));

  const pushViewIfHost = useCallback(
    (nextZoom: number, nextPan: { x: number; y: number }, force = false) => {
      if (!isHost || !slide) return;
      const now = Date.now();
      if (!force && now - lastSyncRef.current < 90) return;
      lastSyncRef.current = now;
      onSetSharedView({
        slideId: slide.slideId,
        zoom: nextZoom,
        panX: nextZoom <= 1 ? 0 : nextPan.x,
        panY: nextZoom <= 1 ? 0 : nextPan.y
      });
    },
    [isHost, slide, onSetSharedView]
  );

  const adjustZoom = useCallback(
    (delta: number) => {
      setZoom((prev) => {
        const next = clampZoom(prev + delta);
        const nextPan = next <= 1 ? { x: 0, y: 0 } : panNorm;
        if (next <= 1) setPanNorm({ x: 0, y: 0 });
        pushViewIfHost(next, nextPan, true);
        return next;
      });
    },
    [panNorm, pushViewIfHost]
  );

  const resetView = useCallback(() => {
    setZoom(1);
    setPanNorm({ x: 0, y: 0 });
    pushViewIfHost(1, { x: 0, y: 0 }, true);
  }, [pushViewIfHost]);

  const getNormalizedPoint = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const box = imgBoxRef.current;
    if (!box) return null;
    const rect = box.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))
    };
  };

  const handleStageWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.35 : -0.35;
    adjustZoom(step);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!slide) return;
    if ((e.target as HTMLElement).closest('button, a')) return;

    if (tool === 'pin') {
      const pt = getNormalizedPoint(e.clientX, e.clientY);
      if (pt) {
        onAddAnnotation({ slideId: slide.slideId, kind: 'pin', x1: pt.x, y1: pt.y });
      }
      return;
    }

    if (tool === 'arrow') {
      const pt = getNormalizedPoint(e.clientX, e.clientY);
      if (pt) {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        setDraftArrow({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
      }
      return;
    }

    if (zoom > 1) {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      setIsPanning(true);
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        panX: panNorm.x,
        panY: panNorm.y
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (tool === 'arrow' && draftArrow) {
      const pt = getNormalizedPoint(e.clientX, e.clientY);
      if (pt) {
        setDraftArrow((prev) => (prev ? { ...prev, x2: pt.x, y2: pt.y } : null));
      }
      return;
    }

    if (isPanning && panStartRef.current) {
      const stageW = stageRef.current?.clientWidth || 720;
      const stageH = stageRef.current?.clientHeight || 500;
      const dxNorm = (e.clientX - panStartRef.current.clientX) / stageW;
      const dyNorm = (e.clientY - panStartRef.current.clientY) / stageH;
      const maxNorm = Math.min(0.65, (zoom - 1) / 1.8);
      const nextPan = {
        x: Math.max(-maxNorm, Math.min(maxNorm, panStartRef.current.panX + dxNorm)),
        y: Math.max(-maxNorm, Math.min(maxNorm, panStartRef.current.panY + dyNorm))
      };
      setPanNorm(nextPan);
      pushViewIfHost(zoom, nextPan, false);
    }
  };

  const handlePointerUp = () => {
    if (tool === 'arrow' && draftArrow && slide) {
      const dist = Math.hypot(draftArrow.x2 - draftArrow.x1, draftArrow.y2 - draftArrow.y1);
      if (dist > 0.025) {
        onAddAnnotation({
          slideId: slide.slideId,
          kind: 'arrow',
          x1: draftArrow.x1,
          y1: draftArrow.y1,
          x2: draftArrow.x2,
          y2: draftArrow.y2
        });
      }
      setDraftArrow(null);
    }
    if (isPanning) {
      setIsPanning(false);
      pushViewIfHost(zoom, panNorm, true);
    }
    panStartRef.current = null;
  };

  if (!slide || !submission || !target) {
    return (
      <div className="app-bg flex items-center justify-center p-6">
        <div className="glass-panel p-8 max-w-md w-full text-center space-y-4">
          <div className="text-base font-bold">Нет загруженных кадров для оценки</div>
          {isHost && (
            <button type="button" onClick={onNextSlide} className="btn-primary px-6 py-2.5 text-[13px]">
              Перейти дальше
            </button>
          )}
        </div>
      </div>
    );
  }

  const isOwnSlide = slide.playerId === playerId;
  const myVote = slide.votes[playerId] ?? null;
  const myMvp = slide.mvpVoters.includes(playerId);

  const voteVals = Object.values(slide.votes);
  const upCount = voteVals.filter((v) => v === 'up').length;
  const downCount = voteVals.filter((v) => v === 'down').length;
  const eligibleVoters = room.players.filter((p) => p.connected && p.id !== slide.playerId);

  const targetIndex = room.targets.findIndex((t) => t.id === target.id);
  const isLastSlide = room.currentSlideIndex + 1 >= room.slides.length;
  const ruleBadges = getActiveRuleBadges(room.settings);
  const annotations = slide.annotations || [];
  const hasAnnotations = annotations.length > 0;
  const hasMyAnnotations = annotations.some((a) => a.authorId === playerId);

  const hasCoords =
    typeof submission.location.lat === 'number' && typeof submission.location.lng === 'number';
  const mapsLink =
    submission.location.mapsUrl ||
    (hasCoords
      ? `https://www.google.com/maps/@${submission.location.lat},${submission.location.lng},16z`
      : '');

  const showAuthor = room.slideRevealed || !room.settings.anonymousVoting;

  const nextLabel =
    room.settings.anonymousVoting && !room.slideRevealed
      ? 'Раскрыть автора'
      : isLastSlide
        ? 'К итогам'
        : 'Следующий кадр';

  const stageCursor =
    tool === 'arrow' || tool === 'pin'
      ? 'cursor-crosshair'
      : zoom > 1
        ? isPanning
          ? 'cursor-grabbing'
          : 'cursor-grab'
        : 'cursor-default';

  const stageW = stageRef.current?.clientWidth || 720;
  const stageH = stageRef.current?.clientHeight || 500;
  const panPxX = panNorm.x * stageW;
  const panPxY = panNorm.y * stageH;

  return (
    <div className="app-bg px-4 py-5 sm:px-6">
      <div className="app-container mx-auto space-y-4">
        {/* Top Header */}
        <header className="glass-panel px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 leading-none inline-flex items-center ${
                isDark ? 'bg-amber-400/15 text-amber-300' : 'bg-blue-50 text-blue-700'
              }`}
            >
              <span className="translate-y-[0.5px]">
                {room.settings.mode === 'bingo'
                  ? `Клетка #${targetIndex + 1}`
                  : `Цель ${targetIndex + 1} из ${room.targets.length}`}
              </span>
            </span>
            <h1 className="text-[17px] font-extrabold truncate">{target.text}</h1>
            {ruleBadges.length > 0 && (
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 leading-none ${
                  isDark ? 'bg-white/[0.07] text-slate-300' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {ruleBadges.join(' • ')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3.5 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5">
              {room.slides.map((s, idx) => (
                <span
                  key={s.slideId}
                  className={`h-2 rounded-full transition-all ${
                    idx === room.currentSlideIndex
                      ? `w-6 ${isDark ? 'bg-amber-400' : 'bg-blue-600'}`
                      : idx < room.currentSlideIndex
                        ? 'w-2 bg-emerald-500/70'
                        : isDark
                          ? 'w-2 bg-white/15'
                          : 'w-2 bg-slate-300'
                  }`}
                />
              ))}
            </div>
            <span className="text-[13px] font-medium text-[var(--text-muted)]">
              Кадр <b className="font-mono-num text-[var(--text)]">{room.currentSlideIndex + 1}</b> /{' '}
              <b className="font-mono-num">{room.slides.length}</b>
            </span>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </header>

        {/* 2-Column Stage */}
        <main className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* LEFT (8 cols): Interactive Photo Stage with Synced Zoom, Smooth Player-Colored Arrows & Pins */}
          <section
            ref={stageRef}
            onWheel={handleStageWheel}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`lg:col-span-8 relative rounded-[28px] overflow-hidden min-h-[440px] lg:min-h-[580px] flex items-center justify-center select-none touch-none ${stageCursor} ${
              isDark
                ? 'bg-[#0B0D12] border border-white/[0.10] shadow-2xl'
                : 'bg-slate-900 border-2 border-white shadow-xl'
            }`}
          >
            <img
              src={submission.imageDataUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-35 pointer-events-none"
            />

            {/* Top Floating Inspection Toolbar */}
            <div className="absolute top-3.5 left-1/2 -translate-x-1/2 z-20 max-w-[94%]">
              <div className="photo-hud rounded-full p-1 flex items-center gap-1 shadow-lg">
                <button
                  type="button"
                  onClick={() => setTool('pan')}
                  title="Осмотр и перетаскивание при зуме"
                  className={`px-2.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    tool === 'pan'
                      ? isDark
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-blue-600 text-white'
                      : 'hover:bg-white/10'
                  }`}
                >
                  <Hand className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Осмотр</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTool('arrow')}
                  title="Проведите по фото, чтобы показать стрелкой в вашем цвете (видят все)"
                  className={`px-2.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    tool === 'arrow'
                      ? isDark
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-blue-600 text-white'
                      : 'hover:bg-white/10'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Стрелка</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTool('pin')}
                  title="Кликните на фото, чтобы поставить метку в вашем цвете (видят все)"
                  className={`px-2.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    tool === 'pin'
                      ? isDark
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-blue-600 text-white'
                      : 'hover:bg-white/10'
                  }`}
                >
                  <Target className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Метка</span>
                </button>

                <span className="w-px h-4 bg-current opacity-15 mx-0.5" />

                <button
                  type="button"
                  onClick={() => adjustZoom(-0.5)}
                  disabled={zoom <= 1}
                  className="p-1.5 rounded-full hover:bg-white/10 disabled:opacity-35 cursor-pointer transition"
                  aria-label="Уменьшить"
                  title={isHost ? 'Уменьшить для всех' : 'Уменьшить'}
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={resetView}
                  className="px-2 py-1 rounded-full text-xs font-mono-num font-bold hover:bg-white/10 cursor-pointer transition"
                  title={isHost ? 'Общий зум для всей комнаты (клик — сброс)' : 'Сбросить масштаб к 100%'}
                >
                  {Math.round(zoom * 100)}%
                </button>

                <button
                  type="button"
                  onClick={() => adjustZoom(0.5)}
                  disabled={zoom >= 4}
                  className="p-1.5 rounded-full hover:bg-white/10 disabled:opacity-35 cursor-pointer transition"
                  aria-label="Приблизить"
                  title={isHost ? 'Приблизить для всей комнаты (или колёсико)' : 'Приблизить (или колёсико)'}
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>

                {zoom > 1 && (
                  <button
                    type="button"
                    onClick={resetView}
                    className="p-1.5 rounded-full hover:bg-white/10 cursor-pointer transition"
                    aria-label="Сбросить зум"
                    title="Сбросить зум"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}

                {((isHost && hasAnnotations) || hasMyAnnotations) && (
                  <>
                    <span className="w-px h-4 bg-current opacity-15 mx-0.5" />
                    <button
                      type="button"
                      onClick={() => onClearAnnotations(slide.slideId, !isHost)}
                      className="p-1.5 rounded-full text-rose-400 hover:bg-rose-500/15 cursor-pointer transition"
                      aria-label={isHost ? 'Очистить все метки' : 'Удалить мои метки'}
                      title={isHost ? 'Очистить все стрелки и метки' : 'Удалить мои стрелки и метки'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Zoomable & Pannable Tight Image Container + Uniform-Pixel Sleek SVG Overlay */}
            <div
              className="relative z-[1] flex items-center justify-center w-full h-full p-2"
              style={{
                transform: `translate3d(${panPxX}px, ${panPxY}px, 0) scale(${zoom})`,
                transformOrigin: 'center center',
                transition: isPanning ? 'none' : 'transform 160ms cubic-bezier(0.2, 0, 0, 1)'
              }}
            >
              <div ref={imgBoxRef} className="relative inline-block max-w-full max-h-[620px]">
                <img
                  src={submission.imageDataUrl}
                  alt={target.text}
                  draggable={false}
                  onLoad={() => {
                    if (imgBoxRef.current) {
                      setImgSize({ w: imgBoxRef.current.offsetWidth, h: imgBoxRef.current.offsetHeight });
                    }
                  }}
                  className="block max-w-full max-h-[620px] w-auto h-auto rounded-2xl pointer-events-none"
                />

                {/* Clean Uniform-Thickness Round-Cap Player-Colored Arrows */}
                <svg
                  viewBox={`0 0 ${imgSize.w} ${imgSize.h}`}
                  className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
                >
                  <defs>
                    <filter id="sleek-arrow-glow" x="-25%" y="-25%" width="150%" height="150%">
                      <feDropShadow dx="0" dy="1.5" stdDeviation="2.6" floodColor="#000000" floodOpacity="0.65" />
                    </filter>
                  </defs>

                  {annotations
                    .filter((a) => a.kind === 'arrow' && typeof a.x2 === 'number' && typeof a.y2 === 'number')
                    .map((a) => {
                      const col = extractPlayerColor(a.authorColor);
                      const arrow = buildUniformArrow(
                        a.x1 * imgSize.w,
                        a.y1 * imgSize.h,
                        a.x2! * imgSize.w,
                        a.y2! * imgSize.h,
                        zoom
                      );
                      if (!arrow) return null;
                      return (
                        <g
                          key={a.id}
                          fill="none"
                          stroke={col}
                          strokeWidth={arrow.strokeWidth}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          filter="url(#sleek-arrow-glow)"
                        >
                          <path d={arrow.shaftPath} />
                          <path d={arrow.headPath} />
                        </g>
                      );
                    })}

                  {draftArrow &&
                    (() => {
                      const arrow = buildUniformArrow(
                        draftArrow.x1 * imgSize.w,
                        draftArrow.y1 * imgSize.h,
                        draftArrow.x2 * imgSize.w,
                        draftArrow.y2 * imgSize.h,
                        zoom
                      );
                      if (!arrow) return null;
                      return (
                        <g
                          fill="none"
                          stroke={myAccentHex}
                          strokeOpacity="0.9"
                          strokeWidth={arrow.strokeWidth}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          filter="url(#sleek-arrow-glow)"
                        >
                          <path d={arrow.shaftPath} />
                          <path d={arrow.headPath} />
                        </g>
                      );
                    })()}
                </svg>

                {/* Crisp Player-Colored Pins & Author Pills */}
                {annotations.map((a) => {
                  const col = extractPlayerColor(a.authorColor);
                  if (a.kind === 'pin') {
                    return (
                      <div
                        key={a.id}
                        className="absolute pointer-events-none -translate-x-1/2 -translate-y-1/2"
                        style={{ left: `${a.x1 * 100}%`, top: `${a.y1 * 100}%` }}
                      >
                        <div className="relative flex flex-col items-center">
                          <span
                            className="w-6 h-6 rounded-full flex items-center justify-center shadow-lg"
                            style={{
                              backgroundColor: `${col}33`,
                              border: `2px solid ${col}`,
                              boxShadow: `0 2px 10px ${col}66`
                            }}
                          >
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: col }} />
                          </span>
                          <span
                            className="mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-white whitespace-nowrap shadow-md"
                            style={{ backgroundColor: 'rgba(15, 17, 23, 0.84)', border: `1px solid ${col}88` }}
                          >
                            {a.authorName}
                          </span>
                        </div>
                      </div>
                    );
                  }
                  if (a.kind === 'arrow') {
                    return (
                      <div
                        key={`${a.id}-lbl`}
                        className="absolute pointer-events-none -translate-x-1/2 -translate-y-1/2"
                        style={{ left: `${a.x1 * 100}%`, top: `${a.y1 * 100}%` }}
                      >
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shadow-md"
                          style={{
                            backgroundColor: 'rgba(15, 17, 23, 0.84)',
                            color: col,
                            border: `1px solid ${col}80`
                          }}
                        >
                          {a.authorName}
                        </span>
                      </div>
                    );
                  }
                  return null;
                })}
              </div>
            </div>

            {/* Live Floating Emoji Reactions */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
              {reactions.map((r) => (
                <div
                  key={r.id}
                  className="reaction-float absolute bottom-16 flex flex-col items-center"
                  style={{ left: `${r.leftPct}%` }}
                >
                  <span className="text-2xl drop-shadow-md">{r.emoji}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/70 text-white">
                    {r.authorName}
                  </span>
                </div>
              ))}
            </div>

            {/* Bottom Center Pill (Author • Target) + Reactions */}
            <div className="absolute bottom-3.5 left-3.5 right-3.5 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="photo-hud rounded-full pl-2 pr-4 py-1.5 flex items-center gap-2.5 shadow-lg max-w-full sm:max-w-[66%] pointer-events-auto">
                {showAuthor && author ? (
                  <Avatar name={author.name} color={author.avatarColor} size="sm" />
                ) : (
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      isDark ? 'bg-white/15 text-slate-200' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    ?
                  </div>
                )}
                <div className="flex items-center gap-2 text-[13px] min-w-0">
                  <span className="font-bold shrink-0">
                    {showAuthor && author ? author.name : 'Секретный игрок'}
                  </span>
                  <span className="opacity-40 shrink-0">•</span>
                  <span className="font-medium truncate">{target.text}</span>
                </div>
              </div>

              <div className="photo-hud rounded-full px-1.5 py-1 flex items-center gap-0.5 shadow-lg pointer-events-auto">
                {REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => onSendReaction(emoji)}
                    className="w-7 h-7 rounded-full flex items-center justify-center text-sm hover:bg-white/15 active:scale-90 cursor-pointer transition"
                    aria-label={`Реакция ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* RIGHT (4 cols): Unified Judging Panel */}
          <aside className="lg:col-span-4 flex flex-col gap-4 justify-between">
            <div className="glass-panel p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {showAuthor && author ? (
                  <>
                    <Avatar name={author.name} color={author.avatarColor} size="lg" />
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs text-[var(--text-muted)] font-medium leading-none">
                        Находка игрока
                      </div>
                      <div className="text-[17px] font-extrabold truncate leading-tight">{author.name}</div>
                    </div>
                  </>
                ) : (
                  <>
                    <div
                      className={`w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                        isDark ? 'bg-white/10 text-slate-300' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      ?
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs text-[var(--text-muted)] font-medium leading-none">
                        Анонимный режим
                      </div>
                      <div className="text-[17px] font-extrabold leading-tight">Секретный игрок</div>
                    </div>
                  </>
                )}
              </div>

              <div className="sub-panel px-3 py-1.5 rounded-full text-xs font-mono-num font-semibold inline-flex items-center gap-1.5 shrink-0 text-[var(--text-muted)]">
                <Clock className="w-3.5 h-3.5" />
                <span>{formatTimeSec(submission.elapsedSec)}</span>
              </div>
            </div>

            <div className="glass-panel p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wide">
                  Где это найдено
                </span>
                {mapsLink && (
                  <a
                    href={mapsLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`text-xs font-semibold inline-flex items-center gap-1 no-underline ${
                      isDark ? 'text-amber-400 hover:text-amber-300' : 'text-blue-600 hover:text-blue-700'
                    }`}
                  >
                    <span>Google Maps</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              {hasCoords ? (
                <WorldPinMap
                  pins={[
                    {
                      lat: submission.location.lat!,
                      lng: submission.location.lng!,
                      label: submission.location.city || target.shortLabel
                    }
                  ]}
                  theme={theme}
                  className="w-full h-40"
                  interactive={true}
                  zoom={4.2}
                />
              ) : (
                <div className="sub-panel h-28 flex flex-col items-center justify-center gap-1.5 text-[13px] text-[var(--text-muted)] text-center px-4">
                  <MapPin className="w-4 h-4 opacity-60" />
                  <span>Точка на карте не указана</span>
                </div>
              )}

              <div className="px-1 space-y-1">
                <div className="text-[15px] font-bold truncate leading-snug">
                  {submission.location.city || 'Локация не распознана'}
                </div>
                {submission.location.address && (
                  <div className="text-[13px] text-[var(--text-muted)] truncate leading-snug">
                    {submission.location.address}
                  </div>
                )}
              </div>
            </div>

            <div className="glass-panel p-4 space-y-4 flex-1 flex flex-col justify-between">
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wide">
                    Оценка кадра
                  </span>
                  <span className="text-[13px] text-[var(--text-muted)]">
                    Оценили: <b className="font-mono-num text-[var(--text)]">{voteVals.length}/{eligibleVoters.length}</b>
                  </span>
                </div>

                {isOwnSlide ? (
                  <div className="sub-panel p-4 text-center space-y-2">
                    <div className="text-[13px] font-bold">Это ваш снимок</div>
                    <div className="text-[13px] text-[var(--text-muted)]">
                      За себя голосовать нельзя — ждём оценки друзей
                    </div>
                    <div className="pt-1 flex items-center justify-center gap-4 text-[13px] font-mono-num font-bold">
                      <span className="text-emerald-500">👍 {upCount}</span>
                      <span className="text-rose-400">👎 {downCount}</span>
                      <span className="text-amber-400">👑 {slide.mvpVoters.length}</span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onCastVote(slide.slideId, myVote === 'up' ? null : 'up')}
                        className={`py-2.5 px-3 rounded-2xl text-[13px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition ${
                          myVote === 'up' ? 'btn-vote-up-active' : 'btn-glass'
                        }`}
                      >
                        <ThumbsUp className="w-4 h-4" />
                        <span>Зачёт</span>
                        {upCount > 0 && <span className="font-mono-num opacity-85">{upCount}</span>}
                      </button>

                      <button
                        type="button"
                        onClick={() => onCastVote(slide.slideId, myVote === 'down' ? null : 'down')}
                        className={`py-2.5 px-3 rounded-2xl text-[13px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition ${
                          myVote === 'down' ? 'btn-vote-down-active' : 'btn-glass'
                        }`}
                      >
                        <ThumbsDown className="w-4 h-4" />
                        <span>Незачёт</span>
                        {downCount > 0 && <span className="font-mono-num opacity-85">{downCount}</span>}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleMvp(slide.slideId)}
                      className={`w-full py-2.5 px-3 rounded-2xl text-[13px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition ${
                        myMvp ? 'btn-vote-mvp-active' : 'btn-glass'
                      }`}
                    >
                      <Crown className="w-4 h-4" />
                      <span>{myMvp ? 'Ваш выбор MVP за эту цель' : 'Отдать MVP за эту цель'}</span>
                      {slide.mvpVoters.length > 0 && (
                        <span className="font-mono-num opacity-85">({slide.mvpVoters.length})</span>
                      )}
                    </button>
                  </div>
                )}

                {eligibleVoters.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {eligibleVoters.map((voter) => {
                      const voted = Boolean(slide.votes[voter.id]);
                      return (
                        <div
                          key={voter.id}
                          className={`px-2.5 py-1 rounded-full text-xs inline-flex items-center gap-1.5 ${
                            voted
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-400/30'
                              : 'sub-panel text-[var(--text-muted)]'
                          }`}
                        >
                          <Avatar name={voter.name} color={voter.avatarColor} size="xs" />
                          <span className="font-medium">{voter.name}</span>
                          {voted && <Check className="w-3 h-3" />}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {isHost ? (
                <div className="pt-3 border-t border-[var(--border)] flex items-center gap-2">
                  {room.currentSlideIndex > 0 && (
                    <button
                      type="button"
                      onClick={onPrevSlide}
                      className="btn-glass px-3 py-2.5 text-xs inline-flex items-center gap-1"
                      title="Предыдущий кадр"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {room.settings.anonymousVoting && !room.slideRevealed && (
                    <button
                      type="button"
                      onClick={onRevealSlide}
                      className="btn-glass px-3.5 py-2.5 text-xs inline-flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Раскрыть</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onNextSlide}
                    className="btn-primary flex-1 py-2.5 px-4 text-[13px] inline-flex items-center justify-center gap-2"
                  >
                    <span>{nextLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="pt-3 border-t border-[var(--border)] text-center text-[13px] text-[var(--text-muted)]">
                  Хост переключит на следующий кадр, когда все оценят
                </div>
              )}
            </div>
          </aside>
        </main>
      </div>
    </div>
  );
}
