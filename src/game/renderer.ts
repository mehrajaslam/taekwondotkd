import { ARENA, type GameEngine } from './engine';
import type { AttackInstance, Fighter, Particle } from './types';

type P = [number, number];

const FONT_STACK = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

// ---------------------------------------------------------------- utilities

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [255, 255, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function lit(hex: string, amount: number): string {
  if (amount <= 0) return hex;
  const [r, g, b] = hexToRgb(hex);
  const t = clamp01(amount);
  return `rgb(${Math.round(r + (255 - r) * t)}, ${Math.round(g + (255 - g) * t)}, ${Math.round(b + (255 - b) * t)})`;
}

function mixP(a: P, b: P, t: number): P {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Two stage motion: base -> chamber, then chamber -> extended. */
function twoStage(base: P, chamber: P, extended: P, ext: number): P {
  const ck = clamp01(ext / 0.85);
  const c: P = [base[0] + (chamber[0] - base[0]) * ck, base[1] + (chamber[1] - base[1]) * ck];
  const ek = clamp01((ext - 0.85) / 0.15);
  return [c[0] + (extended[0] - c[0]) * ek, c[1] + (extended[1] - c[1]) * ek];
}

function roundedPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

// -------------------------------------------------------------------- arena

function drawTrigram(ctx: CanvasRenderingContext2D, x: number, y: number, index: number, color: string): void {
  ctx.fillStyle = color;
  for (let row = 0; row < 3; row++) {
    const bit = (index >> (2 - row)) & 1;
    const yy = y + row * 13;
    if (bit) {
      ctx.fillRect(x - 22, yy, 18, 5);
      ctx.fillRect(x + 4, yy, 18, 5);
    } else {
      ctx.fillRect(x - 22, yy, 44, 5);
    }
  }
}

function drawArena(ctx: CanvasRenderingContext2D, time: number): void {
  const { W, H, GROUND_Y, STEP_LINE } = ARENA;

  const base = ctx.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, '#040a17');
  base.addColorStop(0.5, '#0a1730');
  base.addColorStop(1, '#060d1c');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  // Volumetric spotlights
  const cone = (x: number, color: string, a: number): void => {
    const grad = ctx.createLinearGradient(x, 0, x, GROUND_Y + 30);
    grad.addColorStop(0, rgba(color, a));
    grad.addColorStop(0.75, rgba(color, a * 0.28));
    grad.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - 28, 0);
    ctx.lineTo(x + 28, 0);
    ctx.lineTo(x + 210, GROUND_Y + 30);
    ctx.lineTo(x - 210, GROUND_Y + 30);
    ctx.closePath();
    ctx.fill();
  };
  cone(170, '#22d3ee', 0.17);
  cone(500, '#f59e0b', 0.13 + Math.sin(time * 0.9) * 0.02);
  cone(830, '#22d3ee', 0.17);

  // Back wall
  ctx.fillStyle = 'rgba(10, 22, 48, 0.8)';
  roundedPath(ctx, 58, 52, W - 116, STEP_LINE - 56, 28);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
  ctx.stroke();

  // Wall grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.055)';
  ctx.lineWidth = 1;
  for (let x = 100; x < W - 80; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 62);
    ctx.lineTo(x, STEP_LINE);
    ctx.stroke();
  }
  for (let y = 100; y < STEP_LINE; y += 60) {
    ctx.beginPath();
    ctx.moveTo(70, y);
    ctx.lineTo(W - 70, y);
    ctx.stroke();
  }

  // Ghost lettering
  ctx.save();
  ctx.font = `900 128px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.055)';
  ctx.fillText('TAEKWONDO', W / 2, 212);
  ctx.font = `700 34px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(148, 163, 184, 0.075)';
  ctx.fillText('A R E N A', W / 2, 294);
  ctx.restore();

  // Trigram emblems
  for (let i = 0; i < 8; i++) {
    const x = 128 + i * ((W - 256) / 7);
    drawTrigram(ctx, x, 78, i, rgba(i % 2 === 0 ? '#22d3ee' : '#f59e0b', 0.32));
  }

  // Hanging banners
  const banners: Array<{ x: number; c: string }> = [
    { x: 158, c: '#ef4444' },
    { x: W - 158, c: '#3b82f6' },
  ];
  for (const b of banners) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    roundedPath(ctx, b.x - 34, 122, 68, 168, 12);
    ctx.fill();
    ctx.fillStyle = rgba(b.c, 0.85);
    ctx.fillRect(b.x - 34, 122, 68, 15);
    ctx.fillStyle = rgba(b.c, 0.32);
    ctx.beginPath();
    ctx.arc(b.x, 214, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(226, 232, 240, 0.5)';
    for (let k = 0; k < 3; k++) ctx.fillRect(b.x - 20, 246 + k * 10, 40, 4);
  }

  // Crowd silhouettes
  const rows = [
    { y: STEP_LINE - 48, scale: 0.85, alpha: 0.55, color: '#0b1730' },
    { y: STEP_LINE - 18, scale: 1, alpha: 0.82, color: '#081226' },
  ];
  for (const row of rows) {
    for (let i = 0; i < 26; i++) {
      const seed = i * 97.13 + row.y;
      const x = 84 + i * ((W - 168) / 25);
      const r = (10 + (Math.sin(seed) * 0.5 + 0.5) * 4) * row.scale;
      const sway = Math.sin(time * (1.2 + (i % 3) * 0.3) + i) * 2.2;
      ctx.fillStyle = rgba(row.color, row.alpha);
      ctx.beginPath();
      ctx.arc(x + sway, row.y - r * 1.7, r, 0, Math.PI * 2);
      ctx.fill();
      roundedPath(ctx, x + sway - r * 1.35, row.y - r * 1.1, r * 2.7, r * 2.6, r * 0.8);
      ctx.fill();
      if (row.alpha > 0.6 && Math.floor(time * 1.5 + i * 0.37) % 9 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(x + sway + r * 0.4, row.y - r * 1.6, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Floor
  const floor = ctx.createLinearGradient(0, STEP_LINE, 0, H);
  floor.addColorStop(0, '#16386b');
  floor.addColorStop(0.35, '#0f2547');
  floor.addColorStop(1, '#071426');
  ctx.fillStyle = floor;
  ctx.fillRect(0, STEP_LINE, W, H - STEP_LINE);

  ctx.fillStyle = 'rgba(34, 211, 238, 0.55)';
  ctx.fillRect(0, STEP_LINE - 3, W, 3);
  ctx.fillStyle = 'rgba(34, 211, 238, 0.1)';
  ctx.fillRect(0, STEP_LINE, W, 12);

  // Mat seams
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.09)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 5; i++) {
    const y = STEP_LINE + Math.pow(i / 5, 1.6) * (H - STEP_LINE);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  for (let i = -7; i <= 7; i++) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + i * 66, STEP_LINE);
    ctx.lineTo(W / 2 + i * 150, H);
    ctx.stroke();
  }

  // Ring floor glow
  const glow = ctx.createRadialGradient(W / 2, 492, 30, W / 2, 492, 420);
  glow.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, STEP_LINE, W, H - STEP_LINE);

  // Taegeuk emblem
  const cx = W / 2;
  const cy = 498;
  const R = 76;
  ctx.save();
  ctx.globalAlpha = 0.34;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(cx - R, cy - R, R, R * 2);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(cx, cy - R, R, R * 2);
  ctx.beginPath();
  ctx.arc(cx + R / 2, cy, R / 2, 0, Math.PI * 2);
  ctx.fillStyle = '#dc2626';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx - R / 2, cy, R / 2, 0, Math.PI * 2);
  ctx.fillStyle = '#1d4ed8';
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.stroke();
}

