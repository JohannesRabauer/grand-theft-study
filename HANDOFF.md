# Handoff: Schulweg game

For the next session (human or Claude). Read this first, then `README.md`. Last updated 2026-11-14.

## What this is

**Schulweg** is a retro top-down browser game for kids 8–14 (Phaser 3.90.0 + Matter.js, static files, no build step). The player rides, skates and runs through a German town, is chased by comic bullies, learns real Klasse 3 school content through minigames, trains karate and plays alone or in two-player co-op on one PC. One in-game day is one school year; the target is a complete Klasse 3 day from waking to the Zeugnis.

The game started as a throwaway prototype (finished, folded into the game) and was then planned and built with the BMad method: spec, architecture spine, epics and stories, built by Sonnet sub-agents one story at a time.

## Run it

```powershell
npx serve .
# or
python -m http.server 8080
```

Open the printed URL (or `http://localhost:8080`): that is the landing page (`index.html`, pictures in `landing/`), the game is `play.html` (the Play button; the scripts and the installed app open it directly). URL options (on `play.html`; the root forwards them): `?renderer=canvas` (force Canvas, no light map or post passes), `?debug` (FPS, overlays, `window.SCHULWEG_GAME` debug API), `?q=low|medium|high` (quality tier; Medium/High render 960x540, Low 480x270; changing between those classes reloads).

Controls (P1): WASD move, Space jump/ollie/bell, Shift sprint, F mount/dismount/interact (hold near a bus rear on skates to grab), C or Left Ctrl manual, Q/E switch tool (slingshot, throwing stick, stick), mouse aim + left click, R block, V Kiai, T weather, Esc pause. P2: arrow keys, Right Shift/Right Ctrl/Enter, `;` and `'` for defend/kiai. Full table in `README.md`.

Checks: `node scripts/check-all.mjs` (84 checks, must stay green). Headless smoke test: see `docs/TESTING.md` (`scripts/bench-cdp.mjs --smoke`, 1468 checks). Art: `docs/ART-BIBLE.md`, the project skill `.claude/skills/schulweg-pixel-art/` (load it before any art change) and the screenshot sets in `docs/shots/overhaul/` (`node scripts/shots.mjs --label <name>`). Performance notes: `docs/PERFORMANCE.md`.

## Where the plan lives

Everything is in `_bmad-output/`:

| What | Path |
| --- | --- |
| Active initiative (the game) | `_bmad-output/initiative-schulweg-game/` |
| Spec (33 + 1 capabilities, CAP-1..34) | `.../spec-schulweg-game/spec-schulweg-game.md` (+ `playable-characters.md`, `beyond-klasse-3-backlog.md`) |
| Architecture (AD-16..AD-30, inherits AD-1..15) | `.../architecture-schulweg-game/` and `_bmad-output/initiative-schulweg/architecture-schulweg-prototype/` |
| Epics and stories | `.../epic-*/` each with `tickets.toml` (the stories) and an epic file |
| Prototype history | `_bmad-output/initiative-schulweg/` |
| Brief every story builder reads | `_bmad-output/initiative-schulweg-game/build-brief.md` |

Ticket board: `uv run ~/.claude/skills/bmad-ticket/scripts/tickets.py --project-root . status initiative-schulweg-game` (counts, per-story state) and `... next initiative-schulweg-game` (what can start). Refs are `<epic id>.<entry id>`, e.g. `8.3`. Status is changed with `... mark initiative-schulweg-game 8.3 in-progress|built|draft|...`. After a build the stories show as `review`.

## State at handoff

Branch `main` holds everything and is pushed. **84 of 85 stories are built** (only 2.6 three-player co-op is left, parked by the user); 66 node checks pass and the headless smoke test passes with 1287 checks, repeatably (see "Deterministic smoke test" below). `.github/workflows/pages.yml` runs the node checks on every push and publishes the game to GitHub Pages from `main`: https://johannesrabauer.github.io/grand-theft-study/

