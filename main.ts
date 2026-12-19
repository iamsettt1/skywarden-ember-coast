// SKYWARDEN — Ember Coast Rescue: hand-in program for make.fun's
// "Make the best flight game" bounty (Node 22, standard library only).
//
// The game is the static site in game/ (plain HTML/CSS/ES modules, no build
// step, no network). This program copies game/ and screenshots/ beside this
// file into the output directory (/output in the grader, or
// MAKEFUN_OUTPUT_DIR locally) and writes dossier.json there with the kit's
// buildDossier, so the judge reads exactly the screenshots and source outline
// of the game as shipped. Both runs write identical bytes: the copy is a
// plain recursive file copy and buildDossier is deterministic.
//
// Play it locally:  node serve.ts        then open the printed address.
// Check the hand-in: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps mirror the gate scorer: dossier text budget, at most 4 screenshots of
// 256 KiB, game/ within 993 entries / 48 MiB / 1000-byte paths.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntry(name: string): void {
  const from = join(repoDir, name);
  const to = join(outputDir, name);
  mkdirSync(to, { recursive: true });
  if (existsSync(from)) cpSync(from, to, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyEntry('game');
copyEntry('screenshots');

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  const dossierBytes = Buffer.byteLength(dossier);
  console.log(`SKYWARDEN handed in: game/, screenshots/ and dossier.json (${dossierBytes} bytes) in ${outputDir}`);
  console.log('Sorties aboard: Ring Run, Rescue Drop, Storm Landing, Photo Recon, Escort, Free Flight.');
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: dossier refused: ${err.message}`);
    console.error('Check screenshots/ holds 3-4 PNG/JPEG images, each at most 256 KiB,');
    console.error('long side at most 1280px and short side at least 480px.');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
