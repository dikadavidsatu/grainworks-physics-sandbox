// Grainworks — hand-in program (Node 22+, standard library only).
//
// It stages this repo's game/ and screenshots/ into the output directory
// and asks the kit's vendored buildDossier to write /output/dossier.json,
// the same derivation the competition's gate runs. To try it locally:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// When buildDossier refuses the entry, every refusal it can see is printed
// (not only the first one it stops at) and the process exits non-zero, so a
// bad entry is caught here and never at submission time.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function stage() {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
}

function walkTree(dir) {
  const found = [];
  const walk = (rel) => {
    for (const entry of readdirSync(rel === '' ? dir : join(dir, rel), { withFileTypes: true })) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      found.push({ path, isDir: entry.isDirectory(), isFile: entry.isFile() });
      if (entry.isDirectory()) walk(path);
    }
  };
  walk('');
  return found;
}

/** Every reason buildDossier would refuse this entry, one line each. */
function refusals() {
  const problems = [];
  const fmt = (n) => n.toLocaleString('en-US');
  const gameDir = join(out, 'game');
  if (!existsSync(gameDir)) {
    problems.push('dossier: game/ is missing (the playable game lives there)');
    return problems;
  }
  const entries = walkTree(gameDir);
  const files = entries.filter((e) => e.isFile);
  for (const p of entries.filter((e) => Buffer.byteLength(e.path) > GAME_PATH_MAX_BYTES).slice(0, 5)) {
    problems.push(`dossier cap: game/${p.path} is a path of ${fmt(Buffer.byteLength(p.path))} bytes (max ${fmt(GAME_PATH_MAX_BYTES)})`);
  }
  if (entries.length > caps.game_max_files) {
    problems.push(`dossier cap: game/ has ${fmt(entries.length)} files and directories (max ${fmt(caps.game_max_files)})`);
  }
  const totalBytes = files.reduce((sum, f) => sum + lstatSync(join(gameDir, f.path)).size, 0);
  if (totalBytes > caps.game_max_bytes) {
    problems.push(`dossier cap: game/'s files come to ${fmt(totalBytes)} bytes (max ${fmt(caps.game_max_bytes)})`);
  }
  const index = files.find((f) => f.path === 'index.html');
  if (!index) problems.push('dossier: game/index.html is missing (the page a browser opens)');
  else if (lstatSync(join(gameDir, 'index.html')).size > INDEX_HTML_MAX_BYTES) {
    problems.push(`dossier cap: game/index.html is over ${fmt(INDEX_HTML_MAX_BYTES)} bytes`);
  }
  for (const e of entries) {
    if (!e.isDir && !e.isFile) problems.push(`dossier: game/${e.path} is a symbolic link or special file (game/ holds plain files only)`);
  }

  const shotsDir = join(out, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('dossier: screenshots/ is missing (it holds the game screenshots)');
    return problems;
  }
  const shots = readdirSync(shotsDir, { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > DOSSIER_MAX_IMAGES) {
    problems.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(DOSSIER_MAX_IMAGES)})`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const size = lstatSync(path).size;
    if (size > DOSSIER_MAX_BYTES) {
      problems.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes (max ${fmt(DOSSIER_MAX_BYTES)})`);
    }
    const head = readFileSync(path).subarray(0, 8);
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
  }
  return problems;
}

stage();
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('main.ts: wrote dossier.json for Grainworks');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const problems = refusals();
  const lines = ['main.ts: no dossier.json written: buildDossier refuses this entry' +
    ` (${problems.length === 1 ? '1 reason' : `${problems.length} reasons`}):`,
    ...problems.map((p) => `  ${p}`),
    `(buildDossier stopped at the first it met: ${err.message})`];
  console.error(lines.join('\n'));
  process.exitCode = 1;
}
