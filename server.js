import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT) || 3000;
const STARTED_AT = Date.now();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));

const SEED_LEADERBOARD = [
  { name: 'Grandmaster Kwan', score: 46, mode: 'arcade', difficulty: 'master' },
  { name: 'Seoyeon', score: 38, mode: 'arcade', difficulty: 'contender' },
  { name: 'Dae-Jung', score: 31, mode: 'quick', difficulty: 'contender' },
  { name: 'Minho', score: 27, mode: 'arcade', difficulty: 'rookie' },
  { name: 'Hana', score: 22, mode: 'quick', difficulty: 'rookie' },
  { name: 'Jiho', score: 18, mode: 'quick', difficulty: 'rookie' },
];

let nextId = 1;
const leaderboard = SEED_LEADERBOARD.map((entry, index) => ({
  id: nextId++,
  ...entry,
  ts: STARTED_AT - (SEED_LEADERBOARD.length - index) * 3600_000,
}));

const VALID_MODES = new Set(['quick', 'arcade']);
const VALID_DIFFICULTIES = new Set(['rookie', 'contender', 'master']);
const NAME_PATTERN = /^[\p{L}\p{N} _.'-]+$/u;

function sortedBoard() {
  return [...leaderboard].sort((a, b) => b.score - a.score || a.ts - b.ts);
}

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'taekwondo-arena',
    uptimeSeconds: Math.round((Date.now() - STARTED_AT) / 1000),
    entries: leaderboard.length,
  });
});

app.get('/api/leaderboard', (_req, res) => {
  res.json({ entries: sortedBoard().slice(0, 12) });
});

app.post('/api/leaderboard', (req, res) => {
  const body = req.body ?? {};
  const rawName = typeof body.name === 'string' ? body.name.trim() : '';
  const name = rawName.slice(0, 18);
  const score = Number(body.score);
  const mode = String(body.mode);
  const difficulty = String(body.difficulty);

  if (name.length < 2 || !NAME_PATTERN.test(name)) {
    return res.status(400).json({ error: 'Name must be 2-18 characters (letters, numbers, spaces, . _ \' -).' });
  }
  if (!Number.isInteger(score) || score < 1 || score > 999) {
    return res.status(400).json({ error: 'Score must be an integer between 1 and 999.' });
  }
  if (!VALID_MODES.has(mode)) {
    return res.status(400).json({ error: 'Scores can only be ranked from Quick Fight or Arcade Ladder.' });
  }
  if (!VALID_DIFFICULTIES.has(difficulty)) {
    return res.status(400).json({ error: 'Unknown difficulty.' });
  }

  const now = Date.now();
  // One best entry per name + mode combination (updates if improved).
  const existing = leaderboard.find((entry) => entry.name.toLowerCase() === name.toLowerCase() && entry.mode === mode);
  let rankedEntry;
  if (existing) {
    if (score > existing.score) {
      existing.score = score;
      existing.difficulty = difficulty;
      existing.ts = now;
    }
    rankedEntry = existing;
  } else {
    rankedEntry = { id: nextId++, name, score, mode, difficulty, ts: now };
    leaderboard.push(rankedEntry);
  }

  const sorted = sortedBoard();
  while (sorted.length > 25) {
    const dropped = sorted.pop();
    const idx = leaderboard.findIndex((e) => e.id === dropped.id);
    if (idx >= 0) leaderboard.splice(idx, 1);
  }
  const rank = sorted.findIndex((e) => e.id === rankedEntry.id) + 1;
  const entries = sorted.slice(0, 12);
  res.status(201).json({ rank, entries });
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

if (fs.existsSync(DIST_DIR)) {
  app.use(
    express.static(DIST_DIR, {
      index: false,
      maxAge: '1h',
      setHeaders(res, filePath) {
        if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
      },
    }),
  );
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
} else {
  app.use((_req, res) => {
    res.status(503).type('text/plain').send('Client build not found. Run "npm run build" first.');
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Taekwondo Arena listening on http://0.0.0.0:${PORT}`);
});
