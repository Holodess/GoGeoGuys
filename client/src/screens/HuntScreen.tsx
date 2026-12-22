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
  Link2,
  MapPin,
  PictureInPicture2,
  RefreshCw,
  Upload
} from 'lucide-react';
import { LocationInfo, RoomState, ThemeMode } from '../types';
import {
  compressToWebP,
  detectLocationFromCanvas,
  detectLocationFromDataUrl,
  emptyLocation,
  formatTimeSec,
  parseMapsUrl,
  reverseGeocode
} from '../lib/location';
import { getPipWindow, openGoogleMapsTab, playCountdownBeep, setPipWindow } from '../lib/windowBridge';
import { Avatar } from '../components/Avatar';
import { ThemeToggle } from '../components/ThemeToggle';
import { FloatingWidgetContent, PendingReplaceData } from '../components/FloatingWidgetContent';
import { ConfirmReplaceModal } from '../components/ConfirmReplaceModal';

interface HuntScreenProps {
  room: RoomState;
  playerId: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSetActiveTarget: (targetId: string) => void;
  onSubmitPhoto: (payload: { targetId: string; imageDataUrl: string; location: LocationInfo }) => void;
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

  const activeTargets = useMemo(() => {
    if (room.settings.mode === 'rounds') {
      const t = room.targets[room.currentRoundIndex];
      return t ? [t] : [];
    }
    return room.targets;
  }, [room.settings.mode, room.targets, room.currentRoundIndex]);

  const mySubmissions = useMemo(
    () => room.submissions.filter((s) => s.playerId === playerId),
    [room.submissions, playerId]
  );

  const mySubMap = useMemo(() => new Map(mySubmissions.map((s) => [s.targetId, s])), [mySubmissions]);

  const [selectedTargetId, setSelectedTargetId] = useState<string>(
    () => me?.activeTargetId || activeTargets[0]?.id || ''
  );
  const [remainingSec, setRemainingSec] = useState<number>(room.settings.timerMinutes * 60);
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

