#!/usr/bin/env node
// Checks a layered-cutscene scene.json: schema errors, missing asset files, and whether layers marked "cover" leave part of the
// stage empty at any moment (camera moves need painted margin). Exits non-zero on errors.
//   node check_scene.mjs path/to/scene.json [--step 0.1]
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const { createCutscene, validateScene } = await import(pathToFileURL(resolve(here, '../runtime/cutscene-core.js')).href);

const file = process.argv[2];
if (!file) { console.error('usage: node check_scene.mjs scene.json [--step 0.1]'); process.exit(2); }
const step = Number(process.argv[process.argv.indexOf('--step') + 1]) || 0.1;
const scene = JSON.parse(readFileSync(file, 'utf8'));
const dir = dirname(resolve(file));

// image size from the file header (PNG, JPEG, WebP)
function imageSize(p) {
  const b = readFileSync(p);
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], len = b.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + len;
    }
  }
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  }
  return null;
}

const errors = validateScene(scene);
const warnings = [];
const sizes = {};
for (const [key, f] of Object.entries(scene.assets || {})) {
  const p = resolve(dir, f);
  if (!existsSync(p)) { errors.push(`asset ${key}: file missing (${f})`); continue; }
  const s = imageSize(p);
  if (s) sizes[key] = s; else warnings.push(`asset ${key}: unknown image type, size not checked`);
}
const used = new Set();
for (const L of scene.layers || []) if (L.asset) used.add(L.asset);
for (const r of Object.values(scene.rigs || {})) for (const p of r.parts || []) { used.add(p.asset); (p.frames || []).forEach(f => used.add(f)); }
for (const tr of scene.tracks || []) if (tr.prop === 'frame') tr.keys.forEach(k => used.add(k[1]));
for (const fx of scene.effects || []) (fx.frames || []).forEach(f => used.add(f));
for (const k of Object.keys(scene.assets || {})) if (!used.has(k)) warnings.push(`asset ${k} is never used`);

if (!errors.length) {
  const cs = createCutscene({ ...scene, assetSizes: sizes }, { strict: false });
  const gaps = new Map();
  for (let t = 0; t <= cs.duration + 1e-9; t += step) for (const g of cs.coverage(t)) {
    const prev = gaps.get(g.layer) || { first: t, last: t, corners: new Set() };
    prev.last = t; g.gaps.forEach(c => prev.corners.add(c)); gaps.set(g.layer, prev);
  }
  for (const [layer, g] of gaps) warnings.push(`layer ${layer} does not cover the stage from ${g.first.toFixed(2)}s to ${g.last.toFixed(2)}s (${[...g.corners].join(', ')}): paint more margin, scale it up or soften the camera move`);
  if (!(scene.layers || []).some(l => l.cover)) warnings.push('no layer is marked "cover": edges of the stage are not checked');
}

for (const w of warnings) console.log('warn  ' + w);
for (const e of errors) console.log('ERROR ' + e);
console.log(errors.length ? `${errors.length} error(s)` : `ok (${Object.keys(sizes).length} assets, ${warnings.length} warning(s))`);
process.exit(errors.length ? 1 : 0);
