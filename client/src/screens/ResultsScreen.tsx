import {
  Check,
  Crown,
  Download,
  ExternalLink,
  Globe,
  Home,
  LayoutGrid,
  MapPin,
  Medal,
  RotateCcw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trophy
} from 'lucide-react';
import { RoomState, Submission, ThemeMode } from '../types';
import { getActiveRuleBadges } from '../lib/geoCatalog';
import { Avatar } from '../components/Avatar';
import { ThemeToggle } from '../components/ThemeToggle';
import { MapPin as GeoPin, WorldPinMap } from '../components/WorldPinMap';

interface ResultsScreenProps {
  room: RoomState;
  playerId: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onReturnToLobby: () => void;
  onLeave: () => void;
}

function pluralRu(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} ${one}`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} ${few}`;
  return `${n} ${many}`;
}

export function ResultsScreen({
  room,
  playerId,
  theme,
  onToggleTheme,
  onReturnToLobby,
  onLeave
}: ResultsScreenProps) {
  const isDark = theme === 'dark';
  const isHost = room.hostId === playerId;
  const results = room.results;

  if (!results) return null;

  const { standings, mvpAwards, submissions, slides, bingoSize, bingoLockout, bingoBoard } = results;
  const isBingo = Boolean(bingoBoard && bingoSize);
  const ruleBadges = getActiveRuleBadges(room.settings);

  const winner = standings[0];
  const top3 = standings.slice(0, 3);
  const podiumSlots =
    top3.length === 3
      ? [
          { st: top3[1], heightClass: 'sm:min-h-[205px]' },
          { st: top3[0], heightClass: 'sm:min-h-[245px]' },
          { st: top3[2], heightClass: 'sm:min-h-[185px]' }
        ]
      : top3.map((st) => ({
          st,
          heightClass: st.rank === 1 ? 'sm:min-h-[225px]' : 'sm:min-h-[190px]'
        }));

  const mvpSubIds = new Set(mvpAwards.map((a) => a.submissionId));

  const mapPins: GeoPin[] = submissions
    .filter((s) => typeof s.location.lat === 'number' && typeof s.location.lng === 'number')
    .map((s) => {
      const p = room.players.find((pl) => pl.id === s.playerId);
      const t = room.targets.find((tg) => tg.id === s.targetId);
      return {
        lat: s.location.lat!,
        lng: s.location.lng!,
        label: `${p?.name || 'Игрок'}: ${t?.shortLabel || 'Находка'}${s.location.city ? ` (${s.location.city})` : ''}`
      };
    });

  const downloadSubmission = (sub: Submission, label: string) => {
    const a = document.createElement('a');
    a.href = sub.imageDataUrl;
    const safeName = label.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40);
    a.download = `GoGeoGuys_${safeName}.webp`;
    a.click();
  };

  const boardColsClass =
    bingoSize === 2 ? 'grid-cols-2' : bingoSize === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3';

  return (
    <div className="app-bg px-4 py-5 sm:px-6">
      <div className="app-container mx-auto space-y-5">
        {/* Top Action Bar */}
        <header className="glass-panel px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
                isDark ? 'bg-amber-400/15 text-amber-400 border border-amber-400/30' : 'btn-primary'
              }`}
            >
              <Trophy className="w-5 h-5" />
            </div>
            <div className="leading-tight">
              <div className="font-extrabold text-base tracking-tight">
                Итоги матча{isBingo ? ` • Бинго ${bingoSize}×${bingoSize}${bingoLockout ? ' (Захват)' : ''}` : ''}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                Комната #{room.code}
                {ruleBadges.length > 0 ? ` • ${ruleBadges.join(' • ')}` : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isHost ? (
              <button
                type="button"
                onClick={onReturnToLobby}
                className="btn-primary px-5 py-2.5 text-[12.5px] inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Вернуться в лобби</span>
              </button>
            ) : (
              <span className="text-xs text-[var(--text-muted)] px-2">
                Ждём, когда хост вернёт комнату в лобби
              </span>
            )}
            <button
              type="button"
              onClick={onLeave}
              className="btn-glass px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <Home className="w-3.5 h-3.5" />
              <span>На главную</span>
            </button>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </header>

        {/* Winner Hero + Stepped Podium */}
        <section className="glass-panel p-6 sm:p-7 space-y-6">
          {winner && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--border)]">
              <div className="flex items-center gap-4">
                <div className="relative">
                  <Avatar name={winner.name} color={winner.avatarColor} size="lg" />
                  <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center absolute -top-2 -right-2 shadow-md">
                    <Crown className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="space-y-0.5">
                  <div
                    className={`text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 ${
                      isDark ? 'text-amber-400' : 'text-blue-600'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isBingo ? 'Победитель Бинго' : 'Победитель охоты'}</span>
                  </div>
                  <h1 className="text-2xl font-extrabold tracking-tight">
                    {winner.name} — {pluralRu(winner.totalPoints, 'балл', 'балла', 'баллов')}
                  </h1>
                  <div className="text-xs text-[var(--text-muted)]">
                    {pluralRu(winner.acceptedCount, 'зачёт', 'зачёта', 'зачётов')}
                    {isBingo && winner.bingoLinesCount > 0
                      ? ` • ${pluralRu(winner.bingoLinesCount, 'линия', 'линии', 'линий')} (+${winner.bingoLineBonus})`
                      : ''}
                    {' • '}
                    {pluralRu(winner.mvpCount, 'награда MVP', 'награды MVP', 'наград MVP')}
                  </div>
                </div>
              </div>
              <div className="sub-panel px-4 py-2.5 text-xs text-[var(--text-muted)] shrink-0">
                Подсчёт: <b className="text-[var(--text)]">Зачёт = +1</b>
                {isBingo && (
                  <>
                    {' • '}
                    <b className="text-[var(--text)]">Линия = +2</b>
                  </>
                )}
                {' • '}
                <b className="text-[var(--text)]">MVP = +1</b>
              </div>
            </div>
          )}

          {podiumSlots.length > 0 && (
            <div
              className={`grid grid-cols-1 ${
                podiumSlots.length === 1
                  ? 'max-w-xs mx-auto'
                  : podiumSlots.length === 2
                    ? 'sm:grid-cols-2 max-w-2xl mx-auto'
                    : 'sm:grid-cols-3'
              } gap-4 items-end`}
            >
              {podiumSlots.map(({ st, heightClass }) => {
                const isFirst = st.rank === 1;
                const badgeStyle =
                  st.rank === 1
                    ? isDark
                      ? 'bg-amber-400/20 text-amber-400 border-amber-400/40'
                      : 'bg-amber-100 text-amber-700 border-amber-300'
                    : st.rank === 2
                      ? isDark
                        ? 'bg-slate-400/15 text-slate-300 border-slate-400/30'
                        : 'bg-slate-100 text-slate-600 border-slate-300'
                      : isDark
                        ? 'bg-orange-400/15 text-orange-400 border-orange-400/30'
                        : 'bg-orange-100 text-orange-700 border-orange-300';

                return (
                  <div
                    key={st.playerId}
                    className={`sub-panel p-5 flex flex-col items-center justify-between text-center gap-3 transition ${heightClass} ${
                      isFirst
                        ? isDark
                          ? 'ring-1 ring-amber-400/50 bg-gradient-to-b from-amber-400/10 to-transparent'
                          : 'ring-1 ring-blue-500/35 bg-gradient-to-b from-blue-50 to-white'
                        : ''
                    }`}
                  >
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 ${badgeStyle}`}
                    >
                      {isFirst ? <Crown className="w-3.5 h-3.5" /> : <Medal className="w-3.5 h-3.5" />}
                      <span>{st.rank} место</span>
                    </span>

                    <div className="flex flex-col items-center gap-2">
                      <Avatar name={st.name} color={st.avatarColor} size="lg" />
                      <div className="text-base font-extrabold truncate max-w-full">
                        {st.name} {st.playerId === playerId ? '(вы)' : ''}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="font-mono-num text-3xl font-extrabold leading-none">{st.totalPoints}</div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {pluralRu(st.acceptedCount, 'зачёт', 'зачёта', 'зачётов')}
                        {isBingo && st.bingoLinesCount > 0 ? ` • +${st.bingoLineBonus} лин.` : ''}
                        {' • '}
                        {st.mvpCount} MVP
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Final Bingo Board (when played in Bingo mode) */}
        {isBingo && bingoBoard && (
          <section className="glass-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold inline-flex items-center gap-2">
                  <LayoutGrid className="w-4 h-4 text-[var(--accent)]" />
                  <span>Финальное поле Бинго {bingoSize}×{bingoSize}</span>
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  {bingoLockout
                    ? 'Зачтённые клетки приносят +1 и складываются в линии (+2). Отклонённые клетки сгорают.'
                    : 'Показаны игроки, которым засчитали каждую клетку. Собранная линия даёт +2 балла.'}
                </p>
              </div>
            </div>

            <div className={`grid ${boardColsClass} gap-2.5`}>
              {bingoBoard.map((cell) => {
                const owner = cell.ownerId ? room.players.find((p) => p.id === cell.ownerId) : null;
                const acceptedPlayers = cell.acceptedPlayerIds
                  .map((id) => room.players.find((p) => p.id === id))
                  .filter(Boolean);
                const burned = cell.status === 'burned';
                const accepted = cell.status === 'accepted';

                return (
                  <div
                    key={cell.targetId}
                    className={`rounded-2xl p-3.5 border flex flex-col justify-between gap-2 min-h-[82px] ${
                      burned
                        ? isDark
                          ? 'bg-rose-500/10 border-rose-500/25 opacity-75'
                          : 'bg-rose-50 border-rose-200 opacity-80'
                        : cell.inWinningLine
                          ? isDark
                            ? 'bg-emerald-500/15 border-emerald-500/40'
                            : 'bg-emerald-50 border-emerald-300'
                          : accepted
                            ? isDark
                              ? 'bg-white/[0.04] border-white/[0.10]'
                              : 'bg-white border-slate-200'
                            : 'sub-panel opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center -space-x-1">
                        {bingoLockout && owner ? (
                          <Avatar name={owner.name} color={owner.avatarColor} size="xs" />
                        ) : (
                          acceptedPlayers.slice(0, 4).map((p) => (
                            <Avatar key={p!.id} name={p!.name} color={p!.avatarColor} size="xs" />
                          ))
                        )}
                        {!owner && acceptedPlayers.length === 0 && (
                          <span className="text-[11px] font-mono-num text-[var(--text-muted)]">#{cell.index + 1}</span>
                        )}
                      </div>

                      {burned ? (
                        <span className="text-[10.5px] font-bold text-rose-400">Сгорела</span>
                      ) : cell.inWinningLine ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-500">
                          Линия +2
                        </span>
                      ) : accepted ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : null}
                    </div>

                    <div
                      className={`text-xs font-semibold leading-snug line-clamp-2 ${burned ? 'line-through' : ''}`}
                      title={cell.targetText}
                    >
                      {cell.targetText}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Full Leaderboard + Global World Map */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <section className="lg:col-span-6 glass-panel p-5 space-y-3">
            <h2 className="text-sm font-bold">Полная таблица игроков</h2>
            <div className="space-y-2">
              {standings.map((st) => (
                <div
                  key={st.playerId}
                  className="sub-panel px-4 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 font-mono-num font-bold text-[var(--text-muted)]">#{st.rank}</span>
                    <Avatar name={st.name} color={st.avatarColor} size="sm" />
                    <span className="font-bold text-sm truncate">
                      {st.name} {st.playerId === playerId ? '(вы)' : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-3.5 shrink-0">
                    <span className="inline-flex items-center gap-1 text-[var(--text-muted)]" title="Зачёты">
                      <ThumbsUp className="w-3.5 h-3.5 text-emerald-500" />
                      <b className="font-mono-num text-[var(--text)]">{st.acceptedCount}</b>
                    </span>
                    {isBingo && (
                      <span className="inline-flex items-center gap-1 text-[var(--text-muted)]" title="Бонус за линии Бинго">
                        <LayoutGrid className="w-3.5 h-3.5 text-emerald-400" />
                        <b className="font-mono-num text-[var(--text)]">+{st.bingoLineBonus}</b>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[var(--text-muted)]" title="MVP награды">
                      <Crown className="w-3.5 h-3.5 text-amber-400" />
                      <b className="font-mono-num text-[var(--text)]">{st.mvpCount}</b>
                    </span>
                    <span
                      className={`font-mono-num font-extrabold text-sm px-3 py-0.5 rounded-full ${
                        isDark ? 'bg-amber-400/15 text-amber-300' : 'bg-blue-50 text-blue-700'
                      }`}
                    >
                      {st.totalPoints}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-6 glass-panel p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold inline-flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-[var(--accent)]" />
                <span>Карта всех находок</span>
              </h2>
              <span className="text-xs text-[var(--text-muted)]">
                {pluralRu(mapPins.length, 'точка', 'точки', 'точек')}
              </span>
            </div>

            {mapPins.length > 0 ? (
              <WorldPinMap pins={mapPins} theme={theme} className="w-full flex-1 min-h-[260px]" zoom={2.5} />
            ) : (
              <div className="sub-panel flex-1 min-h-[220px] flex flex-col items-center justify-center gap-2 text-xs text-[var(--text-muted)] p-6 text-center">
                <MapPin className="w-6 h-6 opacity-50" />
                <span>Координаты в этом матче не привязывались</span>
              </div>
            )}
          </section>
        </div>

        {/* Gallery */}
        <section className="glass-panel p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">Галерея находок ({submissions.length})</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Скачайте лучшие кадры на память — скрины очищаются после закрытия комнаты
              </p>
            </div>
          </div>

          {submissions.length === 0 ? (
            <div className="sub-panel p-8 text-center text-xs text-[var(--text-muted)]">
              Ни одного скриншота в этом матче загружено не было
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {submissions.map((sub) => {
                const player = room.players.find((p) => p.id === sub.playerId);
                const target = room.targets.find((t) => t.id === sub.targetId);
                const slide = slides.find((sl) => sl.submissionId === sub.id);
                const isMvp = mvpSubIds.has(sub.id);
                const ups = slide ? Object.values(slide.votes).filter((v) => v === 'up').length : 0;
                const downs = slide ? Object.values(slide.votes).filter((v) => v === 'down').length : 0;

                return (
                  <div
                    key={sub.id}
                    className={`sub-panel overflow-hidden flex flex-col transition hover:-translate-y-0.5 ${
                      isMvp ? 'ring-1 ring-amber-400/60' : ''
                    }`}
                  >
                    <div className="relative aspect-video bg-black/30 overflow-hidden">
                      <img
                        src={sub.imageDataUrl}
                        alt={target?.text || 'Находка'}
                        className="w-full h-full object-cover"
                      />
                      {isMvp && (
                        <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[11px] font-bold btn-vote-mvp-active inline-flex items-center gap-1">
                          <Crown className="w-3 h-3" />
                          <span>MVP цели</span>
                        </span>
                      )}
                      {sub.location.city && (
                        <span className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-black/70 backdrop-blur-md text-white">
                          {sub.location.city}
                        </span>
                      )}
                    </div>

                    <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                      <div className="space-y-2">
                        <div className="text-sm font-bold leading-snug">{target?.text || 'Цель'}</div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-2 min-w-0">
                            {player && <Avatar name={player.name} color={player.avatarColor} size="xs" />}
                            <span className="truncate font-semibold">{player?.name}</span>
                          </span>
                          <span className="inline-flex items-center gap-2.5 font-mono-num font-bold shrink-0">
                            <span className="inline-flex items-center gap-1 text-emerald-500">
                              <ThumbsUp className="w-3 h-3" />
                              {ups}
                            </span>
                            <span className="inline-flex items-center gap-1 text-rose-400">
                              <ThumbsDown className="w-3 h-3" />
                              {downs}
                            </span>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--border)]">
                        <button
                          type="button"
                          onClick={() =>
                            downloadSubmission(
                              sub,
                              `${player?.name || 'player'}_${target?.shortLabel || 'snap'}`
                            )
                          }
                          className="btn-glass px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Скачать</span>
                        </button>
                        {sub.location.mapsUrl && (
                          <a
                            href={sub.location.mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`text-xs font-semibold inline-flex items-center gap-1 no-underline ${
                              isDark ? 'text-amber-400' : 'text-blue-600'
                            }`}
                          >
                            <span>Точка на карте</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
