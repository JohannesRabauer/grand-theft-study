import { setupUiCamera, uiPanel, uiText } from '../ui/uiKit.js';
import { ChoiceCursor, RoundClock, Tally, layoutRects } from './minigameCore.js';
import { Timer } from './ui/Timer.js';
import { ScorePop } from './ui/ScorePop.js';

const LAYOUT = { top: 26, margin: 6, gap: 8 };
const DEPTH = { backdrop: 0, hud: 20, flash: 55, overlay: 60, card: 70 };
const FLASH = { good: 0x6fe07a, soft: 0xffb347 };
const SKIPPED = 0.001; // what is left of a wait that a player skipped: the game's own timer ends it on this frame
// The streak label beside the score: colour and size step up with the streak.
const STREAK = [{ from: 8, color: '#ff7ad9', size: 11 }, { from: 5, color: '#ff9d4d', size: 10 }, { from: 3, color: '#ffe14d', size: 9 }, { from: 2, color: '#ffffff', size: 8 }];
const CARD_LINES = 3;

// Base of every minigame (AD-20): a Phaser scene with the key MG_<id>, launched by ctx.minigames.start() on top of the
// frozen world. It owns what all minigames share: the 480x270 layout space and camera, the opaque backdrop, the visible
// 3-2-1 countdown, the shared round timer, the pause button, one playing area per player side by side, one answer
// cursor per player and the tallies. A minigame only fills its areas and reacts:
//
//   buildGame(slots)       create the per-player content; slot = { index, i, rect, tally, cursor, panel? }
//   onStart()              the countdown ended, the timer runs
//   navigate(slot, nav)    this player's discrete input (dx, dy, confirm, pick); default: slot.panel.nav(nav)
//   updateGame(dtMs)       per frame while the timer runs and the game is not paused
//
// and reports through record() (feeds the learning engine and the tally) and finish(). Input is read only from
// ctx.input.intents[player]. Time stands still while a pause screen is open, so pausing never costs anyone time.
//
// What every game gets for free:
//   the controls card   before the countdown: the title, three short lines (i18n minigame.<id>.card.1-3) and "start"; any
//                       player's confirm, a number key or a tap closes it. The scripted runs (game.uiAnimOff, set by
//                       scripts/smoke/env.js) skip it, so they start with the countdown as before.
//   answer juice        record() plays a sound that rises with the streak, flashes the player's area green or amber, shakes
//                       the view a little after a mistake (one player, not under reducedMotion), keeps the streak label beside
//                       the score and pops "fast!" for an answer quicker than the item's expected time. popRight() is the
//                       floating "+1" / combo label with sparkles that grow with the streak.
//   skippable feedback  a game that sets slot.wait (ms before its next question) has that wait cut short by confirm, a number
//                       key or a tap in the area after cfg.feedbackSkipMs; the time spent on the explanation of a wrong answer
//                       is counted in tally.readMs and does not lower the score (minigameCore.playerResult).
export class Minigame extends Phaser.Scene {
  constructor(id) {
    super(`MG_${id}`);
    this.id = id;
  }

  init(data) {
    this.ctx = data.ctx;
    this.def = data.def;
    this.cfg = data.cfg;
    this.session = data.session;
    this.session.scene = this;
    this.playerIndexes = data.players;
    this.difficulty = data.difficulty;
    this.context = data.context;
    this.topic = data.topic ?? null;
    this.finished = false;
    this.started = false;
    this.live = false;
  }

