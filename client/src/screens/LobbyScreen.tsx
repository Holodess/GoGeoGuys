import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Dices,
  Globe,
  HelpCircle,
  LayoutGrid,
  Lightbulb,
  List,
  LogOut,
  Plus,
  Send,
  Sparkles,
  X
} from 'lucide-react';
import { BingoSize, PackId, RoomSettings, RoomState, ThemeMode } from '../types';
import { GEO_COUNTRIES, GEO_REGIONS, getGeoLabel, TARGET_PACKS } from '../lib/geoCatalog';
import { Avatar } from '../components/Avatar';
import { ThemeToggle } from '../components/ThemeToggle';
import { HowToPlayModal } from '../components/HowToPlayModal';

interface LobbyScreenProps {
  room: RoomState;
  playerId: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLeave: () => void;
  onToggleReady: () => void;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onRollCountry: () => void;
  onApplyPack: (packId: PackId) => void;
  onFillBingoRandom: () => void;
  onTrimBingoTargets: () => void;
  onAddTarget: (text: string, slotIndex?: number) => void;
  onAddRandomTarget: (slotIndex?: number) => void;
  onRemoveTarget: (targetId: string) => void;
  onSuggestIdea: (text: string) => void;
  onReviewIdea: (ideaId: string, decision: 'accept' | 'reject') => void;
  onStartGame: () => void;
  error: string | null;
}

