import { AI_PARAMS, PLAYER_COLORS } from './content';
import { MOVES } from './moves';
import {
  emptyInput,
  type AttackInstance,
  type BannerState,
  type BannerTone,
  type Difficulty,
  type Fighter,
  type FighterColors,
  type FightPhase,
  type GameConfig,
  type GameEvent,
  type GameMode,
  type InputState,
  type MatchResult,
  type MoveDef,
  type MoveId,
  type Participant,
  type Particle,
  type RoundResult,
  type Side,
} from './types';

/** Logical arena is always 1000x560; the canvas is scaled responsively. */
export const ARENA = {
  W: 1000,
  H: 560,
  GROUND_Y: 470,
  STEP_LINE: 392,
  MIN_X: 96,
  MAX_X: 904,
  MIN_SEPARATION: 54,
} as const;

const WALK_SPEED = 272;
const AIR_ACCEL = 900;
const AIR_MAX = 236;
const JUMP_VELOCITY = 700;
const GRAVITY = 2400;
const FRICTION = 7.5;
const STAMINA_REGEN = 22;
const BLOCK_REGEN = 8;
const BODY_HIT_HEIGHT = 96;
const HEAD_HIT_HEIGHT = 140;
const HURT_TOP = 168;
const TRAINING_DUMMY_REGEN = 22;
const ROUND_END_DELAY = 2.7;

interface Brain {
  thinkTimer: number;
  blockTimer: number;
  mode: 'approach' | 'retreat' | 'hold' | 'rest';
  modeTimer: number;
  pendingMove: MoveId | null;
  moveCooldown: number;
  jumpTimer: number;
  jumpRequest: boolean;
  reacted: boolean;
}

function createBrain(): Brain {
  return {
    thinkTimer: 0.55,
    blockTimer: 0,
    mode: 'approach',
    modeTimer: 0.35,
    pendingMove: null,
    moveCooldown: 0.7,
    jumpTimer: 0,
    jumpRequest: false,
    reacted: false,
  };
}

function makeFighter(side: Side, name: string, beltName: string, colors: FighterColors, x: number, facing: 1 | -1): Fighter {
  return {
    side,
    name,
    beltName,
    colors,
    x,
    y: 0,
    vx: 0,
    vy: 0,
    facing,
    hp: 100,
    maxHp: 100,
    stamina: 100,
    maxStamina: 100,
    state: 'idle',
    stateTime: 0,
    attack: null,
    stunTimer: 0,
    blockHeld: false,
    animTime: Math.random() * 2,
    roundScore: 0,
    totalScore: 0,
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    hitFlash: 0,
    landed: 0,
    blocks: 0,
    spinTrail: 0,
  };
}

function pickWeighted(options: Array<[MoveId, number]>): MoveId | null {
  let total = 0;
  for (const [, weight] of options) total += weight;
  if (total <= 0) return null;
  let roll = Math.random() * total;
  for (const [id, weight] of options) {
    roll -= weight;
    if (roll <= 0) return id;
  }
  return options[options.length - 1][0];
}

export class GameEngine {
  readonly mode: GameMode;
  readonly difficulty: Difficulty;
  readonly maxRounds: number;
  readonly roundTime: number;
  readonly aiEnabled: boolean;
  readonly isTraining: boolean;
  readonly opponentProfile: Participant;

  readonly player: Fighter;
  readonly opponent: Fighter;

  phase: FightPhase = 'intro';
  phaseTime = 0;
  round = 1;
  roundsWon = { player: 0, opponent: 0 };
  roundResults: RoundResult[] = [];
  timeLeft = 60;
  clock = 0;
  elapsed = 0;
  result: MatchResult | null = null;
  banner: BannerState | null = null;
  particles: Particle[] = [];
  shake = 0;

  private bannerSeq = 0;
  private prevPlayer: InputState = emptyInput();
  private prevOpponent: InputState = emptyInput();
  private brain: Brain = createBrain();
  private readonly emit: (event: GameEvent) => void;