  create() {
    const { ctx, cfg, def } = this;
    const { w, h } = ctx.res;
    setupUiCamera(this, ctx.res);
    this.add.rectangle(0, 0, w, h, 0x12151c).setOrigin(0).setDepth(DEPTH.backdrop);
    this.clock = new RoundClock(def.durationSeconds * 1000, cfg.countdownSeconds * 1000);
    this.timer = new Timer(this, { x: 30, y: 9, w: w - 60, h: 9, depth: DEPTH.hud, warnSeconds: cfg.warnSeconds });
    this.timer.set(this.clock.remainingMs, this.clock.durationMs);
    this.makePauseButton(w - 14, 9);
    this.pop = new ScorePop(this, ctx);
    const rects = layoutRects(this.playerIndexes.length, w, h, LAYOUT);
    const names = this.playerIndexes.length > 1;
    this.slots = this.playerIndexes.map((index, i) => ({
      index,
      i,
      rect: rects[i],
      tally: new Tally(),
      cursor: new ChoiceCursor(),
      panel: null,
      wait: 0,
      waited: 0,
      lastOk: null,
      tapSkip: false,
      streakShown: 0,
      flash: this.add.rectangle(rects[i].x, rects[i].y, rects[i].w, rects[i].h, FLASH.good, 0).setOrigin(0).setDepth(DEPTH.flash),
      streak: uiText(this, 0, 20, '', { fontFamily: 'monospace', fontSize: '8px', fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 2 }).setOrigin(1, 0.5).setDepth(DEPTH.hud + 1),
      skip: uiText(this, rects[i].x + rects[i].w - 4, rects[i].y + rects[i].h - 3, '', { fontFamily: 'monospace', fontSize: '8px', color: '#ffe14d', stroke: '#000000', strokeThickness: 3 }).setOrigin(1, 1).setDepth(DEPTH.flash + 1).setVisible(false),
      name: names ? uiText(this, rects[i].x + 2, 20, '', { fontFamily: 'monospace', fontSize: '8px', color: '#ffe14d' }).setOrigin(0, 0.5).setDepth(DEPTH.hud) : null,
      score: uiText(this, rects[i].x + rects[i].w - 2, 20, '', { fontFamily: 'monospace', fontSize: '8px', color: '#9be58f' }).setOrigin(1, 0.5).setDepth(DEPTH.hud)
    }));
    this.title = uiText(this, w / 2, h / 2 - 34, '', { fontFamily: 'monospace', fontSize: '12px', color: '#ffffff', stroke: '#000000', strokeThickness: 3 }).setOrigin(0.5).setDepth(DEPTH.overlay);
    this.count = uiText(this, w / 2, h / 2, '', { fontFamily: 'monospace', fontSize: '40px', fontStyle: 'bold', color: '#ffe14d', stroke: '#000000', strokeThickness: 5 }).setOrigin(0.5).setDepth(DEPTH.overlay);
    this.countShown = null;
    this.goUntil = 0;
    this.card = null;
    this.buildGame(this.slots);
    if (!this.game.uiAnimOff) this.makeCard();
    this.retext();
    const onLang = () => this.retext();
    ctx.events.on('lang:changed', onLang);
    this.events.once('shutdown', () => ctx.events.off('lang:changed', onLang));
    this.input.on('pointerdown', this.onTap, this);
  }

