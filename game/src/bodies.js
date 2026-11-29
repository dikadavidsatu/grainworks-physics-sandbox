// Grainworks — rigid balls and explosion debris.
//
// Balls are circles in cell units. They roll, bounce, crush powder piles,
// shove liquids aside and, for bombs, detonate on a hard hit or after a
// short fuse. Debris is a lightweight particle list used by explosions.

import { M, W, H } from './sim.js';

// A grain the ball can push through (it shoves the grain aside).
const SOFT = new Set([
  M.SAND, M.GRAVEL, M.DUST, M.SALT, M.SNOW, M.ASH, M.SEED, M.POWDER,
  M.WATER, M.OIL, M.LAVA, M.ACID, M.FIRE, M.SMOKE, M.STEAM, M.EMBER,
]);

export class Ball {
  constructor(x, y, kind) {
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.kind = kind; // 'rubber' | 'steel' | 'bomb'
    this.r = kind === 'steel' ? 5 : 4;
    this.rest = kind === 'rubber' ? 0.72 : 0.28; // restitution
    this.mass = kind === 'steel' ? 3 : kind === 'bomb' ? 1.6 : 1;
    this.fuse = kind === 'bomb' ? 150 : 0; // ticks until a bomb blows on its own
    this.dead = false;
  }

  get color() {
    return this.kind === 'rubber' ? '#e2622b'
      : this.kind === 'steel' ? '#9aa4af' : '#26262a';
  }
}

export class Debris {
  constructor(x, y, vx, vy, life, color) {
    this.x = x; this.y = y; this.vx = vx; this.vy = vy;
    this.life = life; this.color = color;
  }
}

// Is the cell at (x, y) a wall the ball must bounce off?
function isWall(sim, x, y) {
  if (x < 0 || x >= W || y < 0 || y >= H) return true;
  const m = sim.grid[y * W + x];
  return m !== M.EMPTY && !SOFT.has(m);
}

export function stepBalls(sim, balls, debris, gravityScale) {
  const g = 0.22 * gravityScale * sim.gravity;
  for (const b of balls) {
    if (b.dead) continue;
    b.vy += g;
    // air drag, slight
    b.vx *= 0.995;
    b.vy *= 0.995;

    // Move in small sub-steps so fast balls cannot tunnel through walls.
    const speed = Math.hypot(b.vx, b.vy);
    const steps = Math.max(1, Math.ceil(speed / (b.r * 0.6)));
    for (let s = 0; s < steps; s++) {
      b.x += b.vx / steps;
      b.y += b.vy / steps;
      resolveCollision(sim, b);
      if (b.dead) break;
    }

    if (b.kind === 'bomb') {
      b.fuse--;
      const impact = Math.hypot(b.vx, b.vy);
      if (b.fuse <= 0 || impact > 13) {
        b.dead = true;
        sim.explode(Math.round(b.x), Math.round(b.y), 13, balls);
        spawnDebris(debris, b.x, b.y, 26);
        if (sim.onEvent) sim.onEvent('explode', Math.round(b.x), Math.round(b.y), 13);
      }
    }
    // Out of the board: gone.
    if (b.y > H + 20 || b.y < -20 || b.x < -20 || b.x > W + 20) b.dead = true;
  }
  for (let i = balls.length - 1; i >= 0; i--) {
    if (balls[i].dead) balls.splice(i, 1);
  }

  // Debris: cheap ballistic sparks with gravity, no collision.
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i];
    d.vy += 0.16 * sim.gravity;
    d.x += d.vx; d.y += d.vy;
    d.vx *= 0.98; d.vy *= 0.98;
    d.life--;
    if (d.life <= 0 || d.y > H + 4 || d.y < -4) debris.splice(i, 1);
  }
}

// Push the ball out of any wall it overlaps, reflecting its velocity.
function resolveCollision(sim, b) {
  // Sample the ring around the ball; the deepest overlap wins.
  let pushX = 0, pushY = 0, hits = 0;
  const samples = 10;
  for (let k = 0; k < samples; k++) {
    const a = (k / samples) * Math.PI * 2;
    const sx = Math.round(b.x + Math.cos(a) * b.r);
    const sy = Math.round(b.y + Math.sin(a) * b.r);
    if (isWall(sim, sx, sy)) {
      pushX -= Math.cos(a);
      pushY -= Math.sin(a);
      hits++;
    }
  }
  if (!hits) {
    // No wall: shove soft grains out of the ball's footprint instead.
    shoveGrains(sim, b);
    return;
  }
  const len = Math.hypot(pushX, pushY) || 1;
  const nx = pushX / len, ny = pushY / len;
  b.x += nx * 0.9;
  b.y += ny * 0.9;
  const into = b.vx * nx + b.vy * ny;
  if (into < 0) {
    b.vx -= (1 + b.rest) * into * nx;
    b.vy -= (1 + b.rest) * into * ny;
    // rolling friction on a bounce
    b.vx *= 0.92;
    b.vy *= 0.92;
  }
}

// Clear soft grains under the ball so it can sink through piles.
function shoveGrains(sim, b) {
  const r = Math.ceil(b.r);
  for (let y = Math.floor(b.y - r); y <= Math.ceil(b.y + r); y++) {
    for (let x = Math.floor(b.x - r); x <= Math.ceil(b.x + r); x++) {
      if (x < 0 || x >= W || y < 0 || y >= H) continue;
      const dx = x - b.x, dy = y - b.y;
      if (dx * dx + dy * dy > b.r * b.r) continue;
      const i = y * W + x;
      const m = sim.grid[i];
      if (!SOFT.has(m)) continue;
      // Push the grain to a free neighbour cell, or just delete it.
      const nx = x + Math.sign(dx || 1), ny = y + 1;
      if (nx >= 0 && nx < W && ny < H && sim.grid[ny * W + nx] === M.EMPTY) {
        sim.grid[ny * W + nx] = m;
        sim.life[ny * W + nx] = sim.life[i];
        sim.shade[ny * W + nx] = sim.shade[i];
      }
      sim.grid[i] = 0;
      sim.life[i] = 0;
    }
  }
}

export function spawnDebris(debris, x, y, n) {
  const colors = ['#ffb340', '#ff6b35', '#ffd166', '#8a8f98', '#3a3a3e'];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1 + Math.random() * 5;
    debris.push(new Debris(
      x, y,
      Math.cos(a) * sp, Math.sin(a) * sp - 1.5,
      30 + Math.random() * 40,
      colors[(Math.random() * colors.length) | 0],
    ));
  }
  if (debris.length > 400) debris.splice(0, debris.length - 400);
}
