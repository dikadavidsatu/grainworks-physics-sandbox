// Grainworks — interface wiring.
// Builds the toolbar, tools, scenes and sliders from the DOM in index.html,
// tracks the three quests, and handles save/load plus keyboard shortcuts.
// All simulation state lives on the `state` object owned by boot.js.

import { M, PALETTE } from './sim.js';
import { SCENES, buildScene } from './presets.js';
import { Ball } from './bodies.js';

const SAVE_KEY = 'grainworks-save-v1';

// The paintable materials, in toolbar order. The first ten get digit keys.
export const MATERIAL_LIST = [
  ['Sand', M.SAND], ['Gravel', M.GRAVEL], ['Dust', M.DUST], ['Salt', M.SALT],
  ['Snow', M.SNOW], ['Ash', M.ASH], ['Water', M.WATER], ['Oil', M.OIL],
  ['Lava', M.LAVA], ['Acid', M.ACID], ['Fire', M.FIRE], ['Smoke', M.SMOKE],
  ['Steam', M.STEAM], ['Ember', M.EMBER], ['Wood', M.WOOD], ['Metal', M.METAL],
  ['Stone', M.STONE], ['Glass', M.GLASS], ['Ice', M.ICE], ['Brick', M.BRICK],
  ['Seed', M.SEED], ['Sprout', M.SPROUT], ['Leaf', M.LEAF],
  ['Powder', M.POWDER], ['Fuse', M.FUSE],
];

const DIGITS = '1234567890';

