// What the tools can bump (story 17.x): the geometry of tools/hitLogic.js and the `hits` block of data/tool.json.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { circleHit, hullHit, overWater } from '../tools/hitLogic.js';

const tool = JSON.parse(readFileSync(new URL('../data/tool.json', import.meta.url), 'utf8'));
const h = tool.hits;
for (const k of ['pebble', 'stick', 'npc', 'bully', 'critter', 'dog', 'bullyStumble', 'bullyDistance', 'vehicleStop', 'npcLevel']) assert.ok(h[k] > 0, `hits.${k}`);
assert.ok(h.npcLevel === 1 || h.npcLevel === 2, 'a pedestrian steps aside or dashes away');
assert.ok(h.vehicleStop <= 2 && h.bullyStumble <= 3, 'a bump only costs a moment');

assert.ok(circleHit(0, 0, 3, 8, 0, 6) && !circleHit(0, 0, 3, 10, 0, 6), 'circles touch at the sum of radii');
assert.ok(hullHit(100, 100, 0, 34, 18, 120, 100, 3), 'a pebble at a car\'s nose hits');
assert.ok(!hullHit(100, 100, 0, 34, 18, 100, 120, 3), 'beside the car it misses');
assert.ok(hullHit(100, 100, Math.PI / 2, 34, 18, 100, 116, 3), 'a turned car has a turned hull');
assert.ok(!hullHit(100, 100, Math.PI / 2, 34, 18, 120, 100, 3));
const at = (x) => (x > 50 ? 'water' : 'grass');
assert.ok(overWater(at, 60, 0, 0, 0) && !overWater(at, 40, 0, 0, 0) && overWater(at, 44, 0, 1, 0), 'water is looked at a little ahead of the shot');
console.log('hits ok: geometry and numbers');
