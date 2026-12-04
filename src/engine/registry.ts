import type { GameId, GameModule } from './types';
import { liarGame } from '../games/liar';
import { voiceTraitorGame } from '../games/voiceTraitor';
import { comedyTrialGame } from '../games/comedyTrial';
import { spyGame } from '../games/spy';
import { forbiddenWordGame } from '../games/forbiddenWord';
import { memeWarGame } from '../games/memeWar';

/**
 * Plugin Registry: Adding a new game requires only creating its module
 * file in src/games/ and registering it in GAME_REGISTRY below.
 */
export const GAME_REGISTRY: Record<GameId, GameModule> = {
  liar: liarGame,
  voiceTraitor: voiceTraitorGame,
  comedyTrial: comedyTrialGame,
  spy: spyGame,
  forbiddenWord: forbiddenWordGame,
  memeWar: memeWarGame,
};

export function getGameModule(gameId?: string): GameModule | null {
  if (!gameId) return null;
  return GAME_REGISTRY[gameId as GameId] ?? null;
}

export function listGames(): GameModule[] {
  return Object.values(GAME_REGISTRY);
}
