import crypto from 'node:crypto';
import {
  IdeaItem,
  LocationInfo,
  Player,
  PlayerStanding,
  RoomResults,
  RoomSettings,
  RoomState,
  SlideVoteState,
  Submission,
  TargetItem,
  TargetMvpAward
} from './types.js';
import { makeShortLabel, TARGETS_BANK } from './targetsBank.js';

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #38BDF8, #2563EB)',
  'linear-gradient(135deg, #34D399, #059669)',
  'linear-gradient(135deg, #F472B6, #DB2777)',
  'linear-gradient(135deg, #FBBF24, #D97706)',
  'linear-gradient(135deg, #A78BFA, #7C3AED)',
  'linear-gradient(135deg, #FB7185, #E11D48)',
  'linear-gradient(135deg, #2DD4BF, #0D9488)',
  'linear-gradient(135deg, #60A5FA, #4F46E5)'
];

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function uid(): string {
  return crypto.randomBytes(6).toString('hex');
}

function generateRoomCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let raw = '';
    for (let i = 0; i < 6; i++) {
      raw += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    const formatted = `${raw.slice(0, 3)}-${raw.slice(3)}`;
    if (!existing.has(formatted)) return formatted;
  }
  return `GEO-${Math.floor(100 + Math.random() * 900)}`;
}

export function normalizeCode(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length === 6) {
    return `${cleaned.slice(0, 3)}-${cleaned.slice(3)}`;
  }
  return raw.trim().toUpperCase();
}

export class RoomManager {
  private rooms = new Map<string, RoomState>();
  private socketToRoom = new Map<string, { code: string; playerId: string }>();

  createRoom(socketId: string, playerName: string, avatarColor?: string): { room: RoomState; playerId: string } {
    const code = generateRoomCode(new Set(this.rooms.keys()));
    const playerId = uid();
    const color = avatarColor || AVATAR_GRADIENTS[0];

    const host: Player = {
      id: playerId,
      socketId,
      name: playerName.trim().slice(0, 24) || 'Игрок',
      avatarColor: color,
      ready: true,
      connected: true,
      activeTargetId: null,
      finishedHunt: false
    };

    const defaultTargets: TargetItem[] = [
      { id: uid(), text: 'Чихуахуа на поводке или на руках', shortLabel: 'Чихуахуа' },
      { id: uid(), text: 'Красная машина Toyota', shortLabel: 'Toyota' },
      { id: uid(), text: 'Ребёнок на велосипеде', shortLabel: 'Велосипед' }
    ];

    const now = Date.now();
    const room: RoomState = {
      code,
      hostId: playerId,
      phase: 'lobby',
      settings: {
        mode: 'list',
        timerMinutes: 10,
        fastFinishEnabled: true,
        fastFinishMinutes: 2,
        anonymousVoting: false
      },
      players: [host],
      targets: defaultTargets,
      ideas: [],
      currentRoundIndex: 0,
      huntStartedAt: null,
      huntEndsAt: null,
      fastFinishTriggeredBy: null,
      submissions: [],
      slides: [],
      currentSlideIndex: 0,
      slideRevealed: false,
      results: null,
      createdAt: now,
      lastActivityAt: now
    };

    this.rooms.set(code, room);
    this.socketToRoom.set(socketId, { code, playerId });
    return { room, playerId };
  }

  joinRoom(
    socketId: string,
    rawCode: string,
    playerName: string,
    avatarColor?: string,
    existingPlayerId?: string
  ): { room: RoomState; playerId: string } | { error: string } {
    const code = normalizeCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) return { error: 'Комната с таким кодом не найдена' };

    // Reconnect by existing playerId if valid
    if (existingPlayerId) {
      const existing = room.players.find((p) => p.id === existingPlayerId);
      if (existing) {
        existing.socketId = socketId;
        existing.connected = true;
        if (playerName.trim()) existing.name = playerName.trim().slice(0, 24);
        this.socketToRoom.set(socketId, { code, playerId: existing.id });
        room.lastActivityAt = Date.now();
        return { room, playerId: existing.id };
      }
    }

    if (room.players.length >= 16) {
      return { error: 'В комнате уже максимум игроков (16)' };
    }

