# Engine: plain canvas (web page)

Files: `runtime/cutscene-core.js` + `runtime/canvas2d-adapter.js`.

```js
import { loadCutscene, drawFrame } from './canvas2d-adapter.js';
const url = new URL('cutscenes/intro/scene.json', location.href);
const json = await fetch(url).then(r => r.json());
const { cs, images } = await loadCutscene(json, url);
const ctx = canvas.getContext('2d');
let t = 0, last = performance.now();
requestAnimationFrame(function tick(now) {
  t = Math.min(cs.duration, t + (now - last) / 1000); last = now;
  drawFrame(ctx, cs.evaluate(t), images, { fit: 'cover', smoothing: !json.pixelArt });
  if (t < cs.duration) requestAnimationFrame(tick);
});
```

`drawFrame` uses each item's full matrix (`ctx.setTransform`), so skew is exact here. `cs.cuesBetween(t0, t1)` gives the
cues to show. `tools/preview.html` is a complete player with a timeline built on this adapter.
