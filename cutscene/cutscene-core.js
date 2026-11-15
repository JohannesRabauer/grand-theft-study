// COPY of the layered-cutscene skill runtime (.claude/skills/layered-cutscene/runtime). Do not edit here: change the skill, then run its scripts/install_runtime.mjs.
// layered-cutscene core (format layered-cutscene/1). Engine agnostic: no DOM, no engine, no globals.
// Source of truth lives in the layered-cutscene skill (runtime/). Projects copy this file; do not edit a copy, edit the skill and copy again.
//
//   const cs = createCutscene(sceneJson);      // validates and prepares
//   const frame = cs.evaluate(t);              // { t, camera, items[], cues[] } — items sorted back to front
//   cs.cuesBetween(t0, t1)                     // cues whose time lies in (t0, t1]
//   cs.coverage(t)                             // layers marked "cover" that leave part of the stage empty at time t
//
// An adapter (Phaser, canvas, Unity port, ...) loads the assets named in scene.assets and draws frame.items each tick:
//   item = { key, layer, part, depth, x, y, rotation (radians), scaleX, scaleY, alpha, matrix: [a, b, c, d, e, f], w, h, originX, originY }
// matrix maps image pixels (0..w, 0..h, origin already applied) to stage pixels: canvas ctx.setTransform(a, b, c, d, e, f).

export const FORMAT = 'layered-cutscene/1';

// ---------- easing
const PI = Math.PI;
export const EASE = {
  linear: t => t,
  step: t => (t < 1 ? 0 : 1),
  hold: t => (t < 1 ? 0 : 1),
  sineIn: t => 1 - Math.cos((t * PI) / 2),
  sineOut: t => Math.sin((t * PI) / 2),
  sineInOut: t => -(Math.cos(PI * t) - 1) / 2,
  quadIn: t => t * t,
  quadOut: t => 1 - (1 - t) * (1 - t),
  quadInOut: t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  cubicIn: t => t * t * t,
  cubicOut: t => 1 - Math.pow(1 - t, 3),
  cubicInOut: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  backOut: t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  elasticOut: t => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * PI) / 3)) + 1)
};

const DEG = PI / 180;
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// deterministic hash noise, so a cutscene looks the same every time it plays
function hash(n) { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; }
function strHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
function noise1(seed, x) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(seed + i), hash(seed + i + 1), u) * 2 - 1; }

// ---------- 2D affine matrices [a, b, c, d, e, f]: x' = a x + c y + e, y' = b x + d y + f
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const trs = (x, y, rot, sx, sy) => { const c = Math.cos(rot), s = Math.sin(rot); return [c * sx, s * sx, -s * sy, c * sy, x, y]; };
const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

// ---------- tracks: keys are [time, value, ease?]; the ease shapes the segment that ends at that key
function sampleKeys(keys, t) {
  if (!keys.length) return undefined;
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, ease] = keys[i];
    if (t <= t1) {
      const [t0, v0] = keys[i - 1];
      if (typeof v0 !== 'number' || typeof v1 !== 'number') return t >= t1 ? v1 : v0; // strings (frames, poses) step
      const k = t1 === t0 ? 1 : (t - t0) / (t1 - t0);
      return lerp(v0, v1, (EASE[ease] || EASE.linear)(k));
    }
  }
  return keys[keys.length - 1][1];
}
// a pose track blends whole poses: returns { a, b, k }
function samplePoseKeys(keys, t) {
  if (t <= keys[0][0]) return { a: keys[0][1], b: keys[0][1], k: 0 };
  for (let i = 1; i < keys.length; i++) {
    const [t1, p1, ease] = keys[i];
    if (t <= t1) {
      const [t0, p0] = keys[i - 1];
      const k = t1 === t0 ? 1 : (t - t0) / (t1 - t0);
      return { a: p0, b: p1, k: (EASE[ease] || EASE.sineInOut)(k) };
    }
  }
  const last = keys[keys.length - 1][1];
  return { a: last, b: last, k: 0 };
}

