// Exploration rules: the hidden stars, the districts, the ranks and the mission givers (data/explore.json, services/exploreLogic.js)
// against the maps, the missions and the texts. Pure logic; stars, givers, banners and the map marks in the running game are covered by
// the smoke scenario `explore`.
// Run: node scripts/check-explore.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { countFlags, districtAt, districtKey, giverState, milestoneAt, missionsOpenedAt, nextRank, rankFor, ranksGained, starKey, validateExplore } from '../services/exploreLogic.js';

const load = p => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const cfg = load('data/explore.json');
const missions = load('data/missions.json');
const maps = Object.fromEntries(['town', 'home', 'school', 'dojo'].map(id => [id, load(`data/maps/${id}.json`)]));
const outfits = load('data/npcs.json').outfits.map(o => o.id);
const town = maps.town;

// ---- data
for (const l of ['de', 'en']) {
  const i18n = load(`i18n/${l}.json`);
  const problems = validateExplore(cfg, missions, maps, outfits, i18n);
  assert.deepEqual(problems, [], `${l}: ${problems.join('\n')}`);
  for (const k of ['explore.discovered', 'explore.star', 'explore.giver.talk', 'explore.giver.level', 'explore.giver.requires', 'explore.giver.school', 'explore.giver.later', 'explore.giver.active', 'map.legend', 'turf.peace']) assert.ok(i18n[k], `${l}: ${k}`);
  for (const k of ['explore.milestone.title', 'explore.milestone.body']) assert.ok(i18n[k], `${l}: ${k}`);
}

// ---- stars: unique ids, one per tile, spread over the whole town
const stars = town.objects.filter(o => o.type === 'star');
assert.equal(new Set(stars.map(s => s.id)).size, stars.length, 'star ids are unique');
assert.equal(new Set(stars.map(s => `${s.x},${s.y}`)).size, stars.length, 'no two stars share a tile');
const perDistrict = {};
for (const s of stars) {
  const d = districtAt(cfg, 'town', s.x, s.y);
  assert.ok(d, `star ${s.id} lies in a district`);
  perDistrict[d.id] = (perDistrict[d.id] ?? 0) + 1;
}
for (const d of cfg.districts) assert.ok((perDistrict[d.id] ?? 0) >= 2, `district ${d.id} hides at least two stars (${perDistrict[d.id] ?? 0})`);

// ---- districts: every walkable tile of the town belongs to one, earlier entries win
const blocked = new Set(['wall', 'water', 'tree', 'fence', 'hedge']);
let loose = 0;
for (let y = 0; y < town.rows.length; y++) for (let x = 0; x < town.rows[0].length; x++) {
  if (!blocked.has(town.legend[town.rows[y][x]]) && !districtAt(cfg, 'town', x, y)) loose++;
}
assert.equal(loose, 0, `${loose} walkable tile(s) of the town are in no district`);
assert.equal(districtAt(cfg, 'town', 50, 38)?.id, 'skatepark', 'the skatepark wins over the meadow around it');
assert.equal(districtAt(cfg, 'home', 3, 3), null, 'indoor maps have no districts');
assert.equal(starKey('star-01'), 'star.star-01');
assert.equal(districtKey('park'), 'district.park');
assert.equal(countFlags({ 'star.a': 1, 'star.b': 1, 'star.c': 0, 'district.x': 1 }, 'star.'), 2);

// ---- ranks: a ladder, not a jump from zero to hero
assert.equal(rankFor(cfg, 1).id, cfg.ranks[0].id);
assert.equal(rankFor(cfg, 6).id, 'hero', 'between two ranks the lower one holds');
assert.equal(rankFor(cfg, 99).id, cfg.ranks[cfg.ranks.length - 1].id);
assert.equal(nextRank(cfg, 1).level, 2);
assert.equal(nextRank(cfg, 99), null);
assert.deepEqual(ranksGained(cfg, 1, 3).map(r => r.level), [2, 3], 'a double level-up passes both ranks');
assert.deepEqual(ranksGained(cfg, 3, 3), []);
assert.ok(cfg.ranks.every((r, i) => i === 0 || r.cents >= cfg.ranks[i - 1].cents), 'later ranks pay at least as much');
for (const r of cfg.ranks.slice(1, -1)) assert.ok(missionsOpenedAt(missions, r.level).length >= 1, `rank ${r.id} opens at least one mission`);
assert.ok(missionsOpenedAt(missions, 1).length >= 2, 'two missions wait on day one');
assert.equal(milestoneAt(cfg, cfg.milestones[0].n), cfg.milestones[0]);
assert.equal(milestoneAt(cfg, cfg.milestones[0].n + 1), null);

// ---- givers
const q = (active = [], done = []) => ({ active: active.map(id => ({ id, step: 0 })), done });
assert.equal(giverState(missions, cfg, 'duck-post', q(), 1, 'afternoon'), null);
assert.equal(giverState(missions, cfg, 'duck-post', q(), 1, 'school'), 'phase', 'nobody hands out missions during lessons');
assert.equal(giverState(missions, cfg, 'duck-post', q(['duck-post']), 1, 'afternoon'), 'active');
assert.equal(giverState(missions, cfg, 'duck-post', q([], ['duck-post']), 1, 'afternoon'), 'done');
assert.equal(giverState(missions, cfg, 'ufer-tour', q(), 1, 'afternoon'), 'level');
assert.equal(giverState(missions, cfg, 'stadtfest', q(), 5, 'afternoon'), 'requires');
assert.equal(giverState(missions, cfg, 'stadtfest', q([], ['ufer-tour', 'market-bread', 'reporter']), 5, 'afternoon'), null);
assert.equal(giverState(missions, cfg, 'nonsense', q(), 9, 'afternoon'), 'done');
const fest = missions.missions.find(m => m.id === 'stadtfest');
assert.equal(fest.finishFlag?.key, cfg.peace.flag, 'the town festival makes peace at the skatepark');
assert.ok(town.objects.some(o => o.type === 'turf' && o.id === cfg.peace.turf), 'the peace turf exists');

// ---- bad data is caught
const broken = JSON.parse(JSON.stringify(cfg));
broken.ranks[1].level = 1;
broken.districts[0].w = 9999;
const found = validateExplore(broken, missions, maps, outfits, load('i18n/en.json'));
assert.ok(found.some(p => /rank levels/.test(p)) && found.some(p => /outside the map/.test(p)), found.join('; '));

console.log(`explore ok: ${stars.length} star(s), ${cfg.districts.length} district(s), ${cfg.ranks.length} rank(s), ${missions.missions.filter(m => m.giver).length} giver mission(s)`);
