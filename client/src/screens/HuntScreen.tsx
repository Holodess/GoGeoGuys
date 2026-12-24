import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  Flag,
  Globe,
  HelpCircle,
  Link2,
  Lock,
  MapPin,
  PictureInPicture2,
  RefreshCw,
  Upload
} from 'lucide-react';
import { LocationInfo, RoomState, SubmissionAnnotationDraft, ThemeMode } from '../types';
import {
  compressToWebP,
  detectLocationFromCanvas,
  detectLocationFromDataUrl,
  emptyLocation,
  formatTimeSec,
  parseMapsUrl,
  reverseGeocode
} from '../lib/location';
import { getActiveRuleBadges, getGeoLabel, getMapsCenterForSettings } from '../lib/geoCatalog';
import { getCompletedLinesForIndices } from '../lib/bingo';
import { getPipWindow, openGoogleMapsTab, playCountdownBeep, setPipWindow } from '../lib/windowBridge';
import { Avatar } from '../components/Avatar';
import { ThemeToggle } from '../components/ThemeToggle';
import {
  FloatingWidgetContent,
  PendingAnnotateData,
  PendingReplaceData
} from '../components/FloatingWidgetContent';
import { ConfirmReplaceModal } from '../components/ConfirmReplaceModal';
import { HowToPlayModal } from '../components/HowToPlayModal';

interface HuntScreenProps {
  room: RoomState;
  playerId: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSetActiveTarget: (targetId: string) => void;
  onSubmitPhoto: (payload: {
    targetId: string;
    imageDataUrl: string;
    location: LocationInfo;
    initialAnnotations?: SubmissionAnnotationDraft[];
  }) => void;
  onFinishEarly: () => void;
  onHostForceEnd: () => void;
  notice: string | null;
}

declare global {
  interface Window {
    documentPictureInPicture?: {
      requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
      window: Window | null;
    };
  }
}

