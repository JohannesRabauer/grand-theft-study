import { HudModule } from './HudModule.js';
import { uiLabel, uiCfg, animOff, paintRects, uiIcon, withSeededRandom } from '../uiKit.js';
import { panelRects } from '../uiTheme.js';

// Big moments of exploring (entities/Explore.js) as a banner in the upper middle of the screen, one after another:
// the name of the district a kid walks into (small, short), a discovery, a found star with its count, a star milestone
// and a new rank (big, with a gold rule that draws out and what the rank opened). Read-only; it eases in and out
// unless reducedMotion or game.uiAnimOff is set. A banner never freezes the world and never takes a key press.
const Y = 92;
const HOLD = { small: 1700, big: 3400 };

export class BannerModule extends HudModule {
  constructor(scene, ctx, opts) {
    super(scene, ctx, opts);
    this.queue = [];
    this.cur = null;
    this.until = 0;
    this.born = 0;
    const cx = ctx.res.w / 2;
    this.panel = this.track(scene.add.graphics().setDepth(86).setVisible(false));
    this.rule = this.track(scene.add.graphics().setDepth(87.5).setVisible(false));
    this.title = this.track(withSeededRandom(() => uiLabel(scene, cx, Y, '', 'heading', 'ink')).setOrigin(0.5).setDepth(88).setVisible(false));
    this.sub = this.track(withSeededRandom(() => uiLabel(scene, cx, Y + 15, '', 'hud', 'ink')).setOrigin(0.5).setDepth(88).setVisible(false));
    this.icon = this.track(uiIcon(scene, 0, 0, 'star').setDepth(88).setVisible(false));
    this.on('explore:enter', e => {
      if (e.first) return; // the discovery banner names it
      this.push({ size: 'small', title: ['explore.district.' + e.id], key: 'd:' + e.id });
    });
    this.on('explore:district', e => this.push({ size: 'big', icon: 'map', title: ['explore.district.' + e.id], sub: ['explore.discovered', { n: e.n, total: e.total }] }));
    this.on('star:found', e => this.push({ size: 'small', icon: 'star', title: ['explore.star', { n: e.n, total: e.total }], key: 'star' }));
    this.on('star:milestone', e => this.push({ size: 'big', icon: 'star', title: ['explore.milestone.title', { n: e.n }], sub: ['explore.milestone.body', { money: this.money(e.cents), xp: e.xp }] }));
    this.on('rank:up', e => this.push({ size: 'big', icon: 'medal', title: ['rank.up.title', { rank: () => ctx.t(`rank.${e.rank}`) }], sub: e.opens.length ? ['rank.up.opens', { list: () => e.opens.map(id => ctx.t(`mission.${id}.title`)).join(', ') }] : ['rank.up.plain'] }));
    this.on('world:leave', () => { this.queue.length = 0; });
  }

  get updatesWhileDucked() { return true; }

  money(cents) {
    return this.ctx.t('hud.money', { v: (cents / 100).toFixed(2).replace('.', this.ctx.i18n.lang === 'de' ? ',' : '.') });
  }

  // A newer small banner of the same kind replaces one still waiting (walking along a border must not queue up names).
  push(b) {
    if (b.key) this.queue = this.queue.filter(q => q.key !== b.key);
    if (b.size === 'small' && this.queue.length > 2) return;
    this.queue.push(b);
  }

  text([key, params]) {
    if (!params) return this.ctx.t(key);
    const p = {};
    for (const k in params) p[k] = typeof params[k] === 'function' ? params[k]() : params[k];
    return this.ctx.t(key, p);
  }

  show(b) {
    const { scene, ctx } = this;
    this.cur = b;
    this.born = scene.time.now;
    this.until = this.born + HOLD[b.size];
    this.retext();
    for (const o of [this.panel, this.rule, this.title]) o.setVisible(true).setAlpha(1);
    this.sub.setVisible(!!b.sub).setAlpha(1);
    this.icon.setVisible(!!b.icon).setAlpha(1);
    if (b.size === 'big') ctx.events.emit('sfx:play', { name: 'levelup' });
  }

  hide() {
    this.cur = null;
    for (const o of [this.panel, this.rule, this.title, this.sub, this.icon]) o.setVisible(false);
  }

  retext() {
    const b = this.cur;
    if (!b) return;
    const cfg = uiCfg(this.scene);
    const big = b.size === 'big';
    this.title.setFontSize(big ? cfg.roles.heading.size : cfg.roles.body.size).setText(this.text(b.title));
    this.sub.setText(b.sub ? this.text(b.sub) : '');
    this.layout(1);
  }

  // Panel, icon and rule around the texts; `k` (0..1) is how far the gold rule has drawn out.
  layout(k) {
    this.k = k;
    const b = this.cur;
    const cfg = uiCfg(this.scene);
    const cx = this.ctx.res.w / 2;
    const iw = b.icon ? 13 : 0;
    const w = Math.ceil(Math.max(this.title.width + iw, b.sub ? this.sub.width : 0)) + 20;
    const h = b.sub ? 34 : 18;
    const x0 = Math.round(cx - w / 2);
    const y0 = Y - 9;
    this.title.setPosition(cx + iw / 2, Y);
    this.icon.setPosition(Math.round(cx - (this.title.width + iw) / 2), Y - 5);
    this.panel.clear();
    paintRects(this.panel, panelRects(w, h, cfg.tones.ink, cfg.edge, { shadow: true }), x0, y0);
    this.rule.clear();
    if (b.sub) {
      const rw = Math.round((w - 16) * k);
      this.rule.fillStyle(0xffd36b, 1).fillRect(Math.round(cx - rw / 2), Y + 8, rw, 1);
    }
  }

  update() {
    const { scene } = this;
    const now = scene.time.now;
    if (!this.cur) {
      if (this.queue.length) this.show(this.queue.shift());
      return;
    }
    if (now >= this.until) { this.hide(); return; }
    if (animOff(scene, this.ctx)) return;
    const { open, close } = uiCfg(scene).anim;
    const age = now - this.born;
    const left = this.until - now;
    const a = Math.min(1, age / open, left / (close * 2));
    for (const o of [this.panel, this.rule, this.title, this.sub, this.icon]) o.setAlpha(a);
    const k = this.cur.sub ? Math.min(1, age / 420) : 1;
    if (k !== this.k) this.layout(k);
  }
}
