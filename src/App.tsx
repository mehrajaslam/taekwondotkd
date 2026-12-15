import { useCallback, useEffect, useState } from 'react';
import { fetchLeaderboard, submitRemoteScore } from './api';
import type { ActiveMatch, LeaderEntry, Panel } from './appTypes';
import { GameScreen } from './components/GameScreen';
import { HomeScreen } from './components/HomeScreen';
import { sfx } from './game/audio';
import { LADDER, QUICK_RIVALS } from './game/content';
import { loadCareer, loadSettings, saveCareer, saveSettings, type Career, type Settings } from './game/storage';
import type { GameMode, MatchResult } from './game/types';

const NAME_DISALLOWED = /[^\p{L}\p{N} _.'-]/gu;
const PLAYER_BELTS = ['White Belt', 'Yellow Belt', 'Blue Belt', 'Red Belt', 'Black Belt', 'Grandmaster'];

function cleanName(raw: string): string {
  return raw.replace(NAME_DISALLOWED, '').slice(0, 18);
}

function displayName(settings: Settings): string {
  const cleaned = cleanName(settings.playerName).trim();
  return cleaned.length >= 2 ? cleaned : 'Challenger';
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [career, setCareer] = useState<Career>(() => loadCareer());
  const [screen, setScreen] = useState<'home' | 'game'>('home');
  const [panel, setPanel] = useState<Panel>(null);
  const [match, setMatch] = useState<ActiveMatch | null>(null);
  const [runKey, setRunKey] = useState(0);
  const [entries, setEntries] = useState<LeaderEntry[]>([]);
  const [lbStatus, setLbStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveCareer(career);
  }, [career]);

  useEffect(() => {
    sfx.setEnabled(settings.sound);
  }, [settings.sound]);

  const refreshLeaderboard = useCallback(async () => {
    setLbStatus('loading');
    try {
      const list = await fetchLeaderboard();
      setEntries(list);
      setLbStatus('ready');
    } catch {
      setLbStatus('error');
    }
  }, []);

  useEffect(() => {
    void refreshLeaderboard();
  }, [refreshLeaderboard]);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      if (typeof patch.playerName === 'string') next.playerName = cleanName(patch.playerName);
      return next;
    });
  }, []);

  const openPanel = useCallback(
    (next: Panel) => {
      setPanel(next);
      if (next === 'leaderboard' && lbStatus !== 'ready') void refreshLeaderboard();
    },
    [lbStatus, refreshLeaderboard],
  );

  const startMatch = useCallback(
    (mode: GameMode) => {
      sfx.unlock();
      sfx.setEnabled(settings.sound);
      sfx.uiClick();

      if (mode === 'quick') {
        setMatch({
          mode: 'quick',
          difficulty: settings.difficulty,
          opponent: QUICK_RIVALS[settings.difficulty],
          ladderIndex: null,
        });
      } else if (mode === 'training') {
        setMatch({ mode: 'training', difficulty: 'rookie', opponent: LADDER[0], ladderIndex: null });
      } else {
        let idx = career.ladderStage;
        if (idx >= LADDER.length) {
          idx = 0;
          setCareer((prev) => ({ ...prev, ladderStage: 0 }));
        }
        setMatch({
          mode: 'arcade',
          difficulty: LADDER[idx].difficulty,
          opponent: LADDER[idx],
          ladderIndex: idx,
        });
      }

      setPanel(null);
      setRunKey((k) => k + 1);
      setScreen('game');
    },
    [career.ladderStage, settings.difficulty, settings.sound],
  );

  const exitToHome = useCallback(() => {
    setScreen('home');
    setMatch(null);
    void refreshLeaderboard();
  }, [refreshLeaderboard]);

  const handleMatchEnd = useCallback((result: MatchResult, finished: ActiveMatch) => {
    setCareer((prev) => {
      const next: Career = {
        matches: prev.matches + 1,
        wins: prev.wins + (result.winner === 'player' ? 1 : 0),
        bestScore: Math.max(prev.bestScore, result.playerScore),
        bestCombo: Math.max(prev.bestCombo, result.bestCombo),
        totalPoints: prev.totalPoints + result.playerScore,
        ladderStage: prev.ladderStage,
      };
      if (finished.mode === 'arcade' && result.winner === 'player' && finished.ladderIndex != null) {
        next.ladderStage = Math.max(prev.ladderStage, Math.min(LADDER.length, finished.ladderIndex + 1));
      }
      return next;
    });
  }, []);

  const goNextFight = useCallback(() => {
    if (!match || match.mode !== 'arcade' || match.ladderIndex == null) return;
    const nextIdx = match.ladderIndex + 1;
    if (nextIdx >= LADDER.length) return;
    sfx.unlock();
    sfx.setEnabled(settings.sound);
    setMatch({
      mode: 'arcade',
      difficulty: LADDER[nextIdx].difficulty,
      opponent: LADDER[nextIdx],
      ladderIndex: nextIdx,
    });
    setRunKey((k) => k + 1);
  }, [match, settings.sound]);

  const handleSubmitScore = async (result: MatchResult, finished: ActiveMatch): Promise<number | null> => {
    if (finished.mode === 'training' || result.playerScore < 1) return null;
    const score = Math.min(999, Math.max(1, Math.round(result.playerScore)));
    return submitRemoteScore(displayName(settings), score, finished.mode, finished.difficulty);
  };

  if (screen === 'game' && match) {
    const beltIdx = Math.min(PLAYER_BELTS.length - 1, career.ladderStage);
    return (
      <GameScreen
        key={runKey}
        match={match}
        playerName={displayName(settings)}
        playerBelt={PLAYER_BELTS[beltIdx]}
        soundEnabled={settings.sound}
        onToggleSound={() => updateSettings({ sound: !settings.sound })}
        onExit={exitToHome}
        onRematch={() => setRunKey((k) => k + 1)}
        onNextFight={goNextFight}
        onMatchEnd={handleMatchEnd}
        submitScore={handleSubmitScore}
      />
    );
  }

  return (
    <HomeScreen
      settings={settings}
      career={career}
      entries={entries}
      lbStatus={lbStatus}
      panel={panel}
      onOpenPanel={openPanel}
      onClosePanel={() => setPanel(null)}
      onUpdateSettings={updateSettings}
      onStart={startMatch}
      onRefreshLeaderboard={() => {
        void refreshLeaderboard();
      }}
    />
  );
}
