import type { LeaderEntry } from './appTypes';

const TIMEOUT_MS = 8000;

function buildSignal(): AbortSignal | undefined {
  try {
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      return AbortSignal.timeout(TIMEOUT_MS);
    }
  } catch {
    /* ignore */
  }
  return undefined;
}

export async function fetchLeaderboard(): Promise<LeaderEntry[]> {
  const res = await fetch('/api/leaderboard', {
    headers: { Accept: 'application/json' },
    signal: buildSignal(),
  });
  if (!res.ok) throw new Error(`Leaderboard request failed (${res.status})`);
  const data: unknown = await res.json();
  const entries = (data as { entries?: unknown }).entries;
  if (!Array.isArray(entries)) throw new Error('Unexpected leaderboard payload');
  return entries.filter(
    (e): e is LeaderEntry =>
      typeof e === 'object' &&
      e !== null &&
      typeof (e as LeaderEntry).name === 'string' &&
      typeof (e as LeaderEntry).score === 'number',
  );
}

export async function submitRemoteScore(
  name: string,
  score: number,
  mode: string,
  difficulty: string,
): Promise<number | null> {
  try {
    const res = await fetch('/api/leaderboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ name, score, mode, difficulty }),
      signal: buildSignal(),
    });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    const rank = (data as { rank?: unknown }).rank;
    return typeof rank === 'number' && Number.isFinite(rank) ? rank : null;
  } catch {
    return null;
  }
}