const PART_DEFAULTS = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, alpha: 1 };
const LAYER_DEFAULTS = { x: 0, y: 0, rot: 0, scale: 1, sx: 1, sy: 1, alpha: 1 };
const CAMERA_DEFAULTS = { x: 0, y: 0, zoom: 1, dolly: 0, rot: 0 };

// ---------- validation
export function validateScene(s) {
  const errors = [];
  const err = m => errors.push(m);
  if (!s || typeof s !== 'object') return ['scene is not an object'];
  if (s.format !== FORMAT) err(`format must be "${FORMAT}"`);
  if (!Array.isArray(s.size) || s.size.length !== 2) err('size must be [width, height]');
  if (!(s.duration > 0)) err('duration must be > 0 seconds');
  const assets = s.assets || {};
  const layerIds = new Set();
  const rigs = s.rigs || {};
  for (const L of s.layers || []) {
    if (!L.id) err('every layer needs an id');
    if (layerIds.has(L.id)) err(`duplicate layer id ${L.id}`);
    layerIds.add(L.id);
    if (!(L.depth > 0)) err(`layer ${L.id}: depth must be > 0 (1 = subject plane, >1 behind, <1 in front)`);
    if (!!L.asset === !!L.rig) err(`layer ${L.id}: needs exactly one of "asset" or "rig"`);
    if (L.asset && !assets[L.asset]) err(`layer ${L.id}: unknown asset ${L.asset}`);
    if (L.rig && !rigs[L.rig]) err(`layer ${L.id}: unknown rig ${L.rig}`);
  }
  for (const [rid, rig] of Object.entries(rigs)) {
    const ids = new Set((rig.parts || []).map(p => p.id));
    for (const p of rig.parts || []) {
      if (!p.asset || !assets[p.asset]) err(`rig ${rid} part ${p.id}: unknown asset ${p.asset}`);
      if (p.parent && !ids.has(p.parent)) err(`rig ${rid} part ${p.id}: unknown parent ${p.parent}`);
      for (const f of p.frames || []) if (!assets[f]) err(`rig ${rid} part ${p.id}: unknown frame asset ${f}`);
    }
    // cycles
    const byId = Object.fromEntries((rig.parts || []).map(p => [p.id, p]));
    for (const p of rig.parts || []) { let q = p, n = 0; while (q && q.parent && n++ < 64) q = byId[q.parent]; if (n >= 64) err(`rig ${rid}: parent cycle at ${p.id}`); }
    for (const [pn, pose] of Object.entries(rig.poses || {})) for (const part of Object.keys(pose)) if (!ids.has(part)) err(`rig ${rid} pose ${pn}: unknown part ${part}`);
  }
  for (const tr of s.tracks || []) {
    const r = resolveTarget(s, tr.target);
    if (!r) err(`track: unknown target ${tr.target}`);
    if (!Array.isArray(tr.keys) || !tr.keys.length) err(`track ${tr.target}.${tr.prop}: needs keys`);
    else for (let i = 1; i < tr.keys.length; i++) if (tr.keys[i][0] < tr.keys[i - 1][0]) err(`track ${tr.target}.${tr.prop}: keys out of order`);
    if (tr.prop === 'pose' && r && r.kind === 'layer') { const rig = rigs[r.layer.rig]; for (const k of tr.keys || []) if (!rig || !rig.poses || !rig.poses[k[1]]) err(`track ${tr.target}.pose: unknown pose ${k[1]}`); }
    for (const k of tr.keys || []) if (k[2] && !EASE[k[2]]) err(`track ${tr.target}.${tr.prop}: unknown ease ${k[2]}`);
  }
  for (const fx of s.effects || []) {
    if (!EFFECTS[fx.type]) err(`effect: unknown type ${fx.type}`);
    if (fx.target && !resolveTarget(s, fx.target)) err(`effect ${fx.type}: unknown target ${fx.target}`);
  }
  return errors;
}

