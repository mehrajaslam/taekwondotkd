import { useEffect, type ReactNode } from 'react';
import type { LeaderEntry, Panel } from '../appTypes';
import { BELT_COLORS, DIFFICULTY_INFO, LADDER, MODE_INFO, QUICK_RIVALS } from '../game/content';
import type { Career, Settings } from '../game/storage';
import type { Difficulty, GameMode } from '../game/types';

const DIFFICULTIES: Difficulty[] = ['rookie', 'contender', 'master'];
const MODE_LABELS: Record<string, string> = { quick: 'Quick Fight', arcade: 'Arcade Ladder', training: 'Training' };

const TECHNIQUES = [
  { key: 'J', name: 'Jab', pts: 1, desc: 'Straight punch · 1 point' },
  { key: 'K', name: 'Front Kick', pts: 2, desc: 'Snap kick to the body · 2 points' },
  { key: 'L', name: 'Roundhouse', pts: 3, desc: 'Whip kick to the head · 3 points' },
  { key: 'I', name: 'Spinning Hook', pts: 5, desc: 'Turning head kick · 5 points' },
];

interface HomeScreenProps {
  settings: Settings;
  career: Career;
  entries: LeaderEntry[];
  lbStatus: 'idle' | 'loading' | 'ready' | 'error';
  panel: Panel;
  onOpenPanel: (panel: Panel) => void;
  onClosePanel: () => void;
  onUpdateSettings: (patch: Partial<Settings>) => void;
  onStart: (mode: GameMode) => void;
  onRefreshLeaderboard: () => void;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

function LeaderboardList({ entries }: { entries: LeaderEntry[] }) {
  return (
    <ol className="board">
      {entries.map((e, i) => (
        <li key={e.id ?? `${e.name}-${i}`}>
          <span className="board-rank">{i + 1}</span>
          <span className="board-name">{e.name}</span>
          <span className="board-mode">
            {MODE_LABELS[e.mode] ?? e.mode} · {e.difficulty}
          </span>
          <strong className="board-score">{e.score}</strong>
        </li>
      ))}
    </ol>
  );
}

function LeaderboardStates({
  entries,
  status,
  onRefresh,
}: {
  entries: LeaderEntry[];
  status: HomeScreenProps['lbStatus'];
  onRefresh: () => void;
}) {
  if (status === 'loading' || status === 'idle') return <p className="muted">Loading leaderboard…</p>;
  if (status === 'error') {
    return (
      <div className="board-error">
        <p className="muted">Couldn’t reach the leaderboard right now.</p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onRefresh}>
          Retry
        </button>
      </div>
    );
  }
  if (entries.length === 0) return <p className="muted">No ranked scores yet — win a fight to claim rank #1.</p>;
  return <LeaderboardList entries={entries} />;
}

