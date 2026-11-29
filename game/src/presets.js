// Grainworks — one-click scenes.
// Each scene paints a starting build into the grid. Scenes are deliberately
// unfinished: they are things to play with, knock down, flood or ignite.

import { M, W, H } from './sim.js';

function rect(sim, x0, y0, x1, y1, m) {
  for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) sim.set(x, y, m);
  }
}

function disc(sim, cx, cy, r, m) {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= r * r) sim.set(x, y, m);
    }
  }
}

// A ragged pile: rows that widen towards the bottom.
function pile(sim, cx, baseY, height, m, jitter) {
  for (let row = 0; row < height; row++) {
    const half = Math.floor(row * 0.9) + 1;
    for (let x = cx - half; x <= cx + half; x++) {
      if (Math.random() < (jitter ?? 0.12)) continue;
      sim.set(x, baseY - row, m);
    }
  }
}

function hourglass(sim) {
  // Two stone funnels, sand waiting in the top chamber.
  rect(sim, 76, 8, 78, 100, M.STONE);
  rect(sim, 113, 8, 115, 100, M.STONE);
  for (let y = 8; y <= 52; y++) {
    const w = 38 - Math.floor((y - 8) * 0.8);
    rect(sim, 96 - w, y, 96 + w, y, M.METAL);
    rect(sim, 96 - w, y, 96 - w, y, M.METAL);
    rect(sim, 96 + w, y, 96 + w, y, M.METAL);
  }
  for (let y = 53; y <= 100; y++) {
    const w = Math.floor((y - 53) * 0.8) + 2;
    rect(sim, 96 - w, y, 96 - w, y, M.METAL);
    rect(sim, 96 + w, y, 96 + w, y, M.METAL);
  }
  rect(sim, 80, 10, 112, 34, M.SAND);
  rect(sim, 80, 10, 112, 14, M.GRAVEL);
  pile(sim, 96, 104, 8, M.SAND);
}

function volcano(sim) {
  // A stone mountain with a lava heart and powder pockets in its flanks.
  // Narrow at the crater, widening towards the base.
  for (let y = 0; y < 55; y++) {
    const half = Math.floor(y * 0.62) + 2;
    rect(sim, 96 - half, 46 + y, 96 + half, 46 + y, M.STONE);
  }
  rect(sim, 88, 40, 104, 52, M.LAVA);
  disc(sim, 96, 44, 7, M.LAVA);
  disc(sim, 82, 80, 5, M.POWDER);
  disc(sim, 110, 84, 5, M.POWDER);
  disc(sim, 90, 64, 4, M.POWDER);
  disc(sim, 102, 68, 4, M.POWDER);
  pile(sim, 40, 104, 10, M.SNOW);
  pile(sim, 152, 104, 10, M.SNOW);
  rect(sim, 8, 102, 184, 107, M.WATER);
}

function dam(sim) {
  // A reservoir held back by a brick wall; wooden houses in the valley.
  rect(sim, 8, 30, 58, 104, M.WATER);
  rect(sim, 8, 30, 58, 34, M.WATER);
  rect(sim, 60, 22, 66, 104, M.BRICK);
  rect(sim, 60, 22, 66, 26, M.STONE);
  // houses
  rect(sim, 96, 88, 112, 104, M.WOOD);
  rect(sim, 96, 88, 112, 90, M.BRICK);
  rect(sim, 126, 92, 138, 104, M.WOOD);
  rect(sim, 126, 92, 138, 94, M.BRICK);
  rect(sim, 152, 84, 172, 104, M.WOOD);
  // a powder charge at the foot of the dam
  disc(sim, 63, 100, 3, M.POWDER);
  rect(sim, 63, 96, 63, 99, M.FUSE);
  pile(sim, 180, 104, 6, M.SAND);
}

function avalanche(sim) {
  // A snowy slope, a cabin at its foot, and a loose snow cornice on top.
  for (let y = 20; y <= 104; y++) {
    const x0 = Math.floor(20 + (y - 20) * 1.1);
    rect(sim, x0, y, x0 + 8, y, M.STONE);
  }
  for (let y = 22; y <= 100; y++) {
    const x0 = Math.floor(20 + (y - 20) * 1.1);
    rect(sim, x0 + 8, y, x0 + 14, y, M.SNOW);
  }
  disc(sim, 34, 24, 9, M.SNOW);
  pile(sim, 30, 30, 7, M.SNOW);
  rect(sim, 150, 88, 168, 104, M.WOOD);
  rect(sim, 150, 88, 168, 90, M.BRICK);
  rect(sim, 176, 96, 186, 104, M.WOOD);
  pile(sim, 120, 104, 5, M.GRAVEL);
}

function garden(sim) {
  // Soil beds with seeds, water channels, and a metal trellis to climb.
  rect(sim, 12, 96, 180, 107, M.SAND);
  rect(sim, 12, 96, 180, 97, M.GRAVEL);
  for (const bx of [22, 62, 102, 142]) {
    for (let k = 0; k < 8; k++) sim.set(bx + k * 2, 94, M.SEED);
    // water channel directly under the seeds so they can drink
    rect(sim, bx - 2, 95, bx + 16, 95, M.WATER);
  }
  // trellis
  for (let y = 60; y <= 94; y += 6) rect(sim, 88, y, 104, y, M.METAL);
  rect(sim, 88, 60, 88, 94, M.METAL);
  rect(sim, 104, 60, 104, 94, M.METAL);
  // a pond on the side and some starter sprouts
  rect(sim, 160, 88, 186, 95, M.WATER);
  for (let k = 0; k < 5; k++) sim.set(30 + k * 3, 93, M.SPROUT);
}

function wrecking(sim) {
  // A brick tower on a wooden frame, powder charges inside, a steel ball
  // waiting on a ledge above it.
  rect(sim, 60, 104, 132, 107, M.STONE);
  for (let y = 56; y <= 100; y += 8) {
    rect(sim, 76, y, 116, y + 1, M.BRICK);
    rect(sim, 76, y, 78, y + 7, M.BRICK);
    rect(sim, 114, y, 116, y + 7, M.BRICK);
  }
  rect(sim, 78, 64, 114, 71, M.WOOD);
  rect(sim, 78, 80, 114, 87, M.WOOD);
  disc(sim, 96, 76, 5, M.POWDER);
  disc(sim, 96, 96, 5, M.POWDER);
  rect(sim, 96, 82, 96, 90, M.FUSE);
  // ledge with a steel ball above the tower
  rect(sim, 140, 40, 168, 44, M.METAL);
  pile(sim, 154, 40, 3, M.GRAVEL);
  // a sandbag wall on the left for contrast
  pile(sim, 34, 104, 12, M.SAND);
}

export const SCENES = [
  { id: 'hourglass', name: 'Hourglass', blurb: 'Sand on the clock', build: hourglass },
  { id: 'volcano', name: 'Volcano', blurb: 'Lava, powder, boom', build: volcano },
  { id: 'dam', name: 'Dam Break', blurb: 'Hold back the flood', build: dam },
  { id: 'avalanche', name: 'Avalanche', blurb: 'Snow on the slope', build: avalanche },
  { id: 'garden', name: 'Sky Garden', blurb: 'Seeds, water, growth', build: garden },
  { id: 'wrecking', name: 'Wrecking Yard', blurb: 'A tower to topple', build: wrecking },
];

export function buildScene(sim, id) {
  const scene = SCENES.find((s) => s.id === id);
  if (!scene) return false;
  sim.clear();
  scene.build(sim);
  return true;
}
