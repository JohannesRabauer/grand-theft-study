// Plays a layered cutscene (assets/art/cutscenes/<id>/scene.json, made with the layered-cutscene skill) rendered live by Phaser,
// above every other scene. Any key, tap or pad button skips it.
//
//   playCutscene(this, 'demo', { onDone })            from a running scene: pauses it, plays, resumes it, then calls onDone
//   this.scene.start('Cutscene', { id, next: 'Menu' }) as a scene of its own, then starts "next"
//   ?cutscene=<id> in the URL plays it once before the menu (BootScene); args.seenKey stores "seen" in localStorage when it ends
import { queueCutsceneJson, queueCutsceneAssets, PhaserCutscenePlayer } from './phaser3-adapter.js';

export const cutsceneUrl = id => `assets/art/cutscenes/${id}/scene.json`;

export function playCutscene(from, id, { pause = true, onDone } = {}) {
  const key = from.scene.key;
  if (pause) from.scene.pause();
  from.scene.launch('Cutscene', { id, resume: pause ? key : null, onDone });
}

export class CutsceneScene extends Phaser.Scene {
  constructor() { super('Cutscene'); }

  init(data) {
    this.args = data || {};
    this.id = this.args.id;
    this.player = null;
    this.finished = false;
  }

  preload() {
    if (!this.cache.json.exists(`cs:${this.id}:scene`)) queueCutsceneJson(this, this.id, cutsceneUrl(this.id));
  }

  create() {
    this.scene.bringToTop();
    const cam = this.cameras.main;
    cam.setZoom(1).setScroll(0, 0);
    const json = this.cache.json.get(`cs:${this.id}:scene`);
    if (!json) { console.warn(`cutscene ${this.id}: scene.json not found`); this.finish(); return; }
    const w = cam.width, h = cam.height;
    this.add.rectangle(0, 0, w, h, 0x000000, 1).setOrigin(0, 0).setDepth(-1);
    const base = new URL(cutsceneUrl(this.id), location.href);
    queueCutsceneAssets(this, this.id, json, base, () => {
      this.player = new PhaserCutscenePlayer(this, this.id, json, { depth: 0, onCue: cue => this.cue(cue), onEnd: () => this.finish() });
    });
    // subtitles: a line of text on a dark band near the bottom, sized from the view height
    const fs = Math.round(h / 22);
    this.subBand = this.add.rectangle(w / 2, h - fs * 2.2, w, fs * 2.2, 0x10131c, 0.72).setDepth(10).setVisible(false);
    this.subText = this.add.text(w / 2, h - fs * 2.2, '', { fontFamily: 'monospace', fontSize: `${fs}px`, color: '#fff1c4', align: 'center', wordWrap: { width: w * 0.85 } }).setOrigin(0.5).setDepth(11);
    this.subUntil = 0;
    this.skipHint = this.add.text(w - fs * 0.6, fs * 0.6, '>>', { fontFamily: 'monospace', fontSize: `${Math.round(fs * 0.8)}px`, color: '#ffffff' }).setOrigin(1, 0).setAlpha(0.45).setDepth(11);
    // skipping: ignore input in the first moment so the press that started the cutscene does not end it
    this.time.delayedCall(400, () => {
      this.input.keyboard?.on('keydown', () => this.finish());
      this.input.on('pointerdown', () => this.finish());
      this.input.gamepad?.on('down', () => this.finish());
    });
  }

  cue(cue) {
    if (cue.type === 'say') {
      const app = this.registry.get('app');
      this.subText.setText(cue.textKey && app ? app.t(cue.textKey) : cue.text || '');
      this.subBand.setVisible(true);
      this.subUntil = cue.until ?? (this.player.t + 3);
    }
    this.events.emit('cutscene-cue', cue); // other cue types (sound, shake the pad, ...) are for listeners
  }

  update(_, delta) {
    if (!this.player || this.finished) return;
    this.player.update(delta);
    if (this.subUntil && this.player && this.player.t >= this.subUntil) { this.subText.setText(''); this.subBand.setVisible(false); this.subUntil = 0; }
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    const { resume, next, nextData, onDone, seenKey } = this.args;
    if (seenKey) try { localStorage.setItem(seenKey, '1'); } catch { /* ignore */ }
    this.player?.destroy();
    this.player = null;
    if (next) this.scene.start(next, nextData);
    else this.scene.stop();
    if (resume) this.scene.resume(resume);
    onDone?.();
  }
}
