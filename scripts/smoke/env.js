// Shared state for the smoke scenarios: boots the game from the menu, hooks the events the scenarios count
// and builds the stepping helpers. Scenarios receive the returned object as their third argument.
export function createEnv(game, h, assert, savedLang) {
  const step = n => { for (let i = 0; i < n; i++) h.stepAll(game); };
  // ---- menu -> game ----
  if (game.scene.isActive('Game')) game.scene.getScene('Game').scene.start('Menu'); else if (!game.scene.isActive('Menu')) game.scene.start('Menu');
  game.schoolEventsOff = true; // surprises in the school day (story 8.4) are switched on by the scenario that tests them
  game.pocketMoneyOff = true; // the Familienfrieden pocket money on a new morning (story 9.6) is switched on by the scenario that tests it
  game.ambienceOff = true; // the seasonal ambience (story 12.2) is switched on by the scenario that tests it
  game.fogOff = true; // the scheduled morning fog (story 16.12) is switched on by the scenario that tests it
  game.ripplesOff = true; // rain rings on the puddles (story 16.12), same
  game.sparkleOff = true; // glints on snowy roofs (story 16.19), switched on by the `season` scenario
  game.snowOff = true; // the scheduled snow of the winter school window (story 12.1) is switched on by the scenario that tests it
  game.talkOff = true; // the talk-down at levels 1-2 (story 7.5) is switched on by the scenario that tests it
  game.grownupsOff = true; // the janitor, the inspector and the neighbor dog (story 7.4) are switched on by the scenario that tests them
  game.exploreOff = true; // hidden stars, district discoveries, mission givers and rank rewards pay xp and money: the `explore` scenario switches them on
  game.splitOff = true; // the co-op split screen: the scripted co-op runs test the shared view and its tether, the `split` scenario switches it on
  game.lookoutsOff = true; // lookouts (story 7.2) are switched on by the scenario that tests them
  game.hintsOff = true; // contextual tips freeze the world until confirmed; the scripted runs switch them off (the `hints` scenario turns them on)
  for (const f of ['footstepsOff', 'dripsOff', 'petalsOff', 'leavesFallOff', 'embersOff', 'motesOff', 'glowOff']) game[f] = true; // the particle overhaul (story 16.11) is switched on by the `particles` scenario
  game.motionFxOff = true; // shake and hit-stop on bumps and hits (story 16.13) shift the seeded runs; the `motion` scenario switches them on
  game.transitionsOff = true; // door fade-outs (story 16.13) wait for the camera: scripted door requests load at once (the `motion` scenario turns them on)
  game.uiAnimOff = true; // screens ease in and out over a few frames (story 16.14); the scripted runs open and close them at once (the `uikit` scenario turns the easing on)
  game.trafficOff = true; // the scripted route runners ride the main road blind: buses only hit players in the `traffic` scenario
  step(3);
  const menu = game.scene.getScene('Menu');
  assert('menu is active', game.scene.isActive('Menu'));
  assert('menu shows a Start button', menu.children.list.some(o => o.text === game.registry.get('app').t('menu.start') || o.list?.some?.(c => c.text === game.registry.get('app').t('menu.start'))) ||
    menu.children.list.length > 4, `${menu.children.list.length} objects`);
  game.registry.get('app').quality.set('medium');
  menu.scene.start('Game'); // what the Start button does
  step(4);
  const gs = game.scene.getScene('Game');
  const ui = game.scene.getScene('UI');
  const ctx = gs.ctx;
  const hud = (id) => ui.hud.get(id);
  assert('game and UI scenes running', game.scene.isActive('Game') && game.scene.isActive('UI') && !!ctx);
  for (const id of ctx.state.cfg.vehicleIds) ctx.ownership.unlock(id, 'garage'); // the earlier scenarios mount whatever lies around; scenario `vehicles` tests the locks
  ctx.achievements.cfg.xpReward = 0; // older scenarios pin exact xp totals; the reward of an unlock is covered by check-achievements
  ctx.input.update = () => {};
  const intent = ctx.input.intent;
  intent.aim = null;
  const events = [];
  const log = n => ctx.events.on(n, e => events.push([n, e]));
  ['goal:reached', 'turf:enter', 'turf:leave', 'chase:level', 'player:caught', 'player:respawn', 'tool:fire', 'prop:hit', 'weather:changed', 'bike:bell', 'hide:enter', 'npc:react'].forEach(log);
  const count = n => events.filter(e => e[0] === n).length;
  const pools = () => [...ctx.pools.byName].map(([name, p]) => ({ name, live: p.live(), cap: p.cap }));
  const live = name => ctx.pools.byName.get(name).live();
  const player = ctx.players[0];
  const { surfaces } = ctx;
  const drive = h.makeDriver(ctx);
  const T = t => h.tilePx(ctx, t);
  const press = key => { intent[key] = true; step(1); intent[key] = false; };
  // step until cond() or max frames; returns frames used or -1
  const until = (cond, max, tick) => { for (let i = 0; i < max; i++) { tick?.(); step(1); if (cond()) return i; } return -1; };
  const inWall = () => { if (surfaces.solid(surfaces.at(player.x, player.y))) env.wallViolations++; };

  const env = { h, step, gs, ui, ctx, hud, intent, events, count, pools, live, player, surfaces, drive, T, press, until, inWall, crowd: ctx.crowd, savedLang, wallViolations: 0 };
  return env;
}
