import { HitTargets } from '../tools/HitTargets.js';
import { WorldText } from '../render/WorldText.js';
import { Pools } from '../entities/pools.js';
import { Surfaces } from '../physics/surfaces.js';
import { WallStreamer } from '../physics/WallStreamer.js';
import { Input } from '../ui/input.js';
import { Bikes } from '../entities/Bike.js';
import { Skateboards } from '../entities/Skateboards.js';
import { Skates } from '../entities/Skates.js';
import { GrabTargets } from '../entities/GrabTargets.js';
import { Traffic } from '../entities/Traffic.js';
import { Ownership } from '../vehicles/Ownership.js';
import { Parking } from '../entities/Parking.js';
import { BikeTheft } from '../entities/BikeTheft.js';
import { Garage } from '../entities/Garage.js';
import { TrickSystem } from '../vehicles/TrickSystem.js';
import { Player } from '../entities/Player.js';
import { installPlayers, startPlayers } from '../entities/players.js';
import { PlayerMarkers } from '../entities/PlayerMarkers.js';
import { CameraRig } from '../camera/CameraRig.js';
import { makeViews, setView } from '../camera/views.js';
import { Motion } from '../camera/Motion.js';
import { stepLookAhead } from '../camera/motionMath.js';
import { PlayerMotion } from '../entities/PlayerMotion.js';
import { LightPool } from '../render/lightMath.js';
import { LightMap } from '../render/LightMap.js';
import { StreetLights } from '../render/StreetLights.js';
import { Shadows } from '../render/Shadows.js';
import { Vegetation } from '../render/Vegetation.js';
import { Buildings } from '../render/Buildings.js';
import { StreetProps } from '../render/StreetProps.js';
import { Interiors } from '../render/Interiors.js';
import { Atmosphere } from '../render/Atmosphere.js';
import { Season } from '../render/Season.js';
import { Water } from '../render/Water.js';
import { PostFx } from '../render/PostFx.js';
import { installCulling, installDepthSort, updateFarCull } from '../render/Culling.js';
import { Zones } from '../entities/Zones.js';
import { Doors } from '../entities/Doors.js';
import { World } from '../services/World.js';
import { Wind } from '../physics/Wind.js';
import { DayClock } from '../services/DayClock.js';
import { Weather } from '../physics/Weather.js';
import { ParticleHub } from '../particles/ParticleHub.js';
import { Props } from '../entities/Prop.js';
import { NeighborDogs } from '../entities/NeighborDogs.js';
import { Flags } from '../entities/Flag.js';
import { Park } from '../entities/Park.js';
import { ChaseDirector } from '../ai/ChaseDirector.js';
import { Caught } from '../entities/Caught.js';
import { DefenseController } from '../defense/DefenseController.js';
import { Karate } from '../defense/Karate.js';
import { Dojo } from '../entities/Dojo.js';
import { BeltTags } from '../entities/BeltTags.js';
import { ToolBelt } from '../tools/ToolBelt.js';
import { AmmoPickups } from '../entities/AmmoPickups.js';
import { LootDrops } from '../entities/LootDrops.js';
import { Bushes } from '../entities/Bushes.js';
import { Doorbells } from '../entities/Doorbells.js';
import { Pinata } from '../entities/Pinata.js';
import { Balloons } from '../entities/Balloons.js';
import { CrowdDirector } from '../ai/CrowdDirector.js';
import { Characters } from '../characters/Characters.js';
import { LearningEngine } from '../learning/LearningEngine.js';
import { Grades } from '../grading/Grades.js';
import { Minigames } from '../minigames/Minigames.js';
import { School } from '../entities/School.js';
import { Commute } from '../entities/Commute.js';
import { Shops } from '../entities/Shops.js';
import { Explore } from '../entities/Explore.js';
import { Quests } from '../entities/Quests.js';
import { DayFlow } from '../entities/DayFlow.js';
import { Progress } from '../characters/Progress.js';
import { Stickers } from '../services/stickers.js';
import { Achievements } from '../services/achievements.js';
import { PlayTime } from '../services/PlayTime.js';
import { Activities } from '../entities/Activities.js';
import { Phone } from '../entities/Phone.js';
import { Lookouts } from '../entities/Lookouts.js';
import { Grownups } from '../entities/Grownups.js';
import { TalkDown } from '../entities/TalkDown.js';
import { Audio } from '../services/Audio.js';
import { Music } from '../services/Music.js';
import { Critters } from '../entities/Critters.js';
import { Cosmetics } from '../entities/Cosmetics.js';
import { Home } from '../entities/Home.js';
import { morningStartMap } from '../services/Morning.js';
import { StreetRides } from '../entities/StreetRides.js';
import { PlayObjects } from '../entities/PlayObjects.js';

