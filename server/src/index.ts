import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import { Server } from 'socket.io';
import { RoomManager } from './roomManager.js';
import { LocationInfo, PackId, RoomSettings, SubmissionAnnotationDraft } from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3001;
const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  maxHttpBufferSize: 2_000_000,
  pingTimeout: 60_000,
  pingInterval: 25_000
});

const rooms = new RoomManager();

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'gogeoguys' });
});

app.get('/api/rooms/:code', (req, res) => {
  const room = rooms.getRoom(req.params.code);
  if (!room) {
    res.status(404).json({ exists: false });
    return;
  }
  res.json({
    exists: true,
    code: room.code,
    phase: room.phase,
    playerCount: room.players.filter((p) => p.connected).length
  });
});

// Serve built React client in production
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      next();
      return;
    }
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

function broadcastRoom(code: string) {
  const room = rooms.getRoom(code);
  if (room) {
    io.to(code).emit('room:state', room);
  }
}

io.on('connection', (socket) => {
  socket.on(
    'room:create',
    (
      payload: { name: string; avatarColor?: string },
      cb?: (res: { ok: boolean; code?: string; playerId?: string; room?: unknown; error?: string }) => void
    ) => {
      const { room, playerId } = rooms.createRoom(socket.id, payload?.name || 'Игрок', payload?.avatarColor);
      socket.join(room.code);
      cb?.({ ok: true, code: room.code, playerId, room });
      broadcastRoom(room.code);
    }
  );

  socket.on(
    'room:join',
    (
      payload: { code: string; name: string; avatarColor?: string; playerId?: string },
      cb?: (res: { ok: boolean; code?: string; playerId?: string; room?: unknown; error?: string }) => void
    ) => {
      const result = rooms.joinRoom(
        socket.id,
        payload?.code || '',
        payload?.name || 'Игрок',
        payload?.avatarColor,
        payload?.playerId
      );
      if ('error' in result) {
        cb?.({ ok: false, error: result.error });
        return;
      }
      socket.join(result.room.code);
      cb?.({ ok: true, code: result.room.code, playerId: result.playerId, room: result.room });
      broadcastRoom(result.room.code);
    }
  );

  socket.on('room:leave', () => {
    const res = rooms.leaveRoom(socket.id);
    if (res) {
      socket.leave(res.room.code);
      if (!res.removed) broadcastRoom(res.room.code);
    }
  });

  socket.on('player:toggleReady', () => {
    const room = rooms.toggleReady(socket.id);
    if (room) broadcastRoom(room.code);
  });

  socket.on('host:updateSettings', (patch: Partial<RoomSettings>) => {
    const room = rooms.updateSettings(socket.id, patch);
    if (room) broadcastRoom(room.code);
  });

  socket.on('host:rollCountry', () => {
    const room = rooms.rollCountry(socket.id);
    if (room) broadcastRoom(room.code);
  });

  socket.on('host:applyPack', (payload: { packId: PackId }) => {
    const room = rooms.applyPack(socket.id, payload?.packId);
    if (room) broadcastRoom(room.code);
  });

  socket.on('host:fillBingoRandom', () => {
    const room = rooms.fillBingoRandom(socket.id);
    if (room) broadcastRoom(room.code);
  });

  socket.on('host:trimBingoTargets', () => {
    const room = rooms.trimBingoTargets(socket.id);
    if (room) broadcastRoom(room.code);
  });

  socket.on('host:addTarget', (payload: { text: string; slotIndex?: number }) => {
    const room = rooms.addTarget(socket.id, payload?.text || '', payload?.slotIndex);
    if (room) broadcastRoom(room.code);
  });

  socket.on('host:addRandomTarget', (payload?: { slotIndex?: number }) => {
    const room = rooms.addRandomTarget(socket.id, payload?.slotIndex);
    if (room) broadcastRoom(room.code);
  });

  socket.on('host:removeTarget', (payload: { targetId: string }) => {
    const room = rooms.removeTarget(socket.id, payload?.targetId || '');
    if (room) broadcastRoom(room.code);
  });

  socket.on('player:suggestIdea', (payload: { text: string }) => {
    const room = rooms.suggestIdea(socket.id, payload?.text || '');
    if (room) broadcastRoom(room.code);
  });

  socket.on('host:reviewIdea', (payload: { ideaId: string; decision: 'accept' | 'reject' }) => {
    const room = rooms.reviewIdea(socket.id, payload?.ideaId || '', payload?.decision);
    if (room) broadcastRoom(room.code);
  });

  socket.on('host:startGame', (cb?: (res: { ok: boolean; error?: string }) => void) => {
    const result = rooms.startGame(socket.id);
    if ('error' in result) {
      cb?.({ ok: false, error: result.error });
      return;
    }
    cb?.({ ok: true });
    broadcastRoom(result.room.code);
  });

  socket.on('player:setActiveTarget', (payload: { targetId: string }) => {
    const room = rooms.setActiveTarget(socket.id, payload?.targetId || '');
    if (room) broadcastRoom(room.code);
  });

  socket.on(
    'player:submitPhoto',
    (
      payload: {
        targetId: string;
        imageDataUrl: string;
        location: LocationInfo;
        initialAnnotations?: SubmissionAnnotationDraft[];
      },
      cb?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const result = rooms.submitPhoto(socket.id, payload);
      if ('error' in result) {
        cb?.({ ok: false, error: result.error });
        return;
      }
      cb?.({ ok: true });
      if (result.notice) {
        io.to(result.room.code).emit('room:notice', { message: result.notice });
      }
      broadcastRoom(result.room.code);
    }
  );

  socket.on('player:finishHunt', () => {
    const res = rooms.finishHuntEarly(socket.id);
    if (res) {
      if (res.notice) {
        io.to(res.room.code).emit('room:notice', { message: res.notice });
      }
      broadcastRoom(res.room.code);
    }
  });

  socket.on('host:forceEndHunt', () => {
    const room = rooms.forceEndHunt(socket.id);
    if (room) broadcastRoom(room.code);
  });

  socket.on('player:castVote', (payload: { slideId: string; value: 'up' | 'down' | null }) => {
    const room = rooms.castVote(socket.id, payload?.slideId || '', payload?.value ?? null);
    if (room) broadcastRoom(room.code);
  });

  socket.on('player:toggleMvp', (payload: { slideId: string }) => {
    const room = rooms.toggleMvp(socket.id, payload?.slideId || '');
    if (room) broadcastRoom(room.code);
  });

  socket.on(
    'voting:addAnnotation',
    (payload: {
      slideId: string;
      kind: 'arrow' | 'pin';
      x1: number;
      y1: number;
      x2?: number;
      y2?: number;
    }) => {
      const room = rooms.addSlideAnnotation(socket.id, payload);
      if (room) broadcastRoom(room.code);
    }
  );

  socket.on('voting:clearAnnotations', (payload: { slideId: string; onlyMine?: boolean }) => {
    const room = rooms.clearSlideAnnotations(socket.id, payload?.slideId || '', Boolean(payload?.onlyMine));
    if (room) broadcastRoom(room.code);
  });

  socket.on(
    'voting:setView',
    (payload: { slideId: string; zoom: number; panX: number; panY: number }) => {
      const room = rooms.setSlideView(socket.id, payload);
      if (room) broadcastRoom(room.code);
    }
  );

  socket.on('voting:react', (payload: { emoji: string }) => {
    const ctx = rooms.getBySocket(socket.id);
    if (!ctx || ctx.room.phase !== 'voting') return;
    const allowed = ['😂', '🔥', '👀', '🤯', '👏'];
    if (!allowed.includes(payload?.emoji)) return;
    io.to(ctx.room.code).emit('voting:reaction', {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      emoji: payload.emoji,
      authorName: ctx.player.name
    });
  });

  socket.on('host:revealSlide', () => {
    const room = rooms.revealSlide(socket.id);
    if (room) broadcastRoom(room.code);
  });

  socket.on('host:nextSlide', () => {
    const room = rooms.nextSlide(socket.id);
    if (room) broadcastRoom(room.code);
  });

  socket.on('host:prevSlide', () => {
    const room = rooms.prevSlide(socket.id);
    if (room) broadcastRoom(room.code);
  });

  socket.on('host:returnToLobby', async () => {
    const ctx = rooms.getBySocket(socket.id);
    if (!ctx) return;
    const socketsInRoom = await io.in(ctx.room.code).fetchSockets();
    const activeIds = new Set(socketsInRoom.map((s) => s.id));
    const room = rooms.returnToLobby(socket.id, activeIds);
    if (room) broadcastRoom(room.code);
  });

  socket.on('disconnect', () => {
    const res = rooms.leaveRoom(socket.id);
    if (res && !res.removed) {
      broadcastRoom(res.room.code);
    }
  });
});

// Authoritative 1-second timer tick
setInterval(() => {
  const transitioned = rooms.tickTimers();
  for (const room of transitioned) {
    io.to(room.code).emit('room:notice', { message: 'Время вышло! Переходим к оценке находок.' });
    broadcastRoom(room.code);
  }
}, 1000);

server.listen(PORT, () => {
  console.log(`GoGeoGuys server listening on http://localhost:${PORT}`);
});
