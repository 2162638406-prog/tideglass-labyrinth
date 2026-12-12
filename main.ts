// Hands in the Tideglass Labyrinth entry. The game is the game/ folder beside
// this file: plain static files a desktop browser plays offline, no build
// step and no network request. This program copies game/ and screenshots/ to
// the output directory and writes dossier.json there with the vendored
// make.fun library, under the scorer's own caps. It writes the same bytes on
// every run: the copy is a plain file copy and the dossier is built from the
// files alone, with no clock or random input.
//
// Locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it:  node serve.ts   (then open http://localhost:8080)

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}

// Only text_max_bytes shapes the dossier bytes; the rest refuse an entry the
// gate would refuse anyway, here where the refusal can still be read.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const dossier = buildDossier(out, caps);
writeFileSync(join(out, "dossier.json"), dossier);
console.log(`Tideglass Labyrinth handed in: dossier.json (${dossier.length} bytes) in ${out}`);
