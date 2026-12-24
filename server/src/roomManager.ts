import crypto from 'node:crypto';
import {
  BingoCellResult,
  BingoSize,
  IdeaItem,
  LocationInfo,
  PackId,
  Player,
  PlayerStanding,
  RoomResults,
  RoomSettings,
  RoomState,
  SlideAnnotation,
  SlideViewState,
  SlideVoteState,
  Submission,
  SubmissionAnnotationDraft,
  TargetItem,
  TargetMvpAward
} from './types.js';
import { isValidPackId, makeShortLabel, TARGET_PACKS, TARGETS_BANK } from './targetsBank.js';
import { isValidCountryCode, pickRandomCountryCode } from './geoCatalog.js';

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

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getBingoWinningLines(size: BingoSize): number[][] {
  const lines: number[][] = [];
  // Rows
  for (let r = 0; r < size; r++) {
    const row: number[] = [];
    for (let c = 0; c < size; c++) row.push(r * size + c);
    lines.push(row);
  }
  // Columns
  for (let c = 0; c < size; c++) {
    const col: number[] = [];
    for (let r = 0; r < size; r++) col.push(r * size + c);
    lines.push(col);
  }
  // Main diagonal
  const d1: number[] = [];
  const d2: number[] = [];
  for (let i = 0; i < size; i++) {
    d1.push(i * size + i);
    d2.push(i * size + (size - 1 - i));
  }
  lines.push(d1, d2);
  return lines;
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
        bingoSize: 3,
        bingoLockout: false,
        timerMinutes: 10,
        fastFinishEnabled: false,
        fastFinishMinutes: 2,
        anonymousVoting: false,
        geoScope: 'world',
        geoRegion: 'europe',
        geoCountryCode: 'JP',
        challengeNoCapitals: false,
        challengeUniqueCountries: false
      },
      players: [host],
      targets: defaultTargets,
      bingoSlots: [
        defaultTargets[0].id,
        defaultTargets[1].id,
        defaultTargets[2].id,
        null,
        null,
        null,
        null,
        null,
        null
      ],
      activePackId: null,
      ideas: [],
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
    const activeTargetId = room.phase === 'hunting' ? room.targets[0]?.id ?? null : null;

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

  toggleReady(socketId: string): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.phase !== 'lobby') return null;
    ctx.player.ready = !ctx.player.ready;
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  private syncBingoSlots(room: RoomState): void {
    const needed = room.settings.bingoSize * room.settings.bingoSize;
    const validIds = new Set(room.targets.map((t) => t.id));
    const slots: (string | null)[] = Array.from({ length: needed }, (_, i) => {
      const id = room.bingoSlots[i] ?? null;
      return id && validIds.has(id) ? id : null;
    });

    const placed = new Set(slots.filter((x): x is string => Boolean(x)));
    for (const t of room.targets) {
      if (placed.has(t.id)) continue;
      const emptyIdx = slots.indexOf(null);
      if (emptyIdx === -1) break;
      slots[emptyIdx] = t.id;
      placed.add(t.id);
    }
    room.bingoSlots = slots;
  }

  private placeTargetInBingoSlot(room: RoomState, targetId: string, preferredSlot?: number): void {
    this.syncBingoSlots(room);
    if (
      typeof preferredSlot === 'number' &&
      Number.isInteger(preferredSlot) &&
      preferredSlot >= 0 &&
      preferredSlot < room.bingoSlots.length &&
      room.bingoSlots[preferredSlot] === null
    ) {
      room.bingoSlots[preferredSlot] = targetId;
      return;
    }
    const firstNull = room.bingoSlots.indexOf(null);
    if (firstNull !== -1 && !room.bingoSlots.includes(targetId)) {
      room.bingoSlots[firstNull] = targetId;
    }
  }

  private pickRandomBankItem(room: RoomState): { text: string; shortLabel: string } {
    const existingTexts = new Set(room.targets.map((t) => t.text.toLowerCase()));
    if (room.activePackId && isValidPackId(room.activePackId)) {
      const packPool = TARGET_PACKS[room.activePackId].filter(
        (b) => !existingTexts.has(b.text.toLowerCase())
      );
      if (packPool.length > 0) {
        return packPool[Math.floor(Math.random() * packPool.length)];
      }
    }
    const available = TARGETS_BANK.filter((b) => !existingTexts.has(b.text.toLowerCase()));
    const pool = available.length > 0 ? available : TARGETS_BANK;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  updateSettings(socketId: string, patch: Partial<RoomSettings>): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'lobby') return null;

    const s = ctx.room.settings;
    if (patch.mode === 'list' || patch.mode === 'bingo') s.mode = patch.mode;
    if (patch.bingoSize === 2 || patch.bingoSize === 3 || patch.bingoSize === 4) {
      s.bingoSize = patch.bingoSize;
    }
    if (typeof patch.bingoLockout === 'boolean') s.bingoLockout = patch.bingoLockout;
    if (typeof patch.timerMinutes === 'number' && Number.isFinite(patch.timerMinutes)) {
      s.timerMinutes = Math.max(1, Math.min(60, Math.round(patch.timerMinutes)));
    }
    if (typeof patch.fastFinishEnabled === 'boolean') s.fastFinishEnabled = patch.fastFinishEnabled;
    if (typeof patch.fastFinishMinutes === 'number' && Number.isFinite(patch.fastFinishMinutes)) {
      s.fastFinishMinutes = Math.max(1, Math.min(15, Math.round(patch.fastFinishMinutes)));
    }
    if (typeof patch.anonymousVoting === 'boolean') s.anonymousVoting = patch.anonymousVoting;
    if (patch.geoScope === 'world' || patch.geoScope === 'country' || patch.geoScope === 'region') {
      s.geoScope = patch.geoScope;
      if (patch.geoScope === 'country' && !isValidCountryCode(s.geoCountryCode)) {
        s.geoCountryCode = pickRandomCountryCode();
      }
      if (patch.geoScope === 'country') {
        s.challengeUniqueCountries = false;
      }
    }
    if (
      patch.geoRegion === 'europe' ||
      patch.geoRegion === 'asia' ||
      patch.geoRegion === 'americas' ||
      patch.geoRegion === 'cis'
    ) {
      s.geoRegion = patch.geoRegion;
    }
    if (patch.geoCountryCode !== undefined && isValidCountryCode(patch.geoCountryCode)) {
      s.geoCountryCode = patch.geoCountryCode;
    }
    if (typeof patch.challengeNoCapitals === 'boolean') {
      s.challengeNoCapitals = patch.challengeNoCapitals;
    }
    if (typeof patch.challengeUniqueCountries === 'boolean') {
      s.challengeUniqueCountries = s.geoScope === 'country' ? false : patch.challengeUniqueCountries;
    }

    this.syncBingoSlots(ctx.room);
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  rollCountry(socketId: string): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'lobby') return null;
    const s = ctx.room.settings;
    s.geoScope = 'country';
    s.geoCountryCode = pickRandomCountryCode(s.geoCountryCode);
    s.challengeUniqueCountries = false;
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  applyPack(socketId: string, packId: PackId): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'lobby') return null;
    if (!isValidPackId(packId)) return null;

    const s = ctx.room.settings;
    const count = s.mode === 'bingo' ? s.bingoSize * s.bingoSize : 5;
    const pool = shuffle(TARGET_PACKS[packId]);
    ctx.room.activePackId = packId;
    ctx.room.targets = pool.slice(0, count).map((item) => ({
      id: uid(),
      text: item.text,
      shortLabel: item.shortLabel
    }));
    const needed = s.bingoSize * s.bingoSize;
    ctx.room.bingoSlots = Array.from({ length: needed }, (_, i) => ctx.room.targets[i]?.id ?? null);
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  fillBingoRandom(socketId: string): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'lobby') return null;

    this.syncBingoSlots(ctx.room);
    for (let i = 0; i < ctx.room.bingoSlots.length; i++) {
      if (ctx.room.bingoSlots[i] === null) {
        const pick = this.pickRandomBankItem(ctx.room);
        const item: TargetItem = {
          id: uid(),
          text: pick.text,
          shortLabel: pick.shortLabel
        };
        ctx.room.targets.push(item);
        ctx.room.bingoSlots[i] = item.id;
      }
    }
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  trimBingoTargets(socketId: string): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'lobby') return null;
    this.syncBingoSlots(ctx.room);
    const slotIdSet = new Set(ctx.room.bingoSlots.filter((x): x is string => Boolean(x)));
    ctx.room.targets = ctx.room.targets.filter((t) => slotIdSet.has(t.id));
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  addTarget(socketId: string, text: string, slotIndex?: number): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'lobby') return null;
    const cleaned = text.trim().slice(0, 80);
    if (!cleaned || ctx.room.targets.length >= 50) return null;

    const item: TargetItem = {
      id: uid(),
      text: cleaned,
      shortLabel: makeShortLabel(cleaned)
    };
    ctx.room.targets.push(item);
    this.placeTargetInBingoSlot(ctx.room, item.id, slotIndex);
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  addRandomTarget(socketId: string, slotIndex?: number): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'lobby') return null;
    if (ctx.room.targets.length >= 50) return null;

    const pick = this.pickRandomBankItem(ctx.room);
    const item: TargetItem = {
      id: uid(),
      text: pick.text,
      shortLabel: pick.shortLabel
    };
    ctx.room.targets.push(item);
    this.placeTargetInBingoSlot(ctx.room, item.id, slotIndex);
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  removeTarget(socketId: string, targetId: string): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.hostId !== ctx.player.id || ctx.room.phase !== 'lobby') return null;
    ctx.room.targets = ctx.room.targets.filter((t) => t.id !== targetId);
    // Keep exact slot positions — replace deleted cell with null instead of shifting neighbors!
    ctx.room.bingoSlots = ctx.room.bingoSlots.map((id) => (id === targetId ? null : id));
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
      if (ctx.room.targets.length < 50) {
        const item: TargetItem = {
          id: uid(),
          text: idea.text,
          shortLabel: makeShortLabel(idea.text)
        };
        ctx.room.targets.push(item);
        this.placeTargetInBingoSlot(ctx.room, item.id);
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

    const room = ctx.room;
    if (room.settings.mode === 'bingo') {
      this.syncBingoSlots(room);
      const needed = room.settings.bingoSize * room.settings.bingoSize;
      const hasEmptySlot = room.bingoSlots.some((id) => id === null);
      if (hasEmptySlot || room.targets.length !== needed) {
        return {
          error: `Для поля Бинго ${room.settings.bingoSize}×${room.settings.bingoSize} нужно ровно ${needed} целей (сейчас ${room.targets.length})`
        };
      }
      // Reorder room.targets to match exact fixed bingoSlots order (0..N*N-1)
      const byId = new Map(room.targets.map((t) => [t.id, t]));
      room.targets = room.bingoSlots
        .map((id) => (id ? byId.get(id) : undefined))
        .filter((t): t is TargetItem => Boolean(t));
    } else if (room.targets.length === 0) {
      return { error: 'Добавьте хотя бы одну цель' };
    }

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

    const firstTarget = room.targets[0]?.id ?? null;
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
    payload: {
      targetId: string;
      imageDataUrl: string;
      location: LocationInfo;
      initialAnnotations?: SubmissionAnnotationDraft[];
    }
  ): { room: RoomState; notice?: string } | { error: string } {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.phase !== 'hunting') return { error: 'Фаза поиска не активна' };

    const { room, player } = ctx;
    const target = room.targets.find((t) => t.id === payload.targetId);
    if (!target) {
      return { error: 'Эта цель не найдена в списке' };
    }

    if (!payload.imageDataUrl.startsWith('data:image/') || payload.imageDataUrl.length > 950_000) {
      return { error: 'Скриншот слишком большой или неверный формат' };
    }

    const isLockout = room.settings.mode === 'bingo' && room.settings.bingoLockout;
    if (isLockout) {
      const takenByOther = room.submissions.find(
        (s) => s.targetId === payload.targetId && s.playerId !== player.id
      );
      if (takenByOther) {
        const owner = room.players.find((p) => p.id === takenByOther.playerId);
        return {
          error: `Клетку «${target.shortLabel}» уже забрал ${owner?.name || 'другой игрок'}`
        };
      }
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
    const isFreshCapture = existingIdx < 0;

    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
    const safeInitialAnnotations: SubmissionAnnotationDraft[] | undefined = Array.isArray(
      payload.initialAnnotations
    )
      ? payload.initialAnnotations
          .slice(0, 10)
          .filter((a) => a && Number.isFinite(a.x1) && Number.isFinite(a.y1))
          .map((a) => ({
            kind: a.kind === 'pin' ? 'pin' : 'arrow',
            x1: clamp01(a.x1),
            y1: clamp01(a.y1),
            ...(a.kind !== 'pin' && typeof a.x2 === 'number' && typeof a.y2 === 'number'
              ? { x2: clamp01(a.x2), y2: clamp01(a.y2) }
              : {})
          }))
      : undefined;

    const sub: Submission = {
      id: existingIdx >= 0 ? room.submissions[existingIdx].id : uid(),
      targetId: payload.targetId,
      playerId: player.id,
      imageDataUrl: payload.imageDataUrl,
      location: safeLocation,
      capturedAt: now,
      elapsedSec,
      ...(safeInitialAnnotations && safeInitialAnnotations.length > 0
        ? { initialAnnotations: safeInitialAnnotations }
        : {})
    };

    if (existingIdx >= 0) {
      room.submissions[existingIdx] = sub;
    } else {
      room.submissions.push(sub);
    }

    // Auto-select next open target for this player
    const blockedIds = new Set(
      isLockout
        ? room.submissions.map((s) => s.targetId)
        : room.submissions.filter((s) => s.playerId === player.id).map((s) => s.targetId)
    );
    const nextRemaining = room.targets.find((t) => !blockedIds.has(t.id));
    if (nextRemaining) {
      player.activeTargetId = nextRemaining.id;
    }

    let notice: string | undefined;

    if (isLockout) {
      if (isFreshCapture) {
        notice = `${player.name} забрал клетку «${target.shortLabel}»`;
      }
      // If all cells on Lockout board are claimed -> end hunt immediately!
      const claimedTargetIds = new Set(room.submissions.map((s) => s.targetId));
      if (room.targets.every((t) => claimedTargetIds.has(t.id))) {
        notice = 'Все клетки Бинго захвачены! Переходим к оценке.';
        this.enterVotingPhase(room);
        room.lastActivityAt = now;
        return { room, notice };
      }
    } else {
      const playerCapturedIds = new Set(
        room.submissions.filter((s) => s.playerId === player.id).map((s) => s.targetId)
      );
      const completedAll = room.targets.every((t) => playerCapturedIds.has(t.id));
      if (completedAll) {
        player.finishedHunt = true;
        if (room.settings.fastFinishEnabled && !room.fastFinishTriggeredBy && room.huntEndsAt) {
          const shortenedEnd = now + room.settings.fastFinishMinutes * 60_000;
          if (shortenedEnd < room.huntEndsAt) {
            room.huntEndsAt = shortenedEnd;
            room.fastFinishTriggeredBy = player.name;
            notice = `${player.name} уже нашёл всё! Таймер сокращён до ${room.settings.fastFinishMinutes} мин.`;
          }
        }
      }
    }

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
      room.huntEndsAt &&
      !(room.settings.mode === 'bingo' && room.settings.bingoLockout)
    ) {
      const capturedCount = room.submissions.filter((s) => s.playerId === player.id).length;
      if (capturedCount >= room.targets.length) {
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
    const newSlides: SlideVoteState[] = [];
    for (const t of room.targets) {
      const subsForTarget = room.submissions
        .filter((s) => s.targetId === t.id)
        .sort((a, b) => a.capturedAt - b.capturedAt);

      for (const sub of subsForTarget) {
        const subAuthor = room.players.find((p) => p.id === sub.playerId);
        const seedAnnotations: SlideAnnotation[] = (sub.initialAnnotations || []).map((a) => ({
          id: uid(),
          authorId: sub.playerId,
          authorName: subAuthor?.name || 'Игрок',
          authorColor: subAuthor?.avatarColor || AVATAR_GRADIENTS[0],
          kind: a.kind,
          x1: a.x1,
          y1: a.y1,
          ...(typeof a.x2 === 'number' && typeof a.y2 === 'number' ? { x2: a.x2, y2: a.y2 } : {}),
          createdAt: sub.capturedAt
        }));
        newSlides.push({
          slideId: uid(),
          submissionId: sub.id,
          targetId: t.id,
          playerId: sub.playerId,
          votes: {},
          mvpVoters: [],
          annotations: seedAnnotations,
          sharedView: { zoom: 1, panX: 0, panY: 0 }
        });
      }
    }

    room.slides = newSlides;
    if (newSlides.length === 0) {
      this.finalizeResults(room);
      return;
    }

    room.currentSlideIndex = 0;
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
    if (slide.playerId === ctx.player.id) return null;

    if (value === null) {
      delete slide.votes[ctx.player.id];
    } else {
      slide.votes[ctx.player.id] = value;
    }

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
    if (slide.playerId === ctx.player.id) return null;

    const alreadyVotedThis = slide.mvpVoters.includes(ctx.player.id);
    for (const s of ctx.room.slides) {
      if (s.targetId === slide.targetId) {
        s.mvpVoters = s.mvpVoters.filter((id) => id !== ctx.player.id);
      }
    }
    if (!alreadyVotedThis) {
      slide.mvpVoters.push(ctx.player.id);
      if (!slide.votes[ctx.player.id]) {
        slide.votes[ctx.player.id] = 'up';
      }
    }

    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  addSlideAnnotation(
    socketId: string,
    payload: {
      slideId: string;
      kind: 'arrow' | 'pin';
      x1: number;
      y1: number;
      x2?: number;
      y2?: number;
    }
  ): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.phase !== 'voting') return null;
    const slide = ctx.room.slides.find((s) => s.slideId === payload.slideId);
    if (!slide) return null;

    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
    if (!Number.isFinite(payload.x1) || !Number.isFinite(payload.y1)) return null;

    const ann: SlideAnnotation = {
      id: uid(),
      authorId: ctx.player.id,
      authorName: ctx.player.name,
      authorColor: ctx.player.avatarColor,
      kind: payload.kind === 'arrow' ? 'arrow' : 'pin',
      x1: clamp01(payload.x1),
      y1: clamp01(payload.y1),
      ...(payload.kind === 'arrow' &&
      typeof payload.x2 === 'number' &&
      typeof payload.y2 === 'number' &&
      Number.isFinite(payload.x2) &&
      Number.isFinite(payload.y2)
        ? { x2: clamp01(payload.x2), y2: clamp01(payload.y2) }
        : {}),
      createdAt: Date.now()
    };

    if (!Array.isArray(slide.annotations)) slide.annotations = [];
    if (slide.annotations.length >= 30) {
      slide.annotations.shift();
    }
    slide.annotations.push(ann);
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  clearSlideAnnotations(socketId: string, slideId: string, onlyMine = false): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.phase !== 'voting') return null;
    const slide = ctx.room.slides.find((s) => s.slideId === slideId);
    if (!slide || !Array.isArray(slide.annotations)) return null;

    const isHost = ctx.room.hostId === ctx.player.id;
    if (onlyMine || !isHost) {
      slide.annotations = slide.annotations.filter((a) => a.authorId !== ctx.player.id);
    } else {
      slide.annotations = [];
    }
    ctx.room.lastActivityAt = Date.now();
    return ctx.room;
  }

  setSlideView(
    socketId: string,
    payload: { slideId: string; zoom: number; panX: number; panY: number }
  ): RoomState | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx || ctx.room.phase !== 'voting') return null;
    if (ctx.room.hostId !== ctx.player.id) return null;
    const slide = ctx.room.slides.find((s) => s.slideId === payload.slideId);
    if (!slide) return null;

    const zoom = Number.isFinite(payload.zoom) ? Math.max(1, Math.min(4, Math.round(payload.zoom * 100) / 100)) : 1;
    const panX = Number.isFinite(payload.panX) ? Math.max(-1, Math.min(1, payload.panX)) : 0;
    const panY = Number.isFinite(payload.panY) ? Math.max(-1, Math.min(1, payload.panY)) : 0;

    const view: SlideViewState = zoom <= 1 ? { zoom: 1, panX: 0, panY: 0 } : { zoom, panX, panY };
    slide.sharedView = view;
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

    this.finalizeResults(room);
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

  private finalizeResults(room: RoomState): void {
    const soloMode = room.players.length <= 1;
    const stats = new Map<
      string,
      {
        accepted: number;
        bingoLines: number[][];
        mvp: number;
        elapsedSum: number;
        subCount: number;
        acceptedTargetIds: Set<string>;
      }
    >();

    for (const p of room.players) {
      stats.set(p.id, {
        accepted: 0,
        bingoLines: [],
        mvp: 0,
        elapsedSum: 0,
        subCount: 0,
        acceptedTargetIds: new Set()
      });
    }

    const slideAccepted = new Map<string, boolean>();
    for (const slide of room.slides) {
      const vals = Object.values(slide.votes);
      const ups = vals.filter((v) => v === 'up').length;
      const downs = vals.filter((v) => v === 'down').length;
      const accepted = soloMode ? true : ups > 0 && ups >= downs;
      slideAccepted.set(slide.submissionId, accepted);

      const st = stats.get(slide.playerId);
      const sub = room.submissions.find((s) => s.id === slide.submissionId);
      if (st) {
        if (accepted) {
          st.accepted += 1;
          st.acceptedTargetIds.add(slide.targetId);
        }
        if (sub) {
          st.elapsedSum += sub.elapsedSec;
          st.subCount += 1;
        }
      }
    }

    // Bingo completed lines (+2 per accepted line!)
    let bingoBoard: BingoCellResult[] | undefined;
    if (room.settings.mode === 'bingo') {
      const size = room.settings.bingoSize;
      const winningLines = getBingoWinningLines(size);
      const winningCellIndices = new Set<number>();

      for (const p of room.players) {
        const st = stats.get(p.id);
        if (!st) continue;
        const acceptedIdxSet = new Set<number>();
        room.targets.slice(0, size * size).forEach((t, idx) => {
          if (st.acceptedTargetIds.has(t.id)) acceptedIdxSet.add(idx);
        });
        for (const line of winningLines) {
          if (line.every((cellIdx) => acceptedIdxSet.has(cellIdx))) {
            st.bingoLines.push(line);
            line.forEach((cellIdx) => winningCellIndices.add(cellIdx));
          }
        }
      }

      bingoBoard = room.targets.slice(0, size * size).map((t, idx) => {
        const subs = room.submissions.filter((s) => s.targetId === t.id);
        const acceptedPlayerIds = subs
          .filter((s) => slideAccepted.get(s.id))
          .map((s) => s.playerId);

        if (room.settings.bingoLockout) {
          const single = subs[0];
          const isAcc = single ? Boolean(slideAccepted.get(single.id)) : false;
          return {
            index: idx,
            targetId: t.id,
            targetText: t.text,
            shortLabel: t.shortLabel,
            ownerId: single ? single.playerId : null,
            status: !single ? 'empty' : isAcc ? 'accepted' : 'burned',
            acceptedPlayerIds,
            inWinningLine: isAcc && winningCellIndices.has(idx)
          };
        }

        return {
          index: idx,
          targetId: t.id,
          targetText: t.text,
          shortLabel: t.shortLabel,
          ownerId: acceptedPlayerIds[0] ?? null,
          status: acceptedPlayerIds.length > 0 ? 'accepted' : subs.length > 0 ? 'burned' : 'empty',
          acceptedPlayerIds,
          inWinningLine: acceptedPlayerIds.length > 0 && winningCellIndices.has(idx)
        };
      });
    }

    // MVP award per target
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
        const st = stats.get(p.id) || {
          accepted: 0,
          bingoLines: [],
          mvp: 0,
          elapsedSum: 0,
          subCount: 0,
          acceptedTargetIds: new Set<string>()
        };
        const bingoLinesCount = st.bingoLines.length;
        const bingoLineBonus = bingoLinesCount * 2;
        const totalPoints = st.accepted + bingoLineBonus + st.mvp;
        return {
          playerId: p.id,
          name: p.name,
          avatarColor: p.avatarColor,
          acceptedCount: st.accepted,
          bingoLinesCount,
          bingoLineBonus,
          bingoLines: st.bingoLines,
          mvpCount: st.mvp,
          totalPoints,
          avgElapsedSec: st.subCount > 0 ? Math.round(st.elapsedSum / st.subCount) : 9999,
          rank: 1
        };
      })
      .sort((a, b) => {
        if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
        if (b.bingoLinesCount !== a.bingoLinesCount) return b.bingoLinesCount - a.bingoLinesCount;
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
      slides: room.slides,
      ...(room.settings.mode === 'bingo'
        ? {
            bingoSize: room.settings.bingoSize,
            bingoLockout: room.settings.bingoLockout,
            bingoBoard
          }
        : {})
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
    room.huntStartedAt = null;
    room.huntEndsAt = null;
    room.fastFinishTriggeredBy = null;
    room.submissions = [];
    room.slides = [];
    room.currentSlideIndex = 0;
    room.slideRevealed = false;
    room.results = null;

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