// "camera" | "<layerId>" | "<layerId>.<partId>"
function resolveTarget(s, target) {
  if (target === 'camera') return { kind: 'camera' };
  const [lid, pid] = String(target).split('.');
  const layer = (s.layers || []).find(l => l.id === lid);
  if (!layer) return null;
  if (!pid) return { kind: 'layer', layer };
  const rig = (s.rigs || {})[layer.rig];
  const part = rig && (rig.parts || []).find(p => p.id === pid);
  return part ? { kind: 'part', layer, part } : null;
}

// ---------- effects: procedural motion added on top of keyframes. Each gets (state, t, fx, ctx).
// state.camera / state.layers[id] / state.parts[layerId][partId] hold numeric props plus "frame".
function window01(fx, t, duration) {
  const from = fx.from ?? 0, to = fx.to ?? duration;
  if (t < from) return { active: false, k: 0, local: 0 };
  return { active: t <= to || fx.hold !== false, k: clamp((t - from) / Math.max(1e-6, to - from), 0, 1), local: t - from, inside: t <= to };
}
function targetState(state, target) {
  if (target === 'camera') return state.camera;
  const [lid, pid] = target.split('.');
  return pid ? state.parts[lid] && state.parts[lid][pid] : state.layers[lid];
}
export const EFFECTS = {
  // Vertigo / dolly zoom: the camera moves along z while the lens zoom compensates, so the subject plane (depth 1) keeps its size
  // and everything else stretches. amount < 0 = camera pulls back and zooms in (background seems to grow, the classic look);
  // amount > 0 = camera pushes in and zooms out (background falls away).
  dollyZoom(state, t, fx, ctx) {
    const w = window01(fx, t, ctx.duration); if (!w.active) return;
    const k = (EASE[fx.ease] || EASE.sineInOut)(w.k);
    const d = (fx.amount ?? -0.25) * k;
    const subject = fx.subjectDepth ?? 1;
    state.camera.dolly += d;
    state.camera.zoom *= (subject - d) / subject;
  },
  // slow push (Ken Burns): plain lens zoom and pan, every layer scales alike, parallax only from the pan
  kenBurns(state, t, fx, ctx) {
    const w = window01(fx, t, ctx.duration); if (!w.active) return;
    const k = (EASE[fx.ease] || EASE.sineInOut)(w.k);
    state.camera.zoom *= lerp(1, fx.zoom ?? 1.08, k);
    state.camera.x += (fx.panX ?? 0) * k; state.camera.y += (fx.panY ?? 0) * k;
  },
  // camera pan that shows parallax: far layers move less than near ones
  parallaxPan(state, t, fx, ctx) {
    const w = window01(fx, t, ctx.duration); if (!w.active) return;
    const k = (EASE[fx.ease] || EASE.sineInOut)(w.k);
    state.camera.x += (fx.panX ?? 60) * k; state.camera.y += (fx.panY ?? 0) * k;
  },
  shake(state, t, fx, ctx) {
    const w = window01(fx, t, ctx.duration); if (!w.active || !w.inside) return;
    const fade = fx.decay ? 1 - w.k : 1, f = fx.freq ?? 18, a = (fx.amp ?? 4) * fade, seed = strHash(fx.target || 'shake');
    state.camera.x += noise1(seed, t * f) * a; state.camera.y += noise1(seed + 999, t * f) * a;
    state.camera.rot += noise1(seed + 4242, t * f) * (fx.rotAmp ?? 0) * fade;
  },
  // breathing: the target stretches up a little and narrows, around its pivot
  breathe(state, t, fx, ctx) {
    const s = targetState(state, fx.target); if (!s) return;
    const w = window01(fx, t, ctx.duration); if (!w.active) return;
    const v = Math.sin((t / (fx.period ?? 3.2)) * 2 * PI + (fx.phase ?? 0)) * (fx.amount ?? 0.015);
    s.sy *= 1 + v; s.sx *= 1 - v * 0.4;
  },
  // sine offset on any numeric prop (x, y, rot, alpha, sx, sy): idle bob, head tilt, floating dust, swaying lamp
  oscillate(state, t, fx, ctx) {
    const s = targetState(state, fx.target); if (!s) return;
    const w = window01(fx, t, ctx.duration); if (!w.active) return;
    s[fx.prop || 'y'] += Math.sin((t / (fx.period ?? 2)) * 2 * PI + (fx.phase ?? 0)) * (fx.amp ?? 2);
  },
  // constant drift in stage pixels per second (clouds, fog); with wrap the offset repeats every wrap pixels
  drift(state, t, fx, ctx) {
    const s = targetState(state, fx.target); if (!s) return;
    const w = window01(fx, t, ctx.duration); if (!w.active) return;
    let dx = (fx.vx ?? 0) * w.local, dy = (fx.vy ?? 0) * w.local;
    if (fx.wrap) { dx = ((dx % fx.wrap) + fx.wrap) % fx.wrap; dy = fx.vy ? ((dy % fx.wrap) + fx.wrap) % fx.wrap : dy; }
    s.x += dx; s.y += dy;
  },
  // blink: swaps the part's frame to frames[1] for a short moment at seeded random intervals
  blink(state, t, fx, ctx) {
    const s = targetState(state, fx.target); if (!s) return;
    const [lo, hi] = fx.every || [2.2, 5], len = fx.length ?? 0.13, seed = strHash(fx.target);
    let at = fx.from ?? 0.6, i = 0;
    while (at <= t && i < 500) { if (t < at + len) { s.frame = (fx.frames || [])[1] ?? s.frame; return; } at += lo + hash(seed + i++) * (hi - lo); }
  },
  // talk: cycles mouth frames while active (seeded, not a loop you can see)
  talk(state, t, fx, ctx) {
    const s = targetState(state, fx.target); if (!s) return;
    const w = window01({ ...fx, hold: false }, t, ctx.duration); if (!w.active || !w.inside) return;
    const frames = fx.frames || [], rate = fx.rate ?? 9;
    if (frames.length < 2) return;
    const n = Math.floor(w.local * rate);
    s.frame = frames[1 + Math.floor(hash(strHash(fx.target) + n) * (frames.length - 1))];
    if (hash(strHash(fx.target) + n + 7) < 0.25) s.frame = frames[0];
  },
  // fade the whole picture or one layer in/out: alpha goes from "fromAlpha" to "toAlpha"
  fade(state, t, fx, ctx) {
    const s = fx.target ? targetState(state, fx.target) : state.camera; if (!s) return;
    const w = window01(fx, t, ctx.duration); if (!w.active) return;
    const v = lerp(fx.fromAlpha ?? 0, fx.toAlpha ?? 1, (EASE[fx.ease] || EASE.linear)(w.k));
    if (s === state.camera) state.camera.fade = v; else s.alpha *= v;
  }
};