Built: epic 1 foundation, epic 2 characters and two-player co-op (2.1-2.5), epic 3 learning engine and ~900 Klasse 3 questions plus grades, epic 4 all lesson minigames (4.8 open), epic 5 skating, epic 6 tools and karate (6.1-6.4), **epic 8 the whole school day** (home and morning, commute with the 08:00 bell and tram, school interior and lessons, surprise events, afternoon/evening/bedtime, Zeugnis with promotion and the class 4 end screen), **epic 9 quest runner and missions** (9.1, 9.7, 9.8: parcel, grandma's eggs, stolen bike, lost homework, skate and bike races, Kirmes range, friendship arc), **epic 10 economy and motivation** (10.1 shops with vehicles, slingshot upgrade, hats and rings, snacks and a day ticket; 10.2 XP for activities, level-up celebration and attribute growth hooks; 10.3 29 stickers with fun facts and the album; 10.4 20 achievements and three daily streaks; 10.5 the Lernbuch), **11.1 full HUD** (level, XP bar, grade average), **11.4 parent settings** (math gate, learning difficulty, chases on/off, play-time reminder), **11.5 contextual explanations**, **epic 15 environment art** (ground transitions, water, kerbs, fences, hedges, buildings, doors, indoor rooms, rain puddles).

Since the last handoff: epic 9 is complete (9.1-9.8: missions, Pfand machine, bakery counter, English sign scanning, newspaper route, tram map quiz with fast travel, six chores at the home chore board and the Familienfrieden pocket money) and epic 11 is nearly done (HUD, minimap on M, phone on P with ten scripted messages, important-text audit, difficulty by age with a per-kid override in the parent settings). Activities share one engine: `data/activities.json` + `services/activityLogic.js` + `entities/Activities.js` + `ui/screens/ActivityScreen.js`.

Also done outside the board: rain puddles that sit on the surface under them, a co-op fix (a caught kid rejoins next to the sibling when home is far, so the shared camera and tether cannot get stuck), the autosave bug fix (see Gotchas).

Playable characters: **Frieda** (12), **Jannik** (10), **Mattis** (8); looks and traits in `playable-characters.md`.

## Epic 16: the visual overhaul (built, awaiting the user's review 16.17)

Every visual layer was redone while it stays procedural pixel art (AD-30, AD-31): organic ground, vegetation that breaks the grid, buildings with depth and lit windows, interiors with furniture and light, street dressing, water shader, a light map with lamps and window light, soft shadows, a grade/bloom/atmosphere post chain, rain, fog, snow cover, frost and heat shimmer, richer particles, smooth motion, a pixel UI kit and a sprite shading pass. Where it lives: `render/` (modules and Phaser-free `*Math.js`, `baseMath.js` for the shared colour and easing helpers; pass shaders in `render/pipelines/`), the art drawn in `scenes/` (`EnvDraw.js` has the shared canvas helpers), data in `data/{lighting,postfx,atmosphere,season,water,vegetation,buildings,interiors,street,motion,ui,quality}.json`, access through `ctx.lights`, `ctx.quality`, `ctx.motion`. `docs/ART-BIBLE.md` holds the palette ramps and the numeric limits (`docs/art-limits.json`); the bible and the skill are the rules for any later art. The Effekte setting (Voll, Weniger, Aus; pause overlay and parent settings) is `ctx.quality.setEffects`. `.github/workflows/pages.yml` copies a fixed folder list (it already has `render`, `camera` and `landing`): a new top-level folder must be added there.

Still exceeding the bible limits on the last shot set (`after-16-16`, listed in the 16.16 plan): the longest straight seam (96 px) in most shots (interiors up to 479, school 297, riverside about 195, oldtown about 165) and the largest flat area (4096 px2) in four Low evening and night shots. Night luminance is met. The Medium frame-time ceiling of +25 percent over the baseline is met in absolute terms (p95 at most 2.1 ms) but is +9 percent (interleaved) to +45 percent (best runs) relative: see the 16.15 plan.

## Driving, zoom and car fixes (epic 17, built after the first playtest)

The user's playtest list: the zoomed-out world looked smeared and text was unreadable, cars had odd hit boxes (you could walk over them), buses popped in and out, and traffic drove stop and go. Done: the Medium/High camera rests on exact zoom stops (1.0 and 0.5, `data/camera.json` `ladder`; a continuous zoom smeared the 2x textures, Low keeps it), world texts keep their screen size (`render/WorldText.js`); vehicles are solid hulls (`Traffic.block`); the old 3 s teleport of blocked vehicles was the "pop in and out" and is gone (`GrabTargets`: eased speed, lane following, bend speeds, out-of-sight placement and recovery, brake lights); cars and vans come in ten and five paint colours; the three props that stand in the lanes of the original town (cones p1, p2, crate p31; `scripts/fixtures/original-town.json` keeps them there) are shoved off the road by the first vehicle that waits behind them. Playtest round 2: the canvas now fills the window (fractional scale with smoothing, snapping to whole numbers near them; `ui/scaling.js`), co-op map changes get every kid off the ride (`World.dismountAll`, the ride stays outside), touch controls are bigger with a following joystick, a resting ring and map and phone buttons (`data/input.json`, `ui/touch.js`), the minimap has an opaque floor. Playtest round 3: the zoom-out stop is 0.75 (not 0.5: too far out), ducks live on the pond (they were placed on the grass and clamp to water), the lookouts (Späher) have a proper sprite, a "?" notice phase of 1.1 s before the "!" and spot, the play toys animate (`playPose` in `entities/playLogic.js`: pendulum swing and sign, wave bridge, toppling dominoes, flying kite, flapping flag, bobbing floater; before they were pushed once and stayed), the tools bump people, vehicles, bullies and animals and fly over water. City rebuilt (`scripts/rebuild-town.mjs`, `docs/CITY-REBUILD-PLAN.md`): one road cross-section, the boulevard runs into the riverside ring, full roads to the market, sidewalk pedestrian nodes, two counter-rotating lane loops per ring. Not done: traffic on the connector roads, traffic lights and zebra crossings (the road network has no junction), bus stops.

## Exploration, ranks and the minigame rework (built, not yet played by the user)

The user's brief: more fun, a real progression instead of "from zero to hero", the story told on the side, a town worth exploring, better minigames. Built:

- **Exploration** (`entities/Explore.js`, `services/exploreLogic.js`, `data/explore.json`, art in `scenes/ExploreArt.js`): 40 hidden golden stars (`star` map objects, flags `star.<id>`, a bonus at 5/10/20/30/40), eight districts with a name banner and a first-visit discovery (flags `district.<id>`), and people with a mark over the head who hand out missions (`mission-trigger` map objects, missions with `"giver": true` in `data/missions.json`). Banners are `ui/hud/BannerModule.js`. The minimap marks tram stops, shops, the dojo and the givers, and shows stars, districts and the rank in a line above it.
- **Ranks**: a kid's rank follows the level (Neuling, Entdecker, Stadtkind, Pfadfinder, Viertelheld, Stadtlegende at levels 1/2/3/4/5/7). A new rank pays the family and opens giver missions (`minLevel`); the last one, Stadtfest, needs three others and sets the flag `skateparkPeace`: the skatepark stops being bully turf and the lookouts go home (`ChaseDirector.peaceful`, `Lookouts`, `Zones`). The friends and the bully write about it on the phone (`data/phone.json`).
- **Caught far from home**: the kid comes back at the nearest known tram stop when that saves 40 tiles (`data/chase.json` `caught.safeStopSaves`).
- **Minigames**: sound and streak feedback, a controls card before the round, Enter confirms for a solo player, skippable and shorter wrong-answer pauses that no longer cost the grade, Musik plays notes, Mathe blocks are caught by position and speed up with a streak, Englisch memory keeps found pairs, Sport races the kid's own par. Tuning in `data/minigames.json`.
- Checks: `scripts/check-explore.mjs`; smoke scenario `explore` (the other scenarios run with `game.exploreOff`).

Not done: the star and giver art has only been looked at in the running game, not through `scripts/shots.mjs` against `docs/art-limits.json`; the new missions' race times (`ufer-tour` 38 s, `ring-rally` 55 s) are estimates, not played; the headless smoke (`bench-cdp.mjs --smoke`) did not start on the build machine ("game did not start"), the smoke was run in a browser tab instead.

## Co-op split screen (built, not yet played by the user)

The user asked that two kids are no longer bound together outdoors. Rule (`camera/CameraRig.js`, `data/camera.json` `coop.split`): where `ctx.splitAllowed()` is true (outdoors, not `game.splitOff`) there is **no tether**; further apart than `at` x the tether distance the screen splits (`ctx.coop.split`, event `coop:split { on }`), closer than `back` it joins again. Indoors (school, shops, lessons, minigames) the pair shares one view with the old tether, and entering a building brings both in as before.

- **How it draws:** still one camera. `GameScene` overrides `cameras.render`: with a split it draws the world twice, the left half on player 1 and the right half on player 2 (`showView`), and between the passes re-runs the things that follow the view with `update(0)` (`resyncView`: weather overlay, light map, interiors, atmosphere, season). The HUD scene is untouched (one HUD across both halves, a divider from `ui/hud/CoopModule.js`).
- **`ctx.views`** (`camera/views.js`): `{ split, n, a, b, list }`, each view both as centre/half size and as a rectangle. Anything that culls or spawns by the view must ask `sees` / `seesRect` / `centreDist2` or loop over `views.list` up to `views.n`, never `cameras.main.worldView` alone, or it will be missing in the right half. Already converted: buildings, street props, street lights, vegetation nudge, water, flags, balloons, lookouts, critters, props (wake/sleep), crowd (spawn, despawn), traffic sprites, bully spawn points, particles (rain, ambient, seasonal, exhaust), puddles.
- **Gotcha (cost a long hunt):** while the pair shares one view, `ctx.views.a` is deliberately the camera's `worldView` as of its last render, exactly what the systems read before; feeding them the fresher follow position shifted the seeded smoke runs (`openWorld` failed, but only after other scenarios). And the `cameras.render` wrapper must wrap the original (`cams.renderOnce`), because the camera manager outlives a scene restart.
- **Not converted / known limits:** pools are still sized for one view (crowd cap, light budget, prop cap are shared by both halves); the objective arrow points from player 1 only while split; mouse aiming assumes the full-width view; a caught kid goes home alone where the screen may split (the old "rejoin next to the sibling" only applies indoors / with `splitOff`).
- **Tests:** scripted runs set `game.splitOff = true` (`scripts/smoke/env.js`), so the older co-op scenarios keep the shared view; the `coopSplit` scenario switches it on. The rig's rule is in `scripts/check-coop.mjs`.
- Districts are now tracked per kid (`entities/Explore.js` `district[]`), so either kid discovers and names a district.

## Draw-list diet (perf pass after the split screen)

A CPU profile of steady play (`node scripts/bench-cdp.mjs --cpu x --prep "<js>" --expr "<js>" --top 40`: `--prep` runs unprofiled, `--expr` is profiled) showed that the cost of a frame follows the **length of the scene's display list**: every object in it costs about a microsecond a frame whether it draws or not (depth sort, the visit in each render pass, the cull test; twice on a split screen). The town had about 3650 objects in the list with some 300 on screen. Now about 650. Measured alternately in one process: drawing CPU down by a third, the whole frame by 20 to 30 percent. GPU cost (bloom, grade, light map) is untouched and was not measured.

All of it is in `render/Culling.js`:
- `installDepthSort(displayList)`: a one-pass insertion sort with a tie-break on `_seq` (creation order) instead of Phaser's merge sort of the whole list. Equal depths draw in creation order whatever left and rejoined the list.
- `pooled(img)`: the image is in the list only while visible. Used by the pools (snow cover, wet sheen, skids, puffs, building pieces and panes, street props, lamp glows, aim dots, flakes, puddles, prop shadows, season overlays).
- `farCulled(img)`: for scenery that stays put (crowns, hedges, lamps, stars): also out of the list while more than 160 px outside every view; `updateFarCull` (GameScene.update) checks an eighth per frame and everything when a view jumps.
- **Rules:** plain `Phaser.GameObjects.Image` only (Matter images and container children have their own `visible`); `scene.children.list` no longer holds hidden pool members, so never search it for them (keep your own array); new pools and placed scenery should use the two helpers.

## What to build next

Open stories: none except the parked 2.6. **Still open for the user:** the Klasse 3 boss (Rocco the Rowdy Boss, trait `unshakable`) is an assumption in `data/chase.json` `boss` and the i18n texts `boss.*`; the real-phone frame rate has never been measured (`docs/CROSS-BROWSER.md` and `docs/PERFORMANCE.md` hold the protocol and the by-hand browser checklist); a few Sachkunde facts were written from memory (see Gotchas).

Visual follow-ups are planned (not built) in epic 17 (`epic-visual-polish`: seams, Low flat areas, quiet-machine frame time, phone measurement, sprite review, the fix list); 16.17 stays the user's own visual review and feeds epic 17 entry 8.

Suggested next: play it, run the by-hand checklist in `docs/CROSS-BROWSER.md`, measure on a phone, then decide about 2.6. New HUD modules or systems that create a Phaser Text at run time must do it with `Math.random` swapped out (see `ui/hud/PhoneModule.js`), and new always-on random effects need a test hook flag like the other `...Off` flags in `scripts/smoke/env.js`, or the seeded smoke scenarios shift. The browser caches ES modules: hard-reload (Ctrl+F5) after pulling, or use the published page.

**Parked by the user:** story **2.6 three-player co-op** (status `draft`). Do not build until asked.

## How to build a story (the workflow that worked)

The last stretch was built directly in one session, one story at a time, committing and pushing each to `main`:

1. Read the story (`_bmad-output/initiative-schulweg-game/<epic>/tickets.toml` and its plan file) and the code it touches; follow the existing pattern (a data file in `data/`, a Phaser-free logic module in `services/` or `<area>/`, a thin scene class in `entities/`, a screen in `ui/screens/` declared in `data/screens.json`, texts in both `i18n` files).
2. Put saved changes in state actions (`state/actions.js`), game behaviour behind a data file, and write `scripts/check-<area>.mjs` (registered in `scripts/check-all.mjs`) plus a `scripts/smoke/<area>.js` scenario (registered in `scripts/smoke/index.js`).
3. `node scripts/check-all.mjs`, then the smoke test (below), then look at headless screenshots for anything visual.
4. `tickets.py ... mark initiative-schulweg-game <ref> built`, commit, push.

Earlier sessions used one Sonnet sub-agent per story (prompt shape in the git history); that still works, but stories share files like `GameScene.js`, so never run two writers at once.

## Hard rules (from the spec and the user)

- Kid-safe: no ads, purchases, chat, external links, data collection; no swearing, slurs or insults about appearance/origin/gender/religion/disability; nothing sexual; no injury visuals. `scripts/check-content.mjs` lints all text.
- Tools (slingshot, throwing stick, stick) and karate never HARM people or animals. Since the playtest of 2026-11-14 (the user's decision) the tools may bump nearly everything, comically: pedestrians dash off, bullies stumble, vehicles honk and stop for a moment, pigeons and cats scatter (`tools/HitTargets.js`, `data/tool.json` `hits`). It is reaction only: the projectiles stay sensors and no Matter force ever touches anybody (AD-3 for forces); karate stays stumble-only.
- All text via `ctx.t` with identical keys in `i18n/de.json` and `i18n/en.json`; world signs stay German.
- Saved data only through state actions (`ctx.state.dispatch`, AD-16); input only through intents (AD-10/AD-18); no per-frame allocation in hot paths; respect the quality-tier caps.
- Windows/PowerShell instructions; no bash-only tooling for users.

## Gotchas learned

- The built-in browser pane runs the game at about 2 FPS (hidden pane). Verify by stepping through `window.SCHULWEG_GAME` (`?debug`) and with the headless-Edge scripts (`scripts/bench-cdp.mjs`, `scripts/zoom-sweep.mjs`). Rendering FPS on a real phone has **never been measured** and the reference phone is still unnamed.
- The browser can cache stale ES modules: hard-reload after edits.
- Never kill processes by name/pattern. One early agent killed unrelated `cards-profile-*` Edge instances. The bench scripts now clean up their own headless browsers by PID; stray ones live under `%TEMP%\bench-*` / `sweep-*`.
- **Deterministic smoke test.** `scripts/smoke.js` seeds `Math.random` per scenario, so a run is repeatable (the earlier "flaky" `worldDoors` check was luck with the unseeded traffic). If a check fails, it fails every time: debug it, do not rerun. `scripts/check-chase.mjs`'s A* timing limit is deliberately loose (5 ms).
- Smoke scenarios share one running game. Scenarios after `quitAndSecondRun` must take the live scene (`game.scene.getScene('Game').ctx`), not `env.ctx`, which points at the first run. Put the world, clock, state and vehicle back at the end of a scenario (see `scripts/smoke/shop.js` for the pattern), and switch off what freezes the world while other scenarios run: `game.hintsOff`, `game.schoolEventsOff` and `game.trafficOff` are set in `scripts/smoke/env.js`.
- A scenario that emits a real game event (`bike:bell`, `player:caught`, `bully:bump`) is heard by the whole game (pedestrians and buses react), so scenarios feed the service under test directly (`svc.onEvent`, `q.onEvent`). After `state.replace(...)` call `ctx.characters.refresh(player)` for each kid: the speed modifiers do not follow a replace.
- Particle overhaul (16.11): the hub caps the live total per tier in `put`; new always-on effects are switched off in the scripted runs by `footstepsOff dripsOff petalsOff leavesFallOff embersOff motesOff glowOff` (`scripts/smoke/env.js`; the `particles` scenario turns them on). Glowing particles hold ctx.lights handles (`particleLights` per tier); call `hub.celebrate(...)`, not the real `level:up` event, when a script needs the burst (the event opens the level-up screen and pauses the world).
- Atmosphere (16.12): the weather state `fog` (morning hint in `data/day.json`, 30 percent) is held back in scripted runs by `fogOff`, the rain rings on puddles by `ripplesOff` (both in `scripts/smoke/env.js`; the `atmosphere` scenario toggles `ripplesOff`). Haze, cloud shadows and the rain veil live in the grade shader (`render/pipelines/AtmosphereFx.js` chunks used by `GradeFx.js`); Access: `scene.atmosphere` (`settle()` jumps the layers for shot scripts). Never add another full-screen pass: a separate one cost +34 to +53 percent.
- Smooth motion (16.13): shake and hit-stop on bumps, hits and catches are switched off in scripted runs by `game.motionFxOff`, door fade-outs by `game.transitionsOff` (both in `scripts/smoke/env.js`; the `motion` scenario and the end of `worldDoors` switch them on). A moving kid shows a stride or pedal frame, so a smoke check that compares a kid's texture key must use `baseKey(sprite)` from `scripts/smoke/frames.js`. `ctx.motion.reduced` (state action `settings.reducedMotion`, flag `reducedMotion`) is the switch entry 15 wires to the Effekte setting. The camera look-ahead is off in co-op and the grab test of `skates` depends on that.
- Pixel UI (16.14): everything in the UI draws through `ui/uiKit.js` (`uiLabel` roles, `uiPanel`, `uiScreenFrame`, `drawBar`, `HudPlate`, `uiIcon`, buttons); colours and times are `data/ui.json`, the maths `ui/uiTheme.js`. A screen's `destroy()` calls `uiLeave(scene, ctx, this.objects)`, which fades the objects out and destroys them a few frames later (at once under `reducedMotion` or `game.uiAnimOff`, which `scripts/smoke/env.js` sets; the `uikit` scenario switches it on); `ScreenStack.onOpen` (set by `UIScene`) eases a screen in. Phaser tweens count wall-clock time, so the easing does not follow the stepped clock of the scripted runs. `uiText` is a plain `scene.add.text` (the Math.random sequence of the seeded smoke runs is what it was); a HUD text made lazily at run time must go through `withSeededRandom` (the phone badge does). The comic `CaughtFrame` and the minigame stages keep their own looks. A new screen: `uiScreenFrame` plus `uiLabel`, add its text pairs to `data/ui.json` only through the existing colour keys.
- Effekte setting (16.15): `ctx.quality.tier` is the tier of `data/quality.json` with the mode's reductions (`services/qualityLogic.js`, block `effects`); `ctx.quality.setEffects(mode)` switches live and emits `quality:changed`, so a new effect only needs its switch in the tier data and a re-read on that event. The mode is saved by the `settings.effects` action (flags `effects` and `reducedMotion`) and mirrored to `localStorage` `schulweg.effects`; GameScene applies the slot's mode at run start. Row in the pause overlay and the parent settings. Port 8080 may serve another app on this machine: bench against copies of commits served on other ports (`docs/PERFORMANCE.md`).
- Older scenarios pin exact numbers; new XP, growth or achievement rewards change them. `scripts/smoke/env.js` zeroes the achievement xp reward for that reason, and a few tests compare against the data (`ctx.progress.rules`).
- `giveBike()` adds a new parked bike each time; a scenario that calls it leaks a bike object. Do not remount bikes in the middle of a scenario (the street-ride bookkeeping then differs after a map round trip).
- **A screen that waits for confirmation eats the next key press.** Anything started automatically in the middle of play (a theft, a bus hit) must only toast; only things the player asked for (a phone call, a shop, bedtime) may open a screen. Fresh-press screens need one frame with the key released before a second press counts (`ChoiceCursor`).
- The event emitter is shared and `GameScene` removes every listener when a run ends; anything created once at boot must re-subscribe per run (`SaveSlots.attach()` does; before that fix, autosave on phase end died after the first return to the menu).
- Windows bash quirk in this tool: heredocs containing apostrophes sometimes fail; write such files with the editor tool instead. Never reformat `data/maps/town.json` or `kopfnoten.json` with a JSON dump (one object per line, thousands of diff lines); insert lines instead.
- Content to verify by a human: a few Sachkunde fun facts were written from memory (Madrid as a high capital, Lisbon's seven hills, Hamburg bridges vs Venice, first traffic light 1868); the cycling-age rule (children up to 8 on the pavement, up to 10 may) needs checking; a few Deutsch items (e.g. de-129, de-178, de-179) and perimeter items ma-198..200 may be Klasse 4 level.
- `ButtonMenu` reads keys directly (menu focus only), a known deviation from AD-10.
- Erdkunde, Musik, Kunst, Sport and Karate lessons are graded under their own subject ids (display names exist; `data/grading.json` `subjects` stays the five that have teacher comments, a check requires strong and weak comments for each).
- Co-op defaults (assumption, unconfirmed): money shared, grades/XP/learning per player, lessons side by side.
- Save format is version 7 (`STATE_VERSION`); migrations exist from v0 (`state/migrations.js`). Mission, hint, shop, ticket, Zeugnis, achievement, streak and parent-setting progress live in `shared.flags` and `shared.quests`, stickers in `players[i].stickers` (already in the shape), so none of it needed a migration.

## Open questions for the user

- Which real phone is the 60 FPS reference device?
- Should co-op share money and keep grades per player (current default)?
- Klasse 3 boss bully name and trait (needed for story 7.3).
- Weekly usage: ask what limit applies now.
- Do the report card promotion and comeback numbers (average 4.0, at most two fives, 150 XP and 5 euro) feel right once played? They are in `data/grading.json`.

## Environment notes

- Remote: `origin` = `https://github.com/JohannesRabauer/grand-theft-study.git`. The branch `prototype` is the old working branch; `main` is the integrated line.
- A git worktree `../grand-theft-study-preview` (branch `preview-epic5`) holds a frozen epic-5 snapshot served on port 8090 for playtesting; safe to delete (`git worktree remove ../grand-theft-study-preview`).
- BMad is set up in `_bmad/` (config in `_bmad/config.toml`; `_bmad/custom/config.user.toml` is personal and git-ignored and names the active initiative `initiative-schulweg-game`).
