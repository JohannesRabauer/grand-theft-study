// Exploring the town (ctx.explore; data/explore.json, rules in services/exploreLogic.js):
// - Hidden stars (`star` map objects): a bobbing gold star with a halo; any kid who touches it, on foot or on wheels,
//   collects it for the family once (flag star.<id>), is paid a little and the count goes up. Milestones pay a bonus.
// - Districts: walking into a named area shows its name; the first visit is a discovery with xp.
// - Mission givers (`mission-trigger` map objects): a person with a mark over the head (gold: a mission waits, grey
//   padlock: your rank is too low or an earlier mission comes first, green tick: the mission is running). Walk or roll up
//   and interact to take the mission (ctx.quests.start). Givers of finished missions go home.
// - Ranks: a kid's rank follows its level; a new rank pays the family and tells what it opened.
// Events: star:found { player, id, n, total }, star:milestone { n, cents, xp }, explore:enter { id, first },
// explore:district { id, n, total, player }, rank:up { player, rank, level, opens }.
// Test hook: SCHULWEG_GAME.exploreOff (scripts/smoke/env.js) switches all of it off for the scripted runs.
import { farCulled } from '../render/Culling.js';
import { districtAt, districtKey, districtsFound, giverState, milestoneAt, missionsOpenedAt, rankFor, ranksGained, starKey, starsFound } from '../services/exploreLogic.js';
import { withSeededRandom } from '../ui/uiKit.js';

const off = () => !!window.SCHULWEG_GAME?.exploreOff;
const LABEL = { fontFamily: 'monospace', fontSize: '8px', color: '#f6efdc', backgroundColor: '#2b3850' };

export class Explore {
  constructor(scene, ctx, cfg, missions) {
    this.scene = scene;
    this.ctx = ctx;
    this.cfg = cfg;
    this.missions = missions;
    this.stars = [];
    this.givers = [];
    this.t = 0;
    this.scan = 0;
    this.district = Array(ctx.maxPlayers).fill(null); // the district each kid stands in
    this.levels = ctx.state.players.map(p => p.level);
    // a Phaser text takes a random texture key: made with Math.random swapped out, so the seeded smoke runs keep their sequences
    this.labels = withSeededRandom(() => Array.from({ length: ctx.maxPlayers }, () => scene.add.text(0, 0, '', { ...LABEL, resolution: ctx.res.scale }).setOrigin(0.5).setDepth(8100).setVisible(false)));
    ctx.explore = this;
    ctx.events.on('lang:changed', () => { for (const l of this.labels) l.exploreText = null; });
    ctx.events.on('state:changed', ev => this.onState(ev));
    for (const name of ['mission:started', 'mission:done', 'mission:failed', 'phase:started']) ctx.events.on(name, () => this.refreshGivers());
    this.loadMap();
    ctx.world.register(this);
  }

  get flags() { return this.ctx.state.shared.flags; }
  get found() { return starsFound(this.flags); }
  get total() { return this.cfg.milestones[this.cfg.milestones.length - 1].n; }
  get districts() { return districtsFound(this.flags); }

  // The best level among the kids in play: a mission opens for the family when one kid has the rank.
  level() {
    let best = 1;
    for (const p of this.ctx.state.players) if (p.level > best) best = p.level;
    return best;
  }

  // The rank of one kid, or (no argument) of the family: the best kid's.
  rank(player) { return rankFor(this.cfg, player === undefined ? this.level() : this.ctx.state.players[player]?.level ?? 1); }

  loadMap() {
    const { ctx, scene } = this;
    const ts = ctx.map.tileSize;
    const inv = ctx.res.inv;
    this.district.fill(null);
    for (const o of ctx.map.objects) {
      if (o.type === 'star' && !this.flags[starKey(o.id)]) {
        const x = (o.x + 0.5) * ts;
        const y = (o.y + 0.5) * ts;
        const glow = farCulled(scene.add.image(x, y - 4, 'explore-glow').setScale(inv).setDepth(y - 1).setAlpha(0.5));
        const sprite = farCulled(scene.add.image(x, y - 4, 'explore-star').setScale(inv).setDepth(y + 2));
        this.stars.push({ o, x, y, sprite, glow, phase: (o.x * 7 + o.y * 13) % 10 });
      } else if (o.type === 'mission-trigger') {
        const x = (o.x + 0.5) * ts;
        const y = (o.y + 0.5) * ts;
        const outfit = this.cfg.givers.outfits[o.missionId];
        const body = scene.add.image(x, y, `npc-${outfit}-2`).setOrigin(0.5, 0.85).setScale(inv).setDepth(y);
        const mark = scene.add.image(x, y - 22, 'giver-mark').setScale(inv).setDepth(8090);
        this.givers.push({ o, id: o.missionId, x, y, body, mark, state: null, reach: o.r || this.cfg.givers.reach });
      }
    }
    this.wasOn = undefined; // the next update shows or hides the new sprites as the test hook says
    this.refreshGivers();
  }

