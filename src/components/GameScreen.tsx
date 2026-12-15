import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { ActiveMatch } from '../appTypes';
import { sfx } from '../game/audio';
import { BELT_COLORS, DIFFICULTY_INFO, LADDER, MODE_INFO } from '../game/content';
import { ARENA, GameEngine } from '../game/engine';
import { renderGame } from '../game/renderer';
import {
  emptyInput,
  type BannerState,
  type FightPhase,
  type GameEvent,
  type InputState,
  type MatchResult,
} from '../game/types';
import { TouchControls } from './TouchControls';

interface GameScreenProps {
  match: ActiveMatch;
  playerName: string;
  playerBelt: string;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onExit: () => void;
  onRematch: () => void;
  onNextFight: () => void;
  onMatchEnd: (result: MatchResult, match: ActiveMatch) => void;
  submitScore: (result: MatchResult, match: ActiveMatch) => Promise<number | null>;
}

interface HudState {
  phase: FightPhase;
  round: number;
  maxRounds: number;
  timeLeft: number;
  pWon: number;
  oWon: number;
  pHp: number;
  oHp: number;
  pStamina: number;
  oStamina: number;
  pScore: number;
  oScore: number;
  pRound: number;
  oRound: number;
  pCombo: number;
  banner: BannerState | null;
}

const MOVE_KEYS: Record<string, keyof InputState> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'jump',
  KeyW: 'jump',
  Space: 'jump',
  ArrowDown: 'block',
  KeyS: 'block',
  ShiftLeft: 'block',
  ShiftRight: 'block',
  KeyJ: 'punch',
  KeyK: 'kick',
  KeyL: 'highKick',
  KeyI: 'spinKick',
};

function readHud(engine: GameEngine): HudState {
  const p = engine.player;
  const o = engine.opponent;
  return {
    phase: engine.phase,
    round: engine.round,
    maxRounds: engine.maxRounds,
    timeLeft: Math.max(0, Math.ceil(engine.timeLeft)),
    pWon: engine.roundsWon.player,
    oWon: engine.roundsWon.opponent,
    pHp: Math.round(p.hp),
    oHp: Math.round(o.hp),
    pStamina: Math.round(p.stamina),
    oStamina: Math.round(o.stamina),
    pScore: p.totalScore,
    oScore: o.totalScore,
    pRound: p.roundScore,
    oRound: o.roundScore,
    pCombo: p.combo,
    banner: engine.banner ? { ...engine.banner } : null,
  };
}

function hudSignature(engine: GameEngine): string {
  const p = engine.player;
  const o = engine.opponent;
  return [
    engine.phase,
    engine.round,
    Math.max(0, Math.ceil(engine.timeLeft)),
    engine.roundsWon.player,
    engine.roundsWon.opponent,
    Math.round(p.hp),
    Math.round(o.hp),
    Math.round(p.stamina / 2),
    Math.round(o.stamina / 2),
    p.totalScore,
    o.totalScore,
    p.roundScore,
    o.roundScore,
    p.combo,
    engine.banner ? engine.banner.id : 0,
  ].join('|');
}

function fillInput(target: InputState, keys: Set<keyof InputState>, touch: InputState): InputState {
  target.left = keys.has('left') || touch.left;
  target.right = keys.has('right') || touch.right;
  target.jump = keys.has('jump') || touch.jump;
  target.block = keys.has('block') || touch.block;
  target.punch = keys.has('punch') || touch.punch;
  target.kick = keys.has('kick') || touch.kick;
  target.highKick = keys.has('highKick') || touch.highKick;
  target.spinKick = keys.has('spinKick') || touch.spinKick;
  return target;
}

