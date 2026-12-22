import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Globe,
  HelpCircle,
  Lightbulb,
  LogOut,
  Plus,
  Send,
  Shuffle,
  X
} from 'lucide-react';
import { RoomSettings, RoomState, ThemeMode } from '../types';
import { Avatar } from '../components/Avatar';
import { ThemeToggle } from '../components/ThemeToggle';

interface LobbyScreenProps {
  room: RoomState;
  playerId: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLeave: () => void;
  onToggleReady: () => void;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onAddTarget: (text: string) => void;
  onAddRandomTarget: () => void;
  onRemoveTarget: (targetId: string) => void;
  onSuggestIdea: (text: string) => void;
  onReviewIdea: (ideaId: string, decision: 'accept' | 'reject') => void;
  onStartGame: () => void;
  error: string | null;
}

export function LobbyScreen({
  room,
  playerId,
  theme,
  onToggleTheme,
  onLeave,
  onToggleReady,
  onUpdateSettings,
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

  const isDark = theme === 'dark';
  const isHost = room.hostId === playerId;
  const me = room.players.find((p) => p.id === playerId);
  const pendingIdeas = room.ideas.filter((i) => i.status === 'pending');
  const myIdeas = room.ideas.filter((i) => i.authorId === playerId);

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

  const modeHint =
    room.settings.mode === 'list'
      ? 'Все цели доступны сразу под один общий таймер. Игроки ищут их в любом порядке.'
      : 'Ищем по одной цели за раунд: нашли или вышло время → сразу оцениваем, затем следующая цель.';

  return (
    <div className="app-bg px-4 py-5 sm:px-6">
      <div className="app-container mx-auto space-y-4">
        {/* Top Utility Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onLeave}
            className="btn-glass px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Выйти</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="text-xs text-[var(--text-muted)] hidden sm:inline">
              {isHost ? 'Вы — хост комнаты' : 'Ожидание запуска от хоста'}
            </span>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </div>

        {/* Main Bento Grid (Approved Structure from Variant #2) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* LEFT RAIL (3 cols): Brand + Players + Invite */}
          <aside className="lg:col-span-3 glass-panel p-4 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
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
                    <div className="text-xs font-mono-num text-[var(--text-muted)]">#{room.code}</div>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    isHost
                      ? isDark
                        ? 'bg-amber-400/15 text-amber-300'
                        : 'bg-blue-50 text-blue-700'
                      : isDark
                        ? 'bg-white/[0.08] text-slate-300'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {isHost ? 'Хост' : 'Игрок'}
                </span>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--text-muted)] px-1">
                  Игроки в комнате ({room.players.length})
                </div>
                {room.players.map((p) => {
                  const pIsHost = p.id === room.hostId;
                  const pIsMe = p.id === playerId;
                  return (
                    <div
                      key={p.id}
                      className="sub-panel px-2.5 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={p.name} color={p.avatarColor} size="md" />
                        <div className="leading-tight min-w-0">
                          <div className="text-xs font-bold truncate">
                            {p.name} {pIsMe ? '(вы)' : ''}
                          </div>
                          <div className="text-xs text-[var(--text-muted)]">
                            {pIsHost ? 'Ведущий' : p.ready ? 'Готов' : 'Ждём'}
                          </div>
                        </div>
                      </div>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ background: pIsHost || p.ready ? '#10B981' : '#F59E0B' }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              {!isHost && me && (
                <button
                  type="button"
                  onClick={onToggleReady}
                  className={`w-full py-2.5 px-3 rounded-full text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    me.ready ? 'btn-vote-up-active' : 'btn-primary'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{me.ready ? 'Вы готовы!' : 'Я готов к игре'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyInvite}
                className="btn-glass w-full py-2.5 px-3 text-xs inline-flex items-center justify-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Ссылка скопирована!' : 'Скопировать ссылку'}</span>
              </button>
            </div>
          </aside>

          {/* RIGHT WORKSPACE (9 cols) */}
          <div className="lg:col-span-9 flex flex-col gap-4">
            {/* TOP: Compact Vertical Target List */}
            <section className="glass-panel p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold leading-tight">Список целей ({room.targets.length})</h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    {isHost
                      ? 'Как хост, вы управляете списком и принимаете идеи друзей'
                      : 'Хост собирает финальный список — вы можете предложить свои идеи ниже'}
                  </p>
                </div>
                {isHost && (
                  <button
                    type="button"
                    onClick={onAddRandomTarget}
                    disabled={room.targets.length >= 50}
                    className="btn-glass px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Случайная цель</span>
                  </button>
                )}
              </div>

              {room.targets.length === 0 ? (
                <div className="sub-panel px-4 py-6 text-center text-xs text-[var(--text-muted)]">
                  Список пока пуст — добавьте хотя бы одну цель или нажмите «Случайная цель»
                </div>
              ) : (
                <div
                  className={`divide-y rounded-2xl overflow-hidden ${
                    isDark
                      ? 'divide-white/[0.06] bg-[#131720] border border-white/[0.07]'
                      : 'divide-slate-200/70 bg-white/80 border border-slate-200/80'
                  }`}
                >
                  {room.targets.map((t, idx) => (
                    <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-5 text-xs font-mono-num font-bold ${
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
                          className="p-1 rounded-full text-[var(--text-muted)] hover:text-rose-500 cursor-pointer transition"
                          aria-label="Удалить цель"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {isHost && (
                <form onSubmit={handleAddTargetSubmit} className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={80}
                    value={newTarget}
                    onChange={(e) => setNewTarget(e.target.value)}
                    placeholder="Добавить свою цель (например: жёлтое такси)..."
                    className="app-input flex-1 px-4 py-2 rounded-full text-xs"
                  />
                  <button
                    type="submit"
                    disabled={!newTarget.trim() || room.targets.length >= 50}
                    className="btn-glass px-4 py-2 text-xs inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Добавить</span>
                  </button>
                </form>
              )}
            </section>

            {/* BOTTOM ROW: Settings (7 cols) + Friend Ideas (5 cols) */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 flex-1">
              {/* SETTINGS PANEL */}
              <section className="md:col-span-7 glass-panel p-5 flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold">Настройки лобби</span>
                    <span className="text-xs text-[var(--text-muted)]">
                      {isHost ? 'Меняет только хост' : 'Только просмотр'}
                    </span>
                  </div>

                  {/* Mode Switcher + Tooltip */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-[var(--text-muted)]">Режим игры</span>
                      <span className="tip-wrap text-[var(--text-muted)] cursor-help">
                        <HelpCircle className="w-3.5 h-3.5" />
                        <span className="tip-box absolute left-0 bottom-6 w-64 p-3 rounded-2xl text-xs leading-snug z-30 shadow-xl bg-slate-900 text-slate-100 border border-white/15">
                          <b>Общий список:</b> все цели активны сразу под один общий таймер.
                          <br />
                          <br />
                          <b>По раундам:</b> ищете по одной цели за раунд и сразу оцениваете кадры.
                        </span>
                      </span>
                    </div>

                    <div
                      className={`grid grid-cols-2 p-1 rounded-full ${
                        isDark ? 'bg-[#12151E] border border-white/[0.08]' : 'bg-slate-200/70'
                      } ${!isHost ? 'opacity-85 pointer-events-none' : ''}`}
                    >
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ mode: 'list' })}
                        className={`py-2 px-3 rounded-full text-xs font-semibold cursor-pointer transition ${
                          room.settings.mode === 'list'
                            ? isDark
                              ? 'bg-amber-400 text-slate-950 font-bold'
                              : 'bg-white text-slate-900 shadow-sm font-bold'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        Общий список
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ mode: 'rounds' })}
                        className={`py-2 px-3 rounded-full text-xs font-semibold cursor-pointer transition ${
                          room.settings.mode === 'rounds'
                            ? isDark
                              ? 'bg-amber-400 text-slate-950 font-bold'
                              : 'bg-white text-slate-900 shadow-sm font-bold'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        По раундам
                      </button>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] leading-snug px-1">{modeHint}</p>
                  </div>

                  {/* Numeric Timer & Fast Finish Inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="sub-panel p-3 space-y-1.5">
                      <label className="text-xs font-semibold text-[var(--text-muted)] block">
                        {room.settings.mode === 'list' ? 'Общий таймер' : 'Время на раунд'}
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={60}
                          disabled={!isHost}
                          value={room.settings.timerMinutes}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            if (!Number.isNaN(val)) onUpdateSettings({ timerMinutes: val });
                          }}
                          className="app-input w-16 px-3 py-1.5 rounded-xl text-sm font-mono-num font-bold text-center disabled:opacity-75"
                        />
                        <span className="text-xs font-medium text-[var(--text-muted)]">минут</span>
                      </div>
                    </div>

                    <div className="sub-panel p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-muted)]">После 1-го финиша</span>
                        <button
                          type="button"
                          disabled={!isHost}
                          onClick={() =>
                            onUpdateSettings({ fastFinishEnabled: !room.settings.fastFinishEnabled })
                          }
                          className={`w-9 h-5 rounded-full p-0.5 transition flex items-center ${
                            isHost ? 'cursor-pointer' : 'cursor-default opacity-75'
                          } ${
                            room.settings.fastFinishEnabled
                              ? 'bg-emerald-500 justify-end'
                              : isDark
                                ? 'bg-white/15 justify-start'
                                : 'bg-slate-300 justify-start'
                          }`}
                          aria-label="Переключить ускорение таймера"
                        >
                          <span className="w-4 h-4 rounded-full bg-white shadow-sm block" />
                        </button>
                      </div>
                      <div
                        className={`flex items-center gap-2 ${
                          room.settings.fastFinishEnabled ? '' : 'opacity-40 pointer-events-none'
                        }`}
                      >
                        <span className="text-xs text-[var(--text-muted)]">оставить</span>
                        <input
                          type="number"
                          min={1}
                          max={15}
                          disabled={!isHost || !room.settings.fastFinishEnabled}
                          value={room.settings.fastFinishMinutes}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            if (!Number.isNaN(val)) onUpdateSettings({ fastFinishMinutes: val });
                          }}
                          className="app-input w-14 px-2 py-1.5 rounded-xl text-sm font-mono-num font-bold text-center disabled:opacity-75"
                        />
                        <span className="text-xs text-[var(--text-muted)]">мин</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Action Row */}
                <div className="space-y-2.5 pt-2 border-t border-[var(--border)]">
                  {error && (
                    <div className="text-xs font-medium text-rose-400">{error}</div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ anonymousVoting: !room.settings.anonymousVoting })}
                      className={`flex items-center gap-2 text-xs font-medium text-[var(--text-muted)] ${
                        isHost ? 'cursor-pointer' : 'cursor-default opacity-80'
                      }`}
                    >
                      <span
                        className={`w-8 h-4.5 rounded-full p-0.5 flex items-center transition ${
                          room.settings.anonymousVoting
                            ? 'bg-emerald-500 justify-end'
                            : isDark
                              ? 'bg-white/15 justify-start'
                              : 'bg-slate-300 justify-start'
                        }`}
                      >
                        <span className="w-3.5 h-3.5 rounded-full bg-white block shadow-sm" />
                      </span>
                      <span>Анонимная оценка</span>
                    </button>

                    {isHost ? (
                      <button
                        type="button"
                        onClick={onStartGame}
                        disabled={room.targets.length === 0}
                        className="btn-primary px-6 py-2.5 text-[12.5px] inline-flex items-center gap-2"
                      >
                        <span>Начать охоту</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <div className="text-xs font-medium text-[var(--text-muted)]">
                        Ждём, пока хост начнёт игру…
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* FRIEND IDEAS PANEL (Dual perspective: Host reviews, Player submits!) */}
              <section className="md:col-span-5 glass-panel p-5 flex flex-col justify-between gap-3">
                {isHost ? (
                  <>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold inline-flex items-center gap-1.5">
                          <Lightbulb className="w-4 h-4 text-amber-400" />
                          <span>Идеи друзей</span>
                        </span>
                        <span className="text-xs text-[var(--text-muted)]">{pendingIdeas.length} новых</span>
                      </div>

                      {pendingIdeas.length === 0 ? (
                        <div className="text-xs text-[var(--text-muted)] py-8 text-center">
                          Пока нет новых предложений от друзей
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                          {pendingIdeas.map((idea) => (
                            <div
                              key={idea.id}
                              className="sub-panel p-3 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0 leading-snug">
                                <div className="text-xs font-bold truncate">{idea.text}</div>
                                <div className="text-xs text-[var(--text-muted)]">от {idea.authorName}</div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onReviewIdea(idea.id, 'accept')}
                                  className="w-7 h-7 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center cursor-pointer transition"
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
                                  title="Отклонить"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] leading-relaxed">
                      Игроки могут накидывать варианты — вы решаете, что попадёт в матч.
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold inline-flex items-center gap-1.5">
                          <Lightbulb className="w-4 h-4 text-amber-400" />
                          <span>Предложить идею</span>
                        </span>
                      </div>

                      <form onSubmit={handleSuggestSubmit} className="space-y-2">
                        <input
                          type="text"
                          maxLength={80}
                          value={ideaText}
                          onChange={(e) => setIdeaText(e.target.value)}
                          placeholder="Что ещё поищем на карте?"
                          className="app-input w-full px-4 py-2.5 rounded-2xl text-xs"
                        />
                        <button
                          type="submit"
                          disabled={!ideaText.trim()}
                          className="btn-primary w-full py-2 px-4 text-[12.5px] inline-flex items-center justify-center gap-1.5"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Отправить хосту</span>
                        </button>
                      </form>

                      {myIdeas.length > 0 && (
                        <div className="space-y-1.5 pt-2">
                          <div className="text-xs font-semibold text-[var(--text-muted)]">Ваши предложения</div>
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
                    </div>

                    <div className="text-xs text-[var(--text-muted)] leading-relaxed">
                      Если хост одобрит вашу идею, она сразу появится в общем списке целей.
                    </div>
                  </>
                )}
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
