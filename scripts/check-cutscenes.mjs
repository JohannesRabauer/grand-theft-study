// Layered cutscenes (layered-cutscene skill): every assets/art/cutscenes/<id>/scene.json passes the skill's scene check
// (schema, files, stage coverage), and the runtime copy in cutscene/ matches the skill's runtime.
// Run: node scripts/check-cutscenes.mjs
import { readdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const skill = join(root, '.claude/skills/layered-cutscene/scripts');
const run = args => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' });
let failed = 0;

const rt = run([join(skill, 'install_runtime.mjs'), 'cutscene', '--check']);
process.stdout.write(rt.stdout);
if (rt.status !== 0) failed++;

const dir = join(root, 'assets/art/cutscenes');
for (const id of existsSync(dir) ? readdirSync(dir) : []) {
  const scene = join(dir, id, 'scene.json');
  if (!existsSync(scene)) continue;
  const r = run([join(skill, 'check_scene.mjs'), scene]);
  const warn = r.stdout.split('\n').filter(l => l.startsWith('warn') || l.startsWith('ERROR'));
  console.log(`${id}: ${r.status === 0 ? 'ok' : 'FAILED'}${warn.length ? '\n  ' + warn.join('\n  ') : ''}`);
  // a cover gap is a visible hole in the picture, so it fails the check like an error
  if (r.status !== 0 || warn.some(l => l.includes('does not cover'))) failed++;
}
if (failed) { console.error(`check-cutscenes: ${failed} problem(s)`); process.exit(1); }
console.log('check-cutscenes: ok');
