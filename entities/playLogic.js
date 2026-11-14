export const PLAY_KINDS = ['swing', 'sign', 'bridge', 'kite', 'flag', 'cart', 'dominoes', 'floater'];

export function validatePlay(cfg) {
  return Object.keys(cfg.kinds).length === PLAY_KINDS.length && PLAY_KINDS.every(id => {
    const k = cfg.kinds[id];
    return k && Number.isInteger(k.parts) && k.parts >= 1 && k.parts <= 6
      && Number.isFinite(k.push) && k.push > 0 && typeof k.texture === 'string';
  }) && cfg.reach > 0;
}

export function playLayout(o, k, ts) {
  if (!PLAY_KINDS.includes(o.kind) || !k) throw new Error(`unknown play kind ${o.kind}`);
  const x = (o.x + 0.5) * ts;
  const y = (o.y + 0.5) * ts;
  return Array.from({ length: k.parts }, (_, i) => ({ x: x + i * k.spacing + (o.kind === 'floater' ? 48 : 0), y: y + (o.kind === 'floater' ? 0 : k.tether ?? 0) }));
}

// ---- the toys move (story 17.x): a pendulum, a wave, a topple, a flutter instead of a body that is pushed once and stays where it ends up.
// `playPose(kind, i, n, t, boost, k, out)`: the pose of part `i` of `n` (offset from its origin) `t` seconds after the last use, `boost` 0..1
// the strength of the last push (it also drives the idle flutter of the kite, the flag and the floater). Writes out { dx, dy, rot } and
// returns false when the part rests (no override: a cart rolls by physics). Phaser-free; every number is derived from data/play-objects.json.
export const PLAY_ANIM_SECONDS = { swing: 9, sign: 6, bridge: 4, dominoes: 5, kite: 0, flag: 0, floater: 0, cart: 0 };
const TAU = Math.PI * 2;

export function playPose(kind, i, n, t, boost, k, out) {
  out.dx = out.dy = out.rot = 0;
  const L = k.tether ?? 0;
  const active = t < (PLAY_ANIM_SECONDS[kind] ?? 0);
  const idle = 0.35 + 0.65 * boost; // the always-moving toys never stand still, a push makes them wilder
  switch (kind) {
    case 'swing': {
      if (!active) return false;
      const th = Math.min(1.05, 0.5 + k.push * 0.2) * Math.exp(-t / 3.4) * Math.cos(TAU * 0.5 * t);
      out.dx = Math.sin(th) * L;
      out.dy = (Math.cos(th) - 1) * L;
      out.rot = th * 0.6;
      return true;
    }
    case 'sign': {
      if (!active) return false;
      const th = 0.75 * Math.exp(-t / 2.4) * Math.cos(TAU * 0.9 * t);
      out.dx = Math.sin(th) * L;
      out.dy = (Math.cos(th) - 1) * L;
      out.rot = th;
      return true;
    }
    case 'bridge': {
      if (!active) return false;
      const wave = Math.sin((Math.PI * i) / Math.max(1, n - 1)); // the middle planks swing most, the ends are fixed
      out.dy = wave * 6 * Math.exp(-t / 1.5) * Math.cos(TAU * 1.3 * t);
      out.rot = 0.18 * out.dy / 6 * Math.cos(TAU * 1.3 * t + i);
      return true;
    }
    case 'dominoes': {
      if (!active) return false;
      const u = Math.min(1, Math.max(0, (t - i * 0.16) / 0.3)); // each crate tips over after the one before it
      const e = u * u * (3 - 2 * u);
      const back = t > 3.6 ? Math.max(0, 1 - (t - 3.6) / 1.2) : 1; // and they are stood up again at the end
      out.dx = 5 * e * back;
      out.rot = (Math.PI / 2) * e * back;
      return true;
    }
    case 'kite': {
      const a = TAU * 0.35 * t + i;
      out.dx = Math.sin(a) * 26 * idle;
      out.dy = -Math.abs(Math.sin(a * 0.5)) * 14 * idle + Math.sin(a * 2) * 5 * idle;
      out.rot = Math.cos(a) * 0.4 * idle;
      return true;
    }
    case 'flag': {
      const a = TAU * 1.4 * t;
      out.dx = Math.sin(a) * 2.5 * idle;
      out.rot = Math.sin(a + 0.8) * 0.45 * idle;
      return true;
    }
    case 'floater': {
      const a = TAU * 0.3 * t;
      out.dx = Math.sin(a) * 7 * idle;
      out.dy = Math.sin(a * 1.3 + 1) * 4 * idle;
      out.rot = Math.sin(a * 1.7) * 0.18 * idle;
      return true;
    }
    default:
      return false;
  }
}
