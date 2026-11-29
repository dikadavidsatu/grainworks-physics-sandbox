// Grainworks — boot: input, main loop, rendering, screenshot mode.
//
// The canvas is 960x540 and the grid is 192x108, so one grain is exactly a
// 5x5 block of pixels. Rendering paints the grid into a 192x108 offscreen
// canvas, then scales it up with smoothing off; balls and debris are drawn
// on top in canvas coordinates.

import { Sim, M, W, H, PALETTE } from './sim.js';
import { stepBalls, Ball, spawnDebris } from './bodies.js';
import { buildScene } from './presets.js';
import { SoundBank } from './audio.js';
import { createInterface } from './interface.js';

const CELL = 5;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') ?? 7);

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const off = document.createElement('canvas');
off.width = W; off.height = H;
const offCtx = off.getContext('2d');
const img = offCtx.createImageData(W, H);

const sim = new Sim(SEED);
const sound = new SoundBank();
const balls = [];
const debris = [];

const state = {
  sim, sound, balls, debris,
  material: M.SAND, tool: 'paint', ballKind: 'rubber',
  brushSize: 9, brushFlow: 7,
  paused: false, gravityScale: 1, wind: 0, rain: 0,
  started: false,
  shake,
};

const ui = createInterface(state);

// ---------- sim events -> sound ----------
sim.onEvent = (type) => {
  if (type === 'explode') sound.boom();
  else if (type === 'grow') sound.grow();
  else if (type === 'splash') sound.splash();
};

// ---------- shake ----------
function shake() {
  for (const b of balls) {
    b.vx += (Math.random() - 0.5) * 8;
    b.vy -= Math.random() * 4;
  }
  // Jolt loose grains one cell in a random direction.
  for (let n = 0; n < 400; n++) {
    const x = 1 + ((Math.random() * (W - 2)) | 0);
    const y = 1 + ((Math.random() * (H - 2)) | 0);
    const m = sim.get(x, y);
    if (m === M.EMPTY) continue;
    const dx = (Math.random() * 3 | 0) - 1;
    const dy = (Math.random() * 3 | 0) - 1;
    if (sim.get(x + dx, y + dy) === M.EMPTY) {
      sim.set(x + dx, y + dy, m);
      sim.set(x, y, M.EMPTY);
    }
  }
  sound.thud();
}

// ---------- pointer input ----------
let pointerDown = false;
let pointerButton = 0;
let lastCell = null;

function cellFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((e.clientX - rect.left) / rect.width) * W);
  const y = Math.floor(((e.clientY - rect.top) / rect.height) * H);
  return { x, y };
}

function applyTool(cx, cy, erase) {
  const r = Math.max(1, Math.round(state.brushSize / 2));
  if (erase || state.tool === 'erase') {
    sim.paint(cx, cy, r, M.EMPTY, 10);
    return;
  }
  switch (state.tool) {
    case 'paint': {
      const placed = sim.paint(cx, cy, r, state.material, state.brushFlow);
      if (placed > 0) sound.pour();
      break;
    }
    case 'ball': {
      if (!lastCell || Math.hypot(cx - lastCell.x, cy - lastCell.y) > 6) {
        balls.push(new Ball(cx, cy, state.ballKind));
        sound.pop();
      }
      break;
    }
    case 'bomb': {
      if (!lastCell || Math.hypot(cx - lastCell.x, cy - lastCell.y) > 10) {
        balls.push(new Ball(cx, cy, 'bomb'));
        sound.pop();
      }
      break;
    }
    case 'gust': {
      gust(cx, cy, r + 4, lastCell ? Math.sign(cx - lastCell.x) : 1);
      break;
    }
    case 'torch': {
      for (let y = cy - r; y <= cy + r; y++) {
        for (let x = cx - r; x <= cx + r; x++) {
          if (sim.inBounds(x, y) && sim.get(x, y) !== M.EMPTY && Math.random() < 0.5) {
            sim.set(x, y, M.FIRE);
          }
        }
      }
      break;
    }
    case 'frost': {
      for (let y = cy - r; y <= cy + r; y++) {
        for (let x = cx - r; x <= cx + r; x++) {
          const m = sim.get(x, y);
          if (m === M.WATER) sim.set(x, y, M.ICE);
          else if (m === M.LAVA) sim.set(x, y, M.STONE);
          else if (m === M.FIRE) sim.set(x, y, M.SMOKE);
          else if (m === M.STEAM) sim.set(x, y, M.WATER);
        }
      }
      break;
    }
  }
  lastCell = { x: cx, y: cy };
}

