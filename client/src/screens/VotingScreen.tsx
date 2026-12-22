import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Crown,
  ExternalLink,
  Eye,
  MapPin,
  ThumbsDown,
  ThumbsUp
} from 'lucide-react';
import { RoomState, ThemeMode } from '../types';
import { formatTimeSec } from '../lib/location';
import { Avatar } from '../components/Avatar';
import { ThemeToggle } from '../components/ThemeToggle';
import { WorldPinMap } from '../components/WorldPinMap';

interface VotingScreenProps {
  room: RoomState;
  playerId: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onCastVote: (slideId: string, value: 'up' | 'down' | null) => void;
  onToggleMvp: (slideId: string) => void;
  onRevealSlide: () => void;
  onNextSlide: () => void;
  onPrevSlide: () => void;
}

export function VotingScreen({
  room,
  playerId,
  theme,
  onToggleTheme,
  onCastVote,
  onToggleMvp,
  onRevealSlide,
  onNextSlide,
  onPrevSlide
}: VotingScreenProps) {
  const isDark = theme === 'dark';
  const isHost = room.hostId === playerId;
  const slide = room.slides[room.currentSlideIndex];
  const submission = slide ? room.submissions.find((s) => s.id === slide.submissionId) : null;
  const target = slide ? room.targets.find((t) => t.id === slide.targetId) : null;
  const author = slide ? room.players.find((p) => p.id === slide.playerId) : null;

  if (!slide || !submission || !target) {
    return (
      <div className="app-bg flex items-center justify-center p-6">
        <div className="glass-panel p-8 max-w-md w-full text-center space-y-4">
          <div className="text-base font-bold">Нет загруженных кадров для оценки</div>
          {isHost && (
            <button type="button" onClick={onNextSlide} className="btn-primary px-6 py-2.5 text-[12.5px]">
              Перейти дальше
            </button>
          )}
        </div>
      </div>
    );
  }

  const isOwnSlide = slide.playerId === playerId;
  const myVote = slide.votes[playerId] ?? null;
  const myMvp = slide.mvpVoters.includes(playerId);

  const voteVals = Object.values(slide.votes);
  const upCount = voteVals.filter((v) => v === 'up').length;
  const downCount = voteVals.filter((v) => v === 'down').length;
  const eligibleVoters = room.players.filter((p) => p.connected && p.id !== slide.playerId);

  const targetIndex = room.targets.findIndex((t) => t.id === target.id);
  const isLastSlide = room.currentSlideIndex + 1 >= room.slides.length;
  const hasMoreRounds = room.settings.mode === 'rounds' && room.currentRoundIndex + 1 < room.targets.length;

  const hasCoords =
    typeof submission.location.lat === 'number' && typeof submission.location.lng === 'number';
  const mapsLink =
    submission.location.mapsUrl ||
    (hasCoords
      ? `https://www.google.com/maps/@${submission.location.lat},${submission.location.lng},16z`
      : '');

  const showAuthor = room.slideRevealed || !room.settings.anonymousVoting;

  const nextLabel =
    room.settings.anonymousVoting && !room.slideRevealed
      ? 'Раскрыть автора'
      : isLastSlide
        ? hasMoreRounds
          ? 'Следующий раунд'
          : 'К итогам'
        : 'Следующий кадр';

  return (
    <div className="app-bg px-4 py-5 sm:px-6">
      <div className="app-container mx-auto space-y-4">
        {/* Top Clean Header Bar */}
        <header className="glass-panel px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 ${
                isDark ? 'bg-amber-400/15 text-amber-300' : 'bg-blue-50 text-blue-700'
              }`}
            >
              Цель {targetIndex + 1} из {room.targets.length}
            </span>
            <h1 className="text-base font-extrabold truncate">{target.text}</h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5">
              {room.slides.map((s, idx) => (
                <span
                  key={s.slideId}
                  className={`h-2 rounded-full transition-all ${
                    idx === room.currentSlideIndex
                      ? `w-6 ${isDark ? 'bg-amber-400' : 'bg-blue-600'}`
                      : idx < room.currentSlideIndex
                        ? 'w-2 bg-emerald-500/70'
                        : isDark
                          ? 'w-2 bg-white/15'
                          : 'w-2 bg-slate-300'
                  }`}
                />
              ))}
            </div>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Кадр <b className="font-mono-num text-[var(--text)]">{room.currentSlideIndex + 1}</b> /{' '}
              <b className="font-mono-num">{room.slides.length}</b>
            </span>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </header>

        {/* Clean Unobstructed 2-Column Layout: Photo Left (8 cols) + Unified Judging Panel Right (4 cols) */}
        <main className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* LEFT (8 cols): Clean Unobstructed Photo Cinema Stage */}
          <section
            className={`lg:col-span-8 relative rounded-[28px] overflow-hidden min-h-[420px] lg:min-h-[560px] flex items-center justify-center ${
              isDark
                ? 'bg-[#0B0D12] border border-white/[0.10] shadow-2xl'
                : 'bg-slate-900 border-2 border-white shadow-xl'
            }`}
          >
            <img
              src={submission.imageDataUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-40 pointer-events-none select-none"
            />
            <img
              src={submission.imageDataUrl}
              alt={target.text}
              className="relative z-[1] w-full max-h-[640px] object-contain block"
            />

            {/* Harmonious rounded tag centered at the bottom of the screenshot (Author + Target) */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 max-w-[90%]">
              <div className="photo-hud rounded-full pl-2 pr-4 py-1.5 flex items-center gap-2.5 shadow-lg">
                {showAuthor && author ? (
                  <Avatar name={author.name} color={author.avatarColor} size="sm" />
                ) : (
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      isDark ? 'bg-white/15 text-slate-200' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    ?
                  </div>
                )}
                <div className="flex items-center gap-2 text-xs min-w-0">
                  <span className="font-bold shrink-0">
                    {showAuthor && author ? author.name : 'Секретный игрок'}
                  </span>
                  <span className="opacity-40 shrink-0">•</span>
                  <span className="font-medium truncate">{target.text}</span>
                </div>
              </div>
            </div>
          </section>

          {/* RIGHT (4 cols): Unified Intuitive Top-to-Bottom Judging Column */}
          <aside className="lg:col-span-4 flex flex-col gap-4 justify-between">
            {/* 1. Who Found It */}
            <div className="glass-panel p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {showAuthor && author ? (
                  <>
                    <Avatar name={author.name} color={author.avatarColor} size="lg" />
                    <div className="min-w-0 leading-tight">
                      <div className="text-xs text-[var(--text-muted)] font-medium">Находка игрока</div>
                      <div className="text-base font-extrabold truncate">{author.name}</div>
                    </div>
                  </>
                ) : (
                  <>
                    <div
                      className={`w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                        isDark ? 'bg-white/10 text-slate-300' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      ?
                    </div>
                    <div className="min-w-0 leading-tight">
                      <div className="text-xs text-[var(--text-muted)] font-medium">Анонимный режим</div>
                      <div className="text-base font-extrabold">Секретный игрок</div>
                    </div>
                  </>
                )}
              </div>

              <div className="sub-panel px-3 py-1.5 rounded-full text-xs font-mono-num font-semibold inline-flex items-center gap-1.5 shrink-0 text-[var(--text-muted)]">
                <Clock className="w-3.5 h-3.5" />
                <span>{formatTimeSec(submission.elapsedSec)}</span>
              </div>
            </div>

            {/* 2. Where It Was Found (Clean Interactive Map — never covers the screenshot!) */}
            <div className="glass-panel p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wide">
                  Где это найдено
                </span>
                {mapsLink && (
                  <a
                    href={mapsLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`text-xs font-semibold inline-flex items-center gap-1 no-underline ${
                      isDark ? 'text-amber-400 hover:text-amber-300' : 'text-blue-600 hover:text-blue-700'
                    }`}
                  >
                    <span>Google Maps</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              {hasCoords ? (
                <WorldPinMap
                  pins={[
                    {
                      lat: submission.location.lat!,
                      lng: submission.location.lng!,
                      label: submission.location.city || target.shortLabel
                    }
                  ]}
                  theme={theme}
                  className="w-full h-40"
                  interactive={true}
                  zoom={4.2}
                />
              ) : (
                <div className="sub-panel h-28 flex flex-col items-center justify-center gap-1.5 text-xs text-[var(--text-muted)] text-center px-4">
                  <MapPin className="w-4 h-4 opacity-60" />
                  <span>Точка на карте не указана</span>
                </div>
              )}

              <div className="px-1 leading-snug">
                <div className="text-sm font-bold truncate">
                  {submission.location.city || 'Локация не распознана'}
                </div>
                {submission.location.address && (
                  <div className="text-xs text-[var(--text-muted)] truncate">{submission.location.address}</div>
                )}
              </div>
            </div>

            {/* 3. Clear Voting Action Card */}
            <div className="glass-panel p-4 space-y-3.5 flex-1 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wide">
                    Оценка кадра
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">
                    Оценили: <b className="font-mono-num text-[var(--text)]">{voteVals.length}/{eligibleVoters.length}</b>
                  </span>
                </div>

                {isOwnSlide ? (
                  <div className="sub-panel p-4 text-center space-y-1.5">
                    <div className="text-xs font-bold">Это ваш снимок</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      За себя голосовать нельзя — ждём оценки друзей
                    </div>
                    <div className="pt-1 flex items-center justify-center gap-4 text-xs font-mono-num font-bold">
                      <span className="text-emerald-500">👍 {upCount}</span>
                      <span className="text-rose-400">👎 {downCount}</span>
                      <span className="text-amber-400">👑 {slide.mvpVoters.length}</span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onCastVote(slide.slideId, myVote === 'up' ? null : 'up')}
                        className={`py-2.5 px-3 rounded-2xl text-[12.5px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition ${
                          myVote === 'up' ? 'btn-vote-up-active' : 'btn-glass'
                        }`}
                      >
                        <ThumbsUp className="w-4 h-4" />
                        <span>Зачёт</span>
                        {upCount > 0 && <span className="font-mono-num opacity-85">{upCount}</span>}
                      </button>

                      <button
                        type="button"
                        onClick={() => onCastVote(slide.slideId, myVote === 'down' ? null : 'down')}
                        className={`py-2.5 px-3 rounded-2xl text-[12.5px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition ${
                          myVote === 'down' ? 'btn-vote-down-active' : 'btn-glass'
                        }`}
                      >
                        <ThumbsDown className="w-4 h-4" />
                        <span>Незачёт</span>
                        {downCount > 0 && <span className="font-mono-num opacity-85">{downCount}</span>}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleMvp(slide.slideId)}
                      className={`w-full py-2.5 px-3 rounded-2xl text-[12.5px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition ${
                        myMvp ? 'btn-vote-mvp-active' : 'btn-glass'
                      }`}
                    >
                      <Crown className="w-4 h-4" />
                      <span>{myMvp ? 'Ваш выбор MVP за эту цель' : 'Отдать MVP за эту цель'}</span>
                      {slide.mvpVoters.length > 0 && (
                        <span className="font-mono-num opacity-85">({slide.mvpVoters.length})</span>
                      )}
                    </button>
                  </div>
                )}

                {/* Voter Status Pills */}
                {eligibleVoters.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {eligibleVoters.map((voter) => {
                      const voted = Boolean(slide.votes[voter.id]);
                      return (
                        <div
                          key={voter.id}
                          className={`px-2 py-1 rounded-full text-[11px] inline-flex items-center gap-1.5 ${
                            voted
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-400/30'
                              : 'sub-panel text-[var(--text-muted)]'
                          }`}
                        >
                          <Avatar name={voter.name} color={voter.avatarColor} size="xs" />
                          <span className="font-medium">{voter.name}</span>
                          {voted && <Check className="w-3 h-3" />}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Host Navigation Footer */}
              {isHost ? (
                <div className="pt-3 border-t border-[var(--border)] flex items-center gap-2">
                  {room.currentSlideIndex > 0 && (
                    <button
                      type="button"
                      onClick={onPrevSlide}
                      className="btn-glass px-3 py-2.5 text-xs inline-flex items-center gap-1"
                      title="Предыдущий кадр"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {room.settings.anonymousVoting && !room.slideRevealed && (
                    <button
                      type="button"
                      onClick={onRevealSlide}
                      className="btn-glass px-3.5 py-2.5 text-xs inline-flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Раскрыть</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onNextSlide}
                    className="btn-primary flex-1 py-2.5 px-4 text-[12.5px] inline-flex items-center justify-center gap-2"
                  >
                    <span>{nextLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="pt-3 border-t border-[var(--border)] text-center text-xs text-[var(--text-muted)]">
                  Хост переключит на следующий кадр, когда все оценят
                </div>
              )}
            </div>
          </aside>
        </main>
      </div>
    </div>
  );
}