export function HuntScreen({
  room,
  playerId,
  theme,
  onToggleTheme,
  onSetActiveTarget,
  onSubmitPhoto,
  onFinishEarly,
  onHostForceEnd,
  notice
}: HuntScreenProps) {
  const isDark = theme === 'dark';
  const isHost = room.hostId === playerId;
  const me = room.players.find((p) => p.id === playerId);
  const { settings } = room;
  const isBingo = settings.mode === 'bingo';
  const isLockout = isBingo && settings.bingoLockout;

  const activeTargets = room.targets;

  const mySubmissions = useMemo(
    () => room.submissions.filter((s) => s.playerId === playerId),
    [room.submissions, playerId]
  );

  const mySubMap = useMemo(() => new Map(mySubmissions.map((s) => [s.targetId, s])), [mySubmissions]);

  const lockoutOwnerByTarget = useMemo(() => {
    const map = new Map<string, typeof room.submissions[number]>();
    if (!isLockout) return map;
    for (const sub of room.submissions) {
      if (!map.has(sub.targetId)) map.set(sub.targetId, sub);
    }
    return map;
  }, [isLockout, room.submissions]);

  const myCompletedLines = useMemo(() => {
    if (!isBingo) return [];
    const owned = new Set<number>();
    activeTargets.forEach((t, idx) => {
      if (mySubMap.has(t.id)) owned.add(idx);
    });
    return getCompletedLinesForIndices(settings.bingoSize, owned);
  }, [isBingo, activeTargets, mySubMap, settings.bingoSize]);

  const lineCellSet = useMemo(() => new Set(myCompletedLines.flat()), [myCompletedLines]);

  const [selectedTargetId, setSelectedTargetId] = useState<string>(
    () => me?.activeTargetId || activeTargets[0]?.id || ''
  );
  const [remainingSec, setRemainingSec] = useState<number>(settings.timerMinutes * 60);
  const [openedMaps, setOpenedMaps] = useState(false);
  const [hasStream, setHasStream] = useState(false);
  const [showManualTools, setShowManualTools] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [lastLocation, setLastLocation] = useState<LocationInfo | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [linkInput, setLinkInput] = useState('');
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(() => getPipWindow().mount);
  const [pendingReplace, setPendingReplace] = useState<PendingReplaceData | null>(null);
  const [pendingAnnotate, setPendingAnnotate] = useState<PendingAnnotateData | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  const [countdownNum, setCountdownNum] = useState<number | 'GO' | null>(() => {
    if (room.huntStartedAt && Date.now() - room.huntStartedAt < 6000) {
      return 3;
    }
    return null;
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!room.huntStartedAt || Date.now() - room.huntStartedAt > 6000) return;
    setCountdownNum(3);
    playCountdownBeep(false);
    const t1 = window.setTimeout(() => {
      setCountdownNum(2);
      playCountdownBeep(false);
    }, 1000);
    const t2 = window.setTimeout(() => {
      setCountdownNum(1);
      playCountdownBeep(false);
    }, 2000);
    const t3 = window.setTimeout(() => {
      setCountdownNum('GO');
      playCountdownBeep(true);
    }, 3000);
    const t4 = window.setTimeout(() => {
      setCountdownNum(null);
    }, 3800);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [room.huntStartedAt]);

  // Keep selectedTargetId valid (and auto-skip if locked by another player in Lockout)
  useEffect(() => {
    const lockedByOther =
      isLockout &&
      Boolean(lockoutOwnerByTarget.get(selectedTargetId)) &&
      lockoutOwnerByTarget.get(selectedTargetId)?.playerId !== playerId;

    if (!activeTargets.some((t) => t.id === selectedTargetId) || lockedByOther) {
      const nextOpen = activeTargets.find((t) => {
        if (isLockout) return !lockoutOwnerByTarget.has(t.id);
        return !mySubMap.has(t.id);
      });
      const fallback = nextOpen || activeTargets[0];
      if (fallback && fallback.id !== selectedTargetId) {
        setSelectedTargetId(fallback.id);
        onSetActiveTarget(fallback.id);
      }
    }
  }, [activeTargets, selectedTargetId, isLockout, lockoutOwnerByTarget, playerId, mySubMap, onSetActiveTarget]);

  useEffect(() => {
    const update = () => {
      if (!room.huntEndsAt) {
        setRemainingSec(0);
        return;
      }
      setRemainingSec(Math.max(0, Math.ceil((room.huntEndsAt - Date.now()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [room.huntEndsAt]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  const showTempStatus = useCallback((msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => {
      setStatusMsg((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  const handleSelectTarget = useCallback(
    (targetId: string) => {
      if (isLockout) {
        const owner = lockoutOwnerByTarget.get(targetId);
        if (owner && owner.playerId !== playerId) return;
      }
      setSelectedTargetId(targetId);
      onSetActiveTarget(targetId);
    },
    [isLockout, lockoutOwnerByTarget, playerId, onSetActiveTarget]
  );

  const finalizeSubmit = useCallback(
    (
      targetId: string,
      imageDataUrl: string,
      location: LocationInfo,
      initialAnnotations?: SubmissionAnnotationDraft[]
    ) => {
      onSubmitPhoto({ targetId, imageDataUrl, location, initialAnnotations });
      setLastLocation(location);
      showTempStatus(location.city ? `Кадр сохранён (${location.city})` : 'Кадр сохранён!');

      const nextOpen = activeTargets.find((t) => {
        if (t.id === targetId) return false;
        if (isLockout) return !lockoutOwnerByTarget.has(t.id);
        return !mySubMap.has(t.id);
      });
      if (nextOpen) {
        setSelectedTargetId(nextOpen.id);
        onSetActiveTarget(nextOpen.id);
      }
    },
    [onSubmitPhoto, showTempStatus, activeTargets, isLockout, lockoutOwnerByTarget, mySubMap, onSetActiveTarget]
  );

  const processCapturedFrame = useCallback(
    async (
      finalImageDataUrl: string,
      rawCanvasForOcr: HTMLCanvasElement | null,
      targetIdOverride?: string,
      openAnnotator = false
    ) => {
      const targetId = targetIdOverride || selectedTargetId || activeTargets[0]?.id;
      if (!targetId) return;
      if (isLockout) {
        const owner = lockoutOwnerByTarget.get(targetId);
        if (owner && owner.playerId !== playerId) {
          showTempStatus('Эту клетку уже забрал другой игрок — выберите свободную');
          return;
        }
      }
      const target = activeTargets.find((t) => t.id === targetId);
      const existing = mySubMap.get(targetId);

      setShutterFlash(true);
      setTimeout(() => setShutterFlash(false), 420);

      setOcrBusy(true);
      let detectedLoc: LocationInfo = emptyLocation();
      try {
        const ocrRes = rawCanvasForOcr
          ? await detectLocationFromCanvas(rawCanvasForOcr)
          : await detectLocationFromDataUrl(finalImageDataUrl);
        if (ocrRes) {
          detectedLoc = ocrRes;
          setLastLocation(ocrRes);
        }
      } finally {
        setOcrBusy(false);
      }

      if (openAnnotator) {
        setPendingAnnotate({
          targetId,
          targetText: target?.text || 'Цель',
          imageDataUrl: finalImageDataUrl,
          location: detectedLoc.city ? detectedLoc : existing?.location || emptyLocation()
        });
        return;
      }

      if (existing) {
        setPendingReplace({
          targetId,
          targetText: target?.text || 'Цель',
          oldImage: existing.imageDataUrl,
          newImage: finalImageDataUrl,
          location: detectedLoc.city ? detectedLoc : existing.location
        });
        return;
      }

      finalizeSubmit(targetId, finalImageDataUrl, detectedLoc);
    },
    [selectedTargetId, activeTargets, isLockout, lockoutOwnerByTarget, playerId, mySubMap, showTempStatus, finalizeSubmit]
  );

  const handleOpenMaps = useCallback(() => {
    openGoogleMapsTab(getMapsCenterForSettings(settings));
    setOpenedMaps(true);
  }, [settings]);

  const bindScreenStream = useCallback(async () => {
    try {
      const displayOpts = {
        video: {
          displaySurface: 'browser'
        } as MediaTrackConstraints,
        audio: false,
        preferCurrentTab: false,
        selfBrowserSurface: 'exclude',
        surfaceSwitching: 'include'
      };
      const stream = await navigator.mediaDevices.getDisplayMedia(
        displayOpts as DisplayMediaStreamOptions
      );

      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      streamRef.current = stream;

      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      videoRef.current = video;
      setHasStream(true);
      showTempStatus('Вкладка привязана! Спускайте человечка и нажимайте «Снять кадр».');

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        setHasStream(false);
        streamRef.current = null;
        videoRef.current = null;
      });
    } catch {
      showTempStatus('Привязка отменена — можно попробовать снова или вставить скрин через Ctrl + V');
    }
  }, [showTempStatus]);

  const captureFromStream = useCallback(
    async (openAnnotator = false) => {
      const video = videoRef.current;
      if (!video || !streamRef.current || video.videoWidth === 0) {
        await bindScreenStream();
        return;
      }
      const rawCanvas = document.createElement('canvas');
      rawCanvas.width = video.videoWidth;
      rawCanvas.height = video.videoHeight;
      const ctx = rawCanvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, rawCanvas.width, rawCanvas.height);

      const webp = await compressToWebP(rawCanvas, 1280, { cropGoogleMapsChrome: false });
      await processCapturedFrame(webp, rawCanvas, undefined, openAnnotator);
    },
    [bindScreenStream, processCapturedFrame]
  );

  const applyMapsUrlToCurrent = useCallback(
    async (rawUrl: string) => {
      const parsed = parseMapsUrl(rawUrl);
      if (!parsed) {
        showTempStatus('Не удалось распознать ссылку Google Maps');
        return;
      }
      let city = '';
      let address = '';
      if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
        const rev = await reverseGeocode(parsed.lat, parsed.lng);
        city = rev.city;
        address = rev.address;
      }
      const nextLoc: LocationInfo = {
        city: city || 'Точка на карте',
        address,
        lat: parsed.lat ?? null,
        lng: parsed.lng ?? null,
        mapsUrl: parsed.mapsUrl || rawUrl.trim()
      };
      setLastLocation(nextLoc);

      const existing = mySubMap.get(selectedTargetId);
      if (existing) {
        onSubmitPhoto({
          targetId: selectedTargetId,
          imageDataUrl: existing.imageDataUrl,
          location: nextLoc
        });
        showTempStatus(`Точка обновлена: ${nextLoc.city}`);
      } else {
        showTempStatus(`Ссылка сохранена (${nextLoc.city}) — теперь сделайте кадр!`);
      }
    },
    [mySubMap, selectedTargetId, onSubmitPhoto, showTempStatus]
  );

  const handlePasteLinkClick = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && (text.includes('google.com/maps') || text.includes('maps.app') || text.includes('yandex'))) {
        await applyMapsUrlToCurrent(text);
        return;
      }
    } catch {
      // fall through
    }
    const targetWin = getPipWindow().win || window;
    const entered = targetWin.prompt('Вставьте ссылку из адресной строки Google Maps:');
    if (entered) {
      await applyMapsUrlToCurrent(entered);
    }
  }, [applyMapsUrlToCurrent]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const webp = await compressToWebP(file, 1280, { cropGoogleMapsChrome: false });
    await processCapturedFrame(webp, null);
  };

  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          e.preventDefault();
          const blob = item.getAsFile();
          if (blob) {
            const webp = await compressToWebP(blob, 1280, { cropGoogleMapsChrome: false });
            await processCapturedFrame(webp, null);
          }
          return;
        }
      }

      const text = e.clipboardData?.getData('text/plain');
      if (text && (text.includes('google.com/maps') || text.includes('yandex'))) {
        const activeTag = document.activeElement?.tagName;
        if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
          e.preventDefault();
          await applyMapsUrlToCurrent(text);
        }
      }
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [processCapturedFrame, applyMapsUrlToCurrent]);

  const openFloatingPiP = useCallback(async () => {
    if (!window.documentPictureInPicture) {
      showTempStatus('Плавающий виджет поддерживается в Chrome и Edge. Используйте виджет справа.');
      return;
    }

    try {
      const w = isBingo && settings.bingoSize === 4 ? 392 : 368;
      const h = isBingo ? 500 : 520;
      const pipWin = await window.documentPictureInPicture.requestWindow({ width: w, height: h });

      // Position top-left right over the Google Maps search box so it's tidy and never covers the map center
      try {
        const scr = window.screen as Screen & { availLeft?: number; availTop?: number };
        const left = (scr.availLeft || 0) + 12;
        const top = (scr.availTop || 0) + 84;
        pipWin.moveTo(left, top);
      } catch {
        // browser manages default position
      }

      Array.from(document.styleSheets).forEach((sheet) => {
        try {
          const cssRules = Array.from(sheet.cssRules)
            .map((r) => r.cssText)
            .join('\n');
          const style = pipWin.document.createElement('style');
          style.textContent = cssRules;
          pipWin.document.head.appendChild(style);
        } catch {
          if (sheet.href) {
            const link = pipWin.document.createElement('link');
            link.rel = 'stylesheet';
            link.href = sheet.href;
            pipWin.document.head.appendChild(link);
          }
        }
      });

      pipWin.document.body.style.margin = '0';
      pipWin.document.body.style.padding = '8px';
      pipWin.document.body.style.background = isDark ? '#0f1117' : '#f4f7fb';
      pipWin.document.documentElement.setAttribute('data-theme', theme);

      const mount = pipWin.document.createElement('div');
      pipWin.document.body.appendChild(mount);

      pipWin.addEventListener('pagehide', () => {
        setPipWindow(null, null);
        setPipContainer(null);
      });

      setPipWindow(pipWin, mount);
      setPipContainer(mount);
    } catch {
      showTempStatus('Не удалось открыть плавающее окно — используйте виджет на этой странице');
    }
  }, [isBingo, settings.bingoSize, isDark, theme, showTempStatus]);

  useEffect(() => {
    const { win } = getPipWindow();
    if (win && !win.closed) {
      win.document.documentElement.setAttribute('data-theme', theme);
      win.document.body.style.background = isDark ? '#0f1117' : '#f4f7fb';
    }
  }, [theme, isDark]);

  const otherPlayers = room.players.filter((p) => p.id !== playerId && p.connected);
  const doneCount = activeTargets.filter((t) => mySubMap.has(t.id)).length;
  const ruleBadges = getActiveRuleBadges(settings);
  const geoLabel = getGeoLabel(settings);

  const confirmReplaceNow = useCallback(() => {
    if (pendingReplace) {
      finalizeSubmit(
        pendingReplace.targetId,
        pendingReplace.newImage,
        pendingReplace.location,
        pendingReplace.initialAnnotations
      );
      setPendingReplace(null);
    }
  }, [pendingReplace, finalizeSubmit]);

  const handleConfirmAnnotate = useCallback(
    (finalImageDataUrl: string, annotations: SubmissionAnnotationDraft[]) => {
      if (!pendingAnnotate) return;
      const existing = mySubMap.get(pendingAnnotate.targetId);
      const data = pendingAnnotate;
      setPendingAnnotate(null);
      if (existing) {
        setPendingReplace({
          targetId: data.targetId,
          targetText: data.targetText,
          oldImage: existing.imageDataUrl,
          newImage: finalImageDataUrl,
          location: data.location,
          initialAnnotations: annotations
        });
        return;
      }
      finalizeSubmit(data.targetId, finalImageDataUrl, data.location, annotations);
    },
    [pendingAnnotate, mySubMap, finalizeSubmit]
  );

  const widgetElement = (
    <FloatingWidgetContent
      theme={theme}
      remainingSec={remainingSec}
      settings={settings}
      playerId={playerId}
      myAvatarColor={me?.avatarColor}
      isPipMode={Boolean(pipContainer)}
      activeTargets={activeTargets}
      selectedTargetId={selectedTargetId}
      mySubmissions={mySubmissions}
      otherPlayers={otherPlayers}
      allPlayers={room.players}
      allSubmissions={room.submissions}
      allTargets={room.targets}
      hasStream={hasStream}
      ocrBusy={ocrBusy}
      lastLocation={lastLocation}
      shutterFlash={shutterFlash}
      pendingReplace={pipContainer ? pendingReplace : null}
      pendingAnnotate={pendingAnnotate}
      onSelectTarget={handleSelectTarget}
      onCaptureClick={() => captureFromStream(false)}
      onCaptureWithAnnotateClick={() => captureFromStream(true)}
      onBindStream={bindScreenStream}
      onPasteLinkClick={handlePasteLinkClick}
      onUploadFileClick={() => fileInputRef.current?.click()}
      onCancelReplace={() => setPendingReplace(null)}
      onConfirmReplace={confirmReplaceNow}
      onCancelAnnotate={() => setPendingAnnotate(null)}
      onConfirmAnnotate={handleConfirmAnnotate}
    />
  );

  const currentStep = !pipContainer ? 1 : !openedMaps ? 2 : !hasStream ? 3 : 4;
  const gridColsClass =
    settings.bingoSize === 2
      ? 'grid-cols-2'
      : settings.bingoSize === 4
        ? 'grid-cols-2 sm:grid-cols-4'
        : 'grid-cols-2 sm:grid-cols-3';

  return (
    <div className="app-bg px-4 py-5 sm:px-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {countdownNum !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md">
          <div className="text-center space-y-3">
            <div className="text-sm font-bold uppercase tracking-widest text-emerald-400">
              Охота начинается
            </div>
            <div
              className={`font-extrabold tracking-tight leading-none ${
                countdownNum === 'GO' ? 'text-6xl sm:text-7xl text-emerald-400' : 'text-8xl font-mono-num text-white'
              }`}
            >
              {countdownNum === 'GO' ? 'СТАРТ!' : countdownNum}
            </div>
          </div>
        </div>
      )}

      <div className="app-container mx-auto space-y-5">
        {/* Calm Top Status Header (with generous spacing & optically centered chip) */}
        <header className="glass-panel px-5 py-3.5 flex flex-wrap items-center justify-between gap-3.5">
          <div className="flex flex-wrap items-center gap-3.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                isDark ? 'bg-white/[0.07] text-slate-100 border border-white/[0.10]' : 'btn-primary'
              }`}
            >
              <Globe className="w-4 h-4" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-bold text-[15px] tracking-tight leading-none">GoGeoGuys</span>
                <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold leading-none bg-emerald-500/15 text-emerald-500 border border-emerald-500/25">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span className="translate-y-[0.5px]">ИГРА ИДЁТ</span>
                </span>
                {ruleBadges.length > 0 && (
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold leading-none ${
                      isDark ? 'bg-white/[0.07] text-slate-300' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {ruleBadges.join(' • ')}
                  </span>
                )}
              </div>
              <div className="text-[13px] text-[var(--text-muted)] leading-none">
                {isBingo
                  ? `Бинго ${settings.bingoSize}×${settings.bingoSize}${isLockout ? ' • Захват клеток' : ''} • #${room.code}`
                  : `Комната #${room.code}`}
              </div>
            </div>
          </div>

          <div
            className={`px-4 py-1.5 rounded-full font-mono-num text-base font-extrabold inline-flex items-center gap-2 ${
              remainingSec <= 60
                ? 'bg-rose-500/15 text-rose-400 border border-rose-400/35'
                : isDark
                  ? 'bg-[#12151E] text-slate-100 border border-white/[0.10]'
                  : 'bg-white text-slate-900 border border-slate-200'
            }`}
          >
            <Clock className="w-4 h-4 text-[var(--text-muted)]" />
            <span>{formatTimeSec(remainingSec)}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="btn-glass px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Как играть</span>
            </button>
            {isHost && (
              <button
                type="button"
                onClick={onHostForceEnd}
                className="btn-glass px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>К оценке сейчас</span>
              </button>
            )}
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </header>

        {(notice || statusMsg) && (
          <div
            className={`px-4 py-2.5 rounded-2xl text-xs font-medium ${
              isDark
                ? 'bg-white/[0.06] text-slate-100 border border-white/[0.12]'
                : 'bg-blue-50 text-blue-900 border border-blue-200'
            }`}
          >
            {statusMsg || notice}
          </div>
        )}

        {/* CALM, CRYSTAL-CLEAR 3-STEP LAUNCH HERO */}
        <section className="glass-panel p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-emerald-500 leading-none">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span>Таймер уже пошёл — подключитесь к Google Картам</span>
              </div>
              <h1 className="text-[19px] sm:text-[21px] font-extrabold tracking-tight leading-snug">
                {settings.geoScope === 'world'
                  ? 'Как начать поиск за 10 секунд'
                  : `Поиск в локации: ${geoLabel}`}
              </h1>
            </div>
            {currentStep === 4 && (
              <span className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/25">
                ✓ Всё подключено — можно снимать
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {/* Step 1 */}
            <div className="sub-panel p-4 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                      pipContainer
                        ? 'bg-emerald-500 text-white'
                        : currentStep === 1
                          ? isDark
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-blue-600 text-white'
                          : 'border border-[var(--border-strong)] text-[var(--text-muted)]'
                    }`}
                  >
                    {pipContainer ? <Check className="w-3.5 h-3.5 stroke-[2.8]" /> : '1'}
                  </span>
                  <span className="text-xs font-medium text-[var(--text-muted)]">Шаг 1</span>
                </div>
                <div className="text-[15px] font-bold leading-snug">Вынесите плавающий виджет</div>
                <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
                  Окошко повиснет поверх браузера и поедет с вами в Google Карты.
                </p>
              </div>
              <button
                type="button"
                onClick={openFloatingPiP}
                className={`${currentStep === 1 ? 'btn-primary' : 'btn-glass'} w-full py-2.5 px-4 text-[13px] inline-flex items-center justify-center gap-2`}
              >
                <PictureInPicture2 className="w-4 h-4" />
                <span>{pipContainer ? 'Виджет открыт' : 'Открыть виджет'}</span>
              </button>
            </div>

            {/* Step 2 */}
            <div className="sub-panel p-4 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                      openedMaps
                        ? 'bg-emerald-500 text-white'
                        : currentStep === 2
                          ? isDark
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-blue-600 text-white'
                          : 'border border-[var(--border-strong)] text-[var(--text-muted)]'
                    }`}
                  >
                    {openedMaps ? <Check className="w-3.5 h-3.5 stroke-[2.8]" /> : '2'}
                  </span>
                  <span className="text-xs font-medium text-[var(--text-muted)]">Шаг 2</span>
                </div>
                <div className="text-[15px] font-bold leading-snug">Откройте Google Maps и спустите человечка</div>
                <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
                  {settings.geoScope === 'world'
                    ? 'Схватите жёлтого человечка (справа снизу карты) и киньте на синюю дорогу — окажетесь на улице.'
                    : `Откроется зона «${geoLabel}». Киньте жёлтого человечка (справа снизу) на синюю дорогу и гуляйте!`}
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenMaps}
                className={`${currentStep === 2 ? 'btn-primary' : 'btn-glass'} w-full py-2.5 px-4 text-[13px] inline-flex items-center justify-center gap-2`}
              >
                <span>
                  {openedMaps
                    ? 'Открыть Maps ещё раз'
                    : settings.geoScope === 'world'
                      ? 'Открыть Google Maps'
                      : `Открыть Maps (${geoLabel})`}
                </span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Step 3 */}
            <div className="sub-panel p-4 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                      hasStream
                        ? 'bg-emerald-500 text-white'
                        : currentStep === 3
                          ? isDark
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-blue-600 text-white'
                          : 'border border-[var(--border-strong)] text-[var(--text-muted)]'
                    }`}
                  >
                    {hasStream ? <Check className="w-3.5 h-3.5 stroke-[2.8]" /> : '3'}
                  </span>
                  <span className="text-xs font-medium text-[var(--text-muted)]">Шаг 3</span>
                </div>
                <div className="text-[15px] font-bold leading-snug">Привяжите вкладку Maps</div>
                <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
                  Выберите вкладку Google Карт в списке браузера и снимайте находки кнопкой в виджете.
                </p>
              </div>
              <button
                type="button"
                onClick={bindScreenStream}
                className={`${currentStep === 3 ? 'btn-primary' : 'btn-glass'} w-full py-2.5 px-4 text-[13px] inline-flex items-center justify-center gap-2`}
              >
                <Camera className="w-4 h-4" />
                <span>{hasStream ? 'Сменить вкладку' : 'Привязать вкладку'}</span>
              </button>
            </div>
          </div>
        </section>

        {/* SECONDARY AREA: Calm Targets/Bingo Board + Widget Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-7 glass-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold">
                  {isBingo
                    ? `Поле Бинго ${settings.bingoSize}×${settings.bingoSize} (${doneCount}/${activeTargets.length})`
                    : `Прогресс целей (${doneCount} из ${activeTargets.length})`}
                </h2>
                {isBingo && myCompletedLines.length > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-500">
                    ✓ {myCompletedLines.length} {myCompletedLines.length === 1 ? 'линия' : 'линии'} (+
                    {myCompletedLines.length * 2})
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onFinishEarly}
                disabled={me?.finishedHunt}
                className={`px-4 py-1.5 text-xs rounded-full font-medium cursor-pointer transition ${
                  me?.finishedHunt ? 'btn-vote-up-active' : 'btn-glass'
                }`}
              >
                {me?.finishedHunt ? '✓ Вы закончили — ждём друзей' : 'Завершить поиск досрочно'}
              </button>
            </div>

            {isBingo ? (
              <div className={`grid ${gridColsClass} gap-2.5`}>
                {activeTargets.map((t, idx) => {
                  const sub = mySubMap.get(t.id);
                  const lockSub = isLockout ? lockoutOwnerByTarget.get(t.id) : undefined;
                  const isOtherLocked = Boolean(lockSub && lockSub.playerId !== playerId);
                  const otherOwner = isOtherLocked ? room.players.find((p) => p.id === lockSub?.playerId) : null;
                  const isSelected = selectedTargetId === t.id && !isOtherLocked;
                  const inLine = lineCellSet.has(idx);

                  return (
                    <div
                      key={t.id}
                      onClick={() => handleSelectTarget(t.id)}
                      className={`rounded-2xl p-3.5 border flex flex-col justify-between gap-2 min-h-[92px] transition ${
                        isOtherLocked
                          ? isDark
                            ? 'bg-white/[0.025] border-white/[0.06] opacity-65 cursor-not-allowed'
                            : 'bg-slate-100/80 border-slate-200 opacity-70 cursor-not-allowed'
                          : sub
                            ? isDark
                              ? 'bg-emerald-500/[0.11] border-emerald-500/30 cursor-pointer'
                              : 'bg-emerald-50/90 border-emerald-300 cursor-pointer'
                            : 'sub-panel cursor-pointer hover:border-[var(--border-strong)]'
                      } ${
                        isSelected
                          ? isDark
                            ? 'ring-1 ring-amber-400/80 border-amber-400/60'
                            : 'ring-1 ring-blue-600 border-blue-600'
                          : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono-num font-bold text-[var(--text-muted)]">
                          {sub ? (
                            <span className="text-emerald-500 inline-flex items-center gap-1">
                              <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                              {inLine ? 'Линия' : 'Снято'}
                            </span>
                          ) : isOtherLocked ? (
                            <span className="inline-flex items-center gap-1.5">
                              {otherOwner && <Avatar name={otherOwner.name} color={otherOwner.avatarColor} size="xs" />}
                              <span className="truncate max-w-[80px]">{otherOwner?.name}</span>
                            </span>
                          ) : (
                            `#${idx + 1}`
                          )}
                        </span>
                        {isOtherLocked && <Lock className="w-3 h-3 text-[var(--text-muted)] shrink-0" />}
                        {sub && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectTarget(t.id);
                              if (hasStream) captureFromStream();
                              else fileInputRef.current?.click();
                            }}
                            className="p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                            title="Переснять кадр"
                          >
                            <RefreshCw className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      <div className="text-xs font-semibold leading-snug line-clamp-2" title={t.text}>
                        {t.text}
                      </div>

                      {sub?.location.city && (
                        <div className="text-[11px] text-[var(--text-muted)] truncate inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span className="truncate">{sub.location.city}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2">
                {activeTargets.map((t) => {
                  const sub = mySubMap.get(t.id);
                  const isSelected = selectedTargetId === t.id;

                  return (
                    <div
                      key={t.id}
                      onClick={() => handleSelectTarget(t.id)}
                      className={`sub-panel px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition ${
                        isSelected
                          ? isDark
                            ? 'ring-1 ring-amber-400/60'
                            : 'ring-1 ring-blue-500/60'
                          : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                            sub
                              ? 'bg-emerald-500 text-white'
                              : isSelected
                                ? isDark
                                  ? 'bg-amber-400/20 text-amber-400'
                                  : 'bg-blue-50 text-blue-600'
                                : 'border border-[var(--border-strong)] text-[var(--text-muted)]'
                          }`}
                        >
                          {sub ? <Check className="w-3.5 h-3.5 stroke-[2.8]" /> : <MapPin className="w-3 h-3" />}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{t.text}</div>
                          {sub && (
                            <div className="text-[11px] text-[var(--text-muted)] truncate">
                              {sub.location.city ? `Найдено: ${sub.location.city}` : 'Кадр снят'}
                            </div>
                          )}
                        </div>
                      </div>

                      {sub && (
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="w-14 h-9 rounded-lg overflow-hidden border border-[var(--border)] bg-black/20">
                            <img src={sub.imageDataUrl} alt={t.text} className="w-full h-full object-cover" />
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectTarget(t.id);
                              if (hasStream) captureFromStream();
                              else fileInputRef.current?.click();
                            }}
                            className="btn-glass p-1.5"
                            title="Переснять этот кадр"
                          >
                            <RefreshCw className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Collapsible Manual Fallback */}
            <div className="pt-2 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={() => setShowManualTools((v) => !v)}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showManualTools ? 'rotate-180' : ''}`} />
                <span>Запасной режим (загрузить скрин вручную или вставить ссылку Google Maps)</span>
              </button>

              {showManualTools && (
                <div className="mt-3 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="btn-glass px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Загрузить скрин файлом</span>
                    </button>
                    <span className="text-xs text-[var(--text-muted)]">
                      или нажмите <b className="font-mono-num">Ctrl + V</b> после Win+Shift+S
                    </span>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!linkInput.trim()) return;
                      applyMapsUrlToCurrent(linkInput.trim());
                      setLinkInput('');
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={linkInput}
                      onChange={(e) => setLinkInput(e.target.value)}
                      placeholder="Вставьте ссылку Google Maps для точной точки..."
                      className="app-input flex-1 px-4 py-2 rounded-full text-xs"
                    />
                    <button
                      type="submit"
                      disabled={!linkInput.trim()}
                      className="btn-glass px-4 py-2 text-xs inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Привязать точку</span>
                    </button>
                  </form>
                </div>
              )}
            </div>
          </section>

          {/* Right: Players & Embedded Widget */}
          <aside className="lg:col-span-5 space-y-4">
            <div className="glass-panel p-4 space-y-2.5">
              <div className="text-xs font-semibold text-[var(--text-muted)]">
                Игроки в матче ({room.players.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {room.players.map((p) => {
                  const count = room.submissions.filter(
                    (s) => s.playerId === p.id && activeTargets.some((t) => t.id === s.targetId)
                  ).length;
                  return (
                    <div key={p.id} className="sub-panel px-3 py-1.5 rounded-full flex items-center gap-2 text-xs">
                      <Avatar name={p.name} color={p.avatarColor} size="xs" />
                      <span className="font-semibold">{p.name}</span>
                      <span className="font-mono-num text-[var(--text-muted)]">
                        {count}/{activeTargets.length}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {pipContainer ? (
              <div className="glass-panel p-5 text-center space-y-2.5">
                <PictureInPicture2 className="w-7 h-7 mx-auto text-[var(--accent)]" />
                <div className="text-sm font-bold">Виджет парит поверх Google Карт</div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Можете спокойно гулять по улицам — когда поиск завершится, игра сама вернёт вас сюда.
                </p>
                <button
                  type="button"
                  onClick={() => getPipWindow().win?.close()}
                  className="btn-glass px-3.5 py-1.5 text-xs"
                >
                  Вернуть виджет на страницу
                </button>
              </div>
            ) : (
              widgetElement
            )}
          </aside>
        </div>
      </div>

      {pipContainer && createPortal(widgetElement, pipContainer)}

      {!pipContainer && (
        <ConfirmReplaceModal
          open={Boolean(pendingReplace)}
          targetText={pendingReplace?.targetText || ''}
          oldImage={pendingReplace?.oldImage || ''}
          newImage={pendingReplace?.newImage || ''}
          theme={theme}
          onCancel={() => setPendingReplace(null)}
          onConfirm={confirmReplaceNow}
        />
      )}

      <HowToPlayModal open={showGuide} theme={theme} onClose={() => setShowGuide(false)} />
    </div>
  );
}