function drawVignette(ctx: CanvasRenderingContext2D): void {
  const { W, H } = ARENA;
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.3 + H * 0.42);
  g.addColorStop(0, 'rgba(0, 0, 0, 0)');
  g.addColorStop(1, 'rgba(2, 6, 18, 0.5)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// ------------------------------------------------------------------- poses

interface Pose {
  hip: P;
  shoulder: P;
  head: P;
  kneeF: P;
  footF: P;
  kneeB: P;
  footB: P;
  elbowF: P;
  handF: P;
  elbowB: P;
  handB: P;
}

function idlePose(t: number): Pose {
  const b = Math.sin(t * 4.4) * 2;
  return {
    hip: [0, -76 + b],
    shoulder: [2, -122 + b],
    head: [5, -146 + b],
    kneeF: [15, -40 + b * 0.5],
    footF: [19, 0],
    kneeB: [-13, -40 + b * 0.5],
    footB: [-17, 0],
    elbowF: [16, -106 + b],
    handF: [22, -92 + b],
    elbowB: [-12, -104 + b],
    handB: [-18, -90 + b],
  };
}

function walkPose(t: number): Pose {
  const ph = t * 11;
  const s = Math.sin(ph);
  const liftF = Math.max(0, s) * 16;
  const liftB = Math.max(0, -s) * 16;
  const b = Math.sin(ph * 2) * 1.6;
  return {
    hip: [0, -76 + b],
    shoulder: [3, -122 + b],
    head: [6, -146 + b],
    kneeF: [12 + s * 12, -40 - liftF * 0.4],
    footF: [18 + s * 20, -liftF],
    kneeB: [-12 - s * 12, -40 - liftB * 0.4],
    footB: [-16 - s * 20, -liftB],
    elbowF: [16 - s * 6, -106],
    handF: [20 - s * 10, -92],
    elbowB: [-12 + s * 6, -104],
    handB: [-16 + s * 8, -90],
  };
}

function airPose(vy: number): Pose {
  const rising = vy > -60;
  return {
    hip: [0, -80],
    shoulder: [4, -126],
    head: [7, -150],
    kneeF: rising ? [22, -56] : [16, -46],
    footF: rising ? [12, -30] : [16, -8],
    kneeB: [-12, -52],
    footB: [-20, -26],
    elbowF: [18, -122],
    handF: [26, -136],
    elbowB: [-14, -120],
    handB: [-22, -130],
  };
}

function blockPose(t: number): Pose {
  const b = Math.sin(t * 3) * 1.2;
  return {
    hip: [-2, -68 + b],
    shoulder: [2, -110 + b],
    head: [6, -133 + b],
    kneeF: [18, -36],
    footF: [26, 0],
    kneeB: [-14, -36],
    footB: [-22, 0],
    elbowF: [14, -108 + b],
    handF: [22, -132 + b],
    elbowB: [8, -96 + b],
    handB: [18, -118 + b],
  };
}

function hitPose(t: number): Pose {
  const j = Math.sin(t * 42) * 1.6;
  return {
    hip: [-8 + j, -74],
    shoulder: [-16 + j, -118],
    head: [-26 + j, -140],
    kneeF: [16, -38],
    footF: [30, 0],
    kneeB: [-8, -38],
    footB: [-4, 0],
    elbowF: [2, -108],
    handF: [10 + j, -96],
    elbowB: [-30, -106],
    handB: [-40 + j, -92],
  };
}

function stunPose(t: number): Pose {
  const sway = Math.sin(t * 17) * 4;
  return {
    hip: [sway * 0.4, -74],
    shoulder: [sway, -118],
    head: [sway * 1.6 + 2, -142],
    kneeF: [16, -38],
    footF: [22, 0],
    kneeB: [-12, -38],
    footB: [-16, 0],
    elbowF: [14, -98],
    handF: [14 + sway * 0.5, -80],
    elbowB: [-12, -98],
    handB: [-14 + sway * 0.5, -80],
  };
}

function koPose(t: number): Pose {
  const breathe = Math.sin(t * 2) * 1;
  return {
    hip: [-6, -20 + breathe],
    shoulder: [-62, -16 + breathe],
    head: [-88, -30 + breathe],
    kneeF: [22, -44],
    footF: [48, -64],
    kneeB: [20, -14],
    footB: [56, -12],
    elbowF: [-2, -46],
    handF: [10, -72 + breathe],
    elbowB: [-64, -42],
    handB: [-86, -50 + breathe],
  };
}

function victoryPose(t: number): Pose {
  const hop = Math.abs(Math.sin(t * 5)) * 5;
  const pump = Math.sin(t * 5) * 4;
  return {
    hip: [0, -76 - hop],
    shoulder: [2, -122 - hop],
    head: [5, -146 - hop],
    kneeF: [14, -40 - hop * 0.5],
    footF: [18, -hop],
    kneeB: [-12, -40 - hop * 0.5],
    footB: [-16, -hop],
    elbowF: [18, -130 - hop],
    handF: [22 + pump * 0.4, -164 - hop + pump],
    elbowB: [-14, -128 - hop],
    handB: [-18 - pump * 0.4, -160 - hop - pump],
  };
}

function attackExtension(a: AttackInstance): number {
  const { startup, active, recovery } = a.def;
  if (a.elapsed < startup) {
    const p = clamp01(a.elapsed / startup);
    return 0.85 * (1 - Math.pow(1 - p, 3));
  }
  if (a.elapsed < startup + active) {
    const p = clamp01((a.elapsed - startup) / active);
    return 0.85 + 0.15 * (1 - Math.pow(1 - p, 2));
  }
  const p = clamp01((a.elapsed - startup - active) / recovery);
  return Math.pow(1 - p, 1.7);
}

function applyAttackPose(pose: Pose, f: Fighter): void {
  const a = f.attack;
  if (!a) return;
  const ext = attackExtension(a);
  const b: Pose = { ...pose };
  const mv = (key: keyof Pose, target: P, e = ext): void => {
    pose[key] = mixP(b[key], target, e);
  };

  if (a.moveId === 'jab') {
    mv('elbowF', [46, -114]);
    mv('handF', [90, -120]);
    mv('shoulder', [9, b.shoulder[1]]);
    mv('head', [b.head[0] + 4, b.head[1]]);
    mv('elbowB', [-4, -110]);
    mv('handB', [8, -124]);
  } else if (a.moveId === 'frontKick') {
    pose.kneeF = twoStage(b.kneeF, [30, -94], [58, -86], ext);
    pose.footF = twoStage(b.footF, [36, -58], [118, -98], ext);
    mv('kneeB', [-16, -42]);
    mv('footB', [-22, 0]);
    mv('hip', [-5, -76]);
    mv('shoulder', [-18, -118]);
    mv('head', [-26, -140]);
    mv('elbowF', [8, -112]);
    mv('handF', [2, -100]);
    mv('elbowB', [-28, -102]);
    mv('handB', [-38, -92]);
  } else if (a.moveId === 'roundhouse') {
    pose.kneeF = twoStage(b.kneeF, [36, -114], [64, -128], ext);
    pose.footF = twoStage(b.footF, [6, -122], [124, -140], ext);
    mv('kneeB', [-14, -42]);
    mv('footB', [-10, 0]);
    mv('hip', [2, -78]);
    mv('shoulder', [-22, -118]);
    mv('head', [-34, -134]);
    mv('elbowF', [6, -112]);
    mv('handF', [-2, -128]);
    mv('elbowB', [-30, -108]);
    mv('handB', [-44, -98]);
  } else {
    pose.kneeF = twoStage(b.kneeF, [24, -116], [68, -130], ext);
    pose.footF = twoStage(b.footF, [-26, -138], [130, -140], ext);
    mv('kneeB', [-8, -44]);
    mv('footB', [-4, 0]);
    mv('hip', [0, -76]);
    mv('shoulder', [30, -102]);
    mv('head', [46, -114]);
    mv('elbowF', [34, -92]);
    mv('handF', [46, -80]);
    mv('elbowB', [-6, -112]);
    mv('handB', [6, -128]);
  }
}

function computePose(f: Fighter): Pose {
  const t = f.animTime;
  switch (f.state) {
    case 'walk':
      return walkPose(t);
    case 'jump':
      return airPose(f.vy);
    case 'block':
      return blockPose(t);
    case 'hit':
      return hitPose(t);
    case 'stun':
      return stunPose(t);
    case 'ko':
      return koPose(t);
    case 'victory':
      return victoryPose(t);
    case 'attack': {
      const p = idlePose(t);
      applyAttackPose(p, f);
      return p;
    }
    default:
      return idlePose(t);
  }
}

// ----------------------------------------------------------------- fighters

function limb(ctx: CanvasRenderingContext2D, pts: P[], width: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
}

function drawFoot(ctx: CanvasRenderingContext2D, p: P, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(p[0] + 5, p[1] - 3, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawHand(ctx: CanvasRenderingContext2D, p: P, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
  ctx.fill();
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, rot: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.42;
    const a = (i * Math.PI) / 4;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawShadow(ctx: CanvasRenderingContext2D, f: Fighter): void {
  const k = clamp01(1 - f.y / 320);
  const rx = 46 * k;
  const cy = ARENA.GROUND_Y + 8;
  const grad = ctx.createRadialGradient(f.x, cy, 4, f.x, cy, Math.max(8, rx));
  grad.addColorStop(0, `rgba(2, 6, 23, ${0.5 * k})`);
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(f.x, cy, Math.max(8, rx), 10 * k, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawFighter(ctx: CanvasRenderingContext2D, f: Fighter, time: number): void {
  const pose = computePose(f);
  const fy = ARENA.GROUND_Y - f.y;
  const c = f.colors;
  const flash = f.hitFlash > 0 ? clamp01(f.hitFlash / 0.2) * 0.7 : 0;

  ctx.save();
  ctx.translate(f.x, fy);
  ctx.scale(f.facing, 1);

  // Spinning kick trail
  if (f.spinTrail > 0 && f.attack) {
    const alpha = clamp01(f.spinTrail / 0.16);
    const cx = pose.hip[0];
    const cy = pose.hip[1];
    const r = Math.hypot(pose.footF[0] - cx, pose.footF[1] - cy);
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, r - i * 10, -1.55 + i * 0.12, -0.15);
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.5 * alpha * (1 - i * 0.28)})`;
      ctx.lineWidth = 12 - i * 3;
      ctx.stroke();
    }
  }

  // Charge glow before a spinning kick
  if (f.attack && f.attack.def.turn && f.attack.elapsed < f.attack.def.startup) {
    const p = f.attack.elapsed / f.attack.def.startup;
    ctx.fillStyle = `rgba(251, 191, 36, ${0.22 * p})`;
    ctx.beginPath();
    ctx.ellipse(0, -92, 54 + p * 34, 102, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const col = (hex: string): string => lit(hex, flash);

  // Back arm
  limb(ctx, [pose.shoulder, pose.elbowB, pose.handB], 12, col(c.dobokShade));
  drawHand(ctx, pose.handB, 6.5, col(c.skin));

  // Back leg
  limb(ctx, [pose.hip, pose.kneeB, pose.footB], 17, col(c.dobokShade));
  drawFoot(ctx, pose.footB, col(c.skin));

  // Torso
  limb(ctx, [pose.hip, pose.shoulder], 46, col(c.dobok));
  ctx.save();
  ctx.globalAlpha = 0.32;
  limb(ctx, [[pose.hip[0] - 12, pose.hip[1] - 2], [pose.shoulder[0] - 12, pose.shoulder[1] + 6]], 14, col(c.dobokShade));
  ctx.restore();

  // Collar V + chest emblem
  const chest: P = [(pose.shoulder[0] + pose.hip[0]) / 2 + 2, (pose.shoulder[1] + pose.hip[1]) / 2 - 4];
  limb(ctx, [[pose.shoulder[0] - 11, pose.shoulder[1] + 4], chest], 4.5, col(c.trim));
  limb(ctx, [[pose.shoulder[0] + 13, pose.shoulder[1] + 5], chest], 4.5, col(c.trim));
  ctx.fillStyle = col(c.trim);
  ctx.beginPath();
  ctx.arc(chest[0] + 5, chest[1] + 12, 4, 0, Math.PI * 2);
  ctx.fill();

  // Belt around the hips
  const dxT = pose.shoulder[0] - pose.hip[0];
  const dyT = pose.shoulder[1] - pose.hip[1];
  const lenT = Math.hypot(dxT, dyT) || 1;
  const perp: P = [-dyT / lenT, dxT / lenT];
  const beltC: P = [pose.hip[0] + dxT * 0.12, pose.hip[1] + dyT * 0.12];
  limb(
    ctx,
    [
      [beltC[0] - perp[0] * 24, beltC[1] - perp[1] * 24],
      [beltC[0] + perp[0] * 24, beltC[1] + perp[1] * 24],
    ],
    11,
    col(c.belt),
  );
  const knot: P = [beltC[0] + perp[0] * 12, beltC[1] + perp[1] * 12];
  ctx.fillStyle = col(c.belt);
  ctx.beginPath();
  ctx.arc(knot[0], knot[1], 6, 0, Math.PI * 2);
  ctx.fill();
  limb(ctx, [knot, [knot[0] - 4, knot[1] + 22]], 6, col(c.belt));
  limb(ctx, [knot, [knot[0] + 5, knot[1] + 20]], 6, col(c.belt));

  // Front leg
  limb(ctx, [pose.hip, pose.kneeF, pose.footF], 17, col(c.dobok));
  // Ankle trim
  drawFoot(ctx, pose.footF, col(c.skin));

  // Front arm
  limb(ctx, [pose.shoulder, pose.elbowF, pose.handF], 12, col(c.dobok));
  drawHand(ctx, pose.handF, 6.5, col(c.skin));

  // Head
  const [hx, hy] = pose.head;
  ctx.fillStyle = col(c.trim);
  ctx.beginPath();
  ctx.arc(hx, hy, 18.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = col(c.skin);
  ctx.beginPath();
  ctx.arc(hx + 3.5, hy + 1.5, 14.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = col(c.hair);
  ctx.beginPath();
  ctx.arc(hx + 1, hy - 2, 15, Math.PI * 1.05, Math.PI * 1.95);
  ctx.closePath();
  ctx.fill();

  // Expression
  if (f.state === 'ko' || f.state === 'stun' || f.state === 'hit') {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(hx + 8, hy - 4);
    ctx.lineTo(hx + 13, hy + 1);
    ctx.moveTo(hx + 13, hy - 4);
    ctx.lineTo(hx + 8, hy + 1);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(hx + 10, hy - 1, 2.6, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(hx + 5, hy - 8);
    ctx.lineTo(hx + 14, hy - 6);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(120, 53, 15, 0.65)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  if (f.state === 'attack') ctx.arc(hx + 8, hy + 6, 3.5, 0, Math.PI);
  else {
    ctx.moveTo(hx + 5, hy + 7);
    ctx.lineTo(hx + 11, hy + 7);
  }
  ctx.stroke();

  // Guard shimmer
  if (f.state === 'block') {
    ctx.globalAlpha = 0.45 + 0.25 * Math.sin(time * 14);
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(34, -104, 46, -0.85, 0.75);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Stun stars
  if (f.state === 'stun') {
    for (let i = 0; i < 3; i++) {
      const a = time * 6 + (i * Math.PI * 2) / 3;
      drawStar(ctx, pose.head[0] + Math.cos(a) * 26, pose.head[1] - 26 + Math.sin(a) * 7, 6, '#fde68a', a);
    }
  }

  ctx.restore();
}

// --------------------------------------------------------------- particles

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  for (const p of particles) {
    const ratio = clamp01(p.life / p.maxLife);
    if (p.kind === 'spark') {
      ctx.globalAlpha = ratio;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.size * 0.75;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.022, p.y - p.vy * 0.022);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (p.kind === 'dust') {
      ctx.globalAlpha = ratio * 0.28;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.4 - ratio * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (p.kind === 'ring') {
      const r = p.size + (1 - ratio) * 52;
      ctx.globalAlpha = ratio * 0.9;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2 + ratio * 5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (p.kind === 'text') {
      const text = p.text ?? '';
      ctx.globalAlpha = clamp01(ratio * 2.2);
      ctx.font = `900 ${p.size}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.82)';
      ctx.strokeText(text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(text, p.x, p.y);
      ctx.globalAlpha = 1;
    }
  }
}

// -------------------------------------------------------------------- entry

export function renderGame(ctx: CanvasRenderingContext2D, engine: GameEngine, time: number): void {
  const { W, H } = ARENA;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  drawArena(ctx, time);

  ctx.save();
  if (engine.shake > 0.2) {
    const s = engine.shake;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawShadow(ctx, engine.opponent);
  drawShadow(ctx, engine.player);
  drawFighter(ctx, engine.opponent, time);
  drawFighter(ctx, engine.player, time);
  drawParticles(ctx, engine.particles);
  ctx.restore();

  drawVignette(ctx);
  ctx.restore();
}