function css(rgb) {
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

export function createInterface(state) {
  const { sim, sound } = state;
  const $ = (id) => document.getElementById(id);
  let toastTimer = null;

  const toast = (msg, ms = 2600) => {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  };
  state.toast = toast;

  // ---------- materials ----------
  const matBox = $('materials');
  const matBtns = new Map();
  MATERIAL_LIST.forEach(([name, id], i) => {
    const b = document.createElement('button');
    b.className = 'pick';
    b.type = 'button';
    b.innerHTML = `<span class="dot" style="background:${css(PALETTE[id])}"></span>${name}` +
      (i < 10 ? `<kbd>${DIGITS[i]}</kbd>` : '');
    b.addEventListener('click', () => selectMaterial(id));
    matBox.appendChild(b);
    matBtns.set(id, b);
  });

  function selectMaterial(id) {
    state.material = id;
    state.tool = 'paint';
    refreshSelection();
  }

  // ---------- tools ----------
  const toolBox = $('tools');
  const toolDefs = [
    ['paint', '🖌 Paint', 'Paint the material'],
    ['erase', '🧽 Eraser', 'Erase grains (E)'],
    ['ball', '⚽ Ball', 'Drop a ball (B)'],
    ['bomb', '💣 Bomb', 'Drop a live bomb (X)'],
    ['gust', '💨 Gust', 'Blow grains sideways (W)'],
    ['torch', '🔥 Torch', 'Heat / ignite (T)'],
    ['frost', '❄️ Frost', 'Freeze water, cool lava (F)'],
  ];
  const toolBtns = new Map();
  for (const [id, label, title] of toolDefs) {
    const b = document.createElement('button');
    b.className = 'pick tool';
    b.type = 'button';
    b.title = title;
    b.innerHTML = `<span class="dot sq" style="background:#d8cfb8"></span>${label}`;
    b.addEventListener('click', () => selectTool(id));
    toolBox.appendChild(b);
    toolBtns.set(id, b);
  }

  function selectTool(id) {
    if (id === 'ball' && state.tool === 'ball') {
      // Pressing Ball again cycles rubber -> steel.
      state.ballKind = state.ballKind === 'rubber' ? 'steel' : 'rubber';
      toast(`Ball: ${state.ballKind}`);
    }
    state.tool = id;
    refreshSelection();
  }
  state.selectTool = selectTool;

  function refreshSelection() {
    for (const [id, b] of matBtns) b.classList.toggle('sel', state.tool === 'paint' && state.material === id);
    for (const [id, b] of toolBtns) b.classList.toggle('sel', state.tool === id);
    const matName = MATERIAL_LIST.find(([, id]) => id === state.material)?.[0] ?? 'Sand';
    const toolName = state.tool === 'paint' ? matName
      : state.tool === 'ball' ? `Ball (${state.ballKind})`
      : toolDefs.find(([t]) => t === state.tool)?.[1].replace(/^[^\s]+\s/, '') ?? state.tool;
    $('current').textContent = toolName;
  }
  state.refreshSelection = refreshSelection;

  // ---------- scenes ----------
  const sceneBox = $('scenes');
  for (const s of SCENES) {
    const b = document.createElement('button');
    b.className = 'pick one';
    b.type = 'button';
    b.innerHTML = `<span class="dot sq" style="background:#c2410c"></span>${s.name}<kbd>${s.blurb}</kbd>`;
    b.addEventListener('click', () => {
      buildScene(sim, s.id);
      state.balls.length = 0;
      state.debris.length = 0;
      toast(`${s.name} — ${s.blurb}`);
      sound.resume();
    });
    sceneBox.appendChild(b);
  }

  // ---------- sliders ----------
  const bindRange = (id, fn) => {
    $(id).addEventListener('input', (e) => fn(Number(e.target.value)));
  };
  bindRange('brush-size', (v) => { state.brushSize = v; });
  bindRange('brush-flow', (v) => { state.brushFlow = v; });
  bindRange('gravity', (v) => { state.gravityScale = v / 100; });
  bindRange('wind', (v) => { state.wind = v; sim.wind = v; });
  bindRange('rain', (v) => { state.rain = v; });

  // ---------- header buttons ----------
  $('b-pause').addEventListener('click', () => togglePause());
  $('b-flip').addEventListener('click', () => {
    sim.gravity *= -1;
    toast(sim.gravity === 1 ? 'Gravity: down' : 'Gravity: up — everything falls to the sky');
  });
  $('b-shake').addEventListener('click', () => state.shake());
  $('b-save').addEventListener('click', () => saveGame());
  $('b-load').addEventListener('click', () => loadGame());
  $('b-clear').addEventListener('click', () => {
    sim.clear();
    state.balls.length = 0;
    state.debris.length = 0;
    toast('Board cleared');
  });
  $('b-sound').addEventListener('click', (e) => {
    sound.setMuted(!sound.muted);
    e.currentTarget.textContent = sound.muted ? '🔇 Muted' : '🔊 Sound';
  });
  $('b-help').addEventListener('click', () => $('help').classList.remove('hidden'));
  $('b-close-help').addEventListener('click', () => $('help').classList.add('hidden'));
  $('b-play').addEventListener('click', () => {
    $('intro').classList.add('hidden');
    sound.resume();
    state.started = true;
  });

  function togglePause() {
    state.paused = !state.paused;
    $('b-pause').textContent = state.paused ? '▶ Resume' : '❚❚ Pause';
    $('b-pause').classList.toggle('active', state.paused);
  }
  state.togglePause = togglePause;

  // ---------- save / load ----------
  function saveGame() {
    try {
      const data = JSON.stringify({
        grid: sim.serialize(),
        balls: state.balls.map((b) => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, kind: b.kind })),
        stats: sim.stats,
      });
      localStorage.setItem(SAVE_KEY, data);
      toast('Build saved in this browser');
    } catch {
      toast('Could not save (browser storage unavailable)');
    }
  }

  function loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) { toast('Nothing saved yet — press S to save a build'); return; }
      const data = JSON.parse(raw);
      if (sim.deserialize(data.grid)) {
        state.balls.length = 0;
        for (const b of data.balls ?? []) {
          const ball = new Ball(b.x, b.y, b.kind);
          ball.vx = b.vx; ball.vy = b.vy;
          state.balls.push(ball);
        }
        Object.assign(sim.stats, data.stats ?? {});
        toast('Saved build loaded');
      } else {
        toast('Saved build is damaged — could not load');
      }
    } catch {
      toast('Saved build is damaged — could not load');
    }
  }
  state.saveGame = saveGame;
  state.loadGame = loadGame;

  // ---------- quests ----------
  const quests = {
    grow: { el: $('q-grow'), target: 50, label: 'Greenhouse' },
    flood: { el: $('q-flood'), target: 900, label: 'Flood' },
    boom: { el: $('q-boom'), target: 300, label: 'Demolition' },
  };
  function updateQuests() {
    const values = {
      grow: sim.stats.sprouts,
      flood: sim.stats.waterPeak,
      boom: sim.stats.detonated,
    };
    for (const [key, q] of Object.entries(quests)) {
      const v = Math.min(values[key], q.target);
      const done = values[key] >= q.target;
      q.el.querySelector('i').style.width = `${(v / q.target) * 100}%`;
      q.el.querySelector('b').textContent = `${v}/${q.target}`;
      if (done && !q.el.classList.contains('done')) {
        q.el.classList.add('done');
        toast(`Quest complete: ${q.label}!`);
        sound.chime();
      }
    }
    const allDone = Object.values(quests).every((q) => q.el.classList.contains('done'));
    if (allDone && !$('q-grow').dataset.celebrated) {
      $('q-grow').dataset.celebrated = '1';
      toast('All three quests complete — sandbox mastered!');
    }
  }
  state.updateQuests = updateQuests;

  // ---------- meters ----------
  state.updateMeters = (fps) => {
    $('m-fps').textContent = fps;
    $('m-grains').textContent = sim.countAny(Object.values(M).filter((v) => v !== M.EMPTY)).toLocaleString('en-US');
    $('m-balls').textContent = state.balls.length;
    $('m-heat').textContent = `${20 + sim.count(M.LAVA) + sim.count(M.FIRE) * 2}°C`;
  };

  // ---------- keyboard ----------
  document.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase();
    if (DIGITS.includes(e.key)) {
      const i = DIGITS.indexOf(e.key);
      if (i < MATERIAL_LIST.length) selectMaterial(MATERIAL_LIST[i][1]);
    } else if (k === ' ') { e.preventDefault(); togglePause(); }
    else if (k === 'b') selectTool('ball');
    else if (k === 'x') selectTool('bomb');
    else if (k === 'e') selectTool('erase');
    else if (k === 'w') selectTool('gust');
    else if (k === 't') selectTool('torch');
    else if (k === 'f') selectTool('frost');
    else if (k === 'g') { sim.gravity *= -1; toast(sim.gravity === 1 ? 'Gravity: down' : 'Gravity: up'); }
    else if (k === 's') saveGame();
    else if (k === 'l') loadGame();
    else if (k === 'c') { sim.clear(); state.balls.length = 0; state.debris.length = 0; toast('Board cleared'); }
    else if (k === 'm') { sound.setMuted(!sound.muted); $('b-sound').textContent = sound.muted ? '🔇 Muted' : '🔊 Sound'; }
    else if (k === 'h') $('help').classList.toggle('hidden');
    else if (k === 'j') state.shake();
  });

  refreshSelection();
  return { selectMaterial, selectTool, toast };
}
