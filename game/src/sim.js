// Grainworks — cellular simulation core.
// A 192x108 grid of grains. Each grain is one byte of material id plus one
// byte of "life" (burn timer, growth stage, fade). Nothing here knows about
// the DOM; the UI lives in interface.js and the loop in boot.js.

export const W = 192;
export const H = 108;

// Material ids. Keep 0 = empty.
export const M = {
  EMPTY: 0, SAND: 1, GRAVEL: 2, DUST: 3, SALT: 4, SNOW: 5, ASH: 6,
  WATER: 7, OIL: 8, LAVA: 9, ACID: 10,
  FIRE: 11, SMOKE: 12, STEAM: 13, EMBER: 14,
  WOOD: 15, METAL: 16, STONE: 17, GLASS: 18, ICE: 19, BRICK: 20,
  SEED: 21, SPROUT: 22, LEAF: 23, POWDER: 24, FUSE: 25,
};

// kind: powder falls and piles, liquid falls and flows, gas rises,
// solid stays put (but can burn / melt / dissolve), fire is a short-lived gas.
const KIND = {};
KIND[M.SAND] = 'powder'; KIND[M.GRAVEL] = 'powder'; KIND[M.DUST] = 'powder';
KIND[M.SALT] = 'powder'; KIND[M.SNOW] = 'powder'; KIND[M.ASH] = 'powder';
KIND[M.SEED] = 'powder'; KIND[M.EMBER] = 'powder';
KIND[M.WATER] = 'liquid'; KIND[M.OIL] = 'liquid'; KIND[M.LAVA] = 'liquid';
KIND[M.ACID] = 'liquid';
KIND[M.FIRE] = 'fire'; KIND[M.SMOKE] = 'gas'; KIND[M.STEAM] = 'gas';
KIND[M.WOOD] = 'solid'; KIND[M.METAL] = 'solid'; KIND[M.STONE] = 'solid';
KIND[M.GLASS] = 'solid'; KIND[M.ICE] = 'solid'; KIND[M.BRICK] = 'solid';
KIND[M.SPROUT] = 'solid'; KIND[M.LEAF] = 'solid'; KIND[M.POWDER] = 'powder';
KIND[M.FUSE] = 'solid';

// Density decides who sinks through whom (higher sinks).
const DENSITY = {
  [M.SAND]: 150, [M.GRAVEL]: 190, [M.DUST]: 90, [M.SALT]: 140, [M.SNOW]: 70,
  [M.ASH]: 60, [M.SEED]: 110, [M.EMBER]: 130, [M.POWDER]: 120,
  [M.WATER]: 100, [M.OIL]: 80, [M.LAVA]: 160, [M.ACID]: 110,
  [M.FIRE]: 1, [M.SMOKE]: 2, [M.STEAM]: 3,
};

// Base RGB palette (rendering jitters these a little per grain).
export const PALETTE = {
  [M.SAND]: [214, 178, 105], [M.GRAVEL]: [148, 138, 122], [M.DUST]: [178, 160, 128],
  [M.SALT]: [240, 240, 235], [M.SNOW]: [235, 244, 252], [M.ASH]: [120, 116, 110],
  [M.WATER]: [52, 130, 205], [M.OIL]: [94, 64, 32], [M.LAVA]: [232, 84, 20],
  [M.ACID]: [96, 200, 70], [M.FIRE]: [255, 150, 40], [M.SMOKE]: [110, 110, 112],
  [M.STEAM]: [205, 220, 230], [M.EMBER]: [255, 110, 30],
  [M.WOOD]: [146, 96, 48], [M.METAL]: [158, 164, 175], [M.STONE]: [128, 128, 130],
  [M.GLASS]: [170, 210, 225], [M.ICE]: [165, 215, 240], [M.BRICK]: [172, 74, 52],
  [M.SEED]: [96, 64, 32], [M.SPROUT]: [74, 168, 74], [M.LEAF]: [46, 130, 58],
  [M.POWDER]: [58, 58, 60], [M.FUSE]: [196, 120, 40],
};

