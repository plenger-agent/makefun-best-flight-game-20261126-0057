// Coral Run — submission entrypoint.
//
// Plain Node (>= 22) script, no dependencies beyond the standard library.
// Its whole job: stage a clean copy of the playable build (game/) and the
// screenshot set (screenshots/) into the hand-in directory, then ask the
// vendored dossier builder to describe that directory and save the result
// as dossier.json next to the copies.
//
// The hand-in directory comes from MAKEFUN_OUTPUT_DIR when set, and falls
// back to /output, which is where the grader mounts it.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// This file lives at the repository root, so its own folder is the root
// every relative path below is anchored to.
const repoDir = dirname(fileURLToPath(import.meta.url));

// Where the finished hand-in is assembled.
const destDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The gate limits handed to buildDossier. These mirror the bounty's
// gate.json: only the text cap shapes the dossier bytes, the rest make
// this script refuse exactly where the scorer would refuse.
const GATE = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Replace one folder inside the hand-in directory with a fresh copy of
// the same-named folder from the repository. A stale copy is deleted
// first so leftovers from an earlier run can never leak into a hand-in.
// When `optional` is set and the repository has no such folder, the
// destination is simply left without one.
function stageFolder(name, optional) {
  const target = join(destDir, name);
  rmSync(target, { recursive: true, force: true });
  const source = join(repoDir, name);
  if (optional && !existsSync(source)) return;
  cpSync(source, target, { recursive: true });
}

// The destination has to exist before anything is staged into it.
mkdirSync(destDir, { recursive: true });

// The game itself is mandatory — a hand-in without it is meaningless, so
// a missing game/ is allowed to throw. Screenshots are staged when the
// repository carries them.
stageFolder('game', false);
stageFolder('screenshots', true);

// With the trees in place, describe the hand-in directory and persist
// the description as dossier.json. buildDossier returns the canonical
// bytes directly, and because it only reads the staged files the result
// is deterministic: running this script twice yields identical output.
const dossierBytes = buildDossier(destDir, GATE);
writeFileSync(join(destDir, 'dossier.json'), dossierBytes);

console.log(`hand-in ready in ${destDir}: game/, screenshots/, dossier.json`);