  unloadMap() {
    for (const s of this.stars) { s.sprite.destroy(); s.glow.destroy(); }
    for (const g of this.givers) { g.body.destroy(); g.mark.destroy(); }
    this.stars = [];
    this.givers = [];
    for (const l of this.labels) l.setVisible(false);
  }

  // What every giver of this map shows now (called on mission and phase events, never per frame).
  refreshGivers() {
    const { ctx } = this;
    const level = this.level();
    const hide = off();
    for (const g of this.givers) {
      g.state = giverState(this.missions, this.cfg, g.id, ctx.state.shared.quests, level, ctx.day?.phase);
      const gone = hide || g.state === 'done';
      g.body.setVisible(!gone);
      g.mark.setVisible(!gone);
      g.mark.setTexture(g.state === null ? 'giver-mark' : g.state === 'active' ? 'giver-busy' : 'giver-locked');
    }
  }


  onState(ev) {
    const { ctx } = this;
    if (ev.path === '' || ev.path === undefined) { // a load or a new game: no celebration, but what stands in the world follows the save
      this.levels = ctx.state.players.map(p => p.level);
      this.refreshGivers();
      return;
    }
    const m = /^players\.(\d+)\.level$/.exec(ev.path);
    if (!m) return;
    const player = Number(m[1]);
    const level = ctx.state.players[player]?.level;
    if (level === undefined) return;
    const before = this.levels[player] ?? level;
    this.levels[player] = level;
    if (off() || level <= before) return;
    for (const rank of ranksGained(this.cfg, before, level)) {
      if (rank.cents > 0) ctx.state.dispatch('wallet.earn', { cents: rank.cents, reason: `rank-${rank.id}` });
      const opens = missionsOpenedAt(this.missions, rank.level).map(x => x.id);
      ctx.events.emit('rank:up', { player, rank: rank.id, level: rank.level, cents: rank.cents, opens });
    }
    this.refreshGivers();
  }

  collect(star, player) {
    const { ctx, cfg } = this;
    ctx.state.dispatch('flags.set', { key: starKey(star.o.id) });
    if (cfg.star.cents > 0) ctx.state.dispatch('wallet.earn', { cents: cfg.star.cents, reason: 'star' });
    if (cfg.star.xp > 0) ctx.state.dispatch('xp.add', { player: player.index, amount: cfg.star.xp });
    const n = this.found;
    ctx.particles.emit('sparkle', star.x, star.y - 4, { count: 10 });
    ctx.particles.emit('stars', star.x, star.y - 4, { count: 6 });
    ctx.events.emit('sfx:play', { name: 'coin' });
    ctx.events.emit('star:found', { player: player.index, id: star.o.id, n, total: this.total });
    const ms = milestoneAt(cfg, n);
    if (ms) {
      if (ms.cents > 0) ctx.state.dispatch('wallet.earn', { cents: ms.cents, reason: 'star-milestone' });
      if (ms.xp > 0) for (const p of ctx.players) ctx.state.dispatch('xp.add', { player: p.index, amount: ms.xp });
      ctx.particles.celebrate?.('achievement', player.index);
      ctx.events.emit('sfx:play', { name: 'fanfare' });
      ctx.events.emit('star:milestone', { n, total: this.total, cents: ms.cents, xp: ms.xp });
    }
    star.sprite.destroy();
    star.glow.destroy();
  }

