# Engine: Phaser 3

Files: `runtime/cutscene-core.js` + `runtime/phaser3-adapter.js`, copied into the project with
`node scripts/install_runtime.mjs <dir> --engine phaser3`. The adapter uses the global `Phaser`.

## A cutscene scene (the project owns this file, adapt it freely)

```js
import { queueCutsceneJson, queueCutsceneAssets, PhaserCutscenePlayer } from './phaser3-adapter.js';

export class CutsceneScene extends Phaser.Scene {
  constructor() { super('Cutscene'); }
  init(data) { this.args = data; this.id = data.id; }
  preload() { queueCutsceneJson(this, this.id, `assets/cutscenes/${this.id}/scene.json`); }
  create() {
    this.scene.bringToTop();
    const json = this.cache.json.get(`cs:${this.id}:scene`);
    const base = new URL(`assets/cutscenes/${this.id}/scene.json`, location.href);
    queueCutsceneAssets(this, this.id, json, base, () => {
      this.player = new PhaserCutscenePlayer(this, this.id, json, { onCue: c => this.cue(c), onEnd: () => this.finish() });
    });
    this.time.delayedCall(400, () => this.input.on('pointerdown', () => this.finish())); // skip
  }
  update(_, dt) { this.player?.update(dt); }
  cue(c) { /* subtitles for c.type === 'say', sounds, ... */ }
  finish() { this.player?.destroy(); this.scene.stop(); /* resume or start the next scene */ }
}
```

Register it **last** in the game's scene list so it draws above everything; pause the calling scene while it plays.

## Notes

- Textures are keyed `cs:<id>:<asset>`; they stay loaded after the cutscene (call `textures.remove` for big one-off scenes).
- The player fits the stage into the camera view (`fit` cover/contain) with a container; the scene's camera should have
  zoom 1 and no scroll.
- `pixelArt: true` in the game config makes every texture nearest-filtered; the adapter switches cutscene textures to
  linear unless the scene says `"pixelArt": true`.
- `player.seek(t)` jumps (debug); `player.update(deltaMs)` returns false when done.
- Decomposed transforms ignore skew; keep non-uniform scale on parents small (breathing is fine).