const STEP_MS = 1000 / 60; // Matter's fixed timestep (AD-14); MovementController assumes it too
const STEP_SLACK = 0.95; // a frame that arrives a hair early (vsync jitter) still gets its step
const MAX_BACKLOG = 3 * STEP_MS;
const SNAP_RANGE = 0.03; // zoom distance from an integer over which the camera blends from sub-pixel to pixel-snapped

export class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  // Optional start config { players: [{ character, vehicle }] } (tests, menu); without it the saved state decides (coop flag).
  init(data) { this.startOverride = data?.players ?? null; }

  create() {
    const cache = this.cache.json;
    const index = this.registry.get('mapIndex');
    const maps = Object.fromEntries(index.maps.map(m => [m.id, cache.get(`map-${m.id}`)]));
    // AD-2: one ctx, created once, handed to every system.
    const { events, i18n, t, quality, res, state, saves } = this.registry.get('app');
    saves.attach(); // the previous run removed every listener of the shared emitter, including the autosave on phase:ended
    const startMap = morningStartMap(index, maps, saves, state.shared.clock);
    const map = maps[startMap];
    const ts = map.tileSize;
    const ctx = {
      events,
      i18n,
      t,
      quality,
      state, // AD-16: saved data, changed only through state.dispatch
      saves, // save slots (save/load/delete/list)
      res, // render scale: world units stay the same, textures are drawn `res.scale` times finer (AD-14)
      pools: new Pools(),
      swingTargets: {}, // the stick's object targets by kind (story 6.2): each system registers itself with `items` and `locate`
      map,
      surfaces: new Surfaces(map, cache.get('surfaces')),
      views: makeViews() // what the players see (camera/views.js): one rectangle, two while a co-op pair is split
    };
    ctx.splitAllowed = () => !ctx.map.indoor && !window.SCHULWEG_GAME?.splitOff; // indoors and in the scripted runs the pair shares one view
    quality.setEffects(state.shared.flags.effects); // story 16.15: the slot's saved Effekte mode (none saved: the device's own stays)
    const inputCfg = cache.get('input');
    installPlayers(ctx, inputCfg.maxPlayers); // AD-18: ctx.players, helpers and the deprecated ctx.player alias
    ctx.input = new Input(this, events, inputCfg, ctx.players);
    ctx.ownership = new Ownership(ctx); // CAP-16: owned vehicles; Player.setVehicle asks it
    ctx.characters = new Characters(ctx, cache.get('characters'), cache.get('attr-growth'), cache.get('vehicles')); // CAP-12
    const topicFiles = cache.get('learning-index').topics.map(({ grade, topic }) => cache.get(`learning-${grade}-${topic}`));
    ctx.learning = new LearningEngine(ctx, cache.get('learning'), topicFiles, cache.get('learning-reactions')); // AD-19
    if (window.SCHULWEG_GAME) window.SCHULWEG_GAME.learning = ctx.learning;
    ctx.grades = new Grades(ctx, { grading: cache.get('grading'), kopfnoten: cache.get('kopfnoten'), comments: cache.get('teacher-comments'), parents: cache.get('parent-reactions') }, { de: cache.get('de'), en: cache.get('en') }); // AD-20 / CAP-8
    if (window.SCHULWEG_GAME) window.SCHULWEG_GAME.grades = ctx.grades;
    ctx.minigames = new Minigames(this, ctx, cache.get('minigames')); // AD-20
    this.ctx = ctx;

    new Motion(ctx, cache.get('motion'), this.game); // story 16.13: reducedMotion, camera shake and hit-stop presets
    new World(this, ctx, index, maps).start(startMap); // AD-28: ground, walls and ctx.map of the first map

    // map objects are in tile coordinates
    const spawn = map.objects.find(o => o.type === 'spawn' && o.id === 'player');
    this.toolCfg = cache.get('tool');
    this.zoomCfg = cache.get('camera');
    this.worldText = new WorldText(this, ctx.res.scale * this.zoomCfg.max); // story 17.x: labels keep their screen size when zoomed out
    this.cfgMotion = cache.get('motion');
    const starters = startPlayers(state.shared, state.players, ctx.maxPlayers, this.startOverride);
    const offsets = starters.length > 1 ? this.zoomCfg.coop.spawnOffsets : [[0, 0]];
    for (const s of starters) {
      if (s.character !== state.players[s.index].character) state.dispatch('player.setCharacter', { player: s.index, character: s.character });
      const p = this.addPlayer((spawn.x + 0.5) * ts + offsets[s.index][0], (spawn.y + 0.5) * ts + offsets[s.index][1]);
      if (s.vehicle) p.startVehicle = s.vehicle;
    }
    this.street = new StreetRides(this, ctx);
    this.bikes = new Bikes(this, ctx);
    this.skateboards = new Skateboards(this, ctx, this.bikes);
    this.skates = new Skates(this, ctx, this.bikes);
    this.scooters = new Skateboards(this, ctx, this.bikes, { id: 'scooter', object: 'scooter', texture: 'scooter' });
    this.rollerblades = new Skates(this, ctx, this.bikes, { id: 'rollerblades', object: 'rollerblades', texture: 'rollerblades' });
    this.rollers = [this.skateboards, this.skates, this.scooters, this.rollerblades];
    this.mountables = [this.bikes, ...this.rollers];
    this.street.services = this.mountables;
    for (const service of this.rollers) service.rivals = this.mountables.filter(s => s !== service);
    this.parking = new Parking(this, ctx, cache.get('theft'), this.mountables); // story 5.5: racks, locks, padlocks
    this.grabs = new GrabTargets(this, ctx, cache.get('routes'), cache.get('grab')); // AD-23: before the first mount, Skates asks it
    this.traffic = new Traffic(this, ctx, cache.get('traffic'), [this.grabs], this.mountables, this.parking); // story 5.6: moving buses hit players
    this.hits = new HitTargets(ctx, cache.get('tool').hits, cache.get('karate').stumble); // story 17.x: what pebbles and sticks can bump
    this.tricks = new TrickSystem(this, ctx, cache.get('tricks'), this.rollers); // AD-23
    for (const p of ctx.players) {
      if (startMap === 'home') p.deferredStartVehicle = true;
      else this.mountStartVehicle(p);
    }
    events.on('world:enter', e => {
      if (e.map !== 'town') return;
      for (const p of ctx.players) if (p.deferredStartVehicle) {
        p.deferredStartVehicle = false;
        this.mountStartVehicle(p);
      }
    });
    ctx.frozen = false; // true while the caught frame or a freezing screen is up: the world stands still, UIScene keeps running
    this.caughtFrozen = false;
    this.zones = new Zones(this, ctx);
    ctx.zones = this.zones;
    this.doors = new Doors(this, ctx);
    const wcfg = cache.get('weather');
    ctx.wind = new Wind(wcfg.wind);
    ctx.day = new DayClock(ctx, cache.get('day')); // AD-17: before Weather, which reads its schedule
    ctx.lights = new LightPool(cache.get('lighting').poolCap); // AD-31: systems add/move/release light handles here
    ctx.weather = new Weather(this, ctx, wcfg.weather);
    ctx.particles = new ParticleHub(this, ctx, cache.get('particles'));
    this.props = new Props(this, ctx, cache.get('props'));
    this.play = new PlayObjects(this, ctx, cache.get('play-objects'));
    this.ammo = new AmmoPickups(this, ctx, cache.get('tool'));
    const stickWorld = cache.get('stick-world'); // story 6.2: what the stick, and the slingshot's balloons, play with
    this.loot = new LootDrops(this, ctx, stickWorld, cache.get('tool'));
    this.bushes = new Bushes(this, ctx, stickWorld);
    this.doorbells = new Doorbells(this, ctx, stickWorld, cache.get('neighbors'));
    this.pinata = new Pinata(this, ctx, stickWorld);
    this.balloons = new Balloons(this, ctx, stickWorld);
    this.dogs = new NeighborDogs(this, ctx, cache.get('dogs')); // story 6.1: free dogs that fetch thrown sticks
    this.flags = new Flags(this, ctx, wcfg.flag);
    this.park = new Park(this, ctx, cache.get('park')); // story 5.4: skatepark art and hint signs
    this.chase = new ChaseDirector(this, ctx, cache.get('chase'), cache.get('vehicles'));
    this.defense = new DefenseController(this, ctx, cache.get('karate')); // story 6.3: block, dodge, Kiai; the chase director asks it before a catch
    this.karate = new Karate(ctx, cache.get('karate')); // story 6.4: belts, training points and the daily limit (ctx.karate)
    this.dojo = new Dojo(this, ctx, cache.get('karate')); // the dojo building in the town, the sensei and the belt rack inside
    this.school = new School(this, ctx, cache.get('timetable'), cache.get('minigames').minigames, cache.get('school-events'));
    this.home = new Home(this, ctx, cache.get('morning'));
    this.commute = new Commute(this, ctx, cache.get('commute')); // story 8.2: the bell, the tram, pickups
    this.shops = new Shops(this, ctx, cache.get('shop'), cache.get('input')); // story 10.1: the market shops and the bakery
    this.cosmetics = new Cosmetics(this, ctx); // story 10.1: hats and rings the players wear
    this.quests = new Quests(this, ctx, cache.get('missions'), cache.get('input')); // story 9.1: missions, phone booths, the objective
    this.dayFlow = new DayFlow(this, ctx, cache.get('dayflow'), cache.get('input')); // story 8.5: the gate, the ride home, bedtime
    this.progress = new Progress(ctx, cache.get('xp')); // story 10.2: xp for activities, level-up celebration
    this.stickers = new Stickers(ctx, cache.get('stickers')); // story 10.3: the sticker collection
    this.achievements = new Achievements(ctx, cache.get('achievements')); // story 10.4: achievements and daily streaks
    this.explore = new Explore(this, ctx, cache.get('explore'), cache.get('missions')); // hidden stars, districts, mission givers, ranks
    this.activities = new Activities(this, ctx, cache.get('activities'), cache.get('input')); // story 9.2: the Pfand machine and the bakery counter
    this.lookouts = new Lookouts(this, ctx); // story 7.2
    this.critters = new Critters(this, ctx, cache.get('critters')); // story 12.5
    this.grownups = new Grownups(this, ctx, cache.get('grownups')); // story 7.4
    this.talkdown = new TalkDown(this, ctx); // story 7.5
    this.audio = new Audio(ctx, cache.get('audio')); // story 13.1
    this.music = new Music(ctx, cache.get('music'), this.audio); // stories 13.2 and 13.3
    this.phone = new Phone(this, ctx, cache.get('phone')); // story 11.3
    this.playTime = new PlayTime(ctx, minutes => ctx.quests.show(ctx.t('parent.reminder.title'), [ctx.t('parent.reminder.body', { n: minutes })])); // story 11.4: the break reminder
    this.beltTags = new BeltTags(this, ctx, cache.get('karate'));
    this.garage = new Garage(this, ctx);
    this.caught = new Caught(this, ctx, cache.get('chase').caught, this.mountables);
    this.theft = new BikeTheft(this, ctx, cache.get('theft'), this.bikes, this.parking, cache.get('vehicles')); // needs the chase director's spawns and paths
    this.look = { x: 0, y: 0 }; // eased camera look-ahead offset (story 16.13)
    this.rig = new CameraRig(ctx, this.zoomCfg); // AD-18: focus, fit zoom and tether of all players
    this.motion = new PlayerMotion(this, ctx, cache.get('motion')); // story 16.13: stride frames, bob, breathing, squash
    this.markers = new PlayerMarkers(this, ctx, this.zoomCfg.coop);
    this.streamer = new WallStreamer(this, ctx, cache.get('quality').wallRadius);

    // Own camera follow (see followCamera). The base zoom is the render scale, so the view still
    // covers the same world area as at 480x270; the speed zoom (camera.json) multiplies it.
    const cam = this.cameras.main;
    cam.setZoom(res.scale * this.zoomCfg.max);
    installCulling(); // story 16.15: images far outside the view are not batched
    cam.cullOffscreen = true;
    installDepthSort(this.children); // a few moving things re-sort 3000 objects every frame: do it in one pass
    // Phaser floors the scroll of a roundPixels camera to whole world pixels in preRender (2 screen pixels
    // at zoom 2). followCamera snaps to screen pixels itself, so that floor is skipped here; sprites are
    // rounded to pixels only at an exactly integer zoom.
    const preRender = cam.preRender;
    cam.preRender = function () {
      this.roundPixels = false;
      preRender.call(this);
      this.roundPixels = true;
      this.renderRoundPixels = Number.isInteger(this.zoomX) && Number.isInteger(this.zoomY);
    };
    this.zoomGoal = cam.zoom;
    this.zoomVel = 0;
    this.focus = this.rig.focus;
    this.viewB = { camX: 0, camY: 0, camOutX: 0, camOutY: 0, shX: 0, shY: 0 }; // the second kid's half while the pair is split
    this.split = false;
    this.viewStale = false;
    // Split screen: the one camera is drawn twice, left half on the first kid, right half on the second. Between the two
    // passes everything that follows the view (light map, haze, snow, rain) is put on the second view (resyncView).
    const cams = this.cameras;
    const renderCams = (cams.renderOnce ??= cams.render); // the camera manager outlives a scene restart: always wrap the original
    cams.render = (renderer, displayList) => {
      if (this.split && this.viewStale) { this.resyncView(); this.viewStale = false; } // a paused frame: nothing has put the first view back
      renderCams.call(cams, renderer, displayList);
      if (!this.split) return;
      this.showView(1);
      renderCams.call(cams, renderer, displayList);
      this.showView(0);
      this.viewStale = true;
    };
    this.snapCamera();
    this.postFx = new PostFx(this, ctx, cache.get('postfx')); // AD-31: bloom, grade and vignette on the world camera
    this.lightMap = new LightMap(this, ctx, cache.get('lighting'), this.postFx, cache.get('interiors'));
    this.streetLights = new StreetLights(this, ctx, cache.get('lighting'), this.lightMap); // story 16.3: lamps, signs, headlights
    this.shadows = new Shadows(this, ctx, cache.get('lighting'), this.lightMap); // story 16.4: cast shadows baked per map
    this.vegetation = new Vegetation(this, ctx, cache.get('vegetation')); // story 16.6: tree crowns, hedges, wind sway, fade under a crown
    this.buildings = new Buildings(this, ctx, cache.get('buildings'), this.lightMap); // story 16.7: eaves, chimneys, awnings, lit windows
    this.streetProps = new StreetProps(this, ctx, cache.get('street')); // story 16.9: planters, bollards, hydrants, bins, bikes, signs, kiosk
    this.interiors = new Interiors(this, ctx, cache.get('interiors'), this.lightMap); // story 16.10: furniture, ceiling lamps, window light
    this.water = new Water(this, ctx, cache.get('water')); // story 16.8: organic shores, water shader or looping frames, reflections
    this.atmosphere = new Atmosphere(this, ctx, cache.get('atmosphere'), this.postFx, this.lightMap, this.streetLights); // story 16.12: haze, cloud shadows, wet ground, reflections, ripples
    this.season = new Season(this, ctx, cache.get('season'), this.postFx, this.lightMap, this.vegetation); // story 16.19: snow cover, frost, heat shimmer, god rays
    this.crowd = new CrowdDirector(this, ctx, cache.get('npcs')); // after the camera: it prefills the view

    // UIScene asks for pause (a freezing screen is open) / quit through events; the world is only changed here.
    this.paused = false;
    this.physAcc = 0;
    events.on('game:pause', () => this.setPaused(true));
    events.on('game:resume', () => this.setPaused(false));
    events.on('game:quit', () => this.scene.start('Menu'));
    ctx.day.start();
    if (window.SCHULWEG_GAME) { // ?debug and ?bench
      window.SCHULWEG_GAME.addPlayer = () => this.addDebugPlayer();
      window.SCHULWEG_GAME.spawnDog = (x, y, state) => ctx.dogs.spawn(x, y, state); // a free dog (CHASE by default)
      window.SCHULWEG_GAME.startMinigame = (id, opts) => ctx.minigames.start(id, opts); // resolves with the result (AD-20)
      window.SCHULWEG_GAME.setCoop = (on) => { state.dispatch('coop.set', { on }); this.scene.restart(); }; // restarts the run with or without the second player
    }
    this.scene.launch('UI', { ctx });
    this.events.once('shutdown', () => {
      this.scene.stop('UI');
      this.music.destroy();
      this.audio.destroy();
      events.removeAllListeners(); // the shared emitter outlives this run; menu re-subscribes in create
    });
  }

  // Creates the next player (ctx.players[index], its intent is ctx.input.intents[index]) with its own tool belt.
  // The game starts with the players of the state (one unless co-op is on); SCHULWEG_GAME.addPlayer() (?debug) adds a second to a running one-player game.
  addPlayer(x, y) {
    const { ctx } = this;
    const index = ctx.players.length;
    const player = new Player(this, ctx, index, x, y, this.cache.json.get('vehicles'), 'foot');
    ctx.players.push(player);
    player.toolbelt = new ToolBelt(this, ctx, this.toolCfg, player);
    ctx.characters.apply(player);
    return player;
  }

  // The character's start vehicle (it is always owned); anything but the bike, the skateboard and the skates means on foot.
  mountStartVehicle(player) {
    this.ctx.ownership.unlock(player.startVehicle, 'start');
    if (player.startVehicle === 'bike') this.bikes.giveBike(player);
    else if (player.startVehicle === 'skateboard') this.skateboards.giveBoard(player);
    else if (player.startVehicle === 'skates') this.skates.giveBoard(player);
  }

  // Debug helper behind SCHULWEG_GAME.addPlayer(): a second player at the first one's position, driven by
  // the player-2 intent (arrow keys, right Ctrl / Shift, Enter, , . and Numpad0, or the first gamepad).
  addDebugPlayer() {
    const { players, maxPlayers } = this.ctx;
    if (players.length >= maxPlayers) return null;
    const p = this.addPlayer(players[0].x, players[0].y);
    this.mountStartVehicle(p);
    return p;
  }

  // Puts the camera on the players at once (start, map switch) instead of easing towards them.
  snapCamera() {
    this.rig.update(0);
    this.look.x = this.look.y = 0;
    this.camX = this.camOutX = this.focus.x;
    this.camY = this.camOutY = this.focus.y;
    this.shX = this.shY = 0;
    this.viewB.camX = this.viewB.camOutX = NaN; // the second half snaps too
    this.followCamera(1);
    this.cameras.main.preRender(); // worldView, which prop culling and the crowd's first fill read
  }

  // Zoom (story 17.x). On the Medium and High tiers (render scale 2) the camera rests on exact integer zoom stops (data/camera.json
  // `ladder`): fast riding eases out to the second stop and back, and at both stops the 2x textures map 1:1 or as an exact 2x2
  // box onto the screen, so the world is as crisp zoomed out as it is standing still (a continuous zoom sits between the stops
  // and smears every texture). The stop changes with hysteresis: out after `holdOut` s above `outAbove` px/s, back in after
  // `holdIn` s below `inBelow`. On Low (render scale 1) the zoom follows real speed continuously (1.0 standing .. 0.6 at top
  // speed) times the render scale, as before: the speed is low-passed with a small dead band, the zoom itself is a critically
  // damped spring with a maximum rate, so it neither pops nor overshoots. Either way the fit zoom of the co-op rig also has to hold.
  // Only the main camera zooms; UIScene has its own camera.
  updateZoom(dt) {
    const z = this.zoomCfg;
    const scale = this.ctx.res.scale;
    const ladder = z.ladder && scale >= 2 ? z.ladder : null;
    let raw;
    if (ladder) {
      raw = this.ladderStop(ladder, dt) * scale;
      this.zoomGoal = raw;
    } else {
      const t = Math.min(1, this.focus.speed / z.speedForMin);
      raw = Math.min(z.max + (z.min - z.max) * t, this.focus.zoomCap) * scale; // the fit zoom of the rig also has to hold (one player: no cap)
      if (raw >= z.max * scale || raw <= z.min * scale || Math.abs(raw - this.zoomGoal) > z.deadband * scale) this.zoomGoal = raw;
    }
    const cam = this.cameras.main;
    const err = this.zoomGoal - cam.zoom;
    if (Math.abs(err) < 1e-4 * scale && Math.abs(this.zoomVel) < 1e-3 * scale) {
      this.zoomVel = 0;
      if (err) cam.setZoom(this.zoomGoal);
      return;
    }
    const w = ladder ? ladder.smooth : z.smooth;
    const max = (ladder ? ladder.maxRate : z.maxRate) * scale;
    const n = Math.ceil(dt / 0.01); // substeps keep the spring stable on slow frames
    const h = dt / n;
    let zoom = cam.zoom;
    for (let i = 0; i < n; i++) {
      this.zoomVel += (w * w * (this.zoomGoal - zoom) - 2 * w * this.zoomVel) * h;
      this.zoomVel = Phaser.Math.Clamp(this.zoomVel, -max, max);
      zoom += this.zoomVel * h;
    }
    cam.setZoom(zoom);
  }

  // The zoom stop (config units, 1 = standing still) the ladder wants this frame; `this.zoomOut` is the stop chosen by speed.
  ladderStop(ladder, dt) {
    if (this.ctx.coop.split) return this.zoomCfg.coop.split.zoom; // the halves are narrow: they stay zoomed out
    const speed = this.focus.speed;
    const toward = this.zoomOut ? speed < ladder.inBelow : speed > ladder.outAbove;
    this.zoomHold = toward ? (this.zoomHold ?? 0) + dt : 0;
    if (this.zoomHold >= (this.zoomOut ? ladder.holdIn : ladder.holdOut)) { this.zoomOut = !this.zoomOut; this.zoomHold = 0; }
    const steps = ladder.steps;
    const want = this.zoomOut ? steps[steps.length - 1] : steps[0];
    const cap = this.focus.zoomCap; // co-op: the largest stop that still keeps everyone in view
    return want <= cap ? want : (steps.find(step => step <= cap) ?? steps[steps.length - 1]);
  }

  // Eased follow of the player, in place of Phaser's startFollow: that one floors the scroll to whole
  // *world* pixels, which at a base zoom of 2 would move the view in 2-screen-pixel jumps. The view
  // centre is snapped to whole *screen* pixels only while the zoom is (almost) an integer, where
  // sprites are rounded too and pixel art has to stay crisp; between integers it is left sub-pixel so
  // nothing jumps against the filtered textures, and the two blend over a small zoom range.
  // Something else moving the camera (respawn, test teleports) is picked up instead of eased towards.
  // Split screen: the first kid's view is the camera itself (left half), the second kid's lives in `viewB` and is put on the
  // camera only for its render pass (showView).
  followCamera(dt) {
    const cam = this.cameras.main;
    const split = this.ctx.coop.split;
    if (split !== this.split) { // the pair split up or met again: the viewport changes and both views jump to their kids
      this.split = split;
      cam.setViewport(0, 0, split ? this.ctx.res.renderW / 2 : this.ctx.res.renderW, this.ctx.res.renderH);
      this.viewB.camX = NaN;
      this.camOutX = NaN; // read as "something else moved the camera" below
      this.ctx.events.emit('coop:split', { on: split });
      dt = 1;
    }
    if (split) {
      const [a, b] = this.ctx.players;
      this.follow(this, a.x, a.y, dt, true);
      this.follow(this.viewB, b.x, b.y, Number.isNaN(this.viewB.camX) ? 1 : dt, false);
    } else this.follow(this, this.focus.x + this.look.x, this.focus.y + this.look.y, dt, true);
    const z = cam.zoom;
    const v = this.ctx.views;
    v.split = split;
    v.n = split ? 2 : 1;
    const hw = cam.width / z / 2;
    const hh = cam.height / z / 2;
    // One shared view is the camera's own rectangle as of its last render, which is what every system read before there
    // were views (the seeded test runs depend on it); the two halves of a split are known here and now.
    if (split) setView(v.a, this.camOutX + this.shX, this.camOutY + this.shY, hw, hh);
    else setView(v.a, cam.worldView.centerX, cam.worldView.centerY, cam.worldView.width / 2, cam.worldView.height / 2);
    if (split) setView(v.b, this.viewB.camOutX + this.viewB.shX, this.viewB.camOutY + this.viewB.shY, hw, hh);
  }

  // Puts the camera on one of the two views of a split screen (0: left, the first kid; 1: right, the second).
  showView(i) {
    const cam = this.cameras.main;
    const s = i ? this.viewB : this;
    cam.setPosition(i ? cam.width : 0, 0);
    cam.setScroll(s.camOutX + s.shX - cam.width / 2, s.camOutY + s.shY - cam.height / 2);
    cam.preRender(); // worldView and midPoint follow at once: the systems read them before the next render
    if (i) this.resyncView();
  }

  // What follows the view is put where the camera is now, without time passing.
  resyncView() {
    this.ctx.weather.update(0);
    this.lightMap.update(0);
    this.interiors.update(0);
    this.atmosphere.update(0);
    this.season.update(0);
  }

  // One view (`s`: the scene itself for the camera, or viewB) eases towards (tx, ty); `apply` writes it to the camera.
  follow(s, tx, ty, dt, apply) {
    const cam = this.cameras.main;
    const hw = cam.width / 2;
    const hh = cam.height / 2;
    if (Number.isNaN(s.camX) || Number.isNaN(s.camOutX)) { s.camX = tx; s.camY = ty; s.shX = s.shY = 0; }
    else if (apply && (Math.abs(cam.scrollX + hw - s.camOutX - s.shX) > 0.01 || Math.abs(cam.scrollY + hh - s.camOutY - s.shY) > 0.01)) {
      s.camX = cam.scrollX + hw;
      s.camY = cam.scrollY + hh;
    }
    const k = 1 - Math.pow(1 - this.zoomCfg.follow, dt * 60);
    s.camX += (tx - s.camX) * k;
    s.camY += (ty - s.camY) * k;
    const z = cam.zoom;
    const vw = cam.width / z / 2; // half of the visible world, so the view stays inside the map
    const vh = cam.height / z / 2;
    const cx = this.worldW > vw * 2 ? Phaser.Math.Clamp(s.camX, vw, this.worldW - vw) : this.worldW / 2;
    const cy = this.worldH > vh * 2 ? Phaser.Math.Clamp(s.camY, vh, this.worldH - vh) : this.worldH / 2;
    const snap = Phaser.Math.Clamp(1 - Math.abs(z - Math.round(z)) / SNAP_RANGE, 0, 1);
    s.camOutX = cx + (Math.round(cx * z) / z - cx) * snap;
    s.camOutY = cy + (Math.round(cy * z) / z - cy) * snap;
    // whole base px, added after the snap so the shake stays pixel-crisp; the view still stays inside the map
    s.shX = this.worldW > vw * 2 ? Phaser.Math.Clamp(s.camOutX + this.ctx.motion.shakeX, vw, this.worldW - vw) - s.camOutX : 0;
    s.shY = this.worldH > vh * 2 ? Phaser.Math.Clamp(s.camOutY + this.ctx.motion.shakeY, vh, this.worldH - vh) - s.camOutY : 0;
    if (apply) cam.setScroll(s.camOutX + s.shX - hw, s.camOutY + s.shY - hh);
  }

  setPaused(on) {
    this.paused = on;
    this.syncWorld();
  }

  freeze(on) {
    this.caughtFrozen = on;
    this.syncWorld();
  }

  syncWorld() {
    this.ctx.frozen = this.paused || this.caughtFrozen;
    if (this.ctx.frozen) this.matter.world.pause(); else this.matter.world.resume();
  }

  // Fixed-step Matter without the library runner (its frame-delta smoothing sorted and sliced a
  // 100-entry history every frame). Slow frames catch up with at most 3 steps; 120 Hz screens step every other frame.
  stepPhysics(delta) {
    const world = this.matter.world;
    if (!world.enabled) { this.physAcc = 0; return; }
    this.physAcc = Math.min(this.physAcc + delta, MAX_BACKLOG);
    while (this.physAcc >= STEP_MS * STEP_SLACK) {
      world.step(STEP_MS);
      this.physAcc = Math.max(0, this.physAcc - STEP_MS);
    }
  }

  update(time, delta) {
    const real = Math.min(delta, 50) / 1000;
    const scale = this.ctx.motion.timeScale(real); // a hit-stop slows the world for a few frames (story 16.13)
    const dt = real * scale;
    delta *= scale;
    this.ctx.input.update();
    if (this.paused) { this.ctx.world.tickFade(real); return; } // a fade started behind a screen still ends
    this.ctx.motion.update(real);
    this.ctx.world.update(real);
    this.stepPhysics(delta);
    if (this.ctx.input.intent.weather) this.ctx.weather.toggle(); // global intents come from P1 only
    if (this.ctx.input.intent.map) this.ctx.minimap?.toggle(); // story 11.2
    if (this.ctx.input.intent.phone) this.ctx.phone?.toggle(); // story 11.3

    this.ctx.day.update(dt);
    this.ctx.wind.update(dt);
    this.ctx.weather.update(dt);
    this.caught.update(dt);
    if (this.ctx.frozen) {
      this.flags.update(dt);
      this.ctx.particles.update(dt);
      this.followCamera(0); // no easing, but a running shake (being caught) still moves the view
      return;
    }
    for (const p of this.ctx.players) if (p.pinned) p.hold(); else p.update(dt);
    for (const p of this.ctx.players) p.toolbelt.update(dt);
    this.defense.update(dt);
    this.karate.update(dt);
    this.dojo.update(dt);
    this.school.update();
    this.home.update();
    this.commute.update(dt);
    this.shops.update();
    this.cosmetics.update(dt);
    this.quests.update(dt);
    this.explore.update(dt);
    this.playTime.update(dt);
    this.activities.update();
    this.lookouts.update(dt);
    this.critters.update(dt);
    this.grownups.update(dt);
    this.talkdown.update(dt);
    this.ammo.update(dt);
    for (const p of this.ctx.players) p.vehicleSwapped = false;
    this.grabs.update(dt);
    this.traffic.update(dt); // before the mounting services: a tumbling player cannot mount
    for (const service of this.rollers) service.update(dt);
    this.tricks.update(dt);
    this.bikes.update(dt);
    this.street.update();
    this.garage.update();
    this.theft.update(dt);
    this.zones.update();
    this.park.update();
    this.doors.update();
    this.doorbells.update(dt);
    this.chase.update(dt);
    this.motion.update(dt);
    this.rig.update(dt);
    if (this.ctx.coop.active) this.look.x = this.look.y = 0; // co-op: the fit zoom and the tether own the view
    else stepLookAhead(this.look, this.focus.vx, this.focus.vy, dt, this.cfgMotion.lookAhead, this.ctx.motion.reduced ? 0 : 1);
    this.updateZoom(dt);
    this.followCamera(dt);
    updateFarCull(this, this.ctx.views); // scenery far outside every view leaves the display list
    this.crowd.update(dt);
    this.props.update(dt);
    this.play.update(dt);
    this.loot.update(dt);
    this.bushes.update(dt);
    this.pinata.update(dt);
    this.balloons.update(dt);
    this.dogs.update(dt);
    this.flags.update(dt);
    this.ctx.particles.update(dt);
    this.lightMap.update(dt);
    this.streetLights.update(dt);
    this.shadows.update();
    this.vegetation.update(dt);
    this.buildings.update(dt);
    this.streetProps.update(dt);
    this.interiors.update(dt);
    this.water.update(dt);
    this.atmosphere.update(dt);
    this.season.update(dt);
    this.streamer.update();
    this.markers.update();
    this.beltTags.update();
    this.worldText.update();
    this.viewStale = false; // everything that follows the view sits on the first one again
  }
}