function pluralRu(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return `${n} ${one}`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} ${few}`;
  return `${n} ${many}`;
}

function SwitchControl({
  checked,
  disabled,
  isDark,
  label,
  onClick
}: {
  checked: boolean;
  disabled?: boolean;
  isDark: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`w-9 h-5 rounded-full p-0.5 flex items-center shrink-0 transition-colors ${
        disabled ? 'cursor-default opacity-65' : 'cursor-pointer'
      } ${checked ? 'bg-emerald-500 justify-end' : isDark ? 'bg-white/15 justify-start' : 'bg-slate-300 justify-start'}`}
    >
      <span className="w-4 h-4 rounded-full bg-white shadow-sm block" />
    </button>
  );
}

export function LobbyScreen({
  room,
  playerId,
  theme,
  onToggleTheme,
  onLeave,
  onToggleReady,
  onUpdateSettings,
  onRollCountry,
  onApplyPack,
  onFillBingoRandom,
  onTrimBingoTargets,
  onAddTarget,
  onAddRandomTarget,
  onRemoveTarget,
  onSuggestIdea,
  onReviewIdea,
  onStartGame,
  error
}: LobbyScreenProps) {
  const [newTarget, setNewTarget] = useState('');
  const [ideaText, setIdeaText] = useState('');
  const [copied, setCopied] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const isDark = theme === 'dark';
  const isHost = room.hostId === playerId;
  const me = room.players.find((p) => p.id === playerId);
  const pendingIdeas = room.ideas.filter((i) => i.status === 'pending');
  const myIdeas = room.ideas.filter((i) => i.authorId === playerId);

  const { settings } = room;
  const isBingo = settings.mode === 'bingo';
  const bingoNeed = settings.bingoSize * settings.bingoSize;
  const targetsById = new Map(room.targets.map((t) => [t.id, t]));
  const bingoSlots: (string | null)[] = Array.from(
    { length: bingoNeed },
    (_, i) => room.bingoSlots?.[i] ?? null
  );
  const filledSlotCount = bingoSlots.filter((id) => id && targetsById.has(id)).length;
  const targetsReady = isBingo
    ? filledSlotCount === bingoNeed && room.targets.length === bingoNeed
    : room.targets.length > 0;

  const inviteUrl = `${window.location.origin}/?room=${encodeURIComponent(room.code)}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt('Скопируйте ссылку-приглашение:', inviteUrl);
    }
  };

  const handleAddTargetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTarget.trim()) return;
    onAddTarget(newTarget.trim());
    setNewTarget('');
  };

  const handleSuggestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ideaText.trim()) return;
    onSuggestIdea(ideaText.trim());
    setIdeaText('');
  };

  const handlePackClick = (packId: PackId) => {
    onApplyPack(packId);
  };

  const gridColsClass =
    settings.bingoSize === 2
      ? 'grid-cols-2'
      : settings.bingoSize === 4
        ? 'grid-cols-2 sm:grid-cols-4'
        : 'grid-cols-2 sm:grid-cols-3';

  const cellMinHeightClass =
    settings.bingoSize === 2 ? 'min-h-[104px]' : settings.bingoSize === 4 ? 'min-h-[76px]' : 'min-h-[90px]';

  return (
    <div className="app-bg px-4 py-5 sm:px-6">
      <div className="app-container mx-auto space-y-4">
        {/* UNIFIED COMPACT ROOM HEADER (generous breathing room) */}
        <header className="glass-panel px-5 py-3.5 flex flex-wrap items-center justify-between gap-3.5">
          <div className="flex flex-wrap items-center gap-3.5 min-w-0">
            <button
              type="button"
              onClick={onLeave}
              className="btn-glass p-2 inline-flex items-center justify-center shrink-0"
              aria-label="Выйти из комнаты"
              title="Выйти из комнаты"
            >
              <LogOut className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 shrink-0">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  isDark ? 'bg-amber-400/15 text-amber-400 border border-amber-400/30' : 'btn-primary'
                }`}
              >
                <Globe className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <div className="font-extrabold text-[15px] tracking-tight leading-none">GoGeoGuys</div>
                <div className="text-[12.5px] font-mono-num text-[var(--text-muted)] leading-none">
                  #{room.code} • {isHost ? 'Хост' : 'Игрок'}
                </div>
              </div>
            </div>

            {/* Live Players Pills */}
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {room.players.map((p) => {
                const pIsHost = p.id === room.hostId;
                const pIsMe = p.id === playerId;
                return (
                  <div
                    key={p.id}
                    className="sub-panel pl-1.5 pr-2.5 py-1 rounded-full inline-flex items-center gap-1.5 text-xs"
                    title={pIsHost ? 'Ведущий' : p.ready ? 'Готов к игре' : 'Не готов'}
                  >
                    <Avatar name={p.name} color={p.avatarColor} size="xs" />
                    <span className="font-semibold max-w-[110px] truncate">
                      {p.name}
                      {pIsMe ? ' (вы)' : ''}
                    </span>
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ background: pIsHost || p.ready ? '#10B981' : '#F59E0B' }}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="btn-glass px-3 py-2 text-xs inline-flex items-center gap-1.5"
              title="Инструкция — как играть"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Как играть</span>
            </button>
            <button
              type="button"
              onClick={handleCopyInvite}
              className="btn-glass px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Скопировано' : 'Пригласить'}</span>
            </button>

            {isHost ? (
              <button
                type="button"
                onClick={onStartGame}
                disabled={!targetsReady}
                className="btn-primary px-5 py-2.5 text-[12.5px] inline-flex items-center gap-2"
              >
                <span>Начать охоту</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              me && (
                <button
                  type="button"
                  onClick={onToggleReady}
                  className={`px-4 py-2.5 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    me.ready ? 'btn-vote-up-active' : 'btn-primary'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{me.ready ? 'Вы готовы' : 'Я готов'}</span>
                </button>
              )
            )}

            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </header>

        {error && (
          <div
            className={`px-4 py-2.5 rounded-2xl text-xs font-medium ${
              isDark
                ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                : 'bg-rose-50 text-rose-700 border border-rose-200'
            }`}
          >
            {error}
          </div>
        )}

        {/* 2-COLUMN WORKSPACE: LEFT (5/12) = 1. Match Rules | RIGHT (7/12) = 2. Targets / Bingo Grid + Friend Ideas */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT COLUMN (5 cols): STEP 1 — MATCH SETTINGS */}
          <section className="lg:col-span-5 glass-panel p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                    isDark ? 'bg-amber-400 text-slate-950' : 'bg-blue-600 text-white'
                  }`}
                >
                  1
                </span>
                <div className="space-y-1">
                  <h2 className="text-[17px] font-extrabold leading-none">Настройки матча</h2>
                  <p className="text-[13px] text-[var(--text-muted)] leading-snug">
                    {isHost ? 'Выберите режим, карту и время' : 'Параметры задаёт хост комнаты'}
                  </p>
                </div>
              </div>
            </div>

            {/* 2 Tactile Mode Cards */}
            <div className={`space-y-3 ${!isHost ? 'opacity-85 pointer-events-none' : ''}`}>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ mode: 'list' })}
                  aria-pressed={settings.mode === 'list'}
                  className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex flex-col gap-2 ${
                    settings.mode === 'list'
                      ? isDark
                        ? 'bg-amber-400/10 border-amber-400/60'
                        : 'bg-blue-50/90 border-blue-500/60'
                      : 'sub-panel hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-bold inline-flex items-center gap-1.5">
                      <List className="w-4 h-4 shrink-0" />
                      <span>Общий список</span>
                    </span>
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border ${
                        settings.mode === 'list'
                          ? isDark
                            ? 'bg-amber-400 border-amber-400 text-slate-950'
                            : 'bg-blue-600 border-blue-600 text-white'
                          : 'border-[var(--border-strong)]'
                      }`}
                    >
                      {settings.mode === 'list' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </span>
                  </div>
                  <span className="text-[13px] text-[var(--text-muted)] leading-snug">
                    Ищете любые цели в свободном порядке
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateSettings({ mode: 'bingo' })}
                  aria-pressed={settings.mode === 'bingo'}
                  className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex flex-col gap-2 ${
                    settings.mode === 'bingo'
                      ? isDark
                        ? 'bg-amber-400/10 border-amber-400/60'
                        : 'bg-blue-50/90 border-blue-500/60'
                      : 'sub-panel hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-bold inline-flex items-center gap-1.5">
                      <LayoutGrid className="w-4 h-4 shrink-0" />
                      <span>Бинго</span>
                    </span>
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border ${
                        settings.mode === 'bingo'
                          ? isDark
                            ? 'bg-amber-400 border-amber-400 text-slate-950'
                            : 'bg-blue-600 border-blue-600 text-white'
                          : 'border-[var(--border-strong)]'
                      }`}
                    >
                      {settings.mode === 'bingo' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </span>
                  </div>
                  <span className="text-[13px] text-[var(--text-muted)] leading-snug">
                    Сетка целей, каждая линия даёт +2 балла
                  </span>
                </button>
              </div>

              {/* Clean 2-row Bingo Sub-panel */}
              {isBingo && (
                <div className="sub-panel p-4 divide-y divide-[var(--border)]">
                  <div className="flex items-center justify-between gap-3 pb-3">
                    <span className="text-[13.5px] font-semibold">Размер поля</span>
                    <div
                      className={`inline-grid grid-cols-3 p-0.5 rounded-full ${
                        isDark ? 'bg-[#12151E] border border-white/[0.08]' : 'bg-slate-200/75'
                      }`}
                    >
                      {([2, 3, 4] as BingoSize[]).map((size) => (
                        <button
                          key={size}
                          type="button"
                          onClick={() => onUpdateSettings({ bingoSize: size })}
                          className={`px-3 py-1 rounded-full text-xs font-mono-num font-bold cursor-pointer transition ${
                            settings.bingoSize === size
                              ? isDark
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-white text-slate-900 shadow-sm'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {size}×{size}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3">
                    <div className="min-w-0 space-y-1">
                      <div className="text-[13.5px] font-semibold leading-snug">Захват клеток (Lockout)</div>
                      <div className="text-xs text-[var(--text-muted)] leading-snug">
                        Кто первый снял цель — забирает клетку себе
                      </div>
                    </div>
                    <SwitchControl
                      checked={settings.bingoLockout}
                      disabled={!isHost}
                      isDark={isDark}
                      label="Захват клеток"
                      onClick={() => onUpdateSettings({ bingoLockout: !settings.bingoLockout })}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Island 1: Geography & Challenges */}
            <div className={`sub-panel p-4 space-y-3.5 ${!isHost ? 'opacity-85 pointer-events-none' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13.5px] font-bold">Где ищем и челленджи</span>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold leading-none ${
                    settings.geoScope === 'world'
                      ? isDark
                        ? 'bg-white/[0.07] text-slate-300'
                        : 'bg-slate-200/70 text-slate-700'
                      : isDark
                        ? 'bg-amber-400/15 text-amber-300'
                        : 'bg-blue-50 text-blue-700'
                  }`}
                >
                  {getGeoLabel(settings)}
                </span>
              </div>

              <div
                className={`grid grid-cols-3 p-1 rounded-full ${
                  isDark ? 'bg-[#12151E] border border-white/[0.08]' : 'bg-slate-200/70'
                }`}
              >
                {(
                  [
                    { id: 'world', label: 'Вся планета' },
                    { id: 'country', label: 'Одна страна' },
                    { id: 'region', label: 'Регион' }
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdateSettings({ geoScope: item.id })}
                    className={`py-1.5 px-2 rounded-full text-xs font-semibold cursor-pointer transition ${
                      settings.geoScope === item.id
                        ? isDark
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'bg-white text-slate-900 shadow-sm font-bold'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Direct Country Dropdown + Random Roll Button */}
              {settings.geoScope === 'country' && (
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Выбор страны"
                    value={settings.geoCountryCode || 'JP'}
                    onChange={(e) => onUpdateSettings({ geoCountryCode: e.target.value })}
                    className="app-input flex-1 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    {GEO_COUNTRIES.map((c) => (
                      <option
                        key={c.code}
                        value={c.code}
                        className={isDark ? 'bg-[#171b24] text-slate-100' : 'bg-white text-slate-900'}
                      >
                        {c.flag} {c.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={onRollCountry}
                    className="btn-glass px-3 py-2 text-xs inline-flex items-center gap-1.5 shrink-0"
                    title="Выбрать случайную страну"
                  >
                    <Dices className="w-3.5 h-3.5" />
                    <span>Случайная</span>
                  </button>
                </div>
              )}

              {/* Region Chips */}
              {settings.geoScope === 'region' && (
                <div className="flex flex-wrap gap-1.5">
                  {GEO_REGIONS.map((reg) => {
                    const active = settings.geoRegion === reg.id;
                    return (
                      <button
                        key={reg.id}
                        type="button"
                        onClick={() => onUpdateSettings({ geoRegion: reg.id })}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition border ${
                          active
                            ? isDark
                              ? 'bg-amber-400/15 text-amber-300 border-amber-400/40'
                              : 'bg-blue-50 text-blue-700 border-blue-300'
                            : isDark
                              ? 'bg-white/[0.04] text-slate-300 border-white/[0.08] hover:bg-white/[0.08]'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {reg.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Challenges (comfortable breathing room between title & subtitle) */}
              <div className="space-y-3.5 pt-1">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-[13.5px] font-semibold leading-snug">Без столиц</div>
                    <div className="text-xs text-[var(--text-muted)] leading-snug">
                      Ищем только в обычных городах и провинции
                    </div>
                  </div>
                  <SwitchControl
                    checked={settings.challengeNoCapitals}
                    disabled={!isHost}
                    isDark={isDark}
                    label="Без столиц"
                    onClick={() => onUpdateSettings({ challengeNoCapitals: !settings.challengeNoCapitals })}
                  />
                </div>

                {settings.geoScope !== 'country' && (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="text-[13.5px] font-semibold leading-snug">Новая страна для каждой цели</div>
                      <div className="text-xs text-[var(--text-muted)] leading-snug">
                        Нельзя сдавать два кадра из одной страны
                      </div>
                    </div>
                    <SwitchControl
                      checked={settings.challengeUniqueCountries}
                      disabled={!isHost}
                      isDark={isDark}
                      label="Новая страна для каждой цели"
                      onClick={() =>
                        onUpdateSettings({ challengeUniqueCountries: !settings.challengeUniqueCountries })
                      }
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Island 2: Timer & Voting Options */}
            <div className={`sub-panel p-4 space-y-3.5 ${!isHost ? 'opacity-85 pointer-events-none' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13.5px] font-bold">Время и оценка</span>
                <span className="text-[13px] font-mono-num font-bold text-[var(--text-muted)]">
                  {settings.timerMinutes} мин
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[5, 10, 15, 20].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onUpdateSettings({ timerMinutes: m })}
                    className={`px-3 py-1.5 rounded-full text-xs font-mono-num font-bold cursor-pointer transition border ${
                      settings.timerMinutes === m
                        ? isDark
                          ? 'bg-amber-400 text-slate-950 border-amber-400'
                          : 'bg-blue-600 text-white border-blue-600'
                        : isDark
                          ? 'bg-[#12151E] text-slate-300 border-white/[0.08] hover:border-white/20'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {m} мин
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={60}
                  disabled={!isHost}
                  aria-label="Своё время в минутах"
                  value={settings.timerMinutes}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!Number.isNaN(val)) onUpdateSettings({ timerMinutes: val });
                  }}
                  className="app-input w-14 px-2 py-1.5 rounded-xl text-xs font-mono-num font-bold text-center"
                />
              </div>

              <div className="space-y-3.5 pt-1">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-[13.5px] font-semibold leading-snug flex items-center gap-1.5 flex-wrap">
                      <span>После 1-го финиша оставить</span>
                      {settings.fastFinishEnabled && (
                        <input
                          type="number"
                          min={1}
                          max={15}
                          disabled={!isHost}
                          aria-label="Минут после первого финиша"
                          value={settings.fastFinishMinutes}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            if (!Number.isNaN(val)) onUpdateSettings({ fastFinishMinutes: val });
                          }}
                          className="app-input w-11 px-1.5 py-0.5 rounded-lg text-xs font-mono-num font-bold text-center"
                        />
                      )}
                      <span>{settings.fastFinishEnabled ? 'мин' : `${settings.fastFinishMinutes} мин`}</span>
                    </div>
                    <div className="text-xs text-[var(--text-muted)] leading-snug">
                      Ускоряет концовку, когда первый игрок всё нашёл
                    </div>
                  </div>
                  <SwitchControl
                    checked={settings.fastFinishEnabled}
                    disabled={!isHost}
                    isDark={isDark}
                    label="Ускорение после первого финиша"
                    onClick={() => onUpdateSettings({ fastFinishEnabled: !settings.fastFinishEnabled })}
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-[13.5px] font-semibold leading-snug">Анонимная оценка кадров</div>
                    <div className="text-xs text-[var(--text-muted)] leading-snug">
                      Имена авторов скрыты до голосования
                    </div>
                  </div>
                  <SwitchControl
                    checked={settings.anonymousVoting}
                    disabled={!isHost}
                    isDark={isDark}
                    label="Анонимная оценка"
                    onClick={() => onUpdateSettings({ anonymousVoting: !settings.anonymousVoting })}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* RIGHT COLUMN (7 cols): STEP 2 — TARGETS + FRIEND IDEAS */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <section className="glass-panel p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                      targetsReady
                        ? 'bg-emerald-500 text-white'
                        : isDark
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-blue-600 text-white'
                    }`}
                  >
                    {targetsReady ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : '2'}
                  </span>
                  <div className="space-y-1">
                    <h2 className="text-[17px] font-extrabold leading-none">
                      {isBingo ? `Поле Бинго ${settings.bingoSize}×${settings.bingoSize}` : 'Список целей'}{' '}
                      <span className="font-mono-num text-[15px] font-semibold text-[var(--text-muted)]">
                        {isBingo ? `${Math.min(room.targets.length, bingoNeed)}/${bingoNeed}` : `(${room.targets.length})`}
                      </span>
                    </h2>
                    <p className="text-[13px] text-[var(--text-muted)] leading-snug">
                      {isHost
                        ? 'Выберите готовый пак в 1 клик или добавьте свои цели'
                        : 'Финальный набор собирает хост — вы можете предложить идеи ниже'}
                    </p>
                  </div>
                </div>

                {isHost && (
                  <button
                    type="button"
                    onClick={() => onAddRandomTarget()}
                    disabled={room.targets.length >= 50}
                    className="btn-glass px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
                    title={
                      room.activePackId
                        ? `Добавить случайную цель из пака «${TARGET_PACKS.find((p) => p.id === room.activePackId)?.label || ''}»`
                        : 'Добавить случайную цель'
                    }
                  >
                    <Dices className="w-3.5 h-3.5" />
                    <span>+ Случайная</span>
                  </button>
                )}
              </div>

              {/* 1-Click Thematic Packs (Host) */}
              {isHost && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {TARGET_PACKS.map((pack) => {
                    const isActive = room.activePackId === pack.id;
                    return (
                      <button
                        key={pack.id}
                        type="button"
                        onClick={() => handlePackClick(pack.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition border ${
                          isActive
                            ? isDark
                              ? 'bg-amber-400/15 text-amber-300 border-amber-400/40'
                              : 'bg-blue-50 text-blue-700 border-blue-300'
                            : isDark
                              ? 'bg-white/[0.04] text-slate-200 border-white/[0.08] hover:bg-white/[0.09]'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                        title={`Заполнить набор из пака «${pack.label}»`}
                      >
                        <span>{pack.emoji}</span>
                        <span>{pack.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Bingo Grid Mismatch Validation Banner */}
              {isBingo && room.targets.length !== bingoNeed && (
                <div
                  className={`rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-xs border ${
                    isDark
                      ? 'bg-amber-400/10 border-amber-400/30 text-amber-100'
                      : 'bg-blue-50/90 border-blue-200 text-slate-800'
                  }`}
                >
                  {room.targets.length < bingoNeed ? (
                    <>
                      <span>
                        Для сетки <b className="font-mono-num">{settings.bingoSize}×{settings.bingoSize}</b> не хватает{' '}
                        <b>{pluralRu(bingoNeed - room.targets.length, 'цели', 'целей', 'целей')}</b>.
                      </span>
                      {isHost && (
                        <button
                          type="button"
                          onClick={onFillBingoRandom}
                          className="btn-glass px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Добить случайными (+{bingoNeed - room.targets.length})</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <span>
                        Целей больше сетки <b className="font-mono-num">{settings.bingoSize}×{settings.bingoSize}</b> на{' '}
                        {room.targets.length - bingoNeed} (сейчас {room.targets.length}).
                      </span>
                      {isHost && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={onTrimBingoTargets}
                            className="btn-glass px-3 py-1.5 text-xs"
                          >
                            Оставить {bingoNeed}
                          </button>
                          {settings.bingoSize < 4 && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateSettings({ bingoSize: room.targets.length <= 9 ? 3 : 4 })
                              }
                              className="btn-glass px-3 py-1.5 text-xs font-mono-num"
                            >
                              Сетка {room.targets.length <= 9 ? '3×3' : '4×4'}
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Targets: Spacious Bingo Grid (Fixed Slots — deleting never shifts neighbors!) OR Clean List */}
              {isBingo ? (
                <div className={`grid ${gridColsClass} gap-2.5`}>
                  {bingoSlots.map((slotId, idx) => {
                    const t = slotId ? targetsById.get(slotId) : undefined;
                    if (t) {
                      return (
                        <div
                          key={`slot-${idx}-${t.id}`}
                          className={`sub-panel p-3.5 ${cellMinHeightClass} flex flex-col justify-between gap-2`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-mono-num font-bold text-[var(--text-muted)]">
                              #{idx + 1}
                            </span>
                            {isHost && (
                              <button
                                type="button"
                                onClick={() => onRemoveTarget(t.id)}
                                className="p-0.5 rounded-full text-[var(--text-muted)] hover:text-rose-500 cursor-pointer transition"
                                aria-label="Удалить цель"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="text-[13px] font-semibold leading-snug line-clamp-3" title={t.text}>
                            {t.text}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <button
                        key={`empty-${idx}`}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onAddRandomTarget(idx)}
                        className={`rounded-2xl border border-dashed p-3.5 ${cellMinHeightClass} flex flex-col items-center justify-center gap-1 text-xs font-semibold transition ${
                          isHost ? 'cursor-pointer' : 'cursor-default opacity-60'
                        } ${
                          isDark
                            ? 'border-white/20 text-slate-400 hover:border-amber-400/50 hover:text-amber-300'
                            : 'border-slate-300 text-slate-500 hover:border-blue-400 hover:text-blue-600'
                        }`}
                      >
                        <Plus className="w-4 h-4" />
                        <span>Добавить</span>
                      </button>
                    );
                  })}
                </div>
              ) : room.targets.length === 0 ? (
                <div className="sub-panel px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                  Список пуст — выберите тематический пак выше или добавьте свою цель
                </div>
              ) : (
                <div
                  className={`divide-y rounded-2xl overflow-hidden ${
                    isDark
                      ? 'divide-white/[0.06] bg-[#131720] border border-white/[0.07]'
                      : 'divide-slate-200/70 bg-white/85 border border-slate-200/80'
                  }`}
                >
                  {room.targets.map((t, idx) => (
                    <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-5 text-xs font-mono-num font-bold shrink-0 ${
                            isDark ? 'text-amber-400' : 'text-blue-600'
                          }`}
                        >
                          {idx + 1}.
                        </span>
                        <span className="text-sm font-medium truncate">{t.text}</span>
                      </div>
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => onRemoveTarget(t.id)}
                          className="p-1 rounded-full text-[var(--text-muted)] hover:text-rose-500 cursor-pointer transition shrink-0"
                          aria-label="Удалить цель"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Add Custom Target (Host) */}
              {isHost && (
                <form onSubmit={handleAddTargetSubmit} className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={80}
                    value={newTarget}
                    onChange={(e) => setNewTarget(e.target.value)}
                    placeholder="Впишите свою цель (например: жёлтое такси)..."
                    className="app-input flex-1 px-4 py-2.5 rounded-full text-xs"
                  />
                  <button
                    type="submit"
                    disabled={!newTarget.trim() || room.targets.length >= 50}
                    className="btn-glass px-4 py-2.5 text-xs inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Добавить</span>
                  </button>
                </form>
              )}
            </section>

            {/* FRIEND IDEAS — Always visible right below Targets! */}
            <section className="glass-panel p-5 space-y-3">
              {isHost ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[15px] font-bold inline-flex items-center gap-1.5">
                      <Lightbulb className="w-4 h-4 text-amber-400" />
                      <span>Идеи друзей</span>
                    </span>
                    <span className="text-[13px] text-[var(--text-muted)]">
                      {pluralRu(pendingIdeas.length, 'предложение', 'предложения', 'предложений')}
                    </span>
                  </div>

                  {pendingIdeas.length === 0 ? (
                    <div className="text-[13px] text-[var(--text-muted)] py-1.5">
                      Пока нет новых предложений — друзья могут накидывать идеи прямо со своих экранов.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {pendingIdeas.map((idea) => (
                        <div
                          key={idea.id}
                          className="sub-panel p-3 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 leading-snug">
                            <div className="text-xs font-bold truncate" title={idea.text}>
                              {idea.text}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)]">от {idea.authorName}</div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onReviewIdea(idea.id, 'accept')}
                              className="w-7 h-7 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center cursor-pointer transition"
                              aria-label={`Принять идею ${idea.text}`}
                              title="Добавить в список"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onReviewIdea(idea.id, 'reject')}
                              className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition ${
                                isDark
                                  ? 'bg-white/10 text-rose-400 hover:bg-rose-500 hover:text-white'
                                  : 'bg-rose-50 text-rose-500 hover:bg-rose-500 hover:text-white'
                              }`}
                              aria-label={`Отклонить идею ${idea.text}`}
                              title="Отклонить"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold inline-flex items-center gap-1.5">
                      <Lightbulb className="w-4 h-4 text-amber-400" />
                      <span>Предложить идею хосту</span>
                    </span>
                  </div>

                  <form onSubmit={handleSuggestSubmit} className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={80}
                      value={ideaText}
                      onChange={(e) => setIdeaText(e.target.value)}
                      placeholder="Что ещё поищем на карте?"
                      className="app-input flex-1 px-4 py-2.5 rounded-full text-xs"
                    />
                    <button
                      type="submit"
                      disabled={!ideaText.trim()}
                      className="btn-primary px-4 py-2.5 text-xs inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Отправить</span>
                    </button>
                  </form>

                  {myIdeas.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                      {myIdeas.slice(-4).map((idea) => (
                        <div
                          key={idea.id}
                          className="sub-panel px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="truncate font-medium">{idea.text}</span>
                          <span
                            className={`shrink-0 font-semibold ${
                              idea.status === 'accepted'
                                ? 'text-emerald-500'
                                : idea.status === 'rejected'
                                  ? 'text-rose-400'
                                  : 'text-amber-400'
                            }`}
                          >
                            {idea.status === 'accepted'
                              ? 'Принято'
                              : idea.status === 'rejected'
                                ? 'Отклонено'
                                : 'Ждёт'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        </div>
      </div>

      <HowToPlayModal open={showGuide} theme={theme} onClose={() => setShowGuide(false)} />
    </div>
  );
}