    const playerId = uid();
    const color = avatarColor || AVATAR_GRADIENTS[room.players.length % AVATAR_GRADIENTS.length];
    const activeTargetId =
      room.phase === 'hunting'
        ? this.getActiveTargets(room)[0]?.id ?? null
        : null;

    const player: Player = {
      id: playerId,
      socketId,
      name: playerName.trim().slice(0, 24) || `Игрок ${room.players.length + 1}`,
      avatarColor: color,
      ready: false,
      connected: true,
      activeTargetId,
      finishedHunt: false
    };

    room.players.push(player);
    room.lastActivityAt = Date.now();
    this.socketToRoom.set(socketId, { code, playerId });
    return { room, playerId };
  }

  getBySocket(socketId: string): { room: RoomState; player: Player } | null {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return null;
    const room = this.rooms.get(ref.code);
    if (!room) return null;
    const player = room.players.find((p) => p.id === ref.playerId);
    if (!player) return null;
    return { room, player };
  }

  leaveRoom(socketId: string): { room: RoomState; removed: boolean } | null {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return null;
    this.socketToRoom.delete(socketId);
    const room = this.rooms.get(ref.code);
    if (!room) return null;

    const player = room.players.find((p) => p.id === ref.playerId);
    if (!player) return null;

    if (room.phase === 'lobby') {
      room.players = room.players.filter((p) => p.id !== ref.playerId);
    } else {
      player.connected = false;
    }

    // Reassign host if needed
    const connectedPlayers = room.players.filter((p) => p.connected);
    if (connectedPlayers.length === 0) {
      if (room.phase === 'lobby') {
        this.rooms.delete(room.code);
        return { room, removed: true };
      }
      room.lastActivityAt = Date.now();
      return { room, removed: false };
    }

    if (room.hostId === ref.playerId) {
      room.hostId = connectedPlayers[0].id;
      connectedPlayers[0].ready = true;
    }

    room.lastActivityAt = Date.now();
    return { room, removed: false };
  }

  getActiveTargets(room: RoomState): TargetItem[] {
    if (room.settings.mode === 'rounds') {
      const t = room.targets[room.currentRoundIndex];
      return t ? [t] : [];
    }
    return room.targets;
  }

  toggleReady(socketId: string): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.phase !== 'lobby') return null;
    ctx.player.ready = !ctx.player.ready;
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  updateSettings(socketId: string, patch: Partial<RoomSettings>): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'lobby') return null;

    const s = ctx.room.settings;
    if (patch.mode === 'list' || patch.mode === 'rounds') s.mode = patch.mode;
    if (typeof patch.timerMinutes === 'number' && Number.isFinite(patch.timerMinutes)) {
      s.timerMinutes = Math.max(1, Math.min(60, Math.round(patch.timerMinutes)));
    }
    if (typeof patch.fastFinishEnabled === 'boolean') s.fastFinishEnabled = patch.fastFinishEnabled;
    if (typeof patch.fastFinishMinutes === 'number' && Number.isFinite(patch.fastFinishMinutes)) {
      s.fastFinishMinutes = Math.max(1, Math.min(15, Math.round(patch.fastFinishMinutes)));
    }
    if (typeof patch.anonymousVoting === 'boolean') s.anonymousVoting = patch.anonymousVoting;

    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  addTarget(socketId: string, text: string): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'lobby') return null;
    const cleaned = text.trim().slice(0, 80);
    if (!cleaned || ctx.room.targets.length >= 12) return null;

    ctx.room.targets.push({
      id: uid(),
      text: cleaned,
      shortLabel: makeShortLabel(cleaned)
    });
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  addRandomTarget(socketId: string): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'lobby') return null;
    if (ctx.room.targets.length >= 12) return null;

    const existingTexts = new Set(ctx.room.targets.map((t) => t.text.toLowerCase()));
    const available = TARGETS_BANK.filter((b) => !existingTexts.has(b.text.toLowerCase()));
    const pool = available.length > 0 ? available : TARGETS_BANK;
    const pick = pool[Math.floor(Math.random() * pool.length)];

    ctx.room.targets.push({
      id: uid(),
      text: pick.text,
      shortLabel: pick.shortLabel
    });
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  removeTarget(socketId: string, targetId: string): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'lobby') return null;
    ctx.room.targets = ctx.room.targets.filter((t) => t.id !== targetId);
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  suggestIdea(socketId: string, text: string): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.phase !== 'lobby') return null;
    const cleaned = text.trim().slice(0, 80);
    if (!cleaned) return null;

    const pendingCount = ctx.room.ideas.filter((i) => i.status === 'pending').length;
    if (pendingCount >= 20) return null;

    const idea: IdeaItem = {
      id: uid(),
      authorId: ctx.player.id,
      authorName: ctx.player.name,
      text: cleaned,
      status: 'pending'
    };
    ctx.room.ideas.push(idea);
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  reviewIdea(socketId: string, ideaId: string, decision: 'accept' | 'reject'): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'lobby') return null;
    const idea = ctx.room.ideas.find((i) => i.id === ideaId);
    if (!idea || idea.status !== 'pending') return null;

    if (decision === 'accept') {
      if (ctx.room.targets.length < 12) {
        ctx.room.targets.push({
          id: uid(),
          text: idea.text,
          shortLabel: makeShortLabel(idea.text)
        });
      }
      idea.status = 'accepted';
    } else {
      idea.status = 'rejected';
    }

    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  startGame(socketId: string): { room: RoomState } | { error: string } {
    const ctx = this.getBySocket(socketId);
    if (!ctx) return { error: 'Нет подключения к комнате' };
    if (ctx.room.hostId !== ctx.player.id) return { error: 'Запустить игру может только хост' };
    if (ctx.room.targets.length === 0) return { error: 'Добавьте хотя бы одну цель' };

    const room = ctx.room;
    room.currentRoundIndex = 0;
    room.submissions = [];
    room.slides = [];
    room.currentSlideIndex = 0;
    room.slideRevealed = false;
    room.results = null;

    this.beginHuntPhase(room);
    return { room };
  }

  private beginHuntPhase(room: RoomState): void {
    const now = Date.now();
    room.phase = 'hunting';
    room.huntStartedAt = now;
    room.huntEndsAt = now + room.settings.timerMinutes * 60_000;
    room.fastFinishTriggeredBy = null;

    const firstTarget = this.getActiveTargets(room)[0]?.id ?? null;
    for (const p of room.players) {
      p.finishedHunt = false;
      p.activeTargetId = firstTarget;
    }
    room.lastActivityAt = now;
  }

  setActiveTarget(socketId: string, targetId: string): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.phase !== 'hunting') return null;
    ctx.player.activeTargetId = targetId;
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  submitPhoto(
    socketId: string,
    payload: { targetId: string; imageDataUrl: string; location: LocationInfo }
  ): { room: RoomState; notice?: string } | { error: string } {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.phase !== 'hunting') return { error: 'Фаза поиска не активна' };

    const { room, player } = ctx;
    const activeTargets = this.getActiveTargets(room);
    if (!activeTargets.some((t) => t.id === payload.targetId)) {
      return { error: 'Эта цель не активна в текущем раунде' };
    }

    if (!payload.imageDataUrl.startsWith('data:image/') || payload.imageDataUrl.length > 950_000) {
      return { error: 'Скриншот слишком большой или неверный формат' };
    }

    const now = Date.now();
    const elapsedSec = room.huntStartedAt ? Math.max(1, Math.round((now - room.huntStartedAt) / 1000)) : 1;

    const safeLocation: LocationInfo = {
      city: (payload.location?.city || '').trim().slice(0, 80),
      address: (payload.location?.address || '').trim().slice(0, 140),
      lat: typeof payload.location?.lat === 'number' && Number.isFinite(payload.location.lat) ? payload.location.lat : null,
      lng: typeof payload.location?.lng === 'number' && Number.isFinite(payload.location.lng) ? payload.location.lng : null,
      mapsUrl: (payload.location?.mapsUrl || '').trim().slice(0, 400)
    };

    const existingIdx = room.submissions.findIndex(
      (s) => s.playerId === player.id && s.targetId === payload.targetId
    );

    const sub: Submission = {
      id: existingIdx >= 0 ? room.submissions[existingIdx].id : uid(),
      targetId: payload.targetId,
      playerId: player.id,
      imageDataUrl: payload.imageDataUrl,
      location: safeLocation,
      capturedAt: now,
      elapsedSec
    };

    if (existingIdx >= 0) {
      room.submissions[existingIdx] = sub;
    } else {
      room.submissions.push(sub);
    }

    // Auto-select next uncaptured target for this player
    const playerCapturedIds = new Set(
      room.submissions.filter((s) => s.playerId === player.id).map((s) => s.targetId)
    );
    const nextRemaining = activeTargets.find((t) => !playerCapturedIds.has(t.id));
    if (nextRemaining) {
      player.activeTargetId = nextRemaining.id;
    }

    let notice: string | undefined;

    // Check if player captured ALL active targets
    const completedAll = activeTargets.every((t) => playerCapturedIds.has(t.id));
    if (completedAll) {
      player.finishedHunt = true;
      if (
        room.settings.fastFinishEnabled &&
        !room.fastFinishTriggeredBy &&
        room.huntEndsAt
      ) {
        const shortenedEnd = now + room.settings.fastFinishMinutes * 60_000;
        if (shortenedEnd < room.huntEndsAt) {
          room.huntEndsAt = shortenedEnd;
          room.fastFinishTriggeredBy = player.name;
          notice = `${player.name} уже нашёл всё! Таймер сокращён до ${room.settings.fastFinishMinutes} мин.`;
        }
      }
    }

    // If all connected players finished, move to voting
    const connected = room.players.filter((p) => p.connected);
    if (connected.length > 0 && connected.every((p) => p.finishedHunt)) {
      this.enterVotingPhase(room);
    }

    room.lastActivityAt = now;
    return { room, notice };
  }

  finishHuntEarly(socketId: string): { room: RoomState; notice?: string } | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.phase !== 'hunting') return null;
    const { room, player } = ctx;
    player.finishedHunt = true;
    const now = Date.now();
    let notice: string | undefined;

    const connected = room.players.filter((p) => p.connected);
    if (connected.length > 0 && connected.every((p) => p.finishedHunt)) {
      this.enterVotingPhase(room);
    } else if (
      room.settings.fastFinishEnabled &&
      !room.fastFinishTriggeredBy &&
      room.huntEndsAt
    ) {
      const activeTargets = this.getActiveTargets(room);
      const capturedCount = room.submissions.filter(
        (s) => s.playerId === player.id && activeTargets.some((t) => t.id === s.targetId)
      ).length;
      if (capturedCount >= activeTargets.length) {
        const shortenedEnd = now + room.settings.fastFinishMinutes * 60_000;
        if (shortenedEnd < room.huntEndsAt) {
          room.huntEndsAt = shortenedEnd;
          room.fastFinishTriggeredBy = player.name;
          notice = `${player.name} закончил! Таймер сокращён до ${room.settings.fastFinishMinutes} мин.`;
        }
      }
    }

    room.lastActivityAt = now;
    return { room, notice };
  }

  forceEndHunt(socketId: string): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'hunting') return null;
    this.enterVotingPhase(ctx.room);
    return ctx.room;
  }

  private enterVotingPhase(room: RoomState): void {
    const activeTargets = this.getActiveTargets(room);
    const activeTargetIds = new Set(activeTargets.map((t) => t.id));

    // Build slides grouped by target order
    const newSlides: SlideVoteState[] = [];
    for (const t of activeTargets) {
      const subsForTarget = room.submissions
        .filter((s) => s.targetId === t.id && activeTargetIds.has(s.targetId))
        .sort((a, b) => a.capturedAt - b.capturedAt);

      for (const sub of subsForTarget) {
        newSlides.push({
          slideId: uid(),
          submissionId: sub.id,
          targetId: t.id,
          playerId: sub.playerId,
          votes: {},
          mvpVoters: []
        });
      }
    }

    if (room.settings.mode === 'rounds') {
      // Keep previous rounds' slides and append new slides for this round
      const startIdx = room.slides.length;
      room.slides.push(...newSlides);
      if (newSlides.length === 0) {
        this.advanceAfterVoting(room);
        return;
      }
      room.currentSlideIndex = startIdx;
    } else {
      room.slides = newSlides;
      if (newSlides.length === 0) {
        this.finalizeResults(room);
        return;
      }
      room.currentSlideIndex = 0;
    }

    room.phase = 'voting';
    room.slideRevealed = !room.settings.anonymousVoting;
    room.huntEndsAt = null;
    room.lastActivityAt = Date.now();
  }

  castVote(socketId: string, slideId: string, value: 'up' | 'down' | null): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.phase !== 'voting') return null;
    const slide = ctx.room.slides.find((s) => s.slideId === slideId);
    if (!slide) return null;
    if (slide.playerId === ctx.player.id) return null; // cannot vote for self

    if (value === null) {
      delete slide.votes[ctx.player.id];
    } else {
      slide.votes[ctx.player.id] = value;
    }

    // If anonymous mode and all eligible connected voters voted, auto-reveal author
    const eligible = ctx.room.players.filter((p) => p.connected && p.id !== slide.playerId);
    if (
      ctx.room.settings.anonymousVoting &&
      eligible.length > 0 &&
      eligible.every((p) => Boolean(slide.votes[p.id]))
    ) {
      ctx.room.slideRevealed = true;
    }

    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  toggleMvp(socketId: string, slideId: string): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.phase !== 'voting') return null;
    const slide = ctx.room.slides.find((s) => s.slideId === slideId);
    if (!slide) return null;
    if (slide.playerId === ctx.player.id) return null; // cannot MVP self

    const alreadyVotedThis = slide.mvpVoters.includes(ctx.player.id);
    // Remove player's MVP vote from all slides of the SAME target (1 MVP per target per voter)
    for (const s of ctx.room.slides) {
      if (s.targetId === slide.targetId) {
        s.mvpVoters = s.mvpVoters.filter((id) => id !== ctx.player.id);
      }
    }
    if (!alreadyVotedThis) {
      slide.mvpVoters.push(ctx.player.id);
      // Also auto-cast 'up' if they hadn't voted yet
      if (!slide.votes[ctx.player.id]) {
        slide.votes[ctx.player.id] = 'up';
      }
    }

    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  revealSlide(socketId: string): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'voting') return null;
    ctx.room.slideRevealed = true;
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  nextSlide(socketId: string): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'voting') return null;
    const room = ctx.room;

    // If anonymous voting and not yet revealed, first click reveals author
    if (room.settings.anonymousVoting && !room.slideRevealed) {
      room.slideRevealed = true;
      room.lastActivityAt = Date.now();
      return room;
    }

    if (room.currentSlideIndex + 1 < room.slides.length) {
      room.currentSlideIndex += 1;
      room.slideRevealed = !room.settings.anonymousVoting;
      room.lastActivityAt = Date.now();
      return room;
    }

    this.advanceAfterVoting(room);
    return room;
  }

  prevSlide(socketId: string): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'voting') return null;
    const room = ctx.room;
    if (room.currentSlideIndex > 0) {
      room.currentSlideIndex -= 1;
      room.slideRevealed = !room.settings.anonymousVoting;
      room.lastActivityAt = Date.now();
    }
    return room;
  }

  private advanceAfterVoting(room: RoomState): void {
    if (room.settings.mode === 'rounds' && room.currentRoundIndex + 1 < room.targets.length) {
      room.currentRoundIndex += 1;
      this.beginHuntPhase(room);
      return;
    }
    this.finalizeResults(room);
  }

  private finalizeResults(room: RoomState): void {
    const soloMode = room.players.length <= 1;
    const stats = new Map<
      string,
      { accepted: number; mvp: number; elapsedSum: number; subCount: number }
    >();

    for (const p of room.players) {
      stats.set(p.id, { accepted: 0, mvp: 0, elapsedSum: 0, subCount: 0 });
    }

    // Count accepted submissions (thumbs up >= thumbs down && up > 0, or soloMode)
    for (const slide of room.slides) {
      const vals = Object.values(slide.votes);
      const ups = vals.filter((v) => v === 'up').length;
      const downs = vals.filter((v) => v === 'down').length;
      const accepted = soloMode ? true : ups > 0 && ups >= downs;
      const st = stats.get(slide.playerId);
      const sub = room.submissions.find((s) => s.id === slide.submissionId);
      if (st) {
        if (accepted) st.accepted += 1;
        if (sub) {
          st.elapsedSum += sub.elapsedSec;
          st.subCount += 1;
        }
      }
    }

    // Determine MVP award per target (most mvpVoters > 0)
    const mvpAwards: TargetMvpAward[] = [];
    for (const target of room.targets) {
      const slidesForTarget = room.slides.filter((s) => s.targetId === target.id);
      let maxMvp = 0;
      for (const s of slidesForTarget) {
        if (s.mvpVoters.length > maxMvp) maxMvp = s.mvpVoters.length;
      }
      if (maxMvp > 0) {
        for (const s of slidesForTarget) {
          if (s.mvpVoters.length === maxMvp) {
            const st = stats.get(s.playerId);
            if (st) st.mvp += 1;
            const player = room.players.find((p) => p.id === s.playerId);
            mvpAwards.push({
              targetId: target.id,
              targetText: target.text,
              submissionId: s.submissionId,
              playerId: s.playerId,
              playerName: player?.name || 'Игрок',
              mvpVotes: maxMvp
            });
          }
        }
      }
    }

    const standings: PlayerStanding[] = room.players
      .map((p) => {
        const st = stats.get(p.id) || { accepted: 0, mvp: 0, elapsedSum: 0, subCount: 0 };
        const totalPoints = st.accepted + st.mvp;
        return {
          playerId: p.id,
          name: p.name,
          avatarColor: p.avatarColor,
          acceptedCount: st.accepted,
          mvpCount: st.mvp,
          totalPoints,
          avgElapsedSec: st.subCount > 0 ? Math.round(st.elapsedSum / st.subCount) : 9999,
          rank: 1
        };
      })
      .sort((a, b) => {
        if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
        if (b.mvpCount !== a.mvpCount) return b.mvpCount - a.mvpCount;
        if (b.acceptedCount !== a.acceptedCount) return b.acceptedCount - a.acceptedCount;
        return a.avgElapsedSec - b.avgElapsedSec;
      });

    standings.forEach((s, idx) => {
      s.rank = idx + 1;
    });

    const results: RoomResults = {
      standings,
      mvpAwards,
      submissions: room.submissions,
      slides: room.slides
    };

    room.results = results;
    room.phase = 'results';
    room.lastActivityAt = Date.now();
  }

  returnToLobby(socketId: string, activeSocketIds?: Set<string>): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id) return null;
    const room = ctx.room;

    room.phase = 'lobby';
    room.currentRoundIndex = 0;
    room.huntStartedAt = null;
    room.huntEndsAt = null;
    room.fastFinishTriggeredBy = null;
    room.submissions = [];
    room.slides = [];
    room.currentSlideIndex = 0;
    room.slideRevealed = false;
    room.results = null;

    // Keep any player whose socket is still active in the Socket.IO room OR marked connected
    for (const p of room.players) {
      if (activeSocketIds && activeSocketIds.has(p.socketId)) {
        p.connected = true;
      }
    }
    room.players = room.players.filter((p) => p.connected || p.id === room.hostId);

    for (const p of room.players) {
      p.ready = p.id === room.hostId;
      p.finishedHunt = false;
      p.activeTargetId = null;
    }

    room.lastActivityAt = Date.now();
    return room;
  }

  tickTimers(): RoomState[] {
    const now = Date.now();
    const transitioned: RoomState[] = [];
    const staleThreshold = 45 * 60_000;

    for (const [code, room] of this.rooms.entries()) {
      const hasConnected = room.players.some((p) => p.connected);
      if (!hasConnected && now - room.lastActivityAt > staleThreshold) {
        this.rooms.delete(code);
        continue;
      }
      if (room.phase === 'hunting' && room.huntEndsAt && now >= room.huntEndsAt) {
        this.enterVotingPhase(room);
        transitioned.push(room);
      }
    }

    return transitioned;
  }

  getRoom(code: string): RoomState | undefined {
    return this.rooms.get(normalizeCode(code));
  }
}