function gust(cx, cy, r, dir) {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (!sim.inBounds(x, y)) continue;
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy > r * r) continue;
      const m = sim.get(x, y);
      if (m === M.EMPTY) continue;
      const nx = x + dir * (1 + ((Math.random() * 2) | 0));
      if (sim.inBounds(nx, y) && sim.get(nx, y) === M.EMPTY) {
        sim.set(nx, y, m);
        sim.set(x, y, M.EMPTY);
      }
    }
  }
  for (const b of balls) {
    if (Math.hypot(b.x - cx, b.y - cy) < r) b.vx += dir * 1.6;
  }
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sound.resume();
  state.started = true;
  document.getElementById('intro').classList.add('hidden');
  pointerDown = true;
  pointerButton = e.button;
  lastCell = null;
  const { x, y } = cellFromEvent(e);
  applyTool(x, y, e.button === 2);
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointerDown) return;
  const { x, y } = cellFromEvent(e);
  applyTool(x, y, pointerButton === 2);
});
const endPointer = () => { pointerDown = false; lastCell = null; };
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointerleave', endPointer);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const size = document.getElementById('brush-size');
  size.value = String(Math.max(1, Math.min(40, Number(size.value) + (e.deltaY < 0 ? 2 : -2))));
  size.dispatchEvent(new Event('input'));
}, { passive: false });

// ---------- rain ----------
function rainTick() {
  if (state.rain <= 0) return;
  for (let k = 0; k < state.rain; k++) {
    if (Math.random() < 0.6) {
      const x = (Math.random() * W) | 0;
      if (sim.get(x, 0) === M.EMPTY) sim.set(x, 0, M.WATER);
    }
  }
}

