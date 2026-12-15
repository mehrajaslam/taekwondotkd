import type { Difficulty, FighterColors, GameMode, Participant } from './types';

export const PLAYER_COLORS: FighterColors = {
  dobok: '#f1f5ff',
  dobokShade: '#c7d2e8',
  trim: '#22d3ee',
  skin: '#e8b98f',
  hair: '#111827',
  belt: '#0b1220',
};

export const LADDER: Participant[] = [
  {
    id: 1,
    name: 'Jiho',
    beltName: 'White Belt',
    difficulty: 'rookie',
    colors: { dobok: '#334155', dobokShade: '#1f2937', trim: '#94a3b8', skin: '#d9a374', hair: '#0f172a', belt: '#e2e8f0' },
    quote: 'Just learned the roundhouse. Be gentle.',
  },
  {
    id: 2,
    name: 'Minho',
    beltName: 'Yellow Belt',
    difficulty: 'rookie',
    colors: { dobok: '#3b3f2f', dobokShade: '#262a1c', trim: '#facc15', skin: '#c98d68', hair: '#1f2937', belt: '#facc15' },
    quote: 'Fast feet, faster kicks.',
  },
  {
    id: 3,
    name: 'Hana',
    beltName: 'Blue Belt',
    difficulty: 'contender',
    colors: { dobok: '#1d3355', dobokShade: '#13223c', trim: '#3b82f6', skin: '#f0c39a', hair: '#111827', belt: '#2563eb' },
    quote: 'Precision beats power. Watch your head.',
  },
  {
    id: 4,
    name: 'Dae-Jung',
    beltName: 'Red Belt',
    difficulty: 'contender',
    colors: { dobok: '#3a1f26', dobokShade: '#26141a', trim: '#ef4444', skin: '#d9a374', hair: '#0b1220', belt: '#dc2626' },
    quote: 'My counters land before you finish thinking.',
  },
  {
    id: 5,
    name: 'Grandmaster Kwan',
    beltName: 'Black Belt IX',
    difficulty: 'master',
    colors: { dobok: '#111827', dobokShade: '#0a0f1c', trim: '#f59e0b', skin: '#e0a97b', hair: '#e5e7eb', belt: '#111827' },
    quote: 'The spin is not a trick. It is a lesson.',
  },
];

export const QUICK_RIVALS: Record<Difficulty, Participant> = {
  rookie: LADDER[1],
  contender: LADDER[3],
  master: LADDER[4],
};

export interface AIParams {
  thinkTime: number;
  reactBlock: number;
  aggression: number;
  turnKickChance: number;
  jumpKickChance: number;
  speed: number;
}

export const AI_PARAMS: Record<Difficulty, AIParams> = {
  rookie: { thinkTime: 0.42, reactBlock: 0.22, aggression: 0.5, turnKickChance: 0.1, jumpKickChance: 0, speed: 0.8 },
  contender: { thinkTime: 0.27, reactBlock: 0.46, aggression: 0.68, turnKickChance: 0.32, jumpKickChance: 0.08, speed: 0.94 },
  master: { thinkTime: 0.18, reactBlock: 0.72, aggression: 0.85, turnKickChance: 0.55, jumpKickChance: 0.16, speed: 1.04 },
};

export const DIFFICULTY_INFO: Record<Difficulty, { label: string; blurb: string }> = {
  rookie: { label: 'Rookie', blurb: 'Slow reads, basic kicks. Learn the forms.' },
  contender: { label: 'Contender', blurb: 'Blocks, counters and mixes body with head.' },
  master: { label: 'Master', blurb: 'Reads your startup, spins and flies in.' },
};

export const MODE_INFO: Record<GameMode, { label: string; tag: string; blurb: string }> = {
  quick: { label: 'Quick Fight', tag: 'Exhibition', blurb: 'Best of 3 rounds against a rival of your chosen rank.' },
  arcade: { label: 'Arcade Ladder', tag: '5 fights', blurb: 'Climb the dojang from White Belt to Grandmaster.' },
  training: { label: 'Training Room', tag: 'Free practice', blurb: 'Infinite time, passive dummy. Drill your combos.' },
};

export const BELT_COLORS: Record<string, string> = {
  'White Belt': '#e2e8f0',
  'Yellow Belt': '#facc15',
  'Blue Belt': '#3b82f6',
  'Red Belt': '#dc2626',
  'Black Belt IX': '#111827',
  'Player': '#22d3ee',
};
