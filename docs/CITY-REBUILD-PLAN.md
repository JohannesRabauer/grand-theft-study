# City rebuild (built 2026-11-15 with `node scripts/rebuild-town.mjs`; steps 1 to 7 done, 8 open)

Decision 2026-11-14: the user freed the pinned old-town fixture (`scripts/fixtures/original-town.json`) and wants a connected, nice, big open world.
Built within the user's weekly usage cap of 43 percent. The script works on the snapshot `scripts/fixtures/town-before-rebuild.json`. The old-town fixture check was relaxed (old object ids must still exist). Connector roads carry no traffic yet (step 8).

## What is wrong now (from `data/maps/town.json`, 160x112)
- The riverside ring and the market ring are 8-tile asphalt fields with one car line; the boulevard (y 54-57) dead-ends at x 86 and is not joined to the rings; the connectors are plain dirt paths.
- The generated pedestrian nodes of both rings stand in the middle of the road (x 102, y 52 ...).
- Props stand in the lanes of the boulevard (cones p1, p2, crate p31; vehicles shove them aside since 17.x).

## Plan (`scripts/rebuild-town.mjs`, works on a snapshot of the current town.json, written with the compact writer of build-town-expansion.mjs)
1. One cross-section for every road: sidewalk `S`, bike lane `L`, 4 x `A` (two lanes of 2 tiles), `L`, `S` (the boulevard already has it: rows 52-59). Draw rings as layers (S fill, L inset 1, A inset 2), corners mitred.
2. Riverside ring: outer rect x98..155, y8..59 (bottom band moved down 4 rows so its centre y 56 matches the boulevard); interior x106..147, y16..51; move the two buildings south of it to y60..63. Open the boulevard into the ring's south-west corner (x98-99, y54-57 become `A`) and a 4-way junction at x100-103.
3. Market ring: outer rect x8..155, y68..106 (east band moved to x148..155), same cross-section; connectors C3 (x98-105) and C4 (x148-155) as full roads from the ring's bottom band (y60) to the market top band; C1 (x23-26, 4 tiles wide, side street) and C2 (x86-93) from the boulevard.
4. Routes (`data/routes.json`): two counter-rotating loops per ring, right-hand traffic: inner lanes clockwise (west band x cx+1 northbound, top y cy+1 eastbound, east band cx-1 southbound, bottom y cy-1 westbound), outer lanes counter-clockwise (x cx-1, y cy+1 ... mirrored); tram on the inner riverside loop; vans on the market inner loop; boulevard loop extended to an east U-turn at x ~96. No route crosses another (check hulls with `check-open-world.mjs`, one `lane` id per shared lane).
5. Pedestrian nodes and spawns re-generated on the sidewalks of the new bands (x 98 / 105 / 148 / 155, y 8 / 15 / 52 / 59 ...), links bidirectional, plus nodes along the connectors.
6. Tests: drop the tile-equality loop and the 4204 / baselineReachable constants of `scripts/check-open-world.mjs` (keep: old object ids still exist, spawn reaches every district, bike connectivity points updated), update `data/world-expansion.json` (neighborhood boxes, exits), `scripts/fixtures/original-town.json` stays only as a list of old ids.
7. Run `node scripts/check-all.mjs` and the smoke test; smoke scenarios that use fixed tiles (`T(7), T(51)` at home, routes near x 112) are the usual suspects.
8. Optional later: roundabout at the boulevard / ring junction, traffic on the connectors through right-turn-only face loops (no crossings).

## Images via ChatGPT
The skill `chatgpt-card-art` (JohannesRabauer/xdev-ai-cards) drives ChatGPT in the built-in browser; the pane showed the logged-out page ("Anmelden"), so nothing was generated. The user has to sign in there first. Plan: a title screen (16:9 pixel art of the school way: kids, bike, town skyline), then a few more (Zeugnis, end screen, app icon), one at a time, shown to the user before the next.