  constructor(config: GameConfig, emit?: (event: GameEvent) => void) {
    this.mode = config.mode;
    this.difficulty = config.difficulty;
    this.aiEnabled = config.aiEnabled ?? true;
    this.isTraining = config.mode === 'training';
    this.maxRounds = config.maxRounds ?? 3;
    this.roundTime = config.roundTime ?? 60;
    this.emit = emit ?? (() => undefined);
    this.opponentProfile = config.opponent;

    this.player = makeFighter('player', config.playerName || 'Challenger', 'Player', PLAYER_COLORS, 330, 1);
    this.opponent = makeFighter('opponent', config.opponent.name, config.opponent.beltName, config.opponent.colors, 670, -1);
    this.startRound();
  }

  // --------------------------------------------------------------- lifecycle

  private startRound(): void {
    this.resetFighter(this.player, 330, 1);
    this.resetFighter(this.opponent, 670, -1);
    this.timeLeft = this.roundTime;
    this.phase = 'intro';
    this.phaseTime = 0;
    this.shake = 0;
    this.brain = createBrain();
    this.prevPlayer = emptyInput();
    this.prevOpponent = emptyInput();
    this.particles = [];

    const title = this.isTraining ? 'TRAINING ROOM' : `ROUND ${this.round}`;
    const sub = this.isTraining
      ? 'Free practice · no time limit'
      : `${this.opponentProfile.name} · ${this.opponentProfile.beltName}`;
    this.setBanner(title, 'round', 1.15, sub);
  }

  private resetFighter(f: Fighter, x: number, facing: 1 | -1): void {
    f.x = x;
    f.y = 0;
    f.vx = 0;
    f.vy = 0;
    f.facing = facing;
    f.hp = f.maxHp;
    f.stamina = f.maxStamina;
    f.state = 'idle';
    f.stateTime = 0;
    f.attack = null;
    f.stunTimer = 0;
    f.blockHeld = false;
    f.roundScore = 0;
    f.combo = 0;
    f.comboTimer = 0;
    f.hitFlash = 0;
    f.spinTrail = 0;
  }

  private setBanner(text: string, tone: BannerTone, seconds: number, sub = ''): void {
    this.bannerSeq += 1;
    this.banner = { text, sub, tone, id: this.bannerSeq, until: this.clock + seconds };
  }

  private updatePhase(dt: number): void {
    this.phaseTime += dt;

    if (this.phase === 'intro') {
      if (this.phaseTime >= 1.15) {
        this.phase = 'fight';
        this.phaseTime = 0;
        this.setBanner('FIGHT!', 'fight', 0.75);
        this.emit({ type: 'fightStart' });
      }
      return;
    }

    if (this.phase === 'fight') {
      this.elapsed += dt;
      if (!this.isTraining) {
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) {
          this.timeLeft = 0;
          this.endRound('time');
        }
      }
      return;
    }

