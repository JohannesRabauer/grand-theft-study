// Off-screen culling for the world camera (story 16.15, AD-29). Phaser's WebGL renderer batches every visible sprite of the display
// list even when it lies far outside the camera (it only skips them on Canvas), and since the epic the town holds about 600 pooled
// and placed images (crowns, hedges, lamps, eaves, props, pools) of which roughly 70 percent are off screen at any time: a profile of
// the render loop put `batchSprite` and its matrix work at the top. A camera that opts in with `camera.cullOffscreen = true` skips
// an Image or Sprite whose farthest reach from its origin stays clear of the view (plus a margin); nothing else changes, so no system
// has to hide its sprites itself. Parented objects (containers), objects with a scroll factor other than 1 and every other camera
// (the UI, render textures, which also draw through renderWebGL) are never touched.
export const CULL_MARGIN = 32; // world px beyond the view (shader displacement, shake, rounding)

// Pure test: is a box at (x, y) with the given size and origin entirely beyond the view? Rotation-proof (uses the farthest corner).
export function isBeyondView(x, y, w, h, originX, originY, scale, view, margin = CULL_MARGIN) {
  const rx = Math.max(originX, 1 - originX) * w;
  const ry = Math.max(originY, 1 - originY) * h;
  const reach = Math.sqrt(rx * rx + ry * ry) * scale + margin;
  return x + reach < view.x || x - reach > view.right || y + reach < view.y || y - reach > view.bottom;
}

// Depth sorting for a display list that is almost in order (the perf pass after the split screen). A handful of things (the
// kids, pedestrians, vehicles) change depth every frame, which makes Phaser merge-sort the whole list every frame. An
// insertion sort only walks a nearly sorted list once. Ties are broken by `_seq`, a number every object gets the first time
// the sort sees it (so in the order it joined the list): equal depths draw in creation order, as with Phaser's stable sort,
// and an image that left the list and came back (see `pooled`) returns to its old place among its equals. `budget` caps the
// moves: past it (a map load) `false` is returned and the caller runs the full sort.
let seq = 1;

export function sortNearlySorted(list, budget = list.length * 8) {
  let moves = 0;
  if (list.length && list[0]._seq === undefined) list[0]._seq = seq++;
  for (let i = 1; i < list.length; i++) {
    const item = list[i];
    if (item._seq === undefined) item._seq = seq++;
    const depth = item._depth;
    const s = item._seq;
    let j = i - 1;
    let p = list[j];
    if (p._depth < depth || (p._depth === depth && p._seq < s)) continue;
    while (j >= 0 && ((p = list[j])._depth > depth || (p._depth === depth && p._seq > s))) { list[j + 1] = p; j--; }
    list[j + 1] = item;
    moves += i - 1 - j;
    if (moves > budget) return false;
  }
  return true;
}

function byDepthThenSeq(a, b) { return a._depth - b._depth || a._seq - b._seq; }

// Puts sortNearlySorted on a scene's display list (the list outlives a scene restart, so it is done once per list).
export function installDepthSort(displayList) {
  if (displayList.fastDepthSort) return;
  displayList.fastDepthSort = true;
  displayList.depthSort = function () {
    if (!this.sortChildrenFlag) return;
    const list = this.list;
    if (!sortNearlySorted(list)) {
      for (let i = 0; i < list.length; i++) if (list[i]._seq === undefined) list[i]._seq = seq++;
      list.sort(byDepthThenSeq);
    }
    this.sortChildrenFlag = false;
  };
}

// Images that are only in the display list while they have something to show. Every object in the list costs about a
// microsecond a frame whether it draws or not (the depth sort reads it, each render pass visits it and tests it against the
// view; twice on a split screen), and the town holds about 1800 of which some 300 are on screen.
//  - `pooled(img)`: a pool member. Out of the list while hidden (setVisible(false) / visible = false), back when shown.
//  - `farCulled(img)`: scenery that stays where it is (tree crowns, lamps, hedges, stars). Also out of the list while it is
//    far outside every view; `updateFarCull` checks an eighth of them a frame and all of them when the view jumps.
// `visible` keeps its meaning for the owning system. An image that is off the list when the scene shuts down is destroyed
// with it. Plain Images only (not Matter images, not children of a container).
const FAR_MARGIN = 160; // world px around the views in which scenery stays in the list (a kid covers 50 px in the 8 frames between checks)
const FAR_JUMP = 32; // the view moved this far in one frame (a teleport, a door, a zoom step): check everything now
let pooling = false;

function forget(img) { img.scene?.offList?.delete(img); }

