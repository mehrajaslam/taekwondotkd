import type { Difficulty } from './types';

export interface Settings {
  sound: boolean;
  difficulty: Difficulty;
  playerName: string;
}

export interface Career {
  matches: number;
  wins: number;
  bestScore: number;
  bestCombo: number;
  totalPoints: number;
  ladderStage: number;
}

const SETTINGS_KEY = 'tkd-arena.settings.v1';
const CAREER_KEY = 'tkd-arena.career.v1';

const DEFAULT_SETTINGS: Settings = {
  sound: true,
  difficulty: 'contender',
  playerName: 'Challenger',
};

const DEFAULT_CAREER: Career = {
  matches: 0,
  wins: 0,
  bestScore: 0,
  bestCombo: 0,
  totalPoints: 0,
  ladderStage: 0,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return { ...fallback };
    const parsed = JSON.parse(raw) as Partial<T>;
    return { ...fallback, ...parsed };
  } catch {
    return { ...fallback };
  }
}

export function loadSettings(): Settings {
  const s = readJson<Settings>(SETTINGS_KEY, DEFAULT_SETTINGS);
  if (s.difficulty !== 'rookie' && s.difficulty !== 'contender' && s.difficulty !== 'master') s.difficulty = 'contender';
  if (typeof s.playerName !== 'string' || s.playerName.trim().length < 2) s.playerName = 'Challenger';
  s.playerName = s.playerName.slice(0, 18);
  s.sound = Boolean(s.sound);
  return s;
}

export function saveSettings(settings: Settings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage may be unavailable */
  }
}

export function loadCareer(): Career {
  const c = readJson<Career>(CAREER_KEY, DEFAULT_CAREER);
  return {
    matches: Number(c.matches) || 0,
    wins: Number(c.wins) || 0,
    bestScore: Number(c.bestScore) || 0,
    bestCombo: Number(c.bestCombo) || 0,
    totalPoints: Number(c.totalPoints) || 0,
    ladderStage: Math.min(5, Math.max(0, Number(c.ladderStage) || 0)),
  };
}

export function saveCareer(career: Career): void {
  try {
    window.localStorage.setItem(CAREER_KEY, JSON.stringify(career));
  } catch {
    /* storage may be unavailable */
  }
}
