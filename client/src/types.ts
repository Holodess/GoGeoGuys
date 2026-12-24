export type GameMode = 'list' | 'bingo';
export type BingoSize = 2 | 3 | 4;
export type GeoScope = 'world' | 'country' | 'region';
export type GeoRegion = 'europe' | 'asia' | 'americas' | 'cis';
export type PackId = 'classic' | 'cars' | 'animals' | 'city' | 'hardcore' | 'cis';
export type RoomPhase = 'lobby' | 'hunting' | 'voting' | 'results';
export type ThemeMode = 'dark' | 'light';

export interface RoomSettings {
  mode: GameMode;
  bingoSize: BingoSize;
  bingoLockout: boolean;
  timerMinutes: number;
  fastFinishEnabled: boolean;
  fastFinishMinutes: number;
  anonymousVoting: boolean;
  geoScope: GeoScope;
  geoRegion: GeoRegion;
  geoCountryCode: string | null;
  challengeNoCapitals: boolean;
  challengeUniqueCountries: boolean;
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

export interface SubmissionAnnotationDraft {
  kind: 'arrow' | 'pin';
  x1: number;
  y1: number;
  x2?: number;
  y2?: number;
}

export interface Submission {
  id: string;
  targetId: string;
  playerId: string;
  imageDataUrl: string;
  location: LocationInfo;
  capturedAt: number;
  elapsedSec: number;
  initialAnnotations?: SubmissionAnnotationDraft[];
}

export interface SlideAnnotation {
  id: string;
  authorId: string;
  authorName: string;
  authorColor: string;
  kind: 'arrow' | 'pin';
  x1: number;
  y1: number;
  x2?: number;
  y2?: number;
  createdAt: number;
}

export interface SlideViewState {
  zoom: number;
  panX: number; // normalized -1..1
  panY: number;
}

export interface SlideVoteState {
  slideId: string;
  submissionId: string;
  targetId: string;
  playerId: string;
  votes: Record<string, 'up' | 'down'>;
  mvpVoters: string[];
  annotations: SlideAnnotation[];
  sharedView?: SlideViewState;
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
  bingoLinesCount: number;
  bingoLineBonus: number;
  bingoLines: number[][];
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

export interface BingoCellResult {
  index: number;
  targetId: string;
  targetText: string;
  shortLabel: string;
  ownerId: string | null;
  status: 'empty' | 'accepted' | 'burned';
  acceptedPlayerIds: string[];
  inWinningLine: boolean;
}

export interface RoomResults {
  standings: PlayerStanding[];
  mvpAwards: TargetMvpAward[];
  submissions: Submission[];
  slides: SlideVoteState[];
  bingoSize?: BingoSize;
  bingoLockout?: boolean;
  bingoBoard?: BingoCellResult[];
}

export interface RoomState {
  code: string;
  hostId: string;
  phase: RoomPhase;
  settings: RoomSettings;
  players: Player[];
  targets: TargetItem[];
  bingoSlots: (string | null)[];
  activePackId: PackId | null;
  ideas: IdeaItem[];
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

export const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #38BDF8, #2563EB)',
  'linear-gradient(135deg, #34D399, #059669)',
  'linear-gradient(135deg, #F472B6, #DB2777)',
  'linear-gradient(135deg, #FBBF24, #D97706)',
  'linear-gradient(135deg, #A78BFA, #7C3AED)',
  'linear-gradient(135deg, #FB7185, #E11D48)',
  'linear-gradient(135deg, #2DD4BF, #0D9488)',
  'linear-gradient(135deg, #60A5FA, #4F46E5)'
];