export function HomeScreen({
  settings,
  career,
  entries,
  lbStatus,
  panel,
  onOpenPanel,
  onClosePanel,
  onUpdateSettings,
  onStart,
  onRefreshLeaderboard,
}: HomeScreenProps) {
  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClosePanel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panel, onClosePanel]);

  const winRate = career.matches > 0 ? Math.round((career.wins / career.matches) * 100) : 0;
  const rival = QUICK_RIVALS[settings.difficulty];
  const stage = Math.min(career.ladderStage, LADDER.length);
  const ladderDone = stage >= LADDER.length;
  const nextRival = LADDER[Math.min(stage, LADDER.length - 1)];
  const trimmedName = settings.playerName.trim();
  const nameValid = trimmedName.length >= 2;

  return (
    <div className="home">
      <header className="home-top">
        <div className="brand">
          <div className="brand-mark">TKD</div>
          <div>
            <div className="brand-name">TAEKWONDO ARENA</div>
            <div className="brand-sub">Dojang Striker</div>
          </div>
        </div>
        <nav className="home-nav" aria-label="Main menu">
          <button type="button" className="nav-btn" onClick={() => onOpenPanel('how')}>
            How to play
          </button>
          <button type="button" className="nav-btn" onClick={() => onOpenPanel('leaderboard')}>
            Leaderboard
          </button>
          <button type="button" className="nav-btn" onClick={() => onOpenPanel('settings')}>
            Settings
          </button>
          <button type="button" className="nav-btn" onClick={() => onUpdateSettings({ sound: !settings.sound })}>
            {settings.sound ? '🔊 Sound on' : '🔇 Sound off'}
          </button>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Modern Taekwondo fighting game</p>
          <h1>
            Strike clean.
            <br />
            <span>Score points.</span>
          </h1>
          <p className="hero-desc">
            World Taekwondo scoring, four signature techniques, three-round duels and a five-fight ladder from
            white belt to Grandmaster. Play with touch controls on your phone or keyboard on desktop — every
            screen size is tuned for the ring.
          </p>
          <div className="hero-cta">
            <button type="button" className="btn btn-primary" onClick={() => onStart('quick')}>
              Quick Fight
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => onStart('arcade')}>
              Arcade Ladder
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => onStart('training')}>
              Training Room
            </button>
          </div>
          <div className="career-strip">
            <div className="stat-box">
              <b>{career.matches}</b>
              <span>Matches</span>
            </div>
            <div className="stat-box">
              <b>{career.wins}</b>
              <span>Wins · {winRate}%</span>
            </div>
            <div className="stat-box">
              <b>{career.bestScore}</b>
              <span>Best score</span>
            </div>
            <div className="stat-box">
              <b>{career.bestCombo}x</b>
              <span>Best combo</span>
            </div>
          </div>
        </div>

        <aside className="hero-card" aria-label="Technique board">
          <div className="hero-card-head">
            <span>Technique board</span>
            <span className="hero-card-tag">WT scoring</span>
          </div>
          <div className="tech-list">
            {TECHNIQUES.map((t) => (
              <div className="tech-row" key={t.key}>
                <span className="tech-key">{t.key}</span>
                <div>
                  <div className="tech-name">{t.name}</div>
                  <div className="tech-desc">{t.desc}</div>
                </div>
                <div className="tech-pts">
                  {t.pts}
                  <small>PTS</small>
                </div>
              </div>
            ))}
          </div>
          <p className="hero-card-note">Guard blocks reduce damage — but drain stamina, and a drained guard breaks.</p>
        </aside>
      </section>

      <section className="modes" aria-label="Game modes">
        <article className="mode-card">
          <span className="mode-tag">{MODE_INFO.quick.tag}</span>
          <h2 className="mode-title">{MODE_INFO.quick.label}</h2>
          <p className="mode-blurb">{MODE_INFO.quick.blurb}</p>
          <div className="diff-chips" role="group" aria-label="Difficulty">
            {DIFFICULTIES.map((d) => (
              <button
                key={d}
                type="button"
                className={`chip${settings.difficulty === d ? ' active' : ''}`}
                aria-pressed={settings.difficulty === d}
                onClick={() => onUpdateSettings({ difficulty: d })}
              >
                {DIFFICULTY_INFO[d].label}
              </button>
            ))}
          </div>
          <p className="chip-blurb">{DIFFICULTY_INFO[settings.difficulty].blurb}</p>
          <div className="rival-preview">
            <span className="belt-dot" style={{ background: BELT_COLORS[rival.beltName] ?? '#22d3ee' }} />
            <div>
              <strong>{rival.name}</strong> · <span>{rival.beltName}</span>
              <p>“{rival.quote}”</p>
            </div>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => onStart('quick')}>
            Fight {rival.name}
          </button>
        </article>

        <article className="mode-card">
          <span className="mode-tag">{ladderDone ? 'Completed' : `Stage ${stage + 1} / ${LADDER.length}`}</span>
          <h2 className="mode-title">{MODE_INFO.arcade.label}</h2>
          <p className="mode-blurb">{MODE_INFO.arcade.blurb}</p>
          <ol className="ladder">
            {LADDER.map((p, i) => {
              const state = i < stage ? 'done' : i === stage && !ladderDone ? 'next' : '';
              return (
                <li key={p.id} className={state}>
                  <span className="ladder-name">
                    <span className="belt-dot" style={{ background: BELT_COLORS[p.beltName] ?? '#94a3b8' }} />
                    {p.name}
                  </span>
                  <span className="ladder-belt">{p.beltName}</span>
                </li>
              );
            })}
          </ol>
          <button type="button" className="btn btn-secondary" onClick={() => onStart('arcade')}>
            {ladderDone ? 'Replay ladder' : `Fight ${nextRival.name}`}
          </button>
        </article>

        <article className="mode-card">
          <span className="mode-tag">{MODE_INFO.training.tag}</span>
          <h2 className="mode-title">{MODE_INFO.training.label}</h2>
          <p className="mode-blurb">{MODE_INFO.training.blurb}</p>
          <ul className="mode-list">
            <li>Passive dummy that never strikes back</li>
            <li>No round timer — drill combos forever</li>
            <li>Dummy health regenerates so you can test guard breaks</li>
          </ul>
          <button type="button" className="btn btn-ghost" onClick={() => onStart('training')}>
            Enter dojang
          </button>
        </article>
      </section>

      <section className="board-preview" aria-label="Leaderboard preview">
        <div className="panel">
          <div className="panel-head">
            <h2>Top fighters</h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onOpenPanel('leaderboard')}>
              Full board
            </button>
          </div>
          <LeaderboardStates entries={entries.slice(0, 5)} status={lbStatus} onRefresh={onRefreshLeaderboard} />
        </div>
        <div className="panel">
          <div className="panel-head">
            <h2>Keys at a glance</h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onOpenPanel('how')}>
              All controls
            </button>
          </div>
          <div className="keys-grid">
            <div>
              <kbd>A</kbd>
              <kbd>D</kbd> Move
            </div>
            <div>
              <kbd>W</kbd> Jump
            </div>
            <div>
              <kbd>S</kbd> Guard
            </div>
            <div>
              <kbd>J</kbd> Jab · 1 pt
            </div>
            <div>
              <kbd>K</kbd> Front kick · 2 pts
            </div>
            <div>
              <kbd>L</kbd> Roundhouse · 3 pts
            </div>
            <div>
              <kbd>I</kbd> Spinning hook · 5 pts
            </div>
            <div>
              <kbd>Esc</kbd> Pause
            </div>
          </div>
          <p className="muted small-note">On phones and tablets, full on-screen controls appear automatically during fights.</p>
        </div>
      </section>

      <footer className="footer-note">
        Built for the dojang — best of 3 rounds, 60 seconds each. Most points wins the round; a knockout ends it
        instantly.
      </footer>

      {panel === 'how' && (
        <Modal title="How to play" onClose={onClosePanel}>
          <p className="muted">
            Land clean techniques to bank points. First fighter to win two rounds takes the match; a knockout ends
            the round on the spot. Each round lasts 60 seconds — if points are level, the healthier fighter wins.
          </p>
          <div className="tech-list">
            {TECHNIQUES.map((t) => (
              <div className="tech-row" key={t.key}>
                <span className="tech-key">{t.key}</span>
                <div>
                  <div className="tech-name">{t.name}</div>
                  <div className="tech-desc">{t.desc}</div>
                </div>
                <div className="tech-pts">
                  {t.pts}
                  <small>PTS</small>
                </div>
              </div>
            ))}
          </div>
          <h3 className="modal-subtitle">Keyboard</h3>
          <div className="keys-grid">
            <div>
              <kbd>←</kbd>
              <kbd>→</kbd> / <kbd>A</kbd>
              <kbd>D</kbd> Move
            </div>
            <div>
              <kbd>W</kbd> / <kbd>↑</kbd> / <kbd>Space</kbd> Jump
            </div>
            <div>
              <kbd>S</kbd> / <kbd>↓</kbd> / <kbd>Shift</kbd> Guard
            </div>
            <div>
              <kbd>J</kbd> Jab
            </div>
            <div>
              <kbd>K</kbd> Front Kick
            </div>
            <div>
              <kbd>L</kbd> Roundhouse
            </div>
            <div>
              <kbd>I</kbd> Spinning Hook
            </div>
            <div>
              <kbd>Esc</kbd> / <kbd>P</kbd> Pause
            </div>
          </div>
          <h3 className="modal-subtitle">Rules of the ring</h3>
          <ul className="rules">
            <li>Holding Guard blocks strikes — but each blocked hit drains stamina and chips a little health.</li>
            <li>If stamina hits zero while blocking, your guard breaks and you are stunned for a full second.</li>
            <li>Every attack costs stamina. Low stamina means slower combos — retreat and recover.</li>
            <li>Head kicks score 3 points; the turning Spinning Hook Kick scores 5 with a longer wind-up.</li>
            <li>Touch controls appear on phones and tablets; the same moves are on the on-screen pad.</li>
          </ul>
        </Modal>
      )}

      {panel === 'settings' && (
        <Modal title="Settings" onClose={onClosePanel}>
          <label className="field">
            <span>Fighter name</span>
            <input
              type="text"
              value={settings.playerName}
              maxLength={18}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => onUpdateSettings({ playerName: e.target.value })}
            />
            <small>Shown on the leaderboard. 2–18 letters, numbers, spaces, . _ ' -</small>
            {!nameValid && <em className="field-error">Enter at least 2 characters — otherwise “Challenger” is used.</em>}
          </label>
          <div className="field">
            <span>Quick fight difficulty</span>
            <div className="diff-chips">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`chip${settings.difficulty === d ? ' active' : ''}`}
                  aria-pressed={settings.difficulty === d}
                  onClick={() => onUpdateSettings({ difficulty: d })}
                >
                  {DIFFICULTY_INFO[d].label}
                </button>
              ))}
            </div>
            <small>{DIFFICULTY_INFO[settings.difficulty].blurb}</small>
          </div>
          <div className="field field-row">
            <div>
              <span>Sound effects</span>
              <small>Synthesized in your browser — no downloads.</small>
            </div>
            <button
              type="button"
              className={`toggle${settings.sound ? ' on' : ''}`}
              aria-pressed={settings.sound}
              onClick={() => onUpdateSettings({ sound: !settings.sound })}
            >
              {settings.sound ? 'On' : 'Off'}
            </button>
          </div>
        </Modal>
      )}

      {panel === 'leaderboard' && (
        <Modal title="Leaderboard" onClose={onClosePanel}>
          <div className="panel-head">
            <span className="muted">Best score per fighter and mode</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onRefreshLeaderboard}>
              Refresh
            </button>
          </div>
          <LeaderboardStates entries={entries} status={lbStatus} onRefresh={onRefreshLeaderboard} />
        </Modal>
      )}
    </div>
  );
}
