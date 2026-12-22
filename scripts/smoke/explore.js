// Smoke scenario: exploration (hidden stars, districts, ranks, mission givers, the map marks). Registered in scripts/smoke/index.js.
// The other scenarios run with `game.exploreOff`; this one switches it on, and puts the state, the flag and the player back.
export const explore = {
  name: 'explore',
  run(game, assert, env) {
    const { step, ctx, gs, ui, player } = env;
    const ex = ctx.explore;
    const ts = ctx.map.tileSize;
    const log = [];
    const names = ['star:found', 'star:milestone', 'explore:enter', 'explore:district', 'rank:up', 'mission:started', 'ui:toast'];
    const subs = names.map(n => [n, e => log.push([n, e])]);
    for (const [n, fn] of subs) ctx.events.on(n, fn);
    const count = (n, pred = () => true) => log.filter(e => e[0] === n && pred(e[1])).length;
    const data0 = ctx.state.data;
    const home0 = { x: player.x, y: player.y };
    const go = (tx, ty, dx = 0, dy = 0) => { player.teleport((tx + 0.5) * ts + dx, (ty + 0.5) * ts + dy); gs.snapCamera(); step(3); };
    const tap = () => { step(1); env.press('jump'); };

    assert('the town holds its stars and givers, hidden while the test flag is set', !!ex && ex.stars.length === ex.total && ex.givers.length >= 7 && ex.stars.every(s => !s.sprite.visible) && ex.givers.every(g => !g.body.visible && !g.mark.visible), `${ex?.stars.length} stars, ${ex?.givers.length} givers`);
    const money0 = ctx.state.shared.money;
    const xp0 = ctx.state.players[0].xp;
    const far = ex.stars[0];
    go(far.o.x, far.o.y);
    assert('switched off, a star under the kid stays where it is', ex.stars.includes(far) && ctx.state.shared.money === money0 && count('star:found') === 0);
    player.teleport(home0.x, home0.y);
    step(2);

    // ---- on: stars
    ctx.state.replace({ ...ctx.state.data, shared: { ...ctx.state.shared, quests: { active: [], done: [] }, flags: {} }, players: ctx.state.players.map(p => ({ ...p, level: 1, xp: 0 })) });
    game.exploreOff = false;
    step(2);
    assert('switched on, stars glow and the day-one givers show a gold mark', ex.stars.every(s => s.sprite.visible) && ex.givers.filter(g => g.state === null && g.mark.visible && g.mark.texture.key === 'giver-mark').length >= 2 && ex.givers.some(g => g.state === 'level' && g.mark.texture.key === 'giver-locked'));
    const m1 = ctx.state.shared.money;
    const n0 = ex.stars.length;
    go(far.o.x, far.o.y);
    assert('walking over a star collects it: money, xp, a flag and an event', ex.stars.length === n0 - 1 && !far.sprite.active && ctx.state.shared.money === m1 + ex.cfg.star.cents && ctx.state.shared.flags[`star.${far.o.id}`] && count('star:found', e => e.n === 1 && e.total === ex.total) === 1 && ex.found === 1, `${m1} -> ${ctx.state.shared.money}`);
    const first = ex.cfg.milestones[0];
    for (let i = 1; i < first.n; i++) { const s = ex.stars[0]; go(s.o.x, s.o.y); }
    assert('the first milestone pays a bonus', ex.found === first.n && count('star:milestone', e => e.n === first.n && e.cents === first.cents) === 1, `${ex.found} found`);
    const banner = ui.hud.get('banner');
    assert('the banner shows what happened', !!banner && banner.title.visible && banner.title.text.length > 3, banner?.title.text);

    // ---- districts
    log.length = 0;
    go(50, 38);
    step(20);
    assert('entering the skatepark names the district, the first time as a discovery', count('explore:enter', e => e.id === 'skatepark') === 1 && count('explore:district', e => e.id === 'skatepark') === 1 && ctx.state.shared.flags['district.skatepark']);
    go(20, 40);
    step(20);
    go(50, 38);
    step(20);
    assert('coming back names it again without a second discovery', count('explore:enter', e => e.id === 'skatepark') === 2 && count('explore:district', e => e.id === 'skatepark') === 1);

    // ---- ranks
    log.length = 0;
    const m2 = ctx.state.shared.money;
    const need = ex.cfg.ranks[1];
    for (let i = 0; i < 400 && ctx.state.players[0].level < need.level; i++) ctx.state.dispatch('xp.add', { player: 0, amount: 10 });
    step(2);
    assert('reaching level 2 is a new rank: it pays and opens missions', ctx.state.players[0].level >= need.level && count('rank:up', e => e.rank === need.id && e.cents === need.cents && e.opens.length >= 1) === 1 && ctx.state.shared.money >= m2 + need.cents && ex.rank().id !== ex.cfg.ranks[0].id, `level ${ctx.state.players[0].level}, ${m2} -> ${ctx.state.shared.money}`);
    assert('the givers of that rank now show a gold mark', ex.givers.filter(g => g.state === null).length >= 4);

    // ---- a giver hands out a mission
    log.length = 0;
    for (const ride of gs.mountables) if (ride.isMounted(0)) ride.dismount(player);
    const g = ex.givers.find(x => x.id === 'duck-post');
    player.teleport(g.x + 14, g.y + 6);
    gs.snapCamera();
    step(3);
    assert('next to a giver the prompt shows', ex.labels[0].visible && ex.labels[0].text.length > 3, ex.labels[0].text);
    env.press('interact');
    assert('interact takes the mission: a message waits and the mark turns busy', count('mission:started', e => e.id === 'duck-post') === 1 && ui.screens.top()?.id === 'message' && g.state === 'active' && g.mark.texture.key === 'giver-busy');
    step(2);
    tap();
    step(2);
    assert('the world runs again', !ui.screens.top() && !ctx.frozen);
    const locked = ex.givers.find(x => x.state === 'level' || x.state === 'requires');
    player.teleport(locked.x + 14, locked.y + 6);
    step(3);
    env.press('interact');
    assert('a giver whose mission is not open yet says why instead', count('mission:started') === 1 && count('ui:toast', e => /^explore\.giver\./.test(e.key)) === 1 && !ui.screens.top());

    // ---- the map
    const mm = ctx.minimap;
    if (!mm.shown) env.press('map');
    step(4);
    assert('the map marks places and shows the progress line', mm.pois.length >= 4 && mm.legend.visible && mm.legend.text.includes(`${ex.found}/${ex.total}`), mm.legend.text);
    env.press('map');
    step(2);
    assert('hiding the map hides the line', !mm.shown && !mm.legend.visible);

    // ---- back
    game.exploreOff = true;
    for (const [n, fn] of subs) ctx.events.off(n, fn);
    ctx.state.replace(data0);
    ex.unloadMap(); // the stars this scenario collected stand again, as the restored save says
    ex.loadMap();
    player.teleport(home0.x, home0.y);
    gs.snapCamera();
    step(3);
    assert('switched off again, everything hides', ex.stars.every(s => !s.sprite.visible) && ex.givers.every(x => !x.mark.visible) && !ex.labels[0].visible);
  }
};
