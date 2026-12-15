export type Difficulty = 'rookie' | 'contender' | 'master';
export type GameMode = 'quick' | 'arcade' | 'training';
export type MoveId = 'jab' | 'frontKick' | 'roundhouse' | 'spinKick';
export type Side = 'player' | 'opponent';
export type FightPhase = 'intro' | 'fight' | 'roundEnd' | 'matchEnd';
export type BannerTone = 'round' | 'fight' | 'ko' | 'win' | 'lose' | 'info';

export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  block: boolean;
  punch: boolean;
  kick: boolean;
  highKick: boolean;
  spinKick: boolean;
}

export function emptyInput(): InputState {
  return {
    left: false,
    right: false,
    jump: false,
    block: false,
    punch: false,
    kick: false,
    highKick: false,
    spinKick: false,
  };
}

export interface MoveDef {
  id: MoveId;
  name: string;
  kind: 'punch' | 'kick';
  height: 'body' | 'head';
  points: number;
  damage: number;
  stamina: number;
  startup: number;
  active: number;
  recovery: number;
  range: number;
  lunge: number;
  knockback: number;
  hitstun: number;
  color: string;
  turn?: boolean;
}

export interface AttackInstance {
  moveId: MoveId;
  def: MoveDef;
  elapsed: number;
  hasHit: boolean;
  dir: 1 | -1;
}

export type FighterState = 'idle' | 'walk' | 'jump' | 'block' | 'attack' | 'hit' | 'stun' | 'ko' | 'victory';

export interface FighterColors {
  dobok: string;
  dobokShade: string;
  trim: string;
  skin: string;
  hair: string;
  belt: string;
}

export interface Fighter {
  side: Side;
  name: string;
  beltName: string;
  colors: FighterColors;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  state: FighterState;
  stateTime: number;
  attack: AttackInstance | null;
  stunTimer: number;
  blockHeld: boolean;
  animTime: number;
  roundScore: number;
  totalScore: number;
  combo: number;
  comboTimer: number;
  bestCombo: number;
  hitFlash: number;
  landed: number;
  blocks: number;
  spinTrail: number;
}

export interface Participant {
  id: number;
  name: string;
  beltName: string;
  difficulty: Difficulty;
  colors: FighterColors;
  quote: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'spark' | 'dust' | 'ring' | 'text' | 'trail';
  text?: string;
  gravity?: number;
}

export interface BannerState {
  text: string;
  sub: string;
  tone: BannerTone;
  id: number;
  until: number;
}

export type GameEvent =
  | { type: 'fightStart' }
  | { type: 'roundEnd'; winner: Side | 'draw'; reason: 'ko' | 'time'; round: number }
  | { type: 'matchEnd'; result: MatchResult }
  | { type: 'hit'; attacker: Side; points: number; move: MoveId; blocked: boolean; moveName: string }
  | { type: 'guardBreak'; side: Side }
  | { type: 'jump'; side: Side }
  | { type: 'whoosh'; side: Side; kind: 'punch' | 'kick' }
  | { type: 'ko' };

export interface RoundResult {
  round: number;
  winner: Side | 'draw';
  reason: 'ko' | 'time';
  playerScore: number;
  opponentScore: number;
  playerHp: number;
  opponentHp: number;
}

export interface MatchResult {
  winner: Side | 'draw';
  roundsWon: { player: number; opponent: number };
  rounds: RoundResult[];
  playerScore: number;
  opponentScore: number;
  bestCombo: number;
  totalHits: number;
  blocks: number;
  mode: GameMode;
  difficulty: Difficulty;
  durationSeconds: number;
}

export interface GameConfig {
  mode: GameMode;
  difficulty: Difficulty;
  playerName: string;
  opponent: Participant;
  maxRounds?: number;
  roundTime?: number;
  aiEnabled?: boolean;
}
