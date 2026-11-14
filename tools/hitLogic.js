// Pure geometry of what the tools can bump (story 17.x, AD-24 revised: tools may bump people, animals and vehicles, comically, never harmfully).
// No Phaser; tools/HitTargets.js and scripts/check-hits.mjs use it.

// Does the circle (px, py, r) touch the hull of a vehicle at (x, y) heading `h`, `length` x `width` px?
export function hullHit(x, y, h, length, width, px, py, r) {
  const dx = px - x, dy = py - y;
  const c = Math.cos(h), s = Math.sin(h);
  const along = dx * c + dy * s;
  const lat = -dx * s + dy * c;
  const nx = Math.max(-length / 2, Math.min(length / 2, along));
  const ny = Math.max(-width / 2, Math.min(width / 2, lat));
  return Math.hypot(along - nx, lat - ny) <= r;
}

export function circleHit(ax, ay, ar, bx, by, br) {
  const dx = ax - bx, dy = ay - by, r = ar + br;
  return dx * dx + dy * dy <= r * r;
}

// Is a point on open water (and not near its bank)? `at(x, y)` returns the surface id at a world point.
export function overWater(at, x, y, dx = 0, dy = 0, ahead = 8) {
  return at(x + dx * ahead, y + dy * ahead) === 'water'; // a little ahead: the bank wall is touched a frame before the shot is over the water
}
