import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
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
  detectLocationFromScreenshot,
  emptyLocation,
  formatTimeSec,
  parseMapsUrl,
  reverseGeocode
} from '../lib/location';
import { Avatar } from '../components/Avatar';
import { ThemeToggle } from '../components/ThemeToggle';
import { FloatingWidgetContent } from '../components/FloatingWidgetContent';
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
  const [hasStream, setHasStream] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [lastLocation, setLastLocation] = useState<LocationInfo | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [linkInput, setLinkInput] = useState('');
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);
  const [pendingReplace, setPendingReplace] = useState<{
    targetId: string;
    targetText: string;
    oldImage: string;
    newImage: string;
    location: LocationInfo;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pipWindowRef = useRef<Window | null>(null);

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

  // Cleanup capture stream & PiP on unmount (when hunt ends)
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      if (pipWindowRef.current && !pipWindowRef.current.closed) {
        pipWindowRef.current.close();
      }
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

  const finalizeSubmit = useCallback(
    (targetId: string, imageDataUrl: string, location: LocationInfo) => {
      onSubmitPhoto({ targetId, imageDataUrl, location });
      setLastLocation(location);
      showTempStatus(location.city ? `Кадр сохранён (${location.city})` : 'Кадр сохранён!');
    },
    [onSubmitPhoto, showTempStatus]
  );

  const processCapturedImage = useCallback(
    async (imageDataUrl: string, targetIdOverride?: string) => {
      const targetId = targetIdOverride || selectedTargetId || activeTargets[0]?.id;
      if (!targetId) return;
      const target = activeTargets.find((t) => t.id === targetId);
      const existing = mySubMap.get(targetId);

      setShutterFlash(true);
      setTimeout(() => setShutterFlash(false), 450);

      // Run OCR in browser to auto-detect Street View address badge
      setOcrBusy(true);
      let detectedLoc: LocationInfo = existing?.location?.city ? { ...existing.location } : emptyLocation();
      try {
        const ocrRes = await detectLocationFromScreenshot(imageDataUrl);
        if (ocrRes) {
          detectedLoc = ocrRes;
          setLastLocation(ocrRes);
        }
      } finally {
        setOcrBusy(false);
      }

      // If target ALREADY has a screenshot -> open confirmation modal before replacing!
      if (existing) {
        setPendingReplace({
          targetId,
          targetText: target?.text || 'Цель',
          oldImage: existing.imageDataUrl,
          newImage: imageDataUrl,
          location: detectedLoc
        });
        return;
      }

      finalizeSubmit(targetId, imageDataUrl, detectedLoc);
    },
    [selectedTargetId, activeTargets, mySubMap, finalizeSubmit]
  );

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
      showTempStatus('Вкладка привязана! Нажимайте «Снять кадр» или Alt + S');

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        setHasStream(false);
        streamRef.current = null;
        videoRef.current = null;
      });
    } catch {
      showTempStatus('Привязка отменена — всегда можно вставить скрин через Ctrl + V');
    }
  }, [showTempStatus]);

  const captureFromStream = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !streamRef.current || video.videoWidth === 0) {
      await bindScreenStream();
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const webp = await compressToWebP(canvas, 1280);
    await processCapturedImage(webp);
  }, [bindScreenStream, processCapturedImage]);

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
      // Clipboard permission denied or unavailable; fall through to prompt
    }
    const entered = window.prompt('Вставьте ссылку из адресной строки Google Maps:');
    if (entered) {
      await applyMapsUrlToCurrent(entered);
    }
  }, [applyMapsUrlToCurrent]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const webp = await compressToWebP(file, 1280);
    await processCapturedImage(webp);
  };

  // Global Ctrl+V (paste screenshot OR Google Maps URL) & Alt+S hotkey
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          e.preventDefault();
          const blob = item.getAsFile();
          if (blob) {
            const webp = await compressToWebP(blob, 1280);
            await processCapturedImage(webp);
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

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.code === 'KeyS' || e.key.toLowerCase() === 's' || e.key.toLowerCase() === 'ы')) {
        e.preventDefault();
        captureFromStream();
      }
    };

    window.addEventListener('paste', onPaste);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [processCapturedImage, applyMapsUrlToCurrent, captureFromStream]);

  // Open real Document Picture-in-Picture Floating Window over Google Maps!
  const openFloatingPiP = useCallback(async () => {
    if (!window.documentPictureInPicture) {
      showTempStatus('Плавающее окно поверх вкладок поддерживается в Chrome и Edge. Используйте виджет справа.');
      return;
    }

    try {
      const pipWin = await window.documentPictureInPicture.requestWindow({
        width: 344,
        height: 490
      });

      // Clone styles into PiP window so our theme & Tailwind render cleanly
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
      pipWin.document.body.style.padding = '10px';
      pipWin.document.body.style.background = isDark ? '#0f1117' : '#f4f7fb';
      pipWin.document.documentElement.setAttribute('data-theme', theme);

      const mount = pipWin.document.createElement('div');
      pipWin.document.body.appendChild(mount);

      // Listen for Alt+S inside PiP window too!
      pipWin.addEventListener('keydown', (ev: KeyboardEvent) => {
        if (ev.altKey && (ev.code === 'KeyS' || ev.key.toLowerCase() === 's' || ev.key.toLowerCase() === 'ы')) {
          ev.preventDefault();
          captureFromStream();
        }
      });

      pipWin.addEventListener('pagehide', () => {
        setPipContainer(null);
        pipWindowRef.current = null;
      });

      pipWindowRef.current = pipWin;
      setPipContainer(mount);
    } catch {
      showTempStatus('Не удалось открыть плавающее окно — используйте виджет на этой странице');
    }
  }, [isDark, theme, captureFromStream, showTempStatus]);

  // Keep PiP window theme synced if toggled
  useEffect(() => {
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.document.documentElement.setAttribute('data-theme', theme);
      pipWindowRef.current.document.body.style.background = isDark ? '#0f1117' : '#f4f7fb';
    }
  }, [theme, isDark]);

  const otherPlayers = room.players.filter((p) => p.id !== playerId && p.connected);
  const doneCount = activeTargets.filter((t) => mySubMap.has(t.id)).length;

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
      onSelectTarget={handleSelectTarget}
      onCaptureClick={captureFromStream}
      onBindStream={bindScreenStream}
      onPasteLinkClick={handlePasteLinkClick}
      onUploadFileClick={() => fileInputRef.current?.click()}
    />
  );

  return (
    <div className="app-bg px-4 py-5 sm:px-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="max-w-6xl mx-auto space-y-4">
        {/* Top Navigation Bar */}
        <header className="glass-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center ${
                isDark ? 'bg-amber-400/15 text-amber-400 border border-amber-400/30' : 'btn-primary'
              }`}
            >
              <Globe className="w-4 h-4" />
            </div>
            <div className="leading-tight">
              <div className="font-bold text-sm tracking-tight">GoGeoGuys</div>
              <div className="text-xs text-[var(--text-muted)]">
                {room.settings.mode === 'rounds'
                  ? `Раунд ${room.currentRoundIndex + 1} из ${room.targets.length}`
                  : `Комната #${room.code}`}
              </div>
            </div>
          </div>

          {/* Center Countdown */}
          <div
            className={`px-4 py-1.5 rounded-full font-mono-num text-sm font-bold inline-flex items-center gap-2 ${
              remainingSec <= 60
                ? 'bg-rose-500/20 text-rose-400 border border-rose-400/40'
                : isDark
                  ? 'bg-[#12151E] text-amber-300 border border-white/[0.08]'
                  : 'bg-white/90 text-slate-900 border border-slate-200/80'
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

        {/* Live Notice Banner (Fast Finish / Status) */}
        {(notice || statusMsg) && (
          <div
            className={`px-4 py-2.5 rounded-2xl text-xs font-medium flex items-center justify-between gap-3 ${
              isDark
                ? 'bg-amber-400/15 text-amber-200 border border-amber-400/30'
                : 'bg-blue-50 text-blue-800 border border-blue-200'
            }`}
          >
            <span>{statusMsg || notice}</span>
          </div>
        )}

        {/* Main 2-Column Hunt Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT (7 cols): Quick Launch Actions + Target Checklist */}
          <div className="lg:col-span-7 space-y-4">
            {/* Step-by-step Action Bar */}
            <div className="glass-panel p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">Поиск на улицах планеты</h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    1) Откройте Google Maps • 2) Привяжите вкладку и вынесите виджет • 3) Спускайте человечка и
                    снимайте цели
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="https://www.google.com/maps/@25.0,15.0,3z"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary px-4 py-2.5 text-[12.5px] inline-flex items-center gap-2 no-underline"
                >
                  <span>Открыть Google Maps</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                <button
                  type="button"
                  onClick={bindScreenStream}
                  className="btn-glass px-4 py-2.5 text-[12.5px] inline-flex items-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{hasStream ? 'Сменить вкладку захвата' : 'Привязать вкладку Maps'}</span>
                </button>

                <button
                  type="button"
                  onClick={openFloatingPiP}
                  className="btn-glass px-4 py-2.5 text-[12.5px] inline-flex items-center gap-1.5"
                >
                  <PictureInPicture2 className="w-3.5 h-3.5" />
                  <span>{pipContainer ? 'Виджет открыт поверх окон' : 'Вынести виджет поверх окон'}</span>
                </button>
              </div>
            </div>

            {/* Targets Checklist */}
            <div className="glass-panel p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">
                  Ваши цели ({doneCount} из {activeTargets.length})
                </h3>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-glass px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Загрузить скрин</span>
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
                      className={`sub-panel p-3 flex items-center justify-between gap-3 cursor-pointer transition ${
                        isSelected
                          ? isDark
                            ? 'ring-2 ring-amber-400/70'
                            : 'ring-2 ring-blue-500/70'
                          : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                            sub
                              ? 'bg-emerald-500 text-white'
                              : isSelected
                                ? isDark
                                  ? 'bg-amber-400/20 text-amber-400 border border-amber-400/50'
                                  : 'bg-blue-50 text-blue-600 border border-blue-300'
                                : 'border border-[var(--border-strong)] text-[var(--text-muted)]'
                          }`}
                        >
                          {sub ? <Check className="w-4 h-4 stroke-[2.6]" /> : <MapPin className="w-3.5 h-3.5" />}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">{t.text}</div>
                          <div className="text-xs text-[var(--text-muted)] truncate">
                            {sub
                              ? sub.location.city
                                ? `Найдено: ${sub.location.city}`
                                : 'Снимок загружен (можно добавить ссылку для точки на карте)'
                              : isSelected
                                ? 'Активна — следующий кадр или Ctrl+V запишется сюда'
                                : 'Нажмите, чтобы выбрать целью'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {sub && (
                          <>
                            <div className="w-16 h-10 rounded-xl overflow-hidden border border-[var(--border)] bg-black/20">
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
                              className="btn-glass p-2"
                              title="Переснять этот кадр"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Manual Maps Link Attach for Selected Target */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!linkInput.trim()) return;
                  applyMapsUrlToCurrent(linkInput.trim());
                  setLinkInput('');
                }}
                className="flex items-center gap-2 pt-1"
              >
                <input
                  type="text"
                  value={linkInput}
                  onChange={(e) => setLinkInput(e.target.value)}
                  placeholder="Вставьте ссылку Google Maps для точного пина на карте..."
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

              {/* Ready / Finish Early */}
              <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                  <span>Подсказка: просто нажмите</span>
                  <span className="font-mono-num font-semibold px-1.5 py-0.5 rounded-md sub-panel">Ctrl + V</span>
                  <span>после Win+Shift+S</span>
                </div>
                <button
                  type="button"
                  onClick={onFinishEarly}
                  disabled={me?.finishedHunt}
                  className={`px-5 py-2 text-[12.5px] rounded-full font-medium cursor-pointer transition ${
                    me?.finishedHunt ? 'btn-vote-up-active' : 'btn-primary'
                  }`}
                >
                  {me?.finishedHunt ? 'Вы закончили — ждём друзей' : 'Завершить поиск досрочно'}
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT (5 cols): Live Floating Widget Preview / Control Dock */}
          <div className="lg:col-span-5 space-y-3">
            <div className="text-xs font-medium text-[var(--text-muted)] px-1 flex items-center justify-between">
              <span>{pipContainer ? 'Виджет вынесен в отдельное плавающее окно' : 'Плавающий виджет захвата'}</span>
              {pipContainer && (
                <button
                  type="button"
                  onClick={() => pipWindowRef.current?.close()}
                  className="underline cursor-pointer"
                >
                  Вернуть сюда
                </button>
              )}
            </div>

            {pipContainer ? (
              <div className="glass-panel p-6 text-center space-y-3">
                <PictureInPicture2 className="w-8 h-8 mx-auto text-[var(--accent)]" />
                <div className="text-sm font-bold">Виджет сейчас парит поверх окон</div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Переключитесь на вкладку Google Maps, спустите человечка на улицу и нажимайте «Снять кадр» прямо в
                  плавающем окне.
                </p>
              </div>
            ) : (
              widgetElement
            )}

            {/* Quick Friend Roster Card below if needed */}
            <div className="glass-panel p-4 space-y-2.5">
              <div className="text-xs font-semibold text-[var(--text-muted)]">Все игроки ({room.players.length})</div>
              <div className="flex flex-wrap gap-2">
                {room.players.map((p) => {
                  const count = room.submissions.filter(
                    (s) => s.playerId === p.id && activeTargets.some((t) => t.id === s.targetId)
                  ).length;
                  return (
                    <div key={p.id} className="sub-panel px-2.5 py-1.5 rounded-full flex items-center gap-2 text-xs">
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
          </div>
        </div>
      </div>

      {/* Render Widget inside PiP Portal if open */}
      {pipContainer && createPortal(widgetElement, pipContainer)}

      {/* Confirmation Modal when replacing an already captured target photo */}
      <ConfirmReplaceModal
        open={Boolean(pendingReplace)}
        targetText={pendingReplace?.targetText || ''}
        oldImage={pendingReplace?.oldImage || ''}
        newImage={pendingReplace?.newImage || ''}
        theme={theme}
        onCancel={() => setPendingReplace(null)}
        onConfirm={() => {
          if (pendingReplace) {
            finalizeSubmit(pendingReplace.targetId, pendingReplace.newImage, pendingReplace.location);
            setPendingReplace(null);
          }
        }}
      />
    </div>
  );
}