    if (this.phase === 'roundEnd' && this.phaseTime >= ROUND_END_DELAY) {
      const decided = this.round >= this.maxRounds || this.roundsWon.player >= 2 || this.roundsWon.opponent >= 2;
      if (decided) {
        this.finishMatch();
      } else {
        this.round += 1;
        this.startRound();
      }
    }
  }

  // ------------------------------------------------------------------ update

  update(dtRaw: number, playerInput: InputState): void {
    const dt = Math.max(0, Math.min(0.05, dtRaw));
    if (dt <= 0) return;
    this.clock += dt;

    if (this.banner && this.clock >= this.banner.until) this.banner = null;
    this.shake = Math.max(0, this.shake - dt * 44);
    this.updateParticles(dt);

    if (this.phase === 'matchEnd') {
      this.player.animTime += dt;
      this.opponent.animTime += dt;
      return;
    }

    this.updatePhase(dt);

    const pInput: InputState = { ...playerInput };
    let oInput: InputState = emptyInput();
    if (this.aiEnabled && !this.isTraining && this.phase === 'fight') {
      oInput = this.thinkAI(dt);
    }

    this.updateFighter(this.player, this.opponent, pInput, this.prevPlayer, dt);
    this.updateFighter(this.opponent, this.player, oInput, this.prevOpponent, dt);
    this.separate();

    if (this.phase === 'fight') {
      this.resolveAttacks();
      this.checkRoundEnd();
    }

    this.prevPlayer = pInput;
    this.prevOpponent = { ...oInput };
  }

  private separate(): void {
    const a = this.player;
    const b = this.opponent;
    const dx = b.x - a.x;
    const overlap = ARENA.MIN_SEPARATION - Math.abs(dx);
    if (overlap <= 0) return;
    const dir = dx >= 0 ? 1 : -1;
    a.x -= dir * overlap * 0.5;
    b.x += dir * overlap * 0.5;
    a.x = Math.max(ARENA.MIN_X, Math.min(ARENA.MAX_X, a.x));
    b.x = Math.max(ARENA.MIN_X, Math.min(ARENA.MAX_X, b.x));
  }

  private updateFighter(f: Fighter, other: Fighter, input: InputState, prev: InputState, dt: number): void {
    f.animTime += dt;
    f.stateTime += dt;
    f.hitFlash = Math.max(0, f.hitFlash - dt);
    f.spinTrail = Math.max(0, f.spinTrail - dt);

    if (f.combo > 0) {
      f.comboTimer -= dt;
      if (f.comboTimer <= 0) f.combo = 0;
    }

    const dummy = this.isTraining && f.side === 'opponent';
    if (this.phase === 'fight') {
      const regen = dummy ? 80 : f.state === 'block' ? BLOCK_REGEN : STAMINA_REGEN;
      f.stamina = Math.min(f.maxStamina, f.stamina + regen * dt);
      if (dummy) f.hp = Math.min(f.maxHp, f.hp + TRAINING_DUMMY_REGEN * dt);
    }

    if (f.state === 'hit' || f.state === 'stun') {
      f.stunTimer -= dt;
      if (f.stunTimer <= 0) {
        f.state = f.y > 0.5 ? 'jump' : 'idle';
        f.stateTime = 0;
      }
    }

    const grounded = f.y <= 0.01;
    const canControl =
      this.phase === 'fight' &&
      !dummy &&
      (f.state === 'idle' || f.state === 'walk' || f.state === 'jump' || f.state === 'block');

    // --- Jump
    if (canControl && grounded && input.jump && !prev.jump && f.state !== 'block' && f.stamina >= 4) {
      f.vy = JUMP_VELOCITY;
      f.y = 0.02;
      f.state = 'jump';
      f.stateTime = 0;
      f.stamina -= 4;
      this.emit({ type: 'jump', side: f.side });
      this.spawnDust(f.x, ARENA.GROUND_Y, 7);
    }

    // --- Guard
    if (canControl) {
      if (input.block && grounded) {
        if (f.state !== 'block') {
          f.state = 'block';
          f.stateTime = 0;
        }
        f.blockHeld = true;
      } else {
        f.blockHeld = false;
        if (f.state === 'block') {
          f.state = 'idle';
          f.stateTime = 0;
        }
      }
    } else {
      f.blockHeld = false;
    }

    // --- Start an attack
    if (canControl && f.state !== 'attack') {
      let moveId: MoveId | null = null;
      if (input.spinKick && !prev.spinKick) moveId = 'spinKick';
      else if (input.highKick && !prev.highKick) moveId = 'roundhouse';
      else if (input.kick && !prev.kick) moveId = 'frontKick';
      else if (input.punch && !prev.punch) moveId = 'jab';
      if (moveId) {
        const def = MOVES[moveId];
        if (f.stamina >= def.stamina) {
          this.startAttack(f, def);
        } else {
          this.spawnText(f.x, ARENA.GROUND_Y - 176 - f.y * 0.6, 'NEED STAMINA', '#fca5a5', 0.7);
        }
      }
    }

    // --- Movement
    let moveDir = 0;
    if (canControl && f.state !== 'attack' && f.state !== 'block') {
      if (input.left) moveDir -= 1;
      if (input.right) moveDir += 1;
    }

    const airborne = f.y > 0.01;
    const speed = f.side === 'opponent' && this.aiEnabled ? WALK_SPEED * AI_PARAMS[this.difficulty].speed : WALK_SPEED;

    if (!airborne) {
      if (f.state === 'attack' && f.attack) {
        const a = f.attack;
        const driveTime = Math.max(0.06, a.def.startup + a.def.active);
        if (a.elapsed < driveTime) {
          f.x += a.dir * (a.def.lunge / driveTime) * dt;
        }
      } else if (moveDir !== 0 && (f.state === 'idle' || f.state === 'walk')) {
        f.x += moveDir * speed * dt;
        if (f.state === 'idle') {
          f.state = 'walk';
          f.stateTime = 0;
        }
      } else if (f.state === 'walk') {
        f.state = 'idle';
        f.stateTime = 0;
      }
    } else if (moveDir !== 0 && f.state !== 'attack') {
      f.vx += moveDir * AIR_ACCEL * dt;
      f.vx = Math.max(-AIR_MAX, Math.min(AIR_MAX, f.vx));
    }

    // --- Attack timeline
    if (f.attack) {
      const a = f.attack;
      a.elapsed += dt;
      if (a.def.turn && a.elapsed >= a.def.startup * 0.65 && a.elapsed <= a.def.startup + a.def.active + 0.16) {
        f.spinTrail = 0.16;
      }
      const total = a.def.startup + a.def.active + a.def.recovery;
      if (a.elapsed >= total) {
        f.attack = null;
        if (f.state === 'attack') {
          f.state = f.y > 0.5 ? 'jump' : 'idle';
          f.stateTime = 0;
        }
      }
    }

    // --- Knockback impulse
    f.x += f.vx * dt;
    f.vx *= Math.exp(-FRICTION * dt);
    if (Math.abs(f.vx) < 6) f.vx = 0;

    // --- Jump physics
    if (f.y > 0.01 || f.vy > 0) {
      f.vy -= GRAVITY * dt;
      f.y += f.vy * dt;
      if (f.y <= 0) {
        f.y = 0;
        f.vy = 0;
        if (f.state === 'jump') {
          f.state = 'idle';
          f.stateTime = 0;
        }
        this.spawnDust(f.x, ARENA.GROUND_Y, 5);
      }
    }

    f.x = Math.max(ARENA.MIN_X, Math.min(ARENA.MAX_X, f.x));

    // --- Auto facing (never mid-attack or while stunned)
    if (f.state === 'idle' || f.state === 'walk' || f.state === 'jump' || f.state === 'block') {
      const want: 1 | -1 = other.x >= f.x ? 1 : -1;
      if (want !== f.facing && Math.abs(other.x - f.x) > 6) f.facing = want;
    }
  }

  private startAttack(f: Fighter, def: MoveDef): void {
    const instance: AttackInstance = { moveId: def.id, def, elapsed: 0, hasHit: false, dir: f.facing };
    f.attack = instance;
    f.state = 'attack';
    f.stateTime = 0;
    f.stamina = Math.max(0, f.stamina - def.stamina);
    f.spinTrail = 0;
    this.emit({ type: 'whoosh', side: f.side, kind: def.kind });
  }

  // ------------------------------------------------------------------ combat

  private resolveAttacks(): void {
    this.tryHit(this.player, this.opponent);
    this.tryHit(this.opponent, this.player);
  }

  private tryHit(attacker: Fighter, target: Fighter): void {
    const a = attacker.attack;
    if (!a || a.hasHit) return;
    if (a.elapsed < a.def.startup) return;
    if (a.elapsed > a.def.startup + a.def.active) return;
    if (target.state === 'ko' || target.state === 'victory') return;

    const dx = (target.x - attacker.x) * attacker.facing;
    if (dx <= 8 || dx > a.def.range + 26) return;

    const height = (a.def.height === 'head' ? HEAD_HIT_HEIGHT : BODY_HIT_HEIGHT) + attacker.y * 0.9;
    if (height < target.y - 4 || height > target.y + HURT_TOP + 6) return;

    a.hasHit = true;
    this.applyHit(attacker, target, a.def);
  }

  private applyHit(attacker: Fighter, target: Fighter, move: MoveDef): void {
    const baseHeight = move.height === 'head' ? HEAD_HIT_HEIGHT : BODY_HIT_HEIGHT;
    const impactX = attacker.x + attacker.facing * Math.min(move.range * 0.82, Math.max(28, Math.abs(target.x - attacker.x) * 0.7));
    const impactY = ARENA.GROUND_Y - (baseHeight + target.y * 0.8);

    const targetFacesAttacker = (attacker.x - target.x) * target.facing >= 0;
    const blocked = target.state === 'block' && targetFacesAttacker;

    if (blocked) {
      target.hp = Math.max(0, target.hp - Math.max(1, move.damage * 0.18));
      target.stamina = Math.max(0, target.stamina - move.stamina * 0.72);
      target.vx = attacker.facing * move.knockback * 0.85;
      target.hitFlash = 0.1;
      target.blocks += 1;
      attacker.vx = -attacker.facing * 64;
      this.spawnBlockSparks(impactX, impactY);
      this.addShake(2.5 + move.points * 0.6);
      this.emit({ type: 'hit', attacker: attacker.side, points: 0, move: move.id, blocked: true, moveName: move.name });

      if (target.stamina <= 0.5) {
        target.state = 'stun';
        target.stunTimer = 0.95;
        target.stateTime = 0;
        target.blockHeld = false;
        target.attack = null;
        target.hp = Math.max(0, target.hp - 2);
        this.spawnBurst(impactX, impactY, 16, '#fde68a');
        this.spawnRing(impactX, impactY, '#fbbf24');
        this.spawnText(target.x, ARENA.GROUND_Y - 186 - target.y * 0.7, 'GUARD BREAK', '#fbbf24', 0.95);
        this.addShake(9);
        this.emit({ type: 'guardBreak', side: target.side });
      }
      return;
    }

    target.hp = Math.max(0, target.hp - move.damage);
    attacker.roundScore += move.points;
    attacker.totalScore += move.points;
    attacker.landed += 1;
    attacker.combo = attacker.comboTimer > 0 ? attacker.combo + 1 : 1;
    attacker.comboTimer = 1.15;
    attacker.bestCombo = Math.max(attacker.bestCombo, attacker.combo);

    target.state = 'hit';
    target.stunTimer = move.hitstun;
    target.stateTime = 0;
    target.attack = null;
    target.blockHeld = false;
    target.vx = attacker.facing * move.knockback;
    target.hitFlash = 0.2;
    if (target.y > 4) target.vy = Math.max(target.vy, 240);

    this.spawnBurst(impactX, impactY, move.kind === 'kick' ? 18 : 10, move.color);
    this.spawnRing(impactX, impactY, move.color);
    this.spawnText(target.x, ARENA.GROUND_Y - 172 - target.y * 0.6, `+${move.points}`, '#fef08a', 0.9);
    if (move.points >= 5) {
      this.spawnText(target.x, ARENA.GROUND_Y - 214 - target.y * 0.6, 'SPINNING HEAD KICK!', '#fbbf24', 1.05);
    } else if (move.points >= 3) {
      this.spawnText(target.x, ARENA.GROUND_Y - 206 - target.y * 0.6, 'HEAD SHOT', '#7dd3fc', 0.85);
    }
    if (attacker.combo >= 2) {
      this.spawnText(attacker.x, ARENA.GROUND_Y - 198 - attacker.y * 0.6, `${attacker.combo} HIT COMBO`, '#67e8f9', 0.9);
    }

    this.addShake(move.damage * 0.6);
    this.emit({ type: 'hit', attacker: attacker.side, points: move.points, move: move.id, blocked: false, moveName: move.name });

    if (target.hp <= 0) {
      this.spawnBurst(impactX, impactY, 30, '#fef08a');
      this.addShake(16);
      this.emit({ type: 'ko' });
    }
  }

  private checkRoundEnd(): void {
    if (this.phase !== 'fight' || this.isTraining) return;
    if (this.player.hp <= 0 || this.opponent.hp <= 0) this.endRound('ko');
  }

  private endRound(reason: 'ko' | 'time'): void {
    if (this.phase !== 'fight') return;
    const p = this.player;
    const o = this.opponent;

    let winner: Side | 'draw';
    if (reason === 'ko') {
      if (p.hp <= 0 && o.hp <= 0) winner = p.roundScore > o.roundScore ? 'player' : o.roundScore > p.roundScore ? 'opponent' : 'draw';
      else winner = p.hp <= 0 ? 'opponent' : 'player';
    } else if (p.roundScore !== o.roundScore) {
      winner = p.roundScore > o.roundScore ? 'player' : 'opponent';
    } else if (p.hp !== o.hp) {
      winner = p.hp > o.hp ? 'player' : 'opponent';
    } else {
      winner = 'draw';
    }

    this.roundResults.push({
      round: this.round,
      winner,
      reason,
      playerScore: p.roundScore,
      opponentScore: o.roundScore,
      playerHp: Math.round(p.hp),
      opponentHp: Math.round(o.hp),
    });

    if (winner === 'player') this.roundsWon.player += 1;
    else if (winner === 'opponent') this.roundsWon.opponent += 1;

    p.attack = null;
    o.attack = null;
    p.vx = 0;
    o.vx = 0;
    p.blockHeld = false;
    o.blockHeld = false;
    p.spinTrail = 0;
    o.spinTrail = 0;

    if (reason === 'ko') {
      const loser = winner === 'opponent' ? p : winner === 'player' ? o : null;
      const champion = winner === 'player' ? p : winner === 'opponent' ? o : null;
      if (loser) {
        loser.state = 'ko';
        loser.stateTime = 0;
        loser.y = 0;
        loser.vy = 0;
        loser.vx = winner === 'player' ? p.facing * 150 : winner === 'opponent' ? o.facing * 150 : 0;
      }
      if (champion) {
        champion.state = 'victory';
        champion.stateTime = 0;
      }
      if (!champion && !loser) {
        p.state = 'ko';
        o.state = 'ko';
      }
      const sub = winner === 'player' ? 'Round to you' : winner === 'opponent' ? 'Round to rival' : 'Double knockout';
      this.setBanner('K.O.!', 'ko', ROUND_END_DELAY, sub);
    } else {
      if (winner === 'player') {
        p.state = 'victory';
        o.state = 'idle';
      } else if (winner === 'opponent') {
        o.state = 'victory';
        p.state = 'idle';
      } else {
        p.state = 'idle';
        o.state = 'idle';
      }
      p.blockHeld = false;
      o.blockHeld = false;
      const sub = winner === 'player' ? 'Round to you' : winner === 'opponent' ? 'Round to rival' : 'Round drawn';
      this.setBanner('TIME UP', 'round', ROUND_END_DELAY, sub);
    }

    this.phase = 'roundEnd';
    this.phaseTime = 0;
    this.emit({ type: 'roundEnd', winner, reason, round: this.round });
  }

  private finishMatch(): void {
    const p = this.player;
    const o = this.opponent;
    let winner: Side | 'draw';
    if (this.roundsWon.player !== this.roundsWon.opponent) {
      winner = this.roundsWon.player > this.roundsWon.opponent ? 'player' : 'opponent';
    } else if (p.totalScore !== o.totalScore) {
      winner = p.totalScore > o.totalScore ? 'player' : 'opponent';
    } else {
      winner = 'draw';
    }

    const result: MatchResult = {
      winner,
      roundsWon: { ...this.roundsWon },
      rounds: [...this.roundResults],
      playerScore: p.totalScore,
      opponentScore: o.totalScore,
      bestCombo: p.bestCombo,
      totalHits: p.landed,
      blocks: p.blocks,
      mode: this.mode,
      difficulty: this.difficulty,
      durationSeconds: Math.round(this.elapsed),
    };

    this.result = result;
    this.phase = 'matchEnd';
    this.phaseTime = 0;
    if (winner === 'player') {
      p.state = 'victory';
      p.y = 0;
      p.vy = 0;
    } else if (winner === 'opponent') {
      o.state = 'victory';
      o.y = 0;
      o.vy = 0;
    }
    this.setBanner(winner === 'player' ? 'VICTORY' : winner === 'opponent' ? 'DEFEAT' : 'DRAW', winner === 'player' ? 'win' : winner === 'opponent' ? 'lose' : 'info', 2.6, '');
    this.emit({ type: 'matchEnd', result });
  }

  // ---------------------------------------------------------------------- AI

  private thinkAI(dt: number): InputState {
    const o = this.opponent;
    const p = this.player;
    const b = this.brain;
    const params = AI_PARAMS[this.difficulty];
    const inp = emptyInput();

    b.thinkTimer -= dt;
    b.blockTimer = Math.max(0, b.blockTimer - dt);
    b.modeTimer = Math.max(0, b.modeTimer - dt);
    b.moveCooldown = Math.max(0, b.moveCooldown - dt);
    b.jumpTimer = Math.max(0, b.jumpTimer - dt);

    const dx = p.x - o.x;
    const dist = Math.abs(dx);
    const canStart = o.state === 'idle' || o.state === 'walk' || o.state === 'jump' || o.state === 'block';

    // React to each incoming attack once.
    const threat =
      p.attack !== null &&
      p.attack.elapsed <= p.attack.def.startup + p.attack.def.active &&
      (o.x - p.x) * p.facing > 0 &&
      Math.abs(o.x - p.x) <= p.attack.def.range + 34;
    if (!threat) {
      b.reacted = false;
    } else if (!b.reacted) {
      b.reacted = true;
      if (Math.random() < params.reactBlock && o.stamina > 8 && canStart) {
        b.blockTimer = 0.34 + Math.random() * 0.26;
        b.pendingMove = null;
      }
    }

    if (b.thinkTimer <= 0) {
      b.thinkTimer = params.thinkTime * (0.72 + Math.random() * 0.56);

      if (b.blockTimer > 0) {
        // Holding guard; keep current plan empty.
      } else if (o.stamina < 18) {
        b.pendingMove = null;
        b.mode = dist < 170 ? 'retreat' : 'rest';
        b.modeTimer = 0.4 + Math.random() * 0.35;
      } else if (canStart && b.moveCooldown <= 0 && dist <= 158 && Math.random() < params.aggression) {
        const options: Array<[MoveId, number]> = [];
        if (dist <= 94 && o.stamina >= MOVES.jab.stamina) options.push(['jab', 0.24]);
        if (dist >= 48 && dist <= 124 && o.stamina >= MOVES.frontKick.stamina) options.push(['frontKick', 0.34]);
        if (dist >= 58 && dist <= 142 && o.stamina >= MOVES.roundhouse.stamina) options.push(['roundhouse', 0.42]);
        if (dist >= 80 && dist <= 156 && o.stamina >= MOVES.spinKick.stamina) options.push(['spinKick', params.turnKickChance]);
        const choice = pickWeighted(options);
        if (choice) {
          b.pendingMove = choice;
          b.moveCooldown = 0.34 + Math.random() * 0.36;
          b.mode = 'hold';
          b.modeTimer = 0.2;
        } else {
          b.mode = 'approach';
          b.modeTimer = 0.35;
        }
      } else if (dist > 160) {
        b.mode = 'approach';
        b.modeTimer = 0.45;
        if (params.jumpKickChance > 0 && dist > 175 && dist < 300 && b.jumpTimer <= 0 && Math.random() < params.jumpKickChance) {
          b.jumpRequest = true;
          b.pendingMove = 'roundhouse';
          b.jumpTimer = 2.4;
        }
      } else if (dist < 82 && Math.random() < 0.4) {
        b.mode = 'retreat';
        b.modeTimer = 0.24;
      } else {
        b.mode = dist > 100 ? 'approach' : 'hold';
        b.modeTimer = 0.3;
      }
    }

    if (b.blockTimer > 0 && o.stamina > 4 && o.y <= 0.01) {
      inp.block = true;
      return inp;
    }

    if (b.jumpRequest && o.y <= 0.01 && canStart) {
      inp.jump = true;
      b.jumpRequest = false;
    }

    if (b.pendingMove) {
      const move = b.pendingMove;
      const def = MOVES[move];
      const facingOk = (p.x - o.x) * o.facing > 0;
      if (canStart && facingOk && o.stamina >= def.stamina) {
        if (move === 'jab') inp.punch = true;
        else if (move === 'frontKick') inp.kick = true;
        else if (move === 'roundhouse') inp.highKick = true;
        else inp.spinKick = true;
        b.pendingMove = null;
        b.mode = 'hold';
        b.modeTimer = 0.16;
        return inp;
      }
      if (o.stamina < def.stamina) b.pendingMove = null;
      else if (!canStart && o.state !== 'jump') b.pendingMove = null;
    }

    if (o.state === 'idle' || o.state === 'walk' || o.state === 'jump') {
      if (b.mode === 'approach' && b.modeTimer > 0 && dist > 70) {
        if (dx > 0) inp.right = true;
        else inp.left = true;
      } else if (b.mode === 'retreat' && b.modeTimer > 0) {
        if (dx > 0) inp.left = true;
        else inp.right = true;
      }
    }

    return inp;
  }

  // --------------------------------------------------------------- particles

  private addShake(amount: number): void {
    this.shake = Math.min(17, Math.max(this.shake, amount));
  }

  private addParticle(p: Particle): void {
    if (this.particles.length > 300) this.particles.shift();
    this.particles.push(p);
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.gravity) p.vy += p.gravity * dt;
      p.vx *= Math.exp(-2.2 * dt);
    }
  }

  private spawnBurst(x: number, y: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 140 + Math.random() * 430;
      const life = 0.22 + Math.random() * 0.36;
      this.addParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        life,
        maxLife: life,
        size: 2 + Math.random() * 3.2,
        color,
        kind: 'spark',
        gravity: 540,
      });
    }
  }

  private spawnBlockSparks(x: number, y: number): void {
    for (let i = 0; i < 9; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const speed = 130 + Math.random() * 240;
      const life = 0.16 + Math.random() * 0.2;
      this.addParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        size: 2.2,
        color: '#93c5fd',
        kind: 'spark',
        gravity: 380,
      });
    }
    this.addParticle({ x, y, vx: 0, vy: 0, life: 0.2, maxLife: 0.2, size: 8, color: '#93c5fd', kind: 'ring' });
  }

  private spawnDust(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const life = 0.3 + Math.random() * 0.3;
      this.addParticle({
        x: x + (Math.random() - 0.5) * 44,
        y: y - 2,
        vx: (Math.random() - 0.5) * 120,
        vy: -20 - Math.random() * 60,
        life,
        maxLife: life,
        size: 5 + Math.random() * 6,
        color: '#cbd5e1',
        kind: 'dust',
      });
    }
  }

  private spawnRing(x: number, y: number, color: string): void {
    this.addParticle({ x, y, vx: 0, vy: 0, life: 0.34, maxLife: 0.34, size: 10, color, kind: 'ring' });
  }

  private spawnText(x: number, y: number, text: string, color: string, duration = 0.85): void {
    this.addParticle({
      x,
      y,
      vx: 0,
      vy: -46,
      life: duration,
      maxLife: duration,
      size: text.length > 7 ? 19 : 30,
      color,
      kind: 'text',
      text,
    });
  }
}
