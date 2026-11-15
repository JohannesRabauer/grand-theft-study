#!/usr/bin/env node
// Copies the layered-cutscene runtime into a project, so the game ships it (the skill folder itself is not deployed).
//   node install_runtime.mjs <target-dir> [--engine phaser3|canvas2d]   (default phaser3; the core is always copied)
//   node install_runtime.mjs <target-dir> --check                       exits 1 when the copies differ from the skill
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, '../runtime');
const target = process.argv[2];
if (!target) { console.error('usage: node install_runtime.mjs <target-dir> [--engine phaser3|canvas2d] [--check]'); process.exit(2); }
const argEngine = process.argv.includes('--engine') ? process.argv[process.argv.indexOf('--engine') + 1] : null;
const check = process.argv.includes('--check');
const HEADER = '// COPY of the layered-cutscene skill runtime (.claude/skills/layered-cutscene/runtime). Do not edit here: change the skill, then run its scripts/install_runtime.mjs.\n';

// with --check and no --engine, check every runtime file that is present in the target
const all = ['cutscene-core.js', 'phaser3-adapter.js', 'canvas2d-adapter.js'];
const files = check && !argEngine ? all.filter(f => existsSync(join(target, f))) : ['cutscene-core.js', `${argEngine || 'phaser3'}-adapter.js`];
let stale = 0;
mkdirSync(target, { recursive: true });
for (const f of files) {
  const want = HEADER + readFileSync(join(src, f), 'utf8');
  const out = join(target, f);
  if (check) {
    const ok = existsSync(out) && readFileSync(out, 'utf8').replace(/\r\n/g, '\n') === want.replace(/\r\n/g, '\n');
    if (!ok) { stale++; console.log(`stale: ${out}`); }
  } else { writeFileSync(out, want); console.log(`wrote ${out}`); }
}
if (check) { console.log(stale ? `${stale} runtime file(s) differ from the skill` : 'runtime copies are current'); process.exit(stale ? 1 : 0); }