// What burns, and how easily (probability per tick while touching heat).
const FLAMMABLE = {
  [M.WOOD]: 0.02, [M.LEAF]: 0.05, [M.OIL]: 0.03, [M.POWDER]: 0.25,
  [M.FUSE]: 0.35, [M.SPROUT]: 0.03, [M.DUST]: 0.008, [M.SEED]: 0.01,
};
// Heat sources: fire, lava, ember, and a lit fuse.
const HOT = new Set([M.FIRE, M.LAVA, M.EMBER]);
// Acid eats these (probability per tick while touching acid).
const ACID_EATS = { [M.METAL]: 0.05, [M.STONE]: 0.03, [M.GLASS]: 0.06, [M.BRICK]: 0.02 };

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Sim {
  constructor(seed = 1234) {
    this.grid = new Uint8Array(W * H);
    this.life = new Uint8Array(W * H); // burn/growth/fade timers
    this.shade = new Uint8Array(W * H); // per-grain colour jitter 0..7
    this.touched = new Uint32Array(W * H);
    this.frame = 0;
    this.rng = mulberry32(seed);
    this.gravity = 1; // 1 = down, -1 = up
    this.wind = 0; // -100..100, sideways push on gases and powders
    this.stats = { detonated: 0, sprouts: 0, waterPeak: 0 };
    this.onEvent = null; // (type, x, y, n) — 'explode' | 'ignite' | 'grow' | 'splash'
  }

  idx(x, y) { return y * W + x; }
  inBounds(x, y) { return x >= 0 && x < W && y >= 0 && y < H; }
  get(x, y) { return this.inBounds(x, y) ? this.grid[this.idx(x, y)] : M.STONE; }
  set(x, y, m) {
    if (!this.inBounds(x, y)) return;
    const i = this.idx(x, y);
    this.grid[i] = m;
    this.life[i] = 0;
    this.shade[i] = (this.rng() * 8) | 0;
    if (m === M.FIRE) this.life[i] = 14 + ((this.rng() * 20) | 0);
    if (m === M.SMOKE || m === M.STEAM) this.life[i] = 90 + ((this.rng() * 120) | 0);
  }

  clear() { this.grid.fill(0); this.life.fill(0); this.stats.detonated = 0; }

  count(m) {
    let n = 0;
    for (let i = 0; i < this.grid.length; i++) if (this.grid[i] === m) n++;
    return n;
  }

  countAny(list) {
    let n = 0;
    for (let i = 0; i < this.grid.length; i++) if (list.includes(this.grid[i])) n++;
    return n;
  }

  // Paint a disc of material. Returns how many grains actually changed.
  paint(cx, cy, r, m, flow = 1) {
    let placed = 0;
    const rr = r * r;
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if (!this.inBounds(x, y)) continue;
        const dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy > rr) continue;
        if (this.rng() > flow / 10 + 0.15) continue;
        const i = this.idx(x, y);
        if (m === M.EMPTY) {
          if (this.grid[i] !== M.EMPTY) { this.grid[i] = 0; this.life[i] = 0; placed++; }
        } else if (this.grid[i] === M.EMPTY || (KIND[m] === 'liquid' && KIND[this.grid[i]] === 'liquid')) {
          this.set(x, y, m);
          placed++;
        }
      }
    }
    return placed;
  }

  swap(a, b) {
    const g = this.grid[a]; this.grid[a] = this.grid[b]; this.grid[b] = g;
    const l = this.life[a]; this.life[a] = this.life[b]; this.life[b] = l;
    const s = this.shade[a]; this.shade[a] = this.shade[b]; this.shade[b] = s;
    this.touched[a] = this.frame; this.touched[b] = this.frame;
  }

  // Move grain at i into empty cell j.
  move(i, j) {
    this.grid[j] = this.grid[i]; this.life[j] = this.life[i]; this.shade[j] = this.shade[i];
    this.grid[i] = 0; this.life[i] = 0;
    this.touched[j] = this.frame;
  }

  tryMove(i, x, y, dx, dy) {
    const nx = x + dx, ny = y + dy;
    if (!this.inBounds(nx, ny)) return false;
    const j = this.idx(nx, ny);
    const m = this.grid[i], other = this.grid[j];
    if (other === M.EMPTY) { this.move(i, j); return true; }
    // Sink through a lighter liquid/gas, or swap with a lighter powder.
    if (DENSITY[m] !== undefined && DENSITY[other] !== undefined &&
        DENSITY[m] > DENSITY[other] + 15 && this.rng() < 0.6) {
      this.swap(i, j);
      return true;
    }
    return false;
  }

  // Is any of the 8 neighbours a heat source?
  hotNeighbour(x, y) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        if (HOT.has(this.get(x + dx, y + dy))) return true;
      }
    }
    return false;
  }

  near(x, y, m) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        if (this.get(x + dx, y + dy) === m) return true;
      }
    }
    return false;
  }

  explode(cx, cy, radius, balls) {
    const r2 = radius * radius;
    let powderHit = 0;
    for (let y = cy - radius; y <= cy + radius; y++) {
      for (let x = cx - radius; x <= cx + radius; x++) {
        if (!this.inBounds(x, y)) continue;
        const dx = x - cx, dy = y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const i = this.idx(x, y);
        const m = this.grid[i];
        if (m === M.POWDER || m === M.FUSE) powderHit++;
        const d = Math.sqrt(d2) / radius;
        const roll = this.rng();
        if (m === M.METAL || m === M.STONE || m === M.BRICK) {
          if (roll < 0.25 * (1 - d)) this.set(x, y, M.EMPTY);
        } else if (d < 0.45) {
          this.set(x, y, roll < 0.6 ? M.FIRE : M.EMPTY);
        } else if (d < 0.8) {
          this.set(x, y, roll < 0.5 ? M.SMOKE : (roll < 0.8 ? M.EMBER : M.EMPTY));
        } else if (m !== M.EMPTY && roll < 0.3) {
          this.set(x, y, M.EMPTY);
        }
      }
    }
    this.stats.detonated += powderHit;
    if (balls) {
      for (const b of balls) {
        const dx = b.x - cx, dy = b.y - cy;
        const d = Math.hypot(dx, dy) || 1;
        if (d < radius * 2.2) {
          const push = (1 - d / (radius * 2.2)) * 26;
          b.vx += (dx / d) * push;
          b.vy += (dy / d) * push - 6;
        }
      }
    }
    if (this.onEvent) this.onEvent('explode', cx, cy, radius);
  }

  step(balls) {
    this.frame++;
    const g = this.gravity;
    const yStart = g === 1 ? H - 1 : 0;
    const yEnd = g === 1 ? -1 : H;
    const yStep = g === 1 ? -1 : 1;
    const windPush = this.wind / 100;

    for (let y = yStart; y !== yEnd; y += yStep) {
      const dir = this.rng() < 0.5 ? 1 : -1; // random sweep direction per row
      for (let xi = 0; xi < W; xi++) {
        const x = dir === 1 ? xi : W - 1 - xi;
        const i = this.idx(x, y);
        if (this.touched[i] === this.frame) continue;
        const m = this.grid[i];
        if (m === M.EMPTY) continue;
        const kind = KIND[m];
        const down = g; // +1 means "down" is +y

        if (kind === 'powder') {
          if (this.tryMove(i, x, y, 0, down)) continue;
          const side = this.rng() < 0.5 ? 1 : -1;
          if (this.tryMove(i, x, y, side, down)) continue;
          if (this.tryMove(i, x, y, -side, down)) continue;
          if (windPush !== 0 && this.rng() < Math.abs(windPush) * 0.4) {
            this.tryMove(i, x, y, windPush > 0 ? 1 : -1, 0);
          }
        } else if (kind === 'liquid') {
          if (this.tryMove(i, x, y, 0, down)) continue;
          const side = this.rng() < 0.5 ? 1 : -1;
          if (this.tryMove(i, x, y, side, down)) continue;
          if (this.tryMove(i, x, y, -side, down)) continue;
          // flow sideways, up to a few cells per tick
          const spread = 1 + ((this.rng() * 3) | 0);
          let moved = false;
          for (let s = 1; s <= spread; s++) {
            if (this.tryMove(i, x, y, side * s, 0)) { moved = true; break; }
          }
          if (!moved && this.rng() < 0.5) {
            for (let s = 1; s <= 2; s++) {
              if (this.tryMove(i, x, y, -side * s, 0)) break;
            }
          }
        } else if (kind === 'gas' || kind === 'fire') {
          const up = -down;
          if (this.life[i] > 0) this.life[i]--;
          if (kind === 'fire') {
            if (this.life[i] <= 0) { this.grid[i] = this.rng() < 0.4 ? M.SMOKE : M.EMPTY; this.life[i] = 60; continue; }
            // fire spreads to flammable neighbours
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                if (!dx && !dy) continue;
                const nm = this.get(x + dx, y + dy);
                const p = FLAMMABLE[nm];
                if (p && this.rng() < p) {
                  if (nm === M.POWDER) {
                    this.explode(x + dx, y + dy, 9, balls);
                  } else if (nm === M.FUSE) {
                    this.set(x + dx, y + dy, M.FIRE);
                  } else {
                    this.set(x + dx, y + dy, M.FIRE);
                  }
                }
              }
            }
          } else if (this.life[i] <= 0) { this.grid[i] = M.EMPTY; continue; }
          if (this.tryMove(i, x, y, 0, up)) continue;
          const side = this.rng() < 0.5 ? 1 : -1;
          if (this.tryMove(i, x, y, side, up)) continue;
          if (this.tryMove(i, x, y, -side, up)) continue;
          if (windPush !== 0 && this.rng() < Math.abs(windPush) * 0.5) {
            this.tryMove(i, x, y, windPush > 0 ? 1 : -1, 0);
          }
        }
        // ---- reactions, run for every grain once per tick ----
        // Skip if the grain moved away this tick (grid[i] no longer holds it).
        if (this.grid[i] === m) {
        if (m === M.LAVA) {
          if (this.near(x, y, M.WATER)) {
            this.set(x, y, M.STONE);
            // boil a neighbour water cell into steam
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
              if (this.get(x + dx, y + dy) === M.WATER && this.rng() < 0.3) this.set(x + dx, y + dy, M.STEAM);
            }
            if (this.onEvent) this.onEvent('splash', x, y, 1);
          } else if (this.hotNeighbour(x, y) === false && this.rng() < 0.0004) {
            this.set(x, y, M.STONE);
          }
        } else if (m === M.WATER) {
          if (this.near(x, y, M.ICE) && this.rng() < 0.02) this.set(x, y, M.ICE);
          else if (this.near(x, y, M.LAVA)) { this.set(x, y, M.STEAM); }
          else if (this.near(x, y, M.FIRE) && this.rng() < 0.01) this.set(x, y, M.STEAM);
        } else if (m === M.ACID) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (!dx && !dy) continue;
              const nm = this.get(x + dx, y + dy);
              const p = ACID_EATS[nm];
              if (p && this.rng() < p) { this.set(x + dx, y + dy, M.EMPTY); if (this.rng() < 0.3) this.set(x, y, M.EMPTY); }
            }
          }
        } else if (m === M.ICE) {
          if (this.hotNeighbour(x, y) && this.rng() < 0.05) this.set(x, y, M.WATER);
        } else if (m === M.SNOW) {
          if (this.hotNeighbour(x, y) && this.rng() < 0.04) this.set(x, y, M.WATER);
        } else if (m === M.SALT) {
          if (this.near(x, y, M.WATER) && this.rng() < 0.02) this.set(x, y, M.EMPTY);
        } else if (m === M.SEED) {
          if (this.near(x, y, M.WATER) && this.rng() < 0.06) {
            this.set(x, y, M.SPROUT);
            this.stats.sprouts++;
            if (this.onEvent) this.onEvent('grow', x, y, 1);
          }
        } else if (m === M.SPROUT) {
          this.life[i]++;
          if (this.life[i] > 90 && this.rng() < 0.05) {
            // grow a leaf above, then stay as a sprout
            if (this.get(x, y - 1) === M.EMPTY) this.set(x, y - 1, M.LEAF);
            this.life[i] = 40;
          }
          if (this.hotNeighbour(x, y) && this.rng() < 0.03) this.set(x, y, M.FIRE);
        } else if (m === M.FUSE) {
          if (this.hotNeighbour(x, y) && this.rng() < 0.4) this.set(x, y, M.FIRE);
        } else if (m === M.EMBER) {
          if (this.rng() < 0.01) this.set(x, y, M.ASH);
          else if (this.near(x, y, M.WATER)) this.set(x, y, M.STEAM);
        } else if (m === M.STEAM) {
          if (this.near(x, y, M.ICE) && this.rng() < 0.05) this.set(x, y, M.WATER);
        } else if (m === M.POWDER) {
          if (this.hotNeighbour(x, y)) this.explode(x, y, 10, balls);
        } else if (m === M.OIL) {
          if (this.hotNeighbour(x, y) && this.rng() < 0.02) this.set(x, y, M.FIRE);
        } else if (m === M.WOOD || m === M.LEAF) {
          if (this.hotNeighbour(x, y) && this.rng() < (FLAMMABLE[m] ?? 0.02)) this.set(x, y, M.FIRE);
        }
        } // end reaction guard
      }
    }
    // Track the water peak for the Flood quest.
    const w = this.count(M.WATER);
    if (w > this.stats.waterPeak) this.stats.waterPeak = w;
  }

  // Run-length serialisation for save/load.
  serialize() {
    const out = [];
    let run = 0, cur = this.grid[0];
    for (let i = 0; i < this.grid.length; i++) {
      if (this.grid[i] === cur && run < 999) { run++; continue; }
      out.push(`${cur}:${run}`);
      cur = this.grid[i]; run = 1;
    }
    out.push(`${cur}:${run}`);
    return out.join(',');
  }

  deserialize(text) {
    try {
      const parts = text.split(',');
      let i = 0;
      for (const p of parts) {
        const [m, n] = p.split(':').map(Number);
        for (let k = 0; k < n && i < this.grid.length; k++, i++) {
          this.grid[i] = m; this.life[i] = 0; this.shade[i] = (k * 7) % 8;
        }
      }
      return true;
    } catch { return false; }
  }
}