  // 3-2-1-СТАРТ launch overlay when the hunt freshly begins
  const [countdownNum, setCountdownNum] = useState<number | 'GO' | null>(() => {
    if (room.huntStartedAt && Date.now() - room.huntStartedAt < 4500) {
      return 3;
    }
    return null;
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Trigger 3-2-1-GO countdown with pleasant beeps on fresh hunt start
  useEffect(() => {
    if (!room.huntStartedAt || Date.now() - room.huntStartedAt > 4500) return;
    setCountdownNum(3);
    playCountdownBeep(false);
    const t1 = window.setTimeout(() => {
      setCountdownNum(2);
      playCountdownBeep(false);
    }, 650);
    const t2 = window.setTimeout(() => {
      setCountdownNum(1);
      playCountdownBeep(false);
    }, 1300);
    const t3 = window.setTimeout(() => {
      setCountdownNum('GO');
      playCountdownBeep(true);
    }, 1950);
    const t4 = window.setTimeout(() => {
      setCountdownNum(null);
    }, 2650);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [room.huntStartedAt]);

  // Sync selectedTargetId when round changes
  useEffect(() => {
    if (!activeTargets.some((t) => t.id === selectedTargetId)) {
      const firstId = activeTargets[0]?.id || '';
      setSelectedTargetId(firstId);
      if (firstId) onSetActiveTarget(firstId);
    }
  }, [activeTargets, selectedTargetId, onSetActiveTarget]);

  // Live countdown timer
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
      setSelectedTargetId(targetId);
      onSetActiveTarget(targetId);
    },
    [onSetActiveTarget]
  );

  // Submit photo AND automatically advance to next uncaptured target!
  const finalizeSubmit = useCallback(
    (targetId: string, imageDataUrl: string, location: LocationInfo) => {
      onSubmitPhoto({ targetId, imageDataUrl, location });
      setLastLocation(location);
      showTempStatus(location.city ? `Кадр сохранён (${location.city})` : 'Кадр сохранён!');

      const nextUncaptured = activeTargets.find((t) => t.id !== targetId && !mySubMap.has(t.id));
      if (nextUncaptured) {
        setSelectedTargetId(nextUncaptured.id);
        onSetActiveTarget(nextUncaptured.id);
      }
    },
    [onSubmitPhoto, showTempStatus, activeTargets, mySubMap, onSetActiveTarget]
  );

  const processCapturedFrame = useCallback(
    async (
      finalImageDataUrl: string,
      rawCanvasForOcr: HTMLCanvasElement | null,
      targetIdOverride?: string
    ) => {
      const targetId = targetIdOverride || selectedTargetId || activeTargets[0]?.id;
      if (!targetId) return;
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
    [selectedTargetId, activeTargets, mySubMap, finalizeSubmit]
  );

  const handleOpenMaps = useCallback(() => {
    openGoogleMapsTab();
    setOpenedMaps(true);
  }, []);

  const bindScreenStream = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: 'browser'
        } as MediaTrackConstraints,
        audio: false
      });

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

  const captureFromStream = useCallback(async () => {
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

    // Full clean frame (no awkward partial cropping!)
    const webp = await compressToWebP(rawCanvas, 1280, { cropGoogleMapsChrome: false });
    await processCapturedFrame(webp, rawCanvas);
  }, [bindScreenStream, processCapturedFrame]);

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

  // Global Ctrl+V inside main window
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

  // Step 1: Open Floating Document Picture-in-Picture Widget FIRST (so it stays with you when you open Maps!)
  const openFloatingPiP = useCallback(async () => {
    if (!window.documentPictureInPicture) {
      showTempStatus('Плавающий виджет поддерживается в Chrome и Edge. Используйте виджет справа.');
      return;
    }

    try {
      const w = 356;
      const h = 400;
      const pipWin = await window.documentPictureInPicture.requestWindow({ width: w, height: h });

      try {
        const left = Math.max(0, Math.round((window.screen.availWidth - w) / 2));
        const top = Math.max(0, window.screen.availHeight - h - 24);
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
  }, [isDark, theme, showTempStatus]);

  useEffect(() => {
    const { win } = getPipWindow();
    if (win && !win.closed) {
      win.document.documentElement.setAttribute('data-theme', theme);
      win.document.body.style.background = isDark ? '#0f1117' : '#f4f7fb';
    }
  }, [theme, isDark]);

  const otherPlayers = room.players.filter((p) => p.id !== playerId && p.connected);
  const doneCount = activeTargets.filter((t) => mySubMap.has(t.id)).length;

  const confirmReplaceNow = useCallback(() => {
    if (pendingReplace) {
      finalizeSubmit(pendingReplace.targetId, pendingReplace.newImage, pendingReplace.location);
      setPendingReplace(null);
    }
  }, [pendingReplace, finalizeSubmit]);

  const widgetElement = (
    <FloatingWidgetContent
      theme={theme}
      remainingSec={remainingSec}
      activeTargets={activeTargets}
      selectedTargetId={selectedTargetId}
      mySubmissions={mySubmissions}
      otherPlayers={otherPlayers}
      allSubmissions={room.submissions}
      allTargets={room.targets}
      hasStream={hasStream}
      ocrBusy={ocrBusy}
      lastLocation={lastLocation}
      shutterFlash={shutterFlash}
      pendingReplace={pipContainer ? pendingReplace : null}
      onSelectTarget={handleSelectTarget}
      onCaptureClick={captureFromStream}
      onBindStream={bindScreenStream}
      onPasteLinkClick={handlePasteLinkClick}
      onUploadFileClick={() => fileInputRef.current?.click()}
      onCancelReplace={() => setPendingReplace(null)}
      onConfirmReplace={confirmReplaceNow}
    />
  );

  // Logical zero-bouncing flow: 1. Open Floating Widget -> 2. Open Google Maps -> 3. Click "Привязать вкладку" inside widget!
  const currentStep = !pipContainer ? 1 : !openedMaps ? 2 : !hasStream ? 3 : 4;

  return (
    <div className="app-bg px-4 py-5 sm:px-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* 3 - 2 - 1 - СТАРТ Launch Countdown Overlay */}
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
        {/* Top Live Status Header */}
        <header className="glass-panel px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center ${
                isDark ? 'bg-amber-400/15 text-amber-400 border border-amber-400/30' : 'btn-primary'
              }`}
            >
              <Globe className="w-4 h-4" />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm tracking-tight">GoGeoGuys</span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  ИГРА ИДЁТ
                </span>
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                {room.settings.mode === 'rounds'
                  ? `Раунд ${room.currentRoundIndex + 1} из ${room.targets.length}`
                  : `Комната #${room.code}`}
              </div>
            </div>
          </div>

          <div
            className={`px-4 py-1.5 rounded-full font-mono-num text-base font-extrabold inline-flex items-center gap-2 ${
              remainingSec <= 60
                ? 'bg-rose-500/20 text-rose-400 border border-rose-400/40'
                : isDark
                  ? 'bg-[#12151E] text-amber-300 border border-amber-400/30'
                  : 'bg-blue-50 text-blue-700 border border-blue-200'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>{formatTimeSec(remainingSec)}</span>
          </div>

          <div className="flex items-center gap-2">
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
                ? 'bg-amber-400/15 text-amber-200 border border-amber-400/30'
                : 'bg-blue-50 text-blue-800 border border-blue-200'
            }`}
          >
            {statusMsg || notice}
          </div>
        )}

        {/* HERO FOCUS: Primary Highlighted 3-Step Launch Card (Unmistakably the #1 thing on screen!) */}
        <section
          className={`glass-panel p-6 sm:p-7 space-y-5 ${
            currentStep < 4
              ? isDark
                ? 'ring-2 ring-amber-400/45 bg-gradient-to-br from-amber-400/[0.06] via-[#171B24] to-[#171B24]'
                : 'ring-2 ring-blue-500/35 bg-gradient-to-br from-blue-50/90 via-white to-white'
              : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-500">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Таймер уже пошёл — подключайтесь к картам</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                Как начать поиск за 10 секунд
              </h1>
            </div>
            {currentStep === 4 && (
              <span className="px-4 py-1.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                ✓ Всё подключено — можно снимать!
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {/* STEP 1: Open Floating Widget FIRST */}
            <div
              className={`sub-panel p-4 flex flex-col justify-between gap-4 transition ${
                currentStep === 1 ? 'ring-2 ring-[var(--accent)]' : ''
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                      pipContainer
                        ? 'bg-emerald-500 text-white'
                        : isDark
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-blue-600 text-white'
                    }`}
                  >
                    {pipContainer ? <Check className="w-4 h-4 stroke-[2.8]" /> : '1'}
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--text-muted)]">Шаг 1</span>
                </div>
                <div className="text-sm font-bold leading-snug">Вынесите плавающий виджет</div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Окошко GoGeoGuys повиснет поверх браузера и поедет с вами в Google Карты.
                </p>
              </div>
              <button
                type="button"
                onClick={openFloatingPiP}
                className={`${currentStep === 1 ? 'btn-primary' : 'btn-glass'} w-full py-2.5 px-4 text-xs inline-flex items-center justify-center gap-2`}
              >
                <PictureInPicture2 className="w-4 h-4" />
                <span>{pipContainer ? 'Виджет открыт' : 'Открыть виджет'}</span>
              </button>
            </div>

            {/* STEP 2: Open Google Maps (widget stays on top!) */}
            <div
              className={`sub-panel p-4 flex flex-col justify-between gap-4 transition ${
                currentStep === 2 ? 'ring-2 ring-[var(--accent)]' : ''
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                      openedMaps
                        ? 'bg-emerald-500 text-white'
                        : currentStep === 2
                          ? isDark
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-blue-600 text-white'
                          : 'border border-[var(--border-strong)] text-[var(--text-muted)]'
                    }`}
                  >
                    {openedMaps ? <Check className="w-4 h-4 stroke-[2.8]" /> : '2'}
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--text-muted)]">Шаг 2</span>
                </div>
                <div className="text-sm font-bold leading-snug">Откройте Google Maps</div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Откроется карта мира, а виджет уже будет висеть прямо поверх неё — возвращаться сюда не надо.
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenMaps}
                className={`${currentStep === 2 ? 'btn-primary' : 'btn-glass'} w-full py-2.5 px-4 text-xs inline-flex items-center justify-center gap-2`}
              >
                <span>{openedMaps ? 'Открыть Maps ещё раз' : 'Открыть Google Maps'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* STEP 3: Bind tab right inside the widget */}
            <div
              className={`sub-panel p-4 flex flex-col justify-between gap-4 transition ${
                currentStep === 3 ? 'ring-2 ring-[var(--accent)]' : ''
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                      hasStream
                        ? 'bg-emerald-500 text-white'
                        : currentStep === 3
                          ? isDark
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-blue-600 text-white'
                          : 'border border-[var(--border-strong)] text-[var(--text-muted)]'
                    }`}
                  >
                    {hasStream ? <Check className="w-4 h-4 stroke-[2.8]" /> : '3'}
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--text-muted)]">Шаг 3</span>
                </div>
                <div className="text-sm font-bold leading-snug">Нажмите «Привязать» в виджете</div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Выберите вкладку Google Карт в списке → спускайте человечка и щёлкайте цели кнопкой «Снять кадр».
                </p>
              </div>
              <button
                type="button"
                onClick={bindScreenStream}
                className={`${currentStep === 3 ? 'btn-primary' : 'btn-glass'} w-full py-2.5 px-4 text-xs inline-flex items-center justify-center gap-2`}
              >
                <Camera className="w-4 h-4" />
                <span>{hasStream ? 'Сменить вкладку' : 'Привязать вкладку'}</span>
              </button>
            </div>
          </div>
        </section>

        {/* SECONDARY AREA: Compact Targets Overview + Embedded Widget Preview / Players */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Compact Secondary Target Progress Card */}
          <section className="lg:col-span-7 glass-panel p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <h2 className="text-sm font-bold">Прогресс целей ({doneCount} из {activeTargets.length})</h2>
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

            {/* Quiet Collapsible Fallback for Manual Upload / Maps Link (doesn't distract new players!) */}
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

          {/* Right: Live Players & Embedded Widget Preview */}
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
    </div>
  );
}