// ---------- the scene object
export function createCutscene(scene, { strict = true } = {}) {
  const errors = validateScene(scene);
  if (errors.length && strict) throw new Error('layered-cutscene: invalid scene\n- ' + errors.join('\n- '));
  const [W, H] = scene.size;
  const C = [W / 2, H / 2];
  const duration = scene.duration;
  const assetSize = scene.assetSizes || {}; // filled by the adapter once images are loaded: key -> [w, h]
  const layers = scene.layers || [];
  const rigs = scene.rigs || {};
  const tracks = (scene.tracks || []).map(tr => ({ ...tr, ...resolveTarget(scene, tr.target) }));
  const effects = scene.effects || [];
  const cues = (scene.cues || []).slice().sort((a, b) => a.t - b.t);

  // parts sorted so parents come before children (for world matrices)
  const rigOrder = {};
  for (const [rid, rig] of Object.entries(rigs)) {
    const byId = Object.fromEntries(rig.parts.map(p => [p.id, p]));
    const out = [], seen = new Set();
    const visit = p => { if (seen.has(p.id)) return; if (p.parent) visit(byId[p.parent]); seen.add(p.id); out.push(p); };
    rig.parts.forEach(visit);
    rigOrder[rid] = out;
  }

  function baseState(t) {
    const camera = { ...CAMERA_DEFAULTS, x: C[0], y: C[1], ...(scene.camera || {}), fade: 1 };
    const layerState = {}, parts = {};
    for (const L of layers) {
      layerState[L.id] = { ...LAYER_DEFAULTS, x: L.x ?? C[0], y: L.y ?? C[1], scale: L.scale ?? 1, rot: L.rot ?? 0, alpha: L.alpha ?? 1, sx: L.flipX ? -1 : 1, sy: 1, frame: L.asset };
      if (L.rig) {
        const rig = rigs[L.rig];
        parts[L.id] = {};
        for (const p of rig.parts) parts[L.id][p.id] = { ...PART_DEFAULTS, rot: p.rot ?? 0, frame: p.asset };
        // poses (base pose, then a pose track blends between named poses)
        const pose = name => (rig.poses || {})[name] || {};
        const poseTrack = tracks.find(tr => tr.kind === 'layer' && tr.layer === L && tr.prop === 'pose');
        const blend = poseTrack ? samplePoseKeys(poseTrack.keys, t) : { a: L.pose, b: L.pose, k: 0 };
        if (blend.a || blend.b) {
          const pa = pose(blend.a), pb = pose(blend.b);
          for (const pid of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
            const s = parts[L.id][pid];
            for (const prop of ['x', 'y', 'rot', 'sx', 'sy', 'alpha']) {
              const va = pa[pid]?.[prop] ?? s[prop], vb = pb[pid]?.[prop] ?? s[prop];
              s[prop] = lerp(va, vb, blend.k);
            }
            const fr = (blend.k < 0.5 ? pa : pb)[pid]?.frame; if (fr) s.frame = fr;
          }
        }
      }
    }
    return { camera, layers: layerState, parts };
  }

  function evaluate(tIn) {
    const t = clamp(tIn, 0, duration);
    const state = baseState(t);
    for (const tr of tracks) {
      if (tr.prop === 'pose') continue;
      const v = sampleKeys(tr.keys, t);
      if (v === undefined) continue;
      const s = tr.kind === 'camera' ? state.camera : tr.kind === 'layer' ? state.layers[tr.layer.id] : state.parts[tr.layer.id][tr.part.id];
      if (tr.add) s[tr.prop] = (s[tr.prop] ?? 0) + v; else s[tr.prop] = v;
    }
    const ctx = { duration };
    for (const fx of effects) EFFECTS[fx.type](state, t, fx, ctx);
    return project(state, t);
  }

  // perspective: a layer at depth d (subject plane = 1) after the camera dollies forward by k sits at distance d - k.
  // screen = C + zoom * (d / (d - k)) * (p - C) - zoom * (cam - C) / (d - k) ; scale = zoom * d / (d - k)
  // so at dolly 0 and camera in the middle every layer appears exactly as authored (painted at stage size).
  function layerMatrix(L, ls, cam) {
    const d = L.depth, dist = Math.max(0.05, d - cam.dolly), persp = d / dist;
    const z = cam.zoom * persp;
    const camOff = [(cam.x - C[0]) / dist * cam.zoom, (cam.y - C[1]) / dist * cam.zoom];
    // p -> C + z (p - C) - camOff, then the camera roll about the stage centre
    const project = [z, 0, 0, z, C[0] - z * C[0] - camOff[0], C[1] - z * C[1] - camOff[1]];
    const roll = cam.rot ? mul(trs(C[0], C[1], -cam.rot * DEG, 1, 1), [1, 0, 0, 1, -C[0], -C[1]]) : [1, 0, 0, 1, 0, 0];
    const local = trs(ls.x, ls.y, ls.rot * DEG, ls.scale * ls.sx, ls.scale * ls.sy);
    return mul(roll, mul(project, local));
  }

  function project(state, t) {
    const cam = state.camera;
    const items = [];
    layers.forEach((L, li) => {
      const ls = state.layers[L.id];
      if (ls.alpha <= 0) return;
      const M = layerMatrix(L, ls, cam);
      if (L.asset) {
        const key = ls.frame || L.asset;
        const [w, h] = assetSize[key] || [0, 0];
        const [ox, oy] = L.anchor || [0.5, 0.5];
        items.push(item(key, L.id, null, L.depth, li, 0, mul(M, [1, 0, 0, 1, -ox * w, -oy * h]), ls.alpha, w, h, ox, oy));
        return;
      }
      const world = {};
      for (const p of rigOrder[L.rig]) {
        const s = state.parts[L.id][p.id];
        const [ax, ay] = p.at || [0, 0];
        const parentM = p.parent ? world[p.parent] : M;
        const m = mul(parentM, trs(ax + s.x, ay + s.y, s.rot * DEG, s.sx, s.sy));
        world[p.id] = m;
        if (s.alpha <= 0 || p.hidden) continue;
        const key = s.frame || p.asset;
        const [w, h] = assetSize[key] || [0, 0];
        const [px, py] = p.pivot || [0.5, 0.5];
        items.push(item(key, L.id, p.id, L.depth, li, p.z ?? 0, mul(m, [1, 0, 0, 1, -px * w, -py * h]), s.alpha * ls.alpha, w, h, px, py));
      }
    });
    // back to front: deeper layers first, then layer order, then part z
    items.sort((a, b) => b.depth - a.depth || a.order - b.order || a.z - b.z);
    return { t, camera: cam, fade: cam.fade, items, size: [W, H] };
  }

  function item(key, layer, part, depth, order, z, matrix, alpha, w, h, ox, oy) {
    // decomposed form for engines with x/y/rotation/scale sprites (origin = pivot): position of the pivot, rotation, scale
    const [x, y] = apply(matrix, ox * w, oy * h);
    const [a, b, c, d] = matrix;
    const scaleX = Math.hypot(a, b);
    const det = a * d - b * c;
    const scaleY = scaleX ? det / scaleX : 0;
    const rotation = Math.atan2(b, a);
    return { key, layer, part, depth, order, z, matrix, alpha, w, h, originX: ox, originY: oy, x, y, rotation, scaleX, scaleY };
  }

  function cuesBetween(t0, t1) { return cues.filter(c => c.t > t0 && c.t <= t1); }

  // stage rectangle not covered by a "cover" layer at time t: returns [{ layer, gaps: ['left', ...] }]
  function coverage(t) {
    const frame = evaluate(t);
    const out = [];
    for (const L of layers) {
      if (!L.cover) continue;
      const it = frame.items.find(i => i.layer === L.id);
      if (!it || !it.w) continue;
      const inv = invert(it.matrix);
      const gaps = [];
      const corners = { 'top-left': [0, 0], 'top-right': [W, 0], 'bottom-left': [0, H], 'bottom-right': [W, H] };
      for (const [name, [sx, sy]] of Object.entries(corners)) {
        const [u, v] = apply(inv, sx, sy);
        if (u < -0.5 || v < -0.5 || u > it.w + 0.5 || v > it.h + 0.5) gaps.push(name);
      }
      if (gaps.length) out.push({ layer: L.id, gaps });
    }
    return out;
  }

  return { scene, size: [W, H], duration, assetSize, evaluate, cuesBetween, coverage, errors };
}

function invert(m) {
  const [a, b, c, d, e, f] = m, det = a * d - b * c || 1e-9;
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}

// Fit the stage into a viewport: returns { scale, x, y } so stage pixel p lands at viewport x + p * scale.
export function fitStage(stageW, stageH, viewW, viewH, mode = 'cover') {
  const s = mode === 'contain' ? Math.min(viewW / stageW, viewH / stageH) : Math.max(viewW / stageW, viewH / stageH);
  return { scale: s, x: (viewW - stageW * s) / 2, y: (viewH - stageH * s) / 2 };
}
