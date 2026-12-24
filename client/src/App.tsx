import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, BellRing } from 'lucide-react';
import { socket } from './lib/socket';
import {
  AVATAR_GRADIENTS,
  LocationInfo,
  PackId,
  RoomPhase,
  RoomSettings,
  RoomState,
  SubmissionAnnotationDraft,
  ThemeMode
} from './types';
import { closeOpenedMapsTab, closePipWindow, getPipWindow, playChime } from './lib/windowBridge';
import { HomeScreen } from './screens/HomeScreen';
import { LobbyScreen } from './screens/LobbyScreen';
import { HuntScreen } from './screens/HuntScreen';
import { VotingScreen } from './screens/VotingScreen';
import { ResultsScreen } from './screens/ResultsScreen';

const STORAGE_NAME = 'gogeoguys_name';
const STORAGE_COLOR = 'gogeoguys_color';
const STORAGE_THEME = 'gogeoguys_theme';
const STORAGE_SESSION = 'gogeoguys_session';

function readInviteCodeFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  return (params.get('room') || '').trim().toUpperCase();
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(STORAGE_THEME);
    return saved === 'light' ? 'light' : 'dark';
  });

  const [savedName, setSavedName] = useState(() => localStorage.getItem(STORAGE_NAME) || '');
  const [savedColor, setSavedColor] = useState(
    () => localStorage.getItem(STORAGE_COLOR) || AVATAR_GRADIENTS[0]
  );
  const [inviteCode] = useState(() => readInviteCodeFromUrl());

  const [room, setRoom] = useState<RoomState | null>(null);
  const [playerId, setPlayerId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pipReturnMount, setPipReturnMount] = useState<HTMLElement | null>(null);

  const prevPhaseRef = useRef<RoomPhase | null>(null);
  const playerIdRef = useRef<string>('');
  const rejoinInFlightRef = useRef(false);

  useEffect(() => {
    playerIdRef.current = playerId;
  }, [playerId]);

  useEffect(() => {
    document.documentElement.classList.add('theme-switching');
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_THEME, theme);
    void document.documentElement.offsetHeight;
    const raf = requestAnimationFrame(() => {
      document.documentElement.classList.remove('theme-switching');
    });
    return () => cancelAnimationFrame(raf);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  useEffect(() => {
    const prev = prevPhaseRef.current;
    const curr = room?.phase ?? null;
    prevPhaseRef.current = curr;

    if (prev === 'hunting' && curr && curr !== 'hunting') {
      playChime();
      closeOpenedMapsTab();
      try {
        window.focus();
      } catch {
        // ignore
      }

      const { win, mount } = getPipWindow();
      if (win && !win.closed && mount) {
        setPipReturnMount(mount);
      } else {
        setPipReturnMount(null);
      }
    } else if (curr === 'hunting') {
      setPipReturnMount(null);
    }
  }, [room?.phase]);

  useEffect(() => {
    const attemptSessionRejoin = (forceCode?: string) => {
      if (rejoinInFlightRef.current) return;
      try {
        const raw = sessionStorage.getItem(STORAGE_SESSION);
        if (!raw) return;
        const sess = JSON.parse(raw) as { code: string; playerId: string; name: string; color: string };
        const targetCode = forceCode || sess.code;
        if (!forceCode && inviteCode && inviteCode !== sess.code) return;

        rejoinInFlightRef.current = true;
        socket.emit(
          'room:join',
          {
            code: targetCode,
            name: sess.name,
            avatarColor: sess.color,
            playerId: sess.playerId
          },
          (res: { ok: boolean; code?: string; playerId?: string; room?: RoomState }) => {
            rejoinInFlightRef.current = false;
            if (res.ok && res.room && res.playerId) {
              setRoom(res.room);
              setPlayerId(res.playerId);
              sessionStorage.setItem(
                STORAGE_SESSION,
                JSON.stringify({ code: res.room.code, playerId: res.playerId, name: sess.name, color: sess.color })
              );
            } else if (!forceCode) {
              sessionStorage.removeItem(STORAGE_SESSION);
            }
          }
        );
      } catch {
        rejoinInFlightRef.current = false;
      }
    };

    const onRoomState = (nextRoom: RoomState) => {
      setRoom(nextRoom);
      setError(null);

      const myPid = playerIdRef.current;
      if (myPid) {
        const meInRoom = nextRoom.players.find((p) => p.id === myPid);
        if (!meInRoom || !meInRoom.connected) {
          attemptSessionRejoin(nextRoom.code);
        }
      }
    };

    const onNotice = (payload: { message: string }) => {
      setNotice(payload.message);
      window.setTimeout(() => {
        setNotice((curr) => (curr === payload.message ? null : curr));
      }, 5000);
    };

    const onConnect = () => {
      attemptSessionRejoin();
    };

    socket.on('room:state', onRoomState);
    socket.on('room:notice', onNotice);
    socket.on('connect', onConnect);

    if (socket.connected) {
      onConnect();
    }

    return () => {
      socket.off('room:state', onRoomState);
      socket.off('room:notice', onNotice);
      socket.off('connect', onConnect);
    };
  }, [inviteCode]);

  const persistSession = (code: string, pid: string, name: string, color: string) => {
    localStorage.setItem(STORAGE_NAME, name);
    localStorage.setItem(STORAGE_COLOR, color);
    setSavedName(name);
    setSavedColor(color);
    sessionStorage.setItem(STORAGE_SESSION, JSON.stringify({ code, playerId: pid, name, color }));
    const url = new URL(window.location.href);
    url.searchParams.set('room', code);
    window.history.replaceState({}, '', url.toString());
  };

  const handleCreateRoom = (name: string, color: string) => {
    setLoading(true);
    setError(null);
    socket.emit(
      'room:create',
      { name, avatarColor: color },
      (res: { ok: boolean; code?: string; playerId?: string; room?: RoomState; error?: string }) => {
        setLoading(false);
        if (!res.ok || !res.room || !res.playerId || !res.code) {
          setError(res.error || 'Не удалось создать комнату');
          return;
        }
        persistSession(res.code, res.playerId, name, color);
        setPlayerId(res.playerId);
        setRoom(res.room);
      }
    );
  };

  const handleJoinRoom = (code: string, name: string, color: string) => {
    setLoading(true);
    setError(null);
    socket.emit(
      'room:join',
      { code, name, avatarColor: color },
      (res: { ok: boolean; code?: string; playerId?: string; room?: RoomState; error?: string }) => {
        setLoading(false);
        if (!res.ok || !res.room || !res.playerId || !res.code) {
          setError(res.error || 'Не удалось войти в комнату');
          return;
        }
        persistSession(res.code, res.playerId, name, color);
        setPlayerId(res.playerId);
        setRoom(res.room);
      }
    );
  };

  const handleLeave = () => {
    closePipWindow();
    setPipReturnMount(null);
    socket.emit('room:leave');
    sessionStorage.removeItem(STORAGE_SESSION);
    setRoom(null);
    setPlayerId('');
    setError(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
  };

  const handleStartGame = () => {
    socket.emit('host:startGame', (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) setError(res.error);
    });
  };

  const handleSubmitPhoto = useCallback(
    (payload: {
      targetId: string;
      imageDataUrl: string;
      location: LocationInfo;
      initialAnnotations?: SubmissionAnnotationDraft[];
    }) => {
      socket.emit('player:submitPhoto', payload, (res: { ok: boolean; error?: string }) => {
        if (!res.ok && res.error) setNotice(res.error);
      });
    },
    []
  );

  const handleReturnFromPip = () => {
    closeOpenedMapsTab();
    closePipWindow();
    setPipReturnMount(null);
    window.focus();
  };

  const pipEndedPortal =
    pipReturnMount &&
    createPortal(
      <div
        data-theme={theme}
        className={`photo-hud rounded-[26px] p-5 text-center space-y-4 ${
          theme === 'dark' ? 'text-slate-100' : 'text-slate-900'
        }`}
      >
        <div
          className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center ${
            theme === 'dark' ? 'bg-amber-400/20 text-amber-400' : 'bg-blue-600 text-white'
          }`}
        >
          <BellRing className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <div className="text-base font-extrabold">Поиск завершён!</div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Время вышло или все игроки уже нашли цели. Возвращайтесь на вкладку GoGeoGuys оценивать кадры!
          </p>
        </div>
        <button
          type="button"
          onClick={handleReturnFromPip}
          className="btn-primary w-full py-3 px-4 text-xs font-bold inline-flex items-center justify-center gap-2"
        >
          <span>Вернуться к оценке</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>,
      pipReturnMount
    );

  let content: React.ReactNode;

  if (!room || !playerId) {
    content = (
      <HomeScreen
        initialRoomCode={inviteCode}
        initialName={savedName}
        initialColor={savedColor}
        theme={theme}
        onToggleTheme={toggleTheme}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        loading={loading}
        error={error}
      />
    );
  } else if (room.phase === 'lobby') {
    content = (
      <LobbyScreen
        room={room}
        playerId={playerId}
        theme={theme}
        onToggleTheme={toggleTheme}
        onLeave={handleLeave}
        onToggleReady={() => socket.emit('player:toggleReady')}
        onUpdateSettings={(patch: Partial<RoomSettings>) => socket.emit('host:updateSettings', patch)}
        onRollCountry={() => socket.emit('host:rollCountry')}
        onApplyPack={(packId: PackId) => socket.emit('host:applyPack', { packId })}
        onFillBingoRandom={() => socket.emit('host:fillBingoRandom')}
        onTrimBingoTargets={() => socket.emit('host:trimBingoTargets')}
        onAddTarget={(text: string, slotIndex?: number) => socket.emit('host:addTarget', { text, slotIndex })}
        onAddRandomTarget={(slotIndex?: number) => socket.emit('host:addRandomTarget', { slotIndex })}
        onRemoveTarget={(targetId: string) => socket.emit('host:removeTarget', { targetId })}
        onSuggestIdea={(text: string) => socket.emit('player:suggestIdea', { text })}
        onReviewIdea={(ideaId: string, decision: 'accept' | 'reject') =>
          socket.emit('host:reviewIdea', { ideaId, decision })
        }
        onStartGame={handleStartGame}
        error={error}
      />
    );
  } else if (room.phase === 'hunting') {
    content = (
      <HuntScreen
        room={room}
        playerId={playerId}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSetActiveTarget={(targetId: string) => socket.emit('player:setActiveTarget', { targetId })}
        onSubmitPhoto={handleSubmitPhoto}
        onFinishEarly={() => socket.emit('player:finishHunt')}
        onHostForceEnd={() => socket.emit('host:forceEndHunt')}
        notice={notice}
      />
    );
  } else if (room.phase === 'voting') {
    content = (
      <VotingScreen
        room={room}
        playerId={playerId}
        theme={theme}
        onToggleTheme={toggleTheme}
        onCastVote={(slideId, value) => socket.emit('player:castVote', { slideId, value })}
        onToggleMvp={(slideId) => socket.emit('player:toggleMvp', { slideId })}
        onAddAnnotation={(payload) => socket.emit('voting:addAnnotation', payload)}
        onClearAnnotations={(slideId, onlyMine) =>
          socket.emit('voting:clearAnnotations', { slideId, onlyMine })
        }
        onSetSharedView={(payload) => socket.emit('voting:setView', payload)}
        onSendReaction={(emoji) => socket.emit('voting:react', { emoji })}
        onRevealSlide={() => socket.emit('host:revealSlide')}
        onNextSlide={() => socket.emit('host:nextSlide')}
        onPrevSlide={() => socket.emit('host:prevSlide')}
      />
    );
  } else {
    content = (
      <ResultsScreen
        room={room}
        playerId={playerId}
        theme={theme}
        onToggleTheme={toggleTheme}
        onReturnToLobby={() => socket.emit('host:returnToLobby')}
        onLeave={handleLeave}
      />
    );
  }

  return (
    <>
      {content}
      {pipEndedPortal}
    </>
  );
}

export default App;
