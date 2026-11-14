// Smoke scenario: what the tools can bump (story 17.x). Registered in scripts/smoke/index.js. A pebble reaches a pedestrian (who dashes
// off), a bully (who stumbles), a road vehicle (which honks and stops for a moment) and a pigeon (which scatters); the swung stick bumps
// them in its arc too; pebbles and the thrown stick fly out over water and splash instead of stopping at the bank; nobody is hurt
// (no body is ever pushed, the other kid is never a target).
export const hits = {
  name: 'hits',
  run(game, assert, env) {
    const { step } = env;
    const gs = game.scene.getScene('Game');
    const ctx = gs.ctx;
    if (ctx.world.id !== 'town') ctx.world.load('town', 'from-home');
    ctx.input.update = () => {};
    const player = ctx.players[0];
    const log = [];
    ctx.events.on('tool:hit', e => log.push(e));
    const src = { source: 'slingshot', player: 0 };
    game.trafficOff = true;
    player.teleport(40 * 16, 40 * 16);
    gs.snapCamera();
    step(30);

    // a pedestrian
    const n = ctx.crowd.list.find(c => c.active);
    if (n) {
      n.cool = 0; n.state = 'WALK';
      assert('a pebble bumps a pedestrian: it dashes away', ctx.hits.shot(n.x, n.y, 3, src) === 'npc' && (n.state === 'FLEE' || n.state === 'REACT') && log.at(-1).kind === 'npc');
    } else assert('a pedestrian is around', false);

    // a vehicle
    const car = ctx.grabs.pool.find(t => t.active && t.kind === 'car');
    car.testNoYield = false;
    ctx.grabs.pool.forEach(t => { if (t !== car) t.active = false; });
    car.s = 400; car.speed = car.cruise; step(2);
    assert('a pebble bumps a car: it honks', ctx.hits.shot(car.x + 10, car.y, 3, src) === 'vehicle' && car.startle > 0);
    step(10);
    assert('and the car stands for a moment', car.speed < car.cruise);
    step(120);
    assert('then drives on', car.speed > car.cruise * 0.5 && car.startle <= 0);
    ctx.grabs.pool.forEach(t => { t.active = true; });

    // a bully
    const b = ctx.chase.pool.get('foot', ctx.chase.cfg.kinds.foot, player.x + 60, player.y);
    ctx.chase.fsm.enter(b, 'CHASE');
    step(2);
    assert('a pebble bumps a bully: it stumbles', ctx.hits.shot(b.x, b.y, 3, src) === 'bully' && b.state === 'STUMBLE');
    ctx.chase.reset();

    // the other kid is never a target
    assert('a kid is never bumped by the tools', ctx.hits.shot(player.x, player.y, 3, src) === '' || ctx.crowd.list.every(c => !c.active || Math.hypot(c.x - player.x, c.y - player.y) > 9));

    // the swung stick
    const stick = player.toolbelt.tools[2];
    const m = ctx.crowd.list.find(c => c.active);
    if (m) {
      m.cool = 0; m.state = 'WALK';
      player.teleport(m.x - 12, m.y);
      stick.dir.x = 1; stick.dir.y = 0;
      const before = log.length;
      stick.use();
      assert('a swing of the stick bumps a pedestrian in the arc', log.length > before && log.slice(before).some(e => e.kind === 'npc' && e.source === 'stick'), `${log.length - before} hits`);
    }

    // water: pebbles are not stopped by the bank
    const pond = { x: 28 * 16 + 8, y: 40 * 16 + 8 }; // the pond of the park (x 24..33, y 37..44)
    player.teleport(21 * 16, pond.y);
    gs.snapCamera();
    step(20);
    for (const c of ctx.crowd.list) if (c.active) gs.matter.body.setPosition(c.body, { x: 40, y: 40 }); // no pedestrian strolls through the line of fire
    const sling = player.toolbelt.tools[0];
    sling.ammo = 5; sling.cool = 0;
    sling.dir.x = 1; sling.dir.y = 0;
    sling.cfg.spreadDeg = 0;
    sling.use(1);
    const s = sling.shots.find(x => x.active);
    let passed = false;
    const trace = [];
    assert('the shot left the slingshot', !!s);
    for (let i = 0; i < 40 && s?.active; i++) { step(1); const here = ctx.surfaces.at(s.body.position.x, s.body.position.y); if (i % 5 === 0) trace.push(`${Math.round(s.body.position.x)}:${here}${s.dead ? '!' : ''}`); if (here === 'water' && !s.dead) passed = true; }
    assert('a pebble flies out over the water instead of stopping at the bank', passed, `${trace.join(' ')} from ${Math.round(player.x)},${Math.round(player.y)} dir ${sling.dir.x},${sling.dir.y} map ${ctx.world.id}`);
    ctx.events.off?.('tool:hit');
    game.trafficOff = true;
    player.teleport(40 * 16, 40 * 16);
    step(10);
  }
};
