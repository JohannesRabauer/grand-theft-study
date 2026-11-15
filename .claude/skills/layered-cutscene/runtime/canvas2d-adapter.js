// layered-cutscene adapter for a plain HTML canvas (2D context). Used by the preview tool; also a minimal engine for web pages.
// Source of truth lives in the layered-cutscene skill (runtime/).
import { createCutscene, fitStage } from './cutscene-core.js';

// Loads every asset of a scene. baseUrl is the folder of scene.json. Returns { cs, images }.
export async function loadCutscene(scene, baseUrl) {
  const images = {};
  const sizes = {};
  await Promise.all(Object.entries(scene.assets || {}).map(([key, file]) => new Promise(resolve => {
    const img = new Image();
    img.onload = () => { images[key] = img; sizes[key] = [img.naturalWidth, img.naturalHeight]; resolve(); };
    img.onerror = () => { console.warn(`layered-cutscene: missing asset ${key} (${file})`); resolve(); };
    img.src = new URL(file, baseUrl).href;
  })));
  const cs = createCutscene({ ...scene, assetSizes: sizes }, { strict: false });
  return { cs, images };
}

// Draws one evaluated frame. opts: { fit: 'cover'|'contain', smoothing: bool, background: css colour, overlay: fn(ctx, frame, fit) }
export function drawFrame(ctx, frame, images, opts = {}) {
  const { width: vw, height: vh } = ctx.canvas;
  const [W, H] = frame.size;
  const fit = fitStage(W, H, vw, vh, opts.fit || 'contain');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = opts.background || '#000';
  ctx.fillRect(0, 0, vw, vh);
  ctx.imageSmoothingEnabled = opts.smoothing !== false;
  for (const it of frame.items) {
    const img = images[it.key];
    if (!img) continue;
    const [a, b, c, d, e, f] = it.matrix;
    ctx.setTransform(a * fit.scale, b * fit.scale, c * fit.scale, d * fit.scale, e * fit.scale + fit.x, f * fit.scale + fit.y);
    ctx.globalAlpha = it.alpha;
    ctx.drawImage(img, 0, 0);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  if (frame.fade < 1) { ctx.fillStyle = `rgba(0,0,0,${1 - frame.fade})`; ctx.fillRect(0, 0, vw, vh); }
  if (opts.overlay) opts.overlay(ctx, frame, fit);
}
