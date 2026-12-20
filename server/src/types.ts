export type GameMode = 'list' | 'rounds';
export type RoomPhase = 'lobby' | 'hunting' | 'voting' | 'results';

export interface RoomSettings {
  mode: GameMode;
  timerMinutes: number;
  fastFinishEnabled: boolean;
  fastFinishMinutes: number;
  anonymousVoting: boolean;
}

export interface TargetItem {
  id: string;
  text: string;
  shortLabel: string;
}

export interface IdeaItem {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface LocationInfo {
  city: string;
  address: string;
  lat: number | null;
  lng: number | null;
  mapsUrl: string;
}

export interface Submission {
  id: string;
  targetId: string;
  playerId: string;
  imageDataUrl: string;
  location: LocationInfo;
  capturedAt: number;
  elapsedSec: number;
}

export interface SlideVoteState {
  slideId: string;
  submissionId: string;
  targetId: string;
  playerId: string;
  votes: Record<string, 'up' | 'down'>;
  mvpVoters: string[];
}

export interface Player {
  id: string;
  socketId: string;
  name: string;
  avatarColor: string;
  ready: boolean;
  connected: boolean;
  activeTargetId: string | null;
  finishedHunt: boolean;
}

export interface PlayerStanding {
  playerId: string;
  name: string;
  avatarColor: string;
  acceptedCount: number;
  mvpCount: number;
  totalPoints: number;
  avgElapsedSec: number;
  rank: number;
}

export interface TargetMvpAward {
  targetId: string;
  targetText: string;
  submissionId: string;
  playerId: string;
  playerName: string;
  mvpVotes: number;
}

export interface RoomResults {
  standings: PlayerStanding[];
  mvpAwards: TargetMvpAward[];
  submissions: Submission[];
  slides: SlideVoteState[];
}

export interface RoomState {
  code: string;
  hostId: string;
  phase: RoomPhase;
  settings: RoomSettings;
  players: Player[];
  targets: TargetItem[];
  ideas: IdeaItem[];
  currentRoundIndex: number;
  huntStartedAt: number | null;
  huntEndsAt: number | null;
  fastFinishTriggeredBy: string | null;
  submissions: Submission[];
  slides: SlideVoteState[];
  currentSlideIndex: number;
  slideRevealed: boolean;
  results: RoomResults | null;
  createdAt: number;
  lastActivityAt: number;
}
