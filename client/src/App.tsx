import { useCallback, useEffect, useState } from 'react';
import { socket } from './lib/socket';
import { AVATAR_GRADIENTS, LocationInfo, RoomSettings, RoomState, ThemeMode } from './types';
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
    return saved === 'light' ? 'light' : 'dark'; // Default: Dark (Soft Obsidian)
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

  // Sync theme attribute to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_THEME, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Socket event listeners
  useEffect(() => {
    const onRoomState = (nextRoom: RoomState) => {
      setRoom(nextRoom);
      setError(null);
    };

    const onNotice = (payload: { message: string }) => {
      setNotice(payload.message);
      window.setTimeout(() => {
        setNotice((curr) => (curr === payload.message ? null : curr));
      }, 5000);
    };

    const onConnect = () => {
      // Auto-rejoin if session exists & matches current URL (or no different invite code)
      try {
        const raw = sessionStorage.getItem(STORAGE_SESSION);
        if (!raw) return;
        const sess = JSON.parse(raw) as { code: string; playerId: string; name: string; color: string };
        if (inviteCode && inviteCode !== sess.code) return;
        socket.emit(
          'room:join',
          {
            code: sess.code,
            name: sess.name,
            avatarColor: sess.color,
            playerId: sess.playerId
          },
          (res: { ok: boolean; code?: string; playerId?: string; room?: RoomState }) => {
            if (res.ok && res.room && res.playerId) {
              setRoom(res.room);
              setPlayerId(res.playerId);
            } else {
              sessionStorage.removeItem(STORAGE_SESSION);
            }
          }
        );
      } catch {
        // ignore invalid session
      }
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
    (payload: { targetId: string; imageDataUrl: string; location: LocationInfo }) => {
      socket.emit('player:submitPhoto', payload, (res: { ok: boolean; error?: string }) => {
        if (!res.ok && res.error) setNotice(res.error);
      });
    },
    []
  );

  if (!room || !playerId) {
    return (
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
  }

  if (room.phase === 'lobby') {
    return (
      <LobbyScreen
        room={room}
        playerId={playerId}
        theme={theme}
        onToggleTheme={toggleTheme}
        onLeave={handleLeave}
        onToggleReady={() => socket.emit('player:toggleReady')}
        onUpdateSettings={(patch: Partial<RoomSettings>) => socket.emit('host:updateSettings', patch)}
        onAddTarget={(text: string) => socket.emit('host:addTarget', { text })}
        onAddRandomTarget={() => socket.emit('host:addRandomTarget')}
        onRemoveTarget={(targetId: string) => socket.emit('host:removeTarget', { targetId })}
        onSuggestIdea={(text: string) => socket.emit('player:suggestIdea', { text })}
        onReviewIdea={(ideaId: string, decision: 'accept' | 'reject') =>
          socket.emit('host:reviewIdea', { ideaId, decision })
        }
        onStartGame={handleStartGame}
        error={error}
      />
    );
  }

  if (room.phase === 'hunting') {
    return (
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
  }

  if (room.phase === 'voting') {
    return (
      <VotingScreen
        room={room}
        playerId={playerId}
        theme={theme}
        onToggleTheme={toggleTheme}
        onCastVote={(slideId, value) => socket.emit('player:castVote', { slideId, value })}
        onToggleMvp={(slideId) => socket.emit('player:toggleMvp', { slideId })}
        onRevealSlide={() => socket.emit('host:revealSlide')}
        onNextSlide={() => socket.emit('host:nextSlide')}
        onPrevSlide={() => socket.emit('host:prevSlide')}
      />
    );
  }

  return (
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

export default App;
