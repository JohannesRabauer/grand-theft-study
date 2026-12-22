// The world rectangles the players see (Phaser-free). One view normally; two while a co-op pair is split (camera/CameraRig.js
// `coop.split`, drawn by GameScene as a left and a right half). Systems that hide, wake or spawn things by "is it on screen"
// ask these helpers instead of reading the camera, so both halves are served. Each view carries its centre and half size
// (cx, cy, hw, hh) and the same rectangle the way a Phaser rectangle names it (x, y, width, height, right, bottom, centerX,
// centerY), so code written for `camera.worldView` can take one as it is. `n` is 1 or 2 and `list` holds both, for
// `for (let i = 0; i < views.n; i++) work(views.list[i])`. Nothing here allocates.
const blank = () => ({ cx: 0, cy: 0, hw: 0, hh: 0, x: 0, y: 0, width: 0, height: 0, right: 0, bottom: 0, centerX: 0, centerY: 0 });

export function makeViews() {
  const a = blank();
  const b = blank();
  return { split: false, n: 1, a, b, list: [a, b] };
}

export function setView(v, cx, cy, hw, hh) {
  v.cx = v.centerX = cx;
  v.cy = v.centerY = cy;
  v.hw = hw;
  v.hh = hh;
  v.x = cx - hw;
  v.y = cy - hh;
  v.width = hw * 2;
  v.height = hh * 2;
  v.right = cx + hw;
  v.bottom = cy + hh;
}

const inView = (v, x, y, m) => Math.abs(x - v.cx) < v.hw + m && Math.abs(y - v.cy) < v.hh + m;
const hitsView = (v, x0, y0, x1, y1, m) => x1 > v.cx - v.hw - m && x0 < v.cx + v.hw + m && y1 > v.cy - v.hh - m && y0 < v.cy + v.hh + m;

// Is the point within `margin` px of a view?
export function sees(views, x, y, margin = 0) {
  return inView(views.a, x, y, margin) || (views.split && inView(views.b, x, y, margin));
}

// Does the rectangle x0..x1, y0..y1 touch a view (grown by `margin`)?
export function seesRect(views, x0, y0, x1, y1, margin = 0) {
  return hitsView(views.a, x0, y0, x1, y1, margin) || (views.split && hitsView(views.b, x0, y0, x1, y1, margin));
}

// Squared distance from the point to the nearest view centre (for "nearest first" budgets).
export function centreDist2(views, x, y) {
  const a = (x - views.a.cx) ** 2 + (y - views.a.cy) ** 2;
  if (!views.split) return a;
  const b = (x - views.b.cx) ** 2 + (y - views.b.cy) ** 2;
  return a < b ? a : b;
}