// ---------- rendering ----------
function render() {
  const grid = sim.grid;
  const data = img.data;
  const frame = sim.frame;
  for (let i = 0; i < grid.length; i++) {
    const m = grid[i];
    const o = i * 4;
    if (m === M.EMPTY) {
      data[o] = 28; data[o + 1] = 39; data[o + 2] = 51; data[o + 3] = 255;
      continue;
    }
    let [r, g, b] = PALETTE[m];
    const jitter = (sim.shade[i] - 4) * 3;
    if (m === M.FIRE) {
      // flicker with the burn timer
      const f = 0.85 + 0.3 * Math.sin(frame * 0.35 + i * 0.7);
      r = Math.min(255, r * f); g = Math.min(255, g * f * 0.9);
    } else if (m === M.LAVA) {
      const f = 0.9 + 0.15 * Math.sin(frame * 0.12 + i * 0.3);
      r = Math.min(255, r * f); g = Math.min(255, g * f);
    } else if (m === M.EMBER) {
      const f = 0.8 + 0.35 * Math.sin(frame * 0.2 + i);
      r = Math.min(255, r * f); g = Math.min(255, g * f);
    } else if (m === M.WATER) {
      const f = 0.96 + 0.06 * Math.sin(frame * 0.08 + i * 0.11);
      b = Math.min(255, b * f);
    }
    data[o] = Math.max(0, Math.min(255, r + jitter));
    data[o + 1] = Math.max(0, Math.min(255, g + jitter));
    data[o + 2] = Math.max(0, Math.min(255, b + jitter));
    data[o + 3] = 255;
  }
  offCtx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(off, 0, 0, canvas.width, canvas.height);

  // Balls.
  for (const b of balls) {
    const px = b.x * CELL, py = b.y * CELL, pr = b.r * CELL;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fillStyle = b.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.stroke();
    // highlight + fuse spark for bombs
    ctx.beginPath();
    ctx.arc(px - pr * 0.3, py - pr * 0.3, pr * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();
    if (b.kind === 'bomb') {
      const blink = (sim.frame + b.fuse) % 12 < 6;
      ctx.beginPath();
      ctx.arc(px, py - pr - 4, blink ? 4 : 2, 0, Math.PI * 2);
      ctx.fillStyle = blink ? '#ffd166' : '#ff6b35';
      ctx.fill();
    }
  }
  // Debris.
  for (const d of debris) {
    ctx.fillStyle = d.color;
    ctx.fillRect(d.x * CELL - 1, d.y * CELL - 1, 3, 3);
  }
}

// ---------- screenshot mode ----------
const SHOT_PLANS = {
  cover: { scene: 'hourglass', ticks: 300, balls: [{ x: 96, y: 20, kind: 'rubber' }, { x: 60, y: 30, kind: 'steel' }] },
  collapse: { scene: 'wrecking', ticks: 320, balls: [{ x: 96, y: 34, kind: 'bomb' }, { x: 154, y: 30, kind: 'steel' }] },
  volcano: { scene: 'volcano', ticks: 360, balls: [{ x: 96, y: 28, kind: 'bomb' }] },
  garden: { scene: 'garden', ticks: 700, balls: [] },
};

let shotTicks = 0;
let shotDone = false;
if (SHOT && SHOT_PLANS[SHOT]) {
  const plan = SHOT_PLANS[SHOT];
  document.getElementById('intro').classList.add('hidden');
  buildScene(sim, plan.scene);
  for (const b of plan.balls) balls.push(new Ball(b.x, b.y, b.kind));
  state.started = true;
  window.__shotPlan = SHOT;
  window.__shotTarget = plan.ticks;
}

function shotStep() {
  if (!SHOT || !SHOT_PLANS[SHOT] || shotDone) return;
  sim.step(balls);
  stepBalls(sim, balls, debris, state.gravityScale);
  shotTicks++;
  if (shotTicks >= SHOT_PLANS[SHOT].ticks) {
    shotDone = true;
    window.__shotReady = true;
    window.__shotInfo = {
      shot: SHOT,
      ticks: shotTicks,
      grains: sim.countAny(Object.values(M).filter((v) => v !== M.EMPTY)),
      balls: balls.length,
      water: sim.count(M.WATER),
      sprouts: sim.count(M.SPROUT) + sim.count(M.LEAF),
      fire: sim.count(M.FIRE),
      detonated: sim.stats.detonated,
    };
  }
}

// ---------- main loop ----------
let lastTime = performance.now();
let fps = 60;
let frames = 0;
let fpsTime = lastTime;

function loop(now) {
  requestAnimationFrame(loop);
  const dt = now - lastTime;
  lastTime = now;
  fps = fps * 0.9 + (1000 / Math.max(dt, 1)) * 0.1;
  frames++;
  if (now - fpsTime > 500) {
    state.updateMeters(Math.round(fps));
    state.updateQuests();
    fpsTime = now;
    frames = 0;
  }
  if (SHOT) {
    shotStep();
  } else if (!state.paused && state.started) {
    sim.step(balls);
    stepBalls(sim, balls, debris, state.gravityScale);
    rainTick();
  } else if (!state.started) {
    // Idle attract mode behind the intro: a slow hourglass pour.
    if (sim.frame === 0) buildScene(sim, 'hourglass');
    if (sim.frame % 2 === 0) {
      sim.step(balls);
      stepBalls(sim, balls, debris, state.gravityScale);
    }
  }
  render();
}

// Debug / verification handle.
window.__gw = { sim, balls, debris, state, buildScene, M, W, H, Ball, stepBalls };
requestAnimationFrame(loop);
