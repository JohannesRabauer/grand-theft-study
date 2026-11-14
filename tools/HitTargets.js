// What the tools can bump (story 17.x, ctx.hits, data/tool.json `hits`). The pebble of the slingshot, the thrown stick and the swung stick
// each ask this module whether they touch a pedestrian, a bully, a road vehicle, a pigeon or a cat, a dog or a duck. A hit is a COMIC
// reaction of the thing hit, never harm: pedestrians dash off with a shout and stars, bullies stumble (as from a Kiai), a vehicle
// honks and stops for a moment, pigeons and cats scatter, a duck dives with a ripple. Nothing is pushed by Matter (AD-3 still holds for
// forces: the tools stay sensors and only report). Events: `tool:hit` { player, kind, source, x, y } per thing bumped.
import { circleHit, hullHit } from './hitLogic.js';
import { zoneDistance } from './swingLogic.js';

export class HitTargets {
  constructor(ctx, cfg, stumble) {
    this.ctx = ctx;
    this.cfg = cfg;
    this.stumbleOpts = { duration: cfg.bullyStumble, step: stumble.step, distance: cfg.bullyDistance, wobbleHz: stumble.wobbleHz, wobbleRad: stumble.wobbleRad };
    ctx.hits = this;
  }

  // A projectile at (x, y) of radius r (px). Bumps the first thing it touches; returns its kind or ''.
  shot(x, y, r, src) {
    const { ctx, cfg } = this;
    for (const n of ctx.crowd?.list ?? []) if (n.active && circleHit(x, y, r, n.x, n.y, cfg.npc)) return this.npc(n, src, x, y);
    for (const b of ctx.chase?.bullies ?? []) if (b.active && circleHit(x, y, r, b.x, b.y, cfg.bully)) return this.bully(b, src, x, y);
    for (const t of ctx.grabs?.pool ?? []) if (t.active && hullHit(t.x, t.y, t.heading, t.kcfg.length, t.kcfg.width, x, y, r)) return this.vehicle(t, src, x, y);
    for (const c of ctx.critters?.list ?? []) if (c.visible && c.lift < 4 && circleHit(x, y, r, c.x, c.y, cfg.critter)) return this.critter(c, src, x, y);
    return '';
  }

  // A swing: bumps everything inside the zone of tools/swingLogic.js; returns how many things.
  swing(zone, src) {
    const { ctx, cfg } = this;
    let n = 0;
    for (const o of ctx.crowd?.list ?? []) if (o.active && zoneDistance(zone, o.x, o.y, cfg.npc) >= 0) { this.npc(o, src, o.x, o.y); n++; }
    for (const b of ctx.chase?.bullies ?? []) if (b.active && zoneDistance(zone, b.x, b.y, cfg.bully) >= 0) { this.bully(b, src, b.x, b.y); n++; }
    for (const t of ctx.grabs?.pool ?? []) if (t.active && zoneDistance(zone, t.x, t.y, Math.min(t.kcfg.width, t.kcfg.length) / 2) >= 0) { this.vehicle(t, src, t.x, t.y); n++; }
    for (const c of ctx.critters?.list ?? []) if (c.visible && c.lift < 4 && zoneDistance(zone, c.x, c.y, cfg.critter) >= 0) { this.critter(c, src, c.x, c.y); n++; }
    return n;
  }

  report(kind, src, x, y) {
    this.ctx.events.emit('tool:hit', { player: src.player, kind, source: src.source, x, y });
    return kind;
  }

  npc(n, src, x, y) {
    const { ctx, cfg } = this;
    const p = ctx.players[src.player] ?? ctx.players[0];
    if (n.cool <= 0 && (n.state === 'WALK' || n.state === 'STAND')) ctx.crowd.react(n, cfg.npcLevel, p, n.x - p.x, n.y - p.y);
    ctx.particles.emit('stars', n.x, n.y - 14, { count: 3 });
    return this.report('npc', src, x, y);
  }

  bully(b, src, x, y) {
    const { ctx } = this;
    const p = ctx.players[src.player] ?? ctx.players[0];
    if (ctx.chase.stumble(b, p.x, p.y, this.stumbleOpts, 'tool')) ctx.particles.emit('stars', b.x, b.y - 10);
    return this.report('bully', src, x, y);
  }

  vehicle(t, src, x, y) {
    const { ctx, cfg } = this;
    t.startle = cfg.vehicleStop; // GrabTargets: it stands for a moment
    ctx.traffic?.bubbles.say(t, ctx.t('traffic.honk'), 1.1);
    ctx.events.emit('sfx:play', { name: 'bus-horn', x: t.x, y: t.y });
    ctx.particles.emit('spark', x, y, { count: 4 });
    return this.report('vehicle', src, x, y);
  }

  critter(c, src, x, y) {
    const { ctx } = this;
    if (c.kind === 'duck') ctx.particles.emit('splash', c.x, c.y, { count: 4 });
    else if (c.state === 'IDLE') {
      c.take(c.x - x || 1, c.y - y);
      ctx.events.emit('critter:scatter', { kind: c.kind, id: c.id });
    }
    return this.report('critter', src, x, y);
  }
}
