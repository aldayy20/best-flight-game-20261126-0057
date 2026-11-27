// Merpati Ridge — Island Courier. Entry for the make.fun flight-game
// bounty (best-flight-game-20261126-0057), run under Node 22 with the
// standard library only.
//
// The playable game lives in game/ next to this file: a static page and
// its ES modules, no libraries and no network traffic, so any desktop
// browser can open it straight from disk. This script is the handover:
// it gathers game/ and screenshots/ into the grading folder and writes
// the dossier the judge reads, using the vendored make.fun helper.
//
// To try it locally, serve the game first (`node serve.ts`, then open
// http://localhost:8080). To exercise this handover outside the grader,
// point it at a scratch folder instead of /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The folder this file sits in, and the folder the entry goes to.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const handIn = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Everything the entry ships: the game, the screenshots taken from it,
// and the dossier that describes them both.
mkdirSync(handIn, { recursive: true });
cpSync(join(repoRoot, 'game'), join(handIn, 'game'), { recursive: true });
mkdirSync(join(handIn, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(handIn, 'screenshots'), { recursive: true });
}

// The scorer's caps, from the kit's reference/gate.json. text_max_bytes
// shapes how much text the dossier carries; the rest are the entry
// limits the scorer would enforce anyway — at most four screenshots and
// none over 256 KiB, at most 993 files and 48 MiB under game/, and no
// game path longer than 1000 bytes (game/ also counts toward the 1000
// entries /output itself may hold, alongside screenshots/ and the
// dossier).
const dossierText = buildDossier(handIn, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(handIn, 'dossier.json'), dossierText);
