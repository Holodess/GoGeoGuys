import { Crown, Download, ExternalLink, Globe, Home, MapPin, RotateCcw, ThumbsUp, Trophy } from 'lucide-react';
import { RoomState, Submission, ThemeMode } from '../types';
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

  const { standings, mvpAwards, submissions, slides } = results;
  const top3 = standings.slice(0, 3);
  const podiumOrder =
    top3.length === 3 ? [top3[1], top3[0], top3[2]] : top3;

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

  return (
    <div className="app-bg px-4 py-5 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Top Header */}
        <header className="glass-panel px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center ${
                isDark ? 'bg-amber-400/15 text-amber-400 border border-amber-400/30' : 'btn-primary'
              }`}
            >
              <Trophy className="w-4 h-4" />
            </div>
            <div className="leading-tight">
              <div className="font-bold text-base tracking-tight">Итоги матча</div>
              <div className="text-xs text-[var(--text-muted)]">Комната #{room.code}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isHost ? (
              <button
                type="button"
                onClick={onReturnToLobby}
                className="btn-primary px-5 py-2 text-[12.5px] inline-flex items-center gap-1.5"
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

        {/* Podium + Scoreboard + World Map */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* LEFT (7 cols): Podium & Full Table */}
          <section className="lg:col-span-7 glass-panel p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Победители</h2>
              <span className="text-xs text-[var(--text-muted)]">Зачёт = +1 • MVP цели = +1</span>
            </div>

            {/* Visual Top-3 Podium */}
            {top3.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end pt-2">
                {podiumOrder.map((st) => {
                  const isFirst = st.rank === 1;
                  const medalColor =
                    st.rank === 1
                      ? 'text-amber-400'
                      : st.rank === 2
                        ? 'text-slate-300'
                        : 'text-orange-400';

                  return (
                    <div
                      key={st.playerId}
                      className={`sub-panel p-4 flex flex-col items-center text-center gap-2 ${
                        isFirst
                          ? isDark
                            ? 'ring-2 ring-amber-400/60 sm:py-6'
                            : 'ring-2 ring-blue-500/40 sm:py-6'
                          : ''
                      }`}
                    >
                      <div className={`text-xs font-bold inline-flex items-center gap-1 ${medalColor}`}>
                        {isFirst && <Crown className="w-4 h-4" />}
                        <span>{st.rank} место</span>
                      </div>
                      <Avatar name={st.name} color={st.avatarColor} size="lg" />
                      <div className="text-sm font-bold truncate max-w-full">{st.name}</div>
                      <div className="font-mono-num text-xl font-extrabold">{st.totalPoints}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {pluralRu(st.acceptedCount, 'зачёт', 'зачёта', 'зачётов')} • {st.mvpCount} MVP
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Full Leaderboard Table */}
            <div className="space-y-2 pt-2">
              {standings.map((st) => (
                <div
                  key={st.playerId}
                  className="sub-panel px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-5 font-mono-num font-bold text-[var(--text-muted)]">#{st.rank}</span>
                    <Avatar name={st.name} color={st.avatarColor} size="sm" />
                    <span className="font-bold text-sm truncate">
                      {st.name} {st.playerId === playerId ? '(вы)' : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                      <ThumbsUp className="w-3.5 h-3.5 text-emerald-500" />
                      <b className="font-mono-num text-[var(--text)]">{st.acceptedCount}</b>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                      <Crown className="w-3.5 h-3.5 text-amber-400" />
                      <b className="font-mono-num text-[var(--text)]">{st.mvpCount}</b>
                    </span>
                    <span
                      className={`font-mono-num font-extrabold text-sm px-2.5 py-0.5 rounded-full ${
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

          {/* RIGHT (5 cols): Global Map of All Match Finds */}
          <section className="lg:col-span-5 glass-panel p-5 flex flex-col gap-3">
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
              <WorldPinMap pins={mapPins} theme={theme} className="w-full flex-1 min-h-[280px]" zoom={2.5} />
            ) : (
              <div className="sub-panel flex-1 min-h-[240px] flex flex-col items-center justify-center gap-2 text-xs text-[var(--text-muted)] p-6 text-center">
                <MapPin className="w-6 h-6 opacity-50" />
                <span>В этом матче координаты не привязывались — прикрепляйте ссылки или снимайте с адресом Google Street View</span>
              </div>
            )}
          </section>
        </div>

        {/* Gallery of Match Screenshots with Download */}
        <section className="glass-panel p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">Галерея находок ({submissions.length})</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Сохраните понравившиеся кадры на память — после закрытия комнаты они автоматически удалятся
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
                  <div key={sub.id} className="sub-panel overflow-hidden flex flex-col">
                    <div className="relative aspect-video bg-black/30">
                      <img
                        src={sub.imageDataUrl}
                        alt={target?.text || 'Находка'}
                        className="w-full h-full object-cover"
                      />
                      {isMvp && (
                        <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[11px] font-bold btn-vote-mvp-active inline-flex items-center gap-1">
                          <Crown className="w-3 h-3" />
                          <span>MVP</span>
                        </span>
                      )}
                    </div>

                    <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                      <div className="space-y-1">
                        <div className="text-xs font-bold truncate">{target?.text || 'Цель'}</div>
                        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                          <span className="inline-flex items-center gap-1.5 truncate">
                            {player && <Avatar name={player.name} color={player.avatarColor} size="xs" />}
                            <span className="truncate font-medium text-[var(--text)]">{player?.name}</span>
                          </span>
                          <span className="font-mono-num shrink-0">
                            👍 {ups} / 👎 {downs}
                          </span>
                        </div>
                        {sub.location.city && (
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {sub.location.city}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                        <button
                          type="button"
                          onClick={() => downloadSubmission(sub, `${player?.name || 'player'}_${target?.shortLabel || 'snap'}`)}
                          className="btn-glass px-3 py-1.5 text-[11.5px] inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3 h-3" />
                          <span>Скачать</span>
                        </button>
                        {sub.location.mapsUrl && (
                          <a
                            href={sub.location.mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-medium text-[var(--accent)] inline-flex items-center gap-1 no-underline"
                          >
                            <span>Карта</span>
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
