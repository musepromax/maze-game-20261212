// Hand-in program for Tidebound Atlas.
// Runs in the grader as `node /bot/main.ts` from `/`, with /bot read-only
// and /output a writable mount: so paths are resolved from this file, and
// only the entries inside the output directory are ever cleared — the
// directory itself is never removed, renamed or recreated.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR || "/output";

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function clearInside(dir: string): void {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function handIn(): void {
  clearInside(output);
  for (const part of ["game", "screenshots"]) {
    cpSync(join(root, part), join(output, part), {
      recursive: true,
      filter: (src) => !src.split("/").some((piece) => piece.startsWith(".") && piece.length > 1),
    });
  }
  const dossier = buildDossier(output, CAPS);
  writeFileSync(join(output, "dossier.json"), dossier);
  console.log(`tidebound-atlas: game, screenshots and a ${dossier.length}-byte dossier handed in`);
}

handIn();
