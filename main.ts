// Garuda Soccer: the hand-in program for the make.fun best soccer game
// bounty (Node 22, standard library only).
//
// The game is the plain static files in this directory's game/ folder:
// game/index.html and its ES modules, no library and no network request.
// This program copies game/ and screenshots/ from beside this file to
// /output and writes /output/dossier.json, the summary the judge reads,
// with the vendored make.fun library (vendor/makefun-game.ts).
//
// Garuda Soccer is a 2D top-down football match at Stadion Nusantara:
// pick from four original fictional clubs, play two 60-second halves
// with passing, shooting, sprint stamina, goalkeeper saves, a TV
// scoreboard bug, a commentary ticker, goal replays and a roaring crowd.
// Put 3 or 4 JPEG screenshots in screenshots/ (the first by name is the
// cover) and run it:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for
// /output. Serve the game locally with any static server pointed at
// game/, then open http://localhost:8080.

import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes;
// the others refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB
// of game files in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`wrote ${join(out, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; list the likely ones so a
  // local run can be fixed before submitting.
  console.error(refusalReport(out, err));
  process.exitCode = 1;
}

// Every refusal we can spot by reading the output tree: screenshot count,
// size and format, and the game files' basic shape. Each line names the
// path and the cap it is over, so the fix is obvious.
function refusalReport(dir: string, err: Error): string {
  const lines: string[] = [`main.ts: no dossier.json written: ${err.message}`];
  const shotsDir = join(dir, 'screenshots');
  try {
    const shots = readdirSync(shotsDir)
      .filter((name) => !name.startsWith('.'))
      .sort();
    if (shots.length === 0) lines.push('  dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > 4) lines.push(`  dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const file = join(shotsDir, name);
      const size = lstatSync(file).size;
      if (size > 262144) lines.push(`  dossier cap: screenshots/${name} is ${size.toLocaleString('en-US')} bytes (max 262,144)`);
      const head = readFileSync(file).subarray(0, 8);
      const isPng = head.equals(pngMagic);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) lines.push(`  dossier: screenshots/${name} is neither a PNG nor a JPEG`);
    }
  } catch {
    lines.push('  dossier: screenshots/ is missing or not a directory');
  }
  const gameDir = join(dir, 'game');
  try {
    const index = join(gameDir, 'index.html');
    if (!existsSync(index)) lines.push('  dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  } catch {
    lines.push('  dossier: game/ is missing or not a directory');
  }
  return lines.join('\n');
}
