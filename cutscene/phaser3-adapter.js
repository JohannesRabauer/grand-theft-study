// COPY of the layered-cutscene skill runtime (.claude/skills/layered-cutscene/runtime). Do not edit here: change the skill, then run its scripts/install_runtime.mjs.
// layered-cutscene adapter for Phaser 3 (uses the global Phaser). Source of truth lives in the layered-cutscene skill (runtime/).
//
//   preload: queueCutsceneJson(scene, id, url)
//   create:  queueCutsceneAssets(scene, id, json, baseUrl, () => { const p = new PhaserCutscenePlayer(scene, id, json, opts); ... })
//   update:  p.update(deltaMs)   -> false once finished
//
// opts: { depth: base display depth, fit: 'cover'|'contain', view: { x, y, w, h } (defaults to the scene camera), pixelArt,
//         onCue(cue), onEnd() }
import { createCutscene, fitStage } from './cutscene-core.js';

export const textureKey = (id, asset) => `cs:${id}:${asset}`;

export function queueCutsceneJson(scene, id, url) {
  scene.load.json(`cs:${id}:scene`, url);
}

// Queues every image of the scene (skips ones already loaded), starts the loader, calls done when all are in.
export function queueCutsceneAssets(scene, id, json, baseUrl, done) {
  let queued = 0;
  for (const [asset, file] of Object.entries(json.assets || {})) {
    const key = textureKey(id, asset);
    if (scene.textures.exists(key)) continue;
    scene.load.image(key, new URL(file, baseUrl).href);
    queued++;
  }
  if (!queued) { done(); return; }
  scene.load.once('complete', done);
  scene.load.start();
}

export class PhaserCutscenePlayer {
  constructor(scene, id, json, opts = {}) {
    this.scene = scene;
    this.id = id;
    this.opts = opts;
    const sizes = {};
    const smooth = !(opts.pixelArt ?? json.pixelArt);
    for (const asset of Object.keys(json.assets || {})) {
      const key = textureKey(id, asset);
      if (!scene.textures.exists(key)) { console.warn(`layered-cutscene: missing texture ${asset}`); continue; }
      const tex = scene.textures.get(key);
      const src = tex.getSourceImage();
      sizes[asset] = [src.width, src.height];
      // painted art is scaled smoothly even when the game itself is pixel art; pixel-art cutscenes keep nearest filtering
      tex.setFilter(smooth ? Phaser.Textures.FilterMode.LINEAR : Phaser.Textures.FilterMode.NEAREST);
    }
    this.cs = createCutscene({ ...json, assetSizes: sizes }, { strict: false });
    if (this.cs.errors.length) console.warn('layered-cutscene: scene problems\n- ' + this.cs.errors.join('\n- '));
    const cam = scene.cameras.main;
    const view = opts.view || { x: 0, y: 0, w: cam.width, h: cam.height };
    const [W, H] = this.cs.size;
    const fit = fitStage(W, H, view.w, view.h, opts.fit || json.fit || 'cover');
    this.root = scene.add.container(view.x + fit.x, view.y + fit.y).setScale(fit.scale).setDepth(opts.depth ?? 0);
    this.fadeRect = scene.add.rectangle(view.x, view.y, view.w, view.h, 0x000000, 0).setOrigin(0, 0).setDepth((opts.depth ?? 0) + 1);
    this.sprites = new Map(); // slot (layer.part) -> Phaser.GameObjects.Image
    this.t = 0;
    this.done = false;
    this.render();
  }

  slot(it) {
    const k = it.part ? `${it.layer}.${it.part}` : it.layer;
    let s = this.sprites.get(k);
    if (!s) { s = this.scene.add.image(0, 0, textureKey(this.id, it.key)); this.root.add(s); this.sprites.set(k, s); }
    return s;
  }

  render() {
    const frame = this.cs.evaluate(this.t);
    const seen = new Set();
    frame.items.forEach(it => {
      const s = this.slot(it);
      const key = textureKey(this.id, it.key);
      if (s.texture.key !== key) s.setTexture(key);
      s.setOrigin(it.originX, it.originY).setPosition(it.x, it.y).setRotation(it.rotation).setScale(it.scaleX, it.scaleY).setAlpha(it.alpha).setVisible(true);
      seen.add(s);
    });
    // display order inside the container follows the evaluated back-to-front order
    const ordered = frame.items.map(it => this.slot(it));
    for (const s of this.sprites.values()) if (!seen.has(s)) s.setVisible(false);
    ordered.forEach((s, i) => this.root.moveTo(s, i));
    this.fadeRect.setFillStyle(0x000000, 1 - frame.fade);
  }

  // advances by deltaMs; returns false when the cutscene has ended
  update(deltaMs) {
    if (this.done) return false;
    const t0 = this.t;
    this.t = Math.min(this.cs.duration, this.t + deltaMs / 1000);
    for (const cue of this.cs.cuesBetween(t0, this.t)) this.opts.onCue?.(cue);
    this.render();
    if (this.t >= this.cs.duration) { this.done = true; this.opts.onEnd?.(); return false; }
    return true;
  }

  seek(t) { this.t = Math.max(0, Math.min(this.cs.duration, t)); this.render(); }

  destroy() { this.root.destroy(); this.fadeRect.destroy(); this.sprites.clear(); }
}