  // The district under each kid: a name on entering, a discovery the first time (for the family, whoever gets there). Two kids
  // walking together name a district once: the second one entering where the first already stands says nothing.
  watchDistrict() {
    const { ctx, cfg } = this;
    const ts = ctx.map.tileSize;
    for (const p of ctx.players) {
      if (!p.alive || p.pinned) continue;
      const d = districtAt(cfg, ctx.world.id, Math.floor(p.x / ts), Math.floor(p.y / ts));
      const id = d?.id ?? null;
      if (id === this.district[p.index]) continue;
      this.district[p.index] = id;
      if (!id) continue;
      const first = !this.flags[districtKey(id)];
      if (first) {
        ctx.state.dispatch('flags.set', { key: districtKey(id) });
        if (cfg.districtXp > 0) for (const k of ctx.players) ctx.state.dispatch('xp.add', { player: k.index, amount: cfg.districtXp });
        ctx.events.emit('explore:district', { id, n: this.districts, total: cfg.districts.length, player: p.index });
      }
      let shared = false;
      for (const k of ctx.players) if (k !== p && this.district[k.index] === id) shared = true;
      if (first || !shared) ctx.events.emit('explore:enter', { id, first, player: p.index });
    }
  }

  talk(g, player) {
    const { ctx } = this;
    player.vehicleSwapped = true; // this press is used up
    if (g.state === null) {
      if (ctx.quests.start(g.id)) ctx.events.emit('sfx:play', { name: 'phone' });
      return;
    }
    const m = this.missions.missions.find(x => x.id === g.id);
    if (g.state === 'level') {
      const rank = rankFor(this.cfg, m.minLevel ?? 1);
      ctx.events.emit('ui:toast', { key: 'explore.giver.level', params: { rank: ctx.t(`rank.${rank.id}`), level: rank.level } });
    } else if (g.state === 'requires') ctx.events.emit('ui:toast', { key: 'explore.giver.requires' });
    else if (g.state === 'phase') ctx.events.emit('ui:toast', { key: ctx.day.phase === 'school' ? 'explore.giver.school' : 'explore.giver.later' });
    else if (g.state === 'active') ctx.events.emit('ui:toast', { key: 'explore.giver.active' });
  }

  update(dt) {
    const { ctx } = this;
    if (off()) {
      if (this.wasOn !== false) { this.wasOn = false; for (const s of this.stars) { s.sprite.setVisible(false); s.glow.setVisible(false); } this.refreshGivers(); for (const l of this.labels) l.setVisible(false); }
      return;
    }
    if (this.wasOn === false) { this.wasOn = true; for (const s of this.stars) { s.sprite.setVisible(true); s.glow.setVisible(true); } this.refreshGivers(); }
    this.t += dt;
    // stars: bob, pulse and pick-up
    const r = this.cfg.pickupRadius;
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const s = this.stars[i];
      const w = Math.sin(this.t * 3 + s.phase);
      s.sprite.y = s.y - 5 + w * 1.5;
      s.glow.setAlpha(0.42 + 0.22 * Math.sin(this.t * 2.2 + s.phase));
      s.glow.rotation = this.t * 0.4 + s.phase;
      for (const p of ctx.players) {
        if (!p.alive || p.pinned) continue;
        if (Math.abs(p.x - s.x) <= r && Math.abs(p.y - s.y) <= r) { this.collect(s, p); this.stars.splice(i, 1); break; }
      }
    }
    if ((this.scan -= dt) <= 0) { this.scan = 0.25; this.watchDistrict(); }
    // givers: the mark bobs; a kid next to one gets the prompt (on wheels too: nobody should have to park first)
    for (const g of this.givers) if (g.mark.visible) g.mark.y = g.y - 22 + Math.sin(this.t * 4 + g.x) * 1.2;
    for (const p of ctx.players) {
      const label = this.labels[p.index];
      let near = null;
      if (p.alive && !p.pinned && !ctx.screens?.top()) for (const g of this.givers) {
        if (g.state !== 'done' && Math.hypot(p.x - g.x, p.y - g.y) <= g.reach) { near = g; break; }
      }
      label.setVisible(!!near);
      if (!near) continue;
      if (ctx.input.intents[p.index].interact && !p.vehicleSwapped) { label.setVisible(false); this.talk(near, p); continue; }
      label.setPosition(near.x, near.y - 34);
      const who = ctx.t(`mission.${near.id}.giver`);
      const text = `${ctx.t(`world.interact.${ctx.input.type === 'keyboard' && p.index === 1 ? 'keyboardP2' : ctx.input.type}`)} ${ctx.t('explore.giver.talk', { who })}`;
      if (label.exploreText !== text) { label.setText(text); label.exploreText = text; }
    }
  }
}
