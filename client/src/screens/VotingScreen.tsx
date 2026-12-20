import { ArrowLeft, ArrowRight, Crown, ExternalLink, Eye, MapPin, ThumbsDown, ThumbsUp } from 'lucide-react';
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
  const eligibleCount = Math.max(
    0,
    room.players.filter((p) => p.connected && p.id !== slide.playerId).length
  );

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
        : 'Дальше';

  return (
    <div className="app-bg px-4 py-5 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-4">
        {/* Top Clean Strip */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="btn-glass px-4 py-2 text-xs inline-flex items-center gap-2.5 cursor-default">
            <span className={`font-semibold ${isDark ? 'text-amber-400' : 'text-blue-600'}`}>
              Цель {targetIndex + 1} из {room.targets.length}
            </span>
            <span className="opacity-30">•</span>
            <span className="font-bold text-sm">{target.text}</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="btn-glass px-3.5 py-1.5 text-xs font-medium cursor-default">
              Кадр <b className="font-mono-num">{room.currentSlideIndex + 1}</b> из{' '}
              <b className="font-mono-num">{room.slides.length}</b>
            </div>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </header>

        {/* Full-Width Cinema Photo Stage (Approved Variant #1 Structure) */}
        <main
          className={`relative rounded-[30px] overflow-hidden shadow-2xl ${
            isDark ? 'border border-white/[0.12] bg-[#0B0D12]' : 'border-2 border-white bg-slate-900'
          }`}
        >
          {/* Ambient blurred backdrop so non-16:9 photos never show harsh black pillarboxes */}
          <img
            src={submission.imageDataUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-45 pointer-events-none select-none"
          />
          <img
            src={submission.imageDataUrl}
            alt={target.text}
            className="relative z-[1] w-full h-[520px] sm:h-[580px] object-contain block mx-auto"
          />

          {/* Top-Right Floating Map Card */}
          <div className="absolute top-4 right-4 w-60 sm:w-64 photo-hud rounded-[24px] p-2.5 space-y-2 z-10">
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
                className="w-full h-28"
                interactive={true}
                zoom={4.2}
              />
            ) : (
              <div
                className={`w-full h-24 rounded-2xl flex flex-col items-center justify-center gap-1 text-xs text-[var(--text-muted)] ${
                  isDark ? 'bg-white/[0.05]' : 'bg-slate-200/60'
                }`}
              >
                <MapPin className="w-4 h-4 opacity-60" />
                <span>Координаты не указаны</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 px-1">
              <div className="leading-tight min-w-0">
                <div className="text-xs font-bold truncate">
                  {submission.location.city || 'Место не определено'}
                </div>
                {submission.location.address && (
                  <div className="text-[11px] text-[var(--text-muted)] truncate">
                    {submission.location.address}
                  </div>
                )}
              </div>
              {mapsLink && (
                <a
                  href={mapsLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                    isDark ? 'bg-white/10 text-amber-300 hover:bg-white/20' : 'bg-white text-blue-600'
                  }`}
                  title="Открыть точку в Google Maps"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>

          {/* Bottom Unified Floating Dock: Author beside compact Vote Buttons + Host Navigation */}
          <div className="absolute bottom-4 inset-x-4 flex flex-wrap items-center justify-between gap-3 z-10">
            <div className="photo-hud rounded-full p-2 pl-2.5 pr-3 flex flex-wrap items-center gap-2.5">
              {/* Author directly next to voting buttons */}
              <div
                className={`flex items-center gap-2 pr-2.5 border-r ${
                  isDark ? 'border-white/[0.12]' : 'border-slate-300/80'
                }`}
              >
                {showAuthor && author ? (
                  <>
                    <Avatar name={author.name} color={author.avatarColor} size="md" />
                    <div className="leading-tight">
                      <div className="text-xs font-bold">{author.name}</div>
                      <div className="text-[11px] text-[var(--text-muted)] font-mono-num">
                        за {formatTimeSec(submission.elapsedSec)}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                        isDark ? 'bg-white/10 text-slate-300' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      ?
                    </div>
                    <div className="leading-tight">
                      <div className="text-xs font-bold">Инкогнито</div>
                      <div className="text-[11px] text-[var(--text-muted)]">Автор скрыт</div>
                    </div>
                  </>
                )}
              </div>

              {/* Compact Calm Vote Buttons */}
              {isOwnSlide ? (
                <div className="px-2 text-xs text-[var(--text-muted)] font-medium">
                  Это ваш кадр — ждём оценки друзей ({upCount} за • {downCount} против
                  {slide.mvpVoters.length > 0 ? ` • ${slide.mvpVoters.length} MVP` : ''})
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onCastVote(slide.slideId, myVote === 'up' ? null : 'up')}
                    className={`px-3.5 py-2 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition ${
                      myVote === 'up' ? 'btn-vote-up-active' : 'btn-glass'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span>Зачёт</span>
                    {upCount > 0 && <span className="font-mono-num opacity-85">{upCount}</span>}
                  </button>

                  <button
                    type="button"
                    onClick={() => onCastVote(slide.slideId, myVote === 'down' ? null : 'down')}
                    className={`px-3.5 py-2 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition ${
                      myVote === 'down' ? 'btn-vote-down-active' : 'btn-glass'
                    }`}
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                    <span>Незачёт</span>
                    {downCount > 0 && <span className="font-mono-num opacity-85">{downCount}</span>}
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleMvp(slide.slideId)}
                    className={`px-3.5 py-2 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition ${
                      myMvp ? 'btn-vote-mvp-active' : 'btn-glass'
                    }`}
                    title="Отдать свой голос за лучший кадр (MVP) по этой цели"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    <span>MVP</span>
                    {slide.mvpVoters.length > 0 && (
                      <span className="font-mono-num opacity-85">{slide.mvpVoters.length}</span>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Right Status & Host Navigation */}
            <div className="photo-hud rounded-full pl-4 pr-2 py-2 flex items-center gap-2.5">
              <span className="text-xs text-[var(--text-muted)] font-medium">
                Голосов:{' '}
                <b className="font-mono-num text-[var(--text)]">
                  {voteVals.length}/{eligibleCount}
                </b>
              </span>

              {isHost && (
                <div className="flex items-center gap-1.5">
                  {room.currentSlideIndex > 0 && (
                    <button
                      type="button"
                      onClick={onPrevSlide}
                      className="btn-glass p-1.5"
                      title="Предыдущий кадр"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {room.settings.anonymousVoting && !room.slideRevealed && (
                    <button
                      type="button"
                      onClick={onRevealSlide}
                      className="btn-glass px-3 py-1.5 text-[12px] inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Раскрыть</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onNextSlide}
                    className="btn-primary px-4 py-1.5 text-[12px] inline-flex items-center gap-1.5"
                  >
                    <span>{nextLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
