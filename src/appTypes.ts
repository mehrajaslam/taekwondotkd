import type { Difficulty, GameMode, Participant } from './game/types';

export type Panel = 'how' | 'settings' | 'leaderboard' | null;

export interface ActiveMatch {
  mode: GameMode;
  difficulty: Difficulty;
  opponent: Participant;
  ladderIndex: number | null;
}

export interface LeaderEntry {
  id: number;
  name: string;
  score: number;
  mode: string;
  difficulty: string;
  ts: number;
}
