export type RoomStatus = 'lobby' | 'rules' | 'playing' | 'results' | 'next';

export type DialectId = 'khaliji' | 'shami' | 'egyptian' | 'msa';

export type RoomMode = 'friends' | 'family' | 'teams';

export type GameId =
  | 'liar'
  | 'voiceTraitor'
  | 'comedyTrial'
  | 'spy'
  | 'forbiddenWord'
  | 'memeWar';

export interface Player {
  uid: string;
  name: string;
  avatar: string;
  score: number;
  isHost: boolean;
  connected: boolean;
  title?: string;
  roomCode: string;
  joinedAt: string;
  lastSeenAt: string;
}

export interface PlayerSecret {
  playerId: string;
  roundNumber: number;
  role: string;
  secretText: string;
  forbiddenWord?: string;
  extra?: Record<string, unknown>;
  updatedAt: string;
}

export interface PlayerAction {
  actionId: string;
  playerId: string;
  hostId: string;
  roundNumber: number;
  phaseId: string;
  type: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface MomentHighlight {
  momentId: string;
  authorId: string;
  roomCode: string;
  gameId: string;
  text: string;
  createdAt: string;
}

export interface RoundResults {
  headline: string;
  summary: string;
  revealInfo?: string;
  winnerIds: string[];
  scoreDeltas: Record<string, number>;
  awards?: Record<string, string>;
  memeExport?: {
    imageUrl: string;
    caption: string;
    authorName: string;
  };
}

export interface RoomDoc {
  code: string;
  hostId: string;
  status: RoomStatus;
  gameId?: GameId;
  phaseId?: string;
  phaseIndex?: number;
  phaseEndsAt?: number;
  roundNumber: number;
  dialect: DialectId;
  mode: RoomMode;
  familyMode: boolean;
  hostComment?: string;
  publicState?: Record<string, unknown>;
  roundResults?: RoundResults;
  roundMemory?: string[];
  memberIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PhaseDef {
  id: string;
  title: string;
  instruction: string;
  durationSec: number;
  kind: 'input' | 'ai_thinking' | 'vote' | 'reveal';
}

export interface AiGenerateFn {
  <T = Record<string, unknown>>(
    type: string,
    context?: Record<string, unknown>,
  ): Promise<T>;
}

export interface GameInitContext {
  room: RoomDoc;
  players: Player[];
  generateAI: AiGenerateFn;
}

export interface GameInitResult {
  publicState: Record<string, unknown>;
  secretsByPlayer: Record<string, Omit<PlayerSecret, 'updatedAt'>>;
  hostComment: string;
  memoryEntry?: string;
}

export interface GameActionContext {
  room: RoomDoc;
  players: Player[];
  action: PlayerAction;
  publicState: Record<string, unknown>;
}

export interface GameActionResult {
  publicState: Record<string, unknown>;
  advancePhaseNow?: boolean;
  momentText?: string;
  hostComment?: string;
}

export interface GamePhaseEndContext {
  room: RoomDoc;
  players: Player[];
  phaseId: string;
  publicState: Record<string, unknown>;
  secretsCache: Record<string, Omit<PlayerSecret, 'updatedAt'>>;
  generateAI: AiGenerateFn;
}

export interface GamePhaseEndResult {
  publicState: Record<string, unknown>;
  hostComment?: string;
  memoryEntry?: string;
  finishGame?: boolean;
  roundResults?: RoundResults;
}

export interface GameScoringContext {
  players: Player[];
  publicState: Record<string, unknown>;
  secretsCache: Record<string, Omit<PlayerSecret, 'updatedAt'>>;
}

export interface GameModule {
  id: GameId;
  name: string;
  tagline: string;
  minPlayers: number;
  maxPlayers: number;
  rules15s: string;
  accentColor: string;
  accentBg: string;
  accentBorder: string;
  iconName: string;
  estimatedMinutes: string;
  phases: PhaseDef[];
  aiPrompts: Record<string, string>;
  init(ctx: GameInitContext): Promise<GameInitResult>;
  onPlayerAction(ctx: GameActionContext): Promise<GameActionResult>;
  onPhaseEnd(ctx: GamePhaseEndContext): Promise<GamePhaseEndResult>;
  scoring(ctx: GameScoringContext): Record<string, number>;
}