function sync(img) {
  const scene = img.scene;
  if (!scene || img.parentContainer) return;
  if (img.visible && !img.farOff) {
    if (!img.displayList) { scene.offList?.delete(img); img.addToDisplayList(); }
  } else if (img.displayList === scene.sys.displayList) {
    if (!scene.offList) {
      scene.offList = new Set();
      scene.sys.events.once('shutdown', () => {
        const set = scene.offList;
        scene.offList = null;
        scene.farCull = null;
        for (const o of set) o.destroy();
      });
    }
    img.removeFromDisplayList();
    scene.offList.add(img);
  }
}

function installPooling() {
  if (pooling || typeof Phaser === 'undefined' || !Phaser.GameObjects?.Image) return;
  pooling = true;
  const proto = Phaser.GameObjects.Image.prototype;
  let owner = proto;
  while (owner && !Object.getOwnPropertyDescriptor(owner, 'visible')) owner = Object.getPrototypeOf(owner);
  const desc = Object.getOwnPropertyDescriptor(owner, 'visible');
  Object.defineProperty(proto, 'visible', {
    configurable: true,
    enumerable: desc.enumerable,
    get: desc.get,
    set(value) {
      desc.set.call(this, value);
      if (this.offListWhenIdle) sync(this);
    }
  });
}

export function pooled(img) {
  installPooling();
  if (img.offListWhenIdle) return img;
  img.offListWhenIdle = true;
  img.farOff = false;
  img.once('destroy', forget);
  sync(img);
  return img;
}

export function farCulled(img) {
  pooled(img);
  const rx = Math.max(img.originX, 1 - img.originX) * img.width;
  const ry = Math.max(img.originY, 1 - img.originY) * img.height;
  img.farReach = Math.sqrt(rx * rx + ry * ry) * Math.max(Math.abs(img.scaleX), Math.abs(img.scaleY));
  const fc = (img.scene.farCull ??= { items: [], at: 0, dead: 0, n: 0, ax: NaN, ay: NaN, aw: 0, bx: 0, by: 0 });
  fc.items.push(img);
  fc.ax = NaN; // new scenery: the next update checks everything
  return img;
}

// Once a frame, after the views are known (camera/views.js).
export function updateFarCull(scene, views) {
  const fc = scene.farCull;
  if (!fc) return;
  const { a, b } = views;
  const all = fc.ax !== fc.ax || views.n !== fc.n || fc.dead > 32
    || Math.abs(a.cx - fc.ax) > FAR_JUMP || Math.abs(a.cy - fc.ay) > FAR_JUMP || Math.abs(a.hw - fc.aw) > FAR_JUMP / 2
    || (views.n === 2 && (Math.abs(b.cx - fc.bx) > FAR_JUMP || Math.abs(b.cy - fc.by) > FAR_JUMP));
  fc.n = views.n; fc.ax = a.cx; fc.ay = a.cy; fc.aw = a.hw; fc.bx = b.cx; fc.by = b.cy;
  if (all && fc.dead) { fc.items = fc.items.filter(o => o.scene); fc.dead = 0; fc.at = 0; }
  const items = fc.items;
  const count = all ? items.length : Math.min(items.length, Math.ceil(items.length / 8));
  for (let k = 0; k < count; k++) {
    if (fc.at >= items.length) fc.at = 0;
    const img = items[fc.at++];
    if (!img.scene) { fc.dead++; continue; }
    const r = img.farReach + FAR_MARGIN;
    let off = img.x + r < a.x || img.x - r > a.right || img.y + r < a.y || img.y - r > a.bottom;
    if (off && views.n === 2) off = img.x + r < b.x || img.x - r > b.right || img.y + r < b.y || img.y - r > b.bottom;
    if (off !== img.farOff) { img.farOff = off; sync(img); }
  }
}

let installed = false;

export function installCulling() {
  if (installed || typeof Phaser === 'undefined' || !Phaser.GameObjects?.Image) return;
  installed = true;
  for (const cls of [Phaser.GameObjects.Image, Phaser.GameObjects.Sprite]) {
    const proto = cls.prototype;
    const draw = proto.renderWebGL;
    proto.renderWebGL = function (renderer, src, camera, parentMatrix) {
      if (camera.cullOffscreen && !parentMatrix && src.scrollFactorX === 1 && src.scrollFactorY === 1
        && isBeyondView(src.x, src.y, src.width, src.height, src.originX, src.originY, Math.max(Math.abs(src.scaleX), Math.abs(src.scaleY)), camera.worldView)) return;
      draw.call(this, renderer, src, camera, parentMatrix);
    };
  }
}