  // A tap inside a player's area skips that player's feedback wait (see update()).
  onTap(pointer) {
    if (!this.live || this.card) return;
    const p = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    for (const slot of this.slots) {
      const r = slot.rect;
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) slot.tapSkip = true;
    }
  }

  // The controls card: a panel over everything with the title, the game's three short lines and the start prompt.
  makeCard() {
    const { ctx } = this;
    const { w, h } = ctx.res;
    const cw = Math.min(420, w - 40);
    const ch = 176;
    const x = (w - cw) / 2;
    const y = (h - ch) / 2;
    const dim = this.add.rectangle(0, 0, w, h, 0x0b0d12, 0.82).setOrigin(0).setDepth(DEPTH.card).setInteractive();
    dim.on('pointerdown', () => { if (this.live) this.closeCard(); });
    const panel = uiPanel(this, x, y, cw, ch, { accent: true, depth: DEPTH.card + 1 });
    const title = uiText(this, w / 2, y + 20, '', { fontFamily: 'monospace', fontSize: '16px', fontStyle: 'bold', color: '#ffd36b', stroke: '#000000', strokeThickness: 3 }).setOrigin(0.5).setDepth(DEPTH.card + 2);
    const marks = this.add.graphics().setDepth(DEPTH.card + 2);
    const lines = [];
    for (let i = 0; i < CARD_LINES; i++) {
      lines.push(uiText(this, x + 34, y + 44 + i * 34, '', { fontFamily: 'monospace', fontSize: '11px', color: '#f6efdc', wordWrap: { width: cw - 50 }, lineSpacing: 2 }).setDepth(DEPTH.card + 2));
      marks.fillStyle(0x16161e).fillRect(x + 15, y + 46 + i * 34, 12, 12).fillStyle([0x6fd08a, 0x4dabf7, 0xffd36b][i]).fillRect(x + 16, y + 47 + i * 34, 10, 10);
    }
    const go = uiText(this, w / 2, y + ch - 16, '', { fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#9be58f', stroke: '#000000', strokeThickness: 3 }).setOrigin(0.5).setDepth(DEPTH.card + 2);
    if (!ctx.motion?.reduced) this.tweens.add({ targets: go, alpha: 0.45, duration: 600, yoyo: true, repeat: -1 });
    this.card = { objects: [dim, panel, title, marks, go, ...lines], title, lines, go };
    this.title.setVisible(false);
  }

  closeCard() {
    if (!this.card) return;
    for (const o of this.card.objects) { this.tweens.killTweensOf(o); o.destroy(); }
    this.card = null;
    this.title.setVisible(true);
    this.help?.setVisible(false); // the card said it already; the small help line is for the runs without a card
    for (const slot of this.slots) slot.cursor.read(this.ctx.input.intents[slot.index]); // the closing key is not an answer
  }

  makePauseButton(x, y) {
    const button = this.add.circle(x, y, 9, 0x2b2f3a).setDepth(DEPTH.hud).setStrokeStyle(1, 0xffffff).setInteractive({ useHandCursor: true });
    this.add.rectangle(x - 2.5, y, 2.5, 8, 0xffffff).setDepth(DEPTH.hud + 1);
    this.add.rectangle(x + 2.5, y, 2.5, 8, 0xffffff).setDepth(DEPTH.hud + 1);
    button.on('pointerdown', () => { if (this.live) this.ctx.events.emit('ui:pause-toggle'); });
  }

  buildGame() {}

  onStart() {}

  navigate(slot, nav) { slot.panel?.nav(nav); }

  updateGame() {}

  // Texts that depend on the language and on the tallies.
  retext() {
    const { ctx } = this;
    this.title.setText(ctx.t(`minigame.${this.id}.title`));
    this.countShown = null;
    if (this.card) {
      this.card.title.setText(ctx.t(`minigame.${this.id}.title`));
      this.card.lines.forEach((l, i) => l.setText(ctx.t(`minigame.${this.id}.card.${i + 1}`)));
      this.card.go.setText(ctx.t(this.slots.length > 1 ? 'minigame.card.start.duo' : 'minigame.card.start'));
    }
    for (const slot of this.slots) {
      slot.skip.setText(ctx.t('minigame.skip'));
      this.showStreak(slot, false);
      slot.name?.setText(ctx.players[slot.index].character?.name ?? ctx.t('menu.slot.player', { n: slot.index + 1 }));
      this.showScore(slot);
      slot.panel?.retext();
    }
  }

  showScore(slot) {
    slot.score.setText(this.ctx.t('minigame.score', { n: slot.tally.correct }));
  }

  // Reports one answer: feeds the learning engine (AD-19) and the player's tally. `ms` is the answer time. Returns the
  // engine's feedback data for the QuestionPanel. Every learning game answers through here, so this is also where an
  // answer is heard and seen (juice()).
  record(slot, question, ok, ms, hintsUsed) {
    const feedback = this.ctx.learning.answer(question, ok, ms, { player: slot.index, hintsUsed });
    this.countResult(slot, ok, ms, question.meta?.topic ?? question.topic, hintsUsed);
    this.juice(slot, ok, ms, question.meta?.expectedMs);
    return feedback;
  }

  // Sound, flash, a small shake and the streak label of one answer; `fast` answers (quicker than the item's expected
  // time) get their own pop and count in tally.fast.
  juice(slot, ok, ms = 0, expectedMs = 0) {
    const { ctx } = this;
    const { streak } = slot.tally;
    const reduced = !!ctx.motion?.reduced;
    slot.lastOk = ok;
    ctx.events.emit('sfx:play', { name: ok ? 'lesson.right' : 'lesson.wrong', player: slot.index, rate: ok ? 1 + 0.07 * Math.min(10, streak - 1) : 1 });
    this.tweens.killTweensOf(slot.flash);
    slot.flash.setFillStyle(ok ? FLASH.good : FLASH.soft, reduced ? 0.14 : 0.3);
    this.tweens.add({ targets: slot.flash, fillAlpha: 0, duration: ok ? 260 : 420, ease: 'Quad.easeOut' });
    if (!ok && !reduced && !this.game.motionFxOff && this.slots.length === 1) this.cameras.main.shake(130, 0.0035);
    this.showStreak(slot, ok);
    if (ok && expectedMs > 0 && ms < expectedMs) {
      slot.tally.fast++;
      const { rect } = slot;
      this.pop.pop(rect.x + rect.w / 2, rect.y + 18, ctx.t('minigame.fast'), { color: '#7fe8ff', size: 11 });
      ctx.events.emit('sfx:play', { name: 'lesson.fast', player: slot.index });
    }
  }

  // The streak label left of the score ("3x"): hidden below two in a row, bigger and warmer the longer it gets.
  showStreak(slot, bump) {
    if (this.def.learning === false) return; // rhythm, painting and running show their own combo
    const { streak } = slot.tally;
    const step = STREAK.find(s => streak >= s.from);
    const label = slot.streak;
    if (!step) { label.setText(''); slot.streakShown = 0; return; }
    label.setText(this.ctx.t('minigame.streak', { n: streak })).setColor(step.color).setFontSize(step.size).setPosition(slot.score.x - slot.score.width - 5, 20);
    if (bump && streak !== slot.streakShown && !this.ctx.motion?.reduced) {
      this.tweens.killTweensOf(label);
      label.setScale(1.6);
      this.tweens.add({ targets: label, scale: 1, duration: 220, ease: 'Back.easeOut' });
    }
    slot.streakShown = streak;
  }

  // The floating label of a right answer at `at`: "+1", from options.combo.from in a row the game's combo line, with
  // sparkles and a size that grow with the streak.
  popRight(slot, at) {
    const { combo } = this.def.options;
    const { streak } = slot.tally;
    const label = streak >= combo.from ? this.ctx.t(`minigame.${this.id}.combo`, { n: streak }) : '+1';
    const sparkle = Math.min(combo.sparkleMax, combo.sparkleBase + combo.sparklePerStreak * Math.max(0, streak - 1));
    const step = STREAK.find(s => streak >= s.from);
    this.pop.pop(at.x, at.y, label, { sparkle, color: step && streak >= combo.from ? step.color : '#ffe14d', size: 12 + Math.min(6, Math.max(0, streak - combo.from + 1)) });
  }

  // Counts one result without a learning-engine question (the Musik and Kunst minigames have none): a hit note, a right cell.
  countResult(slot, ok, ms, topic, hints = 0) {
    slot.tally.record(ok, ms, hints, topic);
    this.showScore(slot);
  }

  update(time, delta) {
    if (this.finished) return;
    const top = this.ctx.screens?.top();
    const live = top?.id === 'minigame';
    if (live !== this.live) {
      this.live = live;
      if (live) for (const slot of this.slots) slot.cursor.read(this.ctx.input.intents[slot.index]); // keys held through a pause do not count
    }
    if (!live) return;
    const dt = Math.min(delta, 50);
    if (this.card) {
      let go = false;
      for (const slot of this.slots) {
        const nav = slot.cursor.read(this.ctx.input.intents[slot.index]);
        if (nav.confirm || nav.pick > 0) go = true;
      }
      if (go) this.closeCard();
      return;
    }
    const playing = this.clock.phase === 'play';
    const skipMs = this.cfg.feedbackSkipMs ?? 500;
    for (const slot of this.slots) {
      const nav = slot.cursor.read(this.ctx.input.intents[slot.index]);
      if (!playing) continue;
      // the pause after an answer: reading time after a mistake is kept apart, and the player may cut the pause short
      if (slot.wait > SKIPPED) {
        slot.waited += dt;
        if (slot.lastOk === false) slot.tally.readMs += dt;
        const can = slot.waited >= skipMs;
        if (can && (nav.confirm || nav.pick > 0 || slot.tapSkip)) slot.wait = SKIPPED;
        const hint = can && slot.lastOk === false && slot.wait > SKIPPED;
        if (hint !== slot.skip.visible) slot.skip.setVisible(hint);
      } else {
        slot.waited = 0;
        if (slot.skip.visible) slot.skip.setVisible(false);
      }
      slot.tapSkip = false;
      this.navigate(slot, nav);
    }
    this.clock.tick(dt);
    if (this.clock.phase === 'countdown') {
      this.showCountdown();
    } else if (!this.started) {
      this.started = true;
      this.goUntil = time + 600;
      this.showCountdown();
      this.onStart();
    }
    if (this.started) {
      if (time > this.goUntil) this.count.setVisible(false);
      this.updateGame(dt);
      this.timer.set(this.clock.remainingMs, this.clock.durationMs);
    }
    if (this.clock.phase === 'done') this.finish();
  }

  showCountdown() {
    const label = this.clock.phase === 'countdown' ? String(Math.ceil(this.clock.countdownLeft / 1000)) : this.ctx.t('minigame.go');
    if (label === this.countShown) return;
    this.countShown = label;
    this.ctx.events.emit('sfx:play', { name: this.clock.phase === 'countdown' ? 'lesson.tick' : 'lesson.go' });
    this.count.setText(label).setVisible(true);
    this.tweens.killTweensOf(this.count);
    this.count.setScale(1.5);
    this.tweens.add({ targets: this.count, scale: 1, duration: 250, ease: 'Back.easeOut' });
    if (this.clock.phase !== 'countdown') this.title.setVisible(false);
  }

  // Ends the round (time up, everyone done, or quit) and hands the tallies to ctx.minigames, which builds the graded
  // result, applies the rewards and shows the result screen.
  finish({ quit = false, silent = false } = {}) {
    if (this.finished) return;
    this.finished = true;
    this.clock.finish();
    this.session.complete({ tallies: this.slots.map(s => s.tally), ms: this.clock.elapsedMs, quit, silent });
  }
}