function FighterPanel(props: {
  side: 'player' | 'opponent';
  name: string;
  belt: string;
  hp: number;
  stamina: number;
  score: number;
  roundScore: number;
  combo: number;
}) {
  const lowHp = props.hp <= 30;
  const lowSt = props.stamina <= 20;
  const hp = Math.max(0, Math.min(100, props.hp));
  const st = Math.max(0, Math.min(100, props.stamina));
  return (
    <div className={`fighter-panel fighter-panel--${props.side}`}>
      <div className="fp-top">
        <span className="fp-name">{props.name}</span>
        <span className="fp-score">
          {props.score}
          <small>PTS</small>
        </span>
      </div>
      <div className="bar" role="meter" aria-label={`${props.name} health`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={hp}>
        <div className={`bar-fill hp-fill${lowHp ? ' low' : ''}`} style={{ width: `${hp}%` }} />
      </div>
      <div
        className="bar"
        role="meter"
        aria-label={`${props.name} stamina`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={st}
      >
        <div className={`bar-fill stamina-fill${lowSt ? ' low' : ''}`} style={{ width: `${st}%` }} />
      </div>
      <div className="fp-meta">
        <span className="fp-belt">
          <i className="belt-mini" style={{ background: BELT_COLORS[props.belt] ?? '#e2e8f0' }} />
          {props.belt}
        </span>
        <span className="fp-roundpts">{props.roundScore} round pts</span>
        {props.combo >= 2 && <span className="fp-combo">{props.combo}x combo</span>}
      </div>
    </div>
  );
}

export function GameScreen({
  match,
  playerName,
  playerBelt,
  soundEnabled,
  onToggleSound,
  onExit,
  onRematch,
  onNextFight,
  onMatchEnd,
  submitScore,
}: GameScreenProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const keysRef = useRef<Set<keyof InputState>>(new Set());
  const touchRef = useRef<InputState>(emptyInput());
  const inputRef = useRef<InputState>(emptyInput());
  const sigRef = useRef('');
  const pausedRef = useRef(false);
  const resultVisibleRef = useRef(false);

  const callbacksRef = useRef({ match, playerName, soundEnabled, onMatchEnd, submitScore, onNextFight });
  callbacksRef.current = { match, playerName, soundEnabled, onMatchEnd, submitScore, onNextFight };

  const [hud, setHud] = useState<HudState | null>(null);
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<MatchResult | null>(null);
  const [resultVisible, setResultVisible] = useState(false);
  const [rank, setRank] = useState<number | null>(null);
  const [rankState, setRankState] = useState<'idle' | 'saving' | 'done'>('idle');
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });

  pausedRef.current = paused;
  resultVisibleRef.current = resultVisible;

  const togglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || engine.phase === 'matchEnd') return;
    keysRef.current.clear();
    setPaused((prev) => {
      const next = !prev;
      pausedRef.current = next;
      return next;
    });
  }, []);

  const handleTouchPress = useCallback((key: keyof InputState, down: boolean) => {
    touchRef.current[key] = down;
  }, []);

  // Engine + render loop for this match instance.
  useEffect(() => {
    const current = callbacksRef.current;
    const m = current.match;
    const timers: number[] = [];

    const engine = new GameEngine(
      {
        mode: m.mode,
        difficulty: m.difficulty,
        playerName: current.playerName,
        opponent: m.opponent,
        maxRounds: m.mode === 'training' ? 1 : 3,
        roundTime: 60,
        aiEnabled: m.mode !== 'training',
      },
      (ev: GameEvent) => {
        const cb = callbacksRef.current;
        if (cb.soundEnabled) {
          if (ev.type === 'fightStart') {
            sfx.bell();
            sfx.fight();
            sfx.crowd(false);
          } else if (ev.type === 'whoosh') {
            sfx.whoosh(ev.kind);
          } else if (ev.type === 'jump') {
            if (ev.side === 'player') sfx.jump();
          } else if (ev.type === 'hit') {
            sfx.hit(ev.points, ev.blocked);
          } else if (ev.type === 'guardBreak') {
            sfx.guardBreak();
          } else if (ev.type === 'ko') {
            sfx.ko();
            sfx.crowd(true);
          } else if (ev.type === 'roundEnd') {
            sfx.bell();
            if (ev.reason === 'time') sfx.crowd(false);
          } else if (ev.type === 'matchEnd') {
            if (ev.result.winner === 'player') sfx.victory();
            else if (ev.result.winner === 'opponent') sfx.defeat();
            else sfx.crowd(true);
          }
        }

        if (ev.type === 'matchEnd') {
          cb.onMatchEnd(ev.result, cb.match);
          const timer = window.setTimeout(() => {
            setResult(ev.result);
            setResultVisible(true);
            if (cb.match.mode !== 'training' && ev.result.playerScore > 0) {
              setRankState('saving');
              cb.submitScore(ev.result, cb.match)
                .then((r) => {
                  setRank(r);
                  setRankState('done');
                })
                .catch(() => {
                  setRank(null);
                  setRankState('done');
                });
            } else {
              setRank(null);
              setRankState('done');
            }
          }, 1300);
          timers.push(timer);
        }
      },
    );

    engineRef.current = engine;
    keysRef.current.clear();
    touchRef.current = emptyInput();
    pausedRef.current = false;
    setPaused(false);
    setResult(null);
    setResultVisible(false);
    setRank(null);
    setRankState('idle');
    setHud(readHud(engine));
    sigRef.current = '';

    let raf = 0;
    let last = performance.now();

    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      const dt = (ts - last) / 1000;
      last = ts;
      if (pausedRef.current) return;

      fillInput(inputRef.current, keysRef.current, touchRef.current);
      engine.update(dt, inputRef.current);

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.clientWidth || ARENA.W;
          const h = canvas.clientHeight || ARENA.H;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const bw = Math.max(200, Math.round(w * dpr));
          const bh = Math.max(112, Math.round(h * dpr));
          if (canvas.width !== bw || canvas.height !== bh) {
            canvas.width = bw;
            canvas.height = bh;
          }
          ctx.setTransform(bw / ARENA.W, 0, 0, bh / ARENA.H, 0, 0);
          renderGame(ctx, engine, ts / 1000);
        }
      }

      const sig = hudSignature(engine);
      if (sig !== sigRef.current) {
        sigRef.current = sig;
        setHud(readHud(engine));
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      for (const t of timers) window.clearTimeout(t);
      engineRef.current = null;
    };
  }, []);

  // Keyboard controls.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const action = MOVE_KEYS[e.code];
      if (action) {
        e.preventDefault();
        keysRef.current.add(action);
        return;
      }
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        if (!resultVisibleRef.current) togglePause();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const action = MOVE_KEYS[e.code];
      if (action) keysRef.current.delete(action);
    };
    const onBlur = () => keysRef.current.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [togglePause]);

  // Auto-pause when the tab is hidden.
  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) return;
      const engine = engineRef.current;
      if (engine && engine.phase !== 'matchEnd' && !pausedRef.current) {
        keysRef.current.clear();
        pausedRef.current = true;
        setPaused(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Fit the arena to the available stage area on any viewport.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (cw <= 0 || ch <= 0) return;
      const scale = Math.min(cw / ARENA.W, ch / ARENA.H);
      const w = Math.max(160, Math.floor(ARENA.W * scale));
      const h = Math.max(90, Math.floor(ARENA.H * scale));
      setStageSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isTraining = match.mode === 'training';
  const nextIdx = match.ladderIndex != null ? match.ladderIndex + 1 : -1;
  const canNext = match.mode === 'arcade' && nextIdx >= 0 && nextIdx < LADDER.length;
  const ladderChampion =
    match.mode === 'arcade' && result != null && result.winner === 'player' && match.ladderIndex === LADDER.length - 1;

  const h: HudState = hud ?? {
    phase: 'intro',
    round: 1,
    maxRounds: isTraining ? 1 : 3,
    timeLeft: 60,
    pWon: 0,
    oWon: 0,
    pHp: 100,
    oHp: 100,
    pStamina: 100,
    oStamina: 100,
    pScore: 0,
    oScore: 0,
    pRound: 0,
    oRound: 0,
    pCombo: 0,
    banner: null,
  };

  const scaleK = (stageSize.w || 760) / ARENA.W;
  const stageStyle: CSSProperties & { '--k': number } = {
    width: stageSize.w ? `${stageSize.w}px` : undefined,
    height: stageSize.h ? `${stageSize.h}px` : undefined,
    '--k': scaleK,
  };
  const lowTime = !isTraining && h.timeLeft <= 10 && h.phase === 'fight';

  return (
    <div className="game-shell">
      <header className="game-topbar">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onExit}>
          ← Exit
        </button>
        <div className="game-mode-label">
          {MODE_INFO[match.mode].label}
          {!isTraining ? ` · ${DIFFICULTY_INFO[match.difficulty].label}` : ''}
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className="icon-btn"
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            onClick={onToggleSound}
          >
            {soundEnabled ? '🔊' : '🔇'}
          </button>
          <button type="button" className="icon-btn" aria-label="Pause game" onClick={togglePause}>
            ⏸
          </button>
        </div>
      </header>

      <div className="hud">
        <FighterPanel
          side="player"
          name={playerName}
          belt={playerBelt}
          hp={h.pHp}
          stamina={h.pStamina}
          score={h.pScore}
          roundScore={h.pRound}
          combo={h.pCombo}
        />
        <div className="hud-center">
          <div className={`timer${lowTime ? ' low-time' : ''}`}>{isTraining ? '∞' : h.timeLeft}</div>
          <div className="round-label">{isTraining ? 'Training' : `Round ${h.round} / ${h.maxRounds}`}</div>
          {isTraining ? (
            <div className="round-label training-note">No time limit</div>
          ) : (
            <div className="round-dots" aria-label={`Rounds won ${h.pWon} to ${h.oWon}`}>
              {[0, 1].map((i) => (
                <span key={`p${i}`} className={`dot${i < h.pWon ? ' p' : ''}`} />
              ))}
              <span className="vs">VS</span>
              {[0, 1].map((i) => (
                <span key={`o${i}`} className={`dot${i < h.oWon ? ' o' : ''}`} />
              ))}
            </div>
          )}
        </div>
        <FighterPanel
          side="opponent"
          name={match.opponent.name}
          belt={match.opponent.beltName}
          hp={h.oHp}
          stamina={h.oStamina}
          score={h.oScore}
          roundScore={h.oRound}
          combo={0}
        />
      </div>

      <div className="stage-area" ref={wrapRef}>
        <div className="stage" style={stageStyle}>
          <canvas ref={canvasRef} className="game-canvas" role="img" aria-label="Taekwondo arena" />
          {h.banner && (
            <div key={h.banner.id} className={`banner banner-${h.banner.tone}`} aria-hidden="true">
              <div className="banner-text">{h.banner.text}</div>
              {h.banner.sub && <div className="banner-sub">{h.banner.sub}</div>}
            </div>
          )}
        </div>
      </div>

      <TouchControls onPress={handleTouchPress} />

      <div className="key-hints" aria-hidden="true">
        <span>
          <kbd>A</kbd>
          <kbd>D</kbd> Move
        </span>
        <span>
          <kbd>W</kbd> Jump
        </span>
        <span>
          <kbd>S</kbd> Guard
        </span>
        <span>
          <kbd>J</kbd> Jab 1
        </span>
        <span>
          <kbd>K</kbd> Front 2
        </span>
        <span>
          <kbd>L</kbd> Roundhouse 3
        </span>
        <span>
          <kbd>I</kbd> Spinning Hook 5
        </span>
        <span>
          <kbd>Esc</kbd> Pause
        </span>
      </div>

      {paused && !resultVisible && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Game paused">
          <div className="overlay-card pause-card">
            <div className="result-kicker">
              {MODE_INFO[match.mode].label}
              {!isTraining ? ` · ${DIFFICULTY_INFO[match.difficulty].label}` : ''}
            </div>
            <h2 className="overlay-title">PAUSED</h2>
            <p className="overlay-sub">
              {match.opponent.name} · {match.opponent.beltName}
            </p>
            <div className="pause-keys">
              <span>
                <kbd>A</kbd>/<kbd>D</kbd> move
              </span>
              <span>
                <kbd>W</kbd> jump
              </span>
              <span>
                <kbd>S</kbd> guard
              </span>
              <span>
                <kbd>J</kbd> jab
              </span>
              <span>
                <kbd>K</kbd> front kick
              </span>
              <span>
                <kbd>L</kbd> roundhouse
              </span>
              <span>
                <kbd>I</kbd> spinning hook
              </span>
            </div>
            <div className="overlay-actions">
              <button type="button" className="btn btn-primary" onClick={togglePause}>
                Resume
              </button>
              <button type="button" className="btn btn-secondary" onClick={onRematch}>
                Restart
              </button>
              <button type="button" className="btn btn-ghost" onClick={onExit}>
                Quit to home
              </button>
            </div>
          </div>
        </div>
      )}

      {resultVisible && result && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Match result">
          <div className={`overlay-card result-card result-${result.winner}`}>
            <div className="result-kicker">
              {MODE_INFO[match.mode].label}
              {!isTraining ? ` · ${DIFFICULTY_INFO[match.difficulty].label}` : ''}
            </div>
            <h2 className="overlay-title">
              {result.winner === 'player' ? 'VICTORY' : result.winner === 'opponent' ? 'DEFEAT' : 'DRAW'}
            </h2>
            <p className="overlay-sub">
              vs {match.opponent.name} · {match.opponent.beltName}
            </p>
            <div className="result-rounds">
              <span className={result.roundsWon.player > result.roundsWon.opponent ? 'win' : ''}>
                {result.roundsWon.player}
              </span>
              <em>ROUNDS</em>
              <span className={result.roundsWon.opponent > result.roundsWon.player ? 'win' : ''}>
                {result.roundsWon.opponent}
              </span>
            </div>
            <div className="result-stats">
              <div className="rs">
                <b>{result.playerScore}</b>
                <span>Points</span>
              </div>
              <div className="rs">
                <b>{result.bestCombo}x</b>
                <span>Best combo</span>
              </div>
              <div className="rs">
                <b>{result.totalHits}</b>
                <span>Hits landed</span>
              </div>
              <div className="rs">
                <b>{result.blocks}</b>
                <span>Blocks</span>
              </div>
              <div className="rs">
                <b>{result.durationSeconds}s</b>
                <span>Duration</span>
              </div>
              <div className="rs">
                <b>{result.rounds.length}</b>
                <span>Rounds</span>
              </div>
            </div>
            {!isTraining && (
              <p className="rank-line" aria-live="polite">
                {rankState === 'saving' && 'Submitting score to the leaderboard…'}
                {rankState === 'done' &&
                  (rank != null
                    ? `Leaderboard rank #${rank} · ${result.playerScore} pts as ${playerName}`
                    : 'Score kept on this device — leaderboard unavailable.')}
                {rankState === 'idle' && '\u00a0'}
              </p>
            )}
            {ladderChampion && <p className="champion-line">Ladder conquered — you earned the Grandmaster belt!</p>}
            <div className="overlay-actions">
              {canNext && result.winner === 'player' && (
                <button type="button" className="btn btn-primary" onClick={onNextFight}>
                  Next: {LADDER[nextIdx].name} ▶
                </button>
              )}
              {(!canNext || result.winner !== 'player') && (
                <button type="button" className="btn btn-primary" onClick={onRematch}>
                  Rematch
                </button>
              )}
              {canNext && result.winner === 'player' && (
                <button type="button" className="btn btn-secondary" onClick={onRematch}>
                  Rematch
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={onExit}>
                Home
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
