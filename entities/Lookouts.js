// Phone lookouts (story 7.2, ctx.lookouts): bullies with a phone who stand at the map objects `lookout` and watch (data/chase.json `lookout`).
// A player inside the radius who is not hidden is noticed: first a "?" over the lookout's head and its ring turns red, and only after
// `noticeSeconds` of staying in sight the lookout spots (`lookout:spotted` { id, player, level }, an "!" and the phone to the ear): the gang is called
// (the Aerger level rises) and the kids are exposed for a few seconds - hiding spots do not work meanwhile. Leaving the ring or hiding in time lets
// the notice fade again. Each lookout rests for its cooldown after spotting. The art is the `lookout-<frame>` sprite with a faint ring showing the radius.
const RING = 0xff9a3a;
const ALERT = 0xff4a3a;

export class Lookouts {
  constructor(scene, ctx) {
    this.scene = scene;
    this.ctx = ctx;
    this.spots = [];
    this.gfx = null;
    ctx.lookouts = this;
    ctx.world.register(this);
    this.loadMap();
  }

  get cfg() { return this.ctx.chase.cfg.lookout; }

  loadMap() {
    const { ctx, scene } = this;
    const ts = ctx.map.tileSize;
    this.spots = ctx.map.indoor ? [] : ctx.map.objects.filter(o => o.type === 'lookout').map(o => ({
      id: o.id, x: (o.x + 0.5) * ts, y: (o.y + 0.5) * ts, rest: 0, notice: 0, calling: 0, look: 1, turn: 0,
      sprite: scene.add.image((o.x + 0.5) * ts, (o.y + 0.5) * ts, 'lookout-0').setScale(ctx.res.inv).setOrigin(0.5, 0.9).setDepth((o.y + 0.5) * ts)
    }));
    if (!this.spots.length) return;
    this.gfx = scene.add.graphics().setDepth(9000);
  }

  unloadMap() {
    for (const s of this.spots) s.sprite.destroy();
    this.gfx?.destroy();
    this.gfx = null;
    this.spots = [];
  }

  update(dt) {
    const { ctx } = this;
    const chase = ctx.chase;
    if (chase.exposed > 0) chase.exposed = Math.max(0, chase.exposed - dt);
    if (!this.spots.length) return;
    const off = !chase.lvl.enabled || window.SCHULWEG_GAME?.lookoutsOff || chase.peaceful?.('skatepark'); // lookoutsOff: test hook, the scripted chase runs have no lookouts
    const c = this.cfg;
    for (const s of this.spots) {
      if (s.calling > 0) s.calling -= dt;
      if (s.rest > 0) { s.rest -= dt; s.notice = 0; continue; }
      let seen = null;
      if (!off) for (const p of ctx.players) {
        if (!p.alive || p.pinned || Math.hypot(p.x - s.x, p.y - s.y) > c.radius || chase.perception.hiddenFor(p)) continue;
        seen = p;
        break;
      }
      s.notice = seen ? s.notice + dt : Math.max(0, s.notice - dt * 0.6);
      if (seen) s.look = seen.x >= s.x ? 1 : -1; // the lookout turns to what it noticed
      else if ((s.turn -= dt) <= 0) { s.turn = 2.5 + (s.x * 7 % 3); s.look = -s.look; } // and glances about otherwise
      if (seen && s.notice >= c.noticeSeconds) { this.spot(s, seen); s.notice = 0; }
    }
    this.draw();
  }

  // The sprites, the rings and the "?" and "!" over the heads.
  draw() {
    const { gfx } = this;
    const view = this.scene.cameras.main.worldView;
    gfx.clear();
    const R = this.cfg.radius;
    for (const s of this.spots) {
      const near = s.x > view.x - R && s.x < view.right + R && s.y > view.y - R && s.y < view.bottom + R;
      s.sprite.setVisible(near);
      if (!near) continue;
      const calling = s.calling > 0;
      s.sprite.setTexture(calling || s.notice > 0.2 ? 'lookout-1' : 'lookout-0').setFlipX(s.look < 0);
      const k = Math.min(1, s.notice / this.cfg.noticeSeconds);
      gfx.lineStyle(1, k > 0 ? ALERT : RING, calling ? 0.5 : 0.22 + k * 0.5).strokeCircle(s.x, s.y, R);
      if (calling) this.glyph(s.x, s.y - 34, true);
      else if (s.notice > 0.15) this.glyph(s.x, s.y - 34, false);
    }
  }

  // A pixel "!" (yellow on red) or "?" (white on orange) in a small bubble.
  glyph(x, y, alarm) {
    const g = this.gfx;
    const X = Math.round(x), Y = Math.round(y);
    g.fillStyle(0x16161e, 1).fillRect(X - 6, Y - 8, 12, 15).fillTriangle(X - 2, Y + 7, X + 2, Y + 7, X, Y + 11);
    g.fillStyle(alarm ? 0xd8362e : 0xf0a23a, 1).fillRect(X - 5, Y - 7, 10, 13);
    g.fillStyle(alarm ? 0xffe14d : 0xffffff, 1);
    if (alarm) g.fillRect(X - 1, Y - 5, 2, 7).fillRect(X - 1, Y + 3, 2, 2);
    else g.fillRect(X - 2, Y - 5, 4, 1).fillRect(X + 1, Y - 4, 2, 2).fillRect(X, Y - 2, 2, 2).fillRect(X - 1, Y, 2, 1).fillRect(X - 1, Y + 3, 2, 2);
  }

  spot(s, p) {
    const { ctx } = this;
    const chase = ctx.chase;
    const c = this.cfg;
    s.rest = c.cooldown;
    s.calling = 3;
    chase.exposed = c.exposeSeconds;
    chase.lvl.set(Math.min(chase.lvl.max, Math.max(1, chase.lvl.level + c.raise)), 'lookout');
    ctx.events.emit('lookout:spotted', { id: s.id, player: p.index, level: chase.lvl.level });
    ctx.events.emit('ui:toast', { key: 'lookout.spotted' });
  }
}
