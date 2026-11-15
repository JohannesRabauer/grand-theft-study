// City rebuild (story 17.x, docs/CITY-REBUILD-PLAN.md): one road cross-section everywhere, a boulevard that runs into the riverside ring,
// full roads (not dirt paths) between the boulevard, the rings and the market, pedestrian nodes on the sidewalks, two counter-rotating
// lane loops per ring. Reads the pinned snapshot scripts/fixtures/town-before-rebuild.json, so it can be run again.
//   node scripts/rebuild-town.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const read = p => JSON.parse(readFileSync(p, 'utf8'));
const compactObject = o => `{ ${Object.entries(o).map(([key, value]) => `${JSON.stringify(key)}:${JSON.stringify(value)}`).join(', ')} }`;
const writeTown = (p, d) => writeFileSync(p, '{\n' + Object.entries(d).map(([key, value]) => {
  const contents = Array.isArray(value)
    ? '[\n' + value.map(item => '    ' + (typeof item === 'object' ? compactObject(item) : JSON.stringify(item))).join(',\n') + '\n  ]'
    : typeof value === 'object' ? compactObject(value) : JSON.stringify(value);
  return `  ${JSON.stringify(key)}: ${contents}`;
}).join(',\n') + '\n}\n');

const map = structuredClone(read('scripts/fixtures/town-before-rebuild.json'));
const W = map.rows[0].length, H = map.rows.length;
const grid = map.rows.map(r => [...r]);
const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) grid[y][x] = c; };
const rect = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(i, j, c); };
// 8-wide road band profile: sidewalk, bike lane, four lanes of asphalt, bike lane, sidewalk
const PROFILE = ['S', 'L', 'A', 'A', 'A', 'A', 'L', 'S'];

// A ring road: every tile of the outer rectangle that is not inside the inner one, profiled by its distance from the outer edge.
function ring(x0, y0, x1, y1) { // inclusive corners
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d = Math.min(x - x0, x1 - x, y - y0, y1 - y);
    if (d < 8) set(x, y, PROFILE[d]);
  }
}
// A road band running east-west (rows y..y+7) or north-south (columns x..x+7) between two coordinates.
const eastWest = (xa, xb, y) => { for (let x = xa; x <= xb; x++) for (let k = 0; k < 8; k++) set(x, y + k, PROFILE[k]); };
const northSouth = (ya, yb, x) => { for (let y = ya; y <= yb; y++) for (let k = 0; k < 8; k++) set(x + k, y, PROFILE[k]); };
// Opens a junction box: lanes straight through the sidewalk and bike lane rows/columns of the road it joins.
const open = (x, y, w, h) => { rect(x, y, w, h, 'A'); };

// ---- riverside ring: outer x98..155, y8..59 (the bottom band lines up with the boulevard, centre y 56); interior x106..147, y16..51
rect(98, 8, 58, 52, 'G');
rect(98, 3, 58, 5, 'G');
ring(98, 8, 155, 59);
rect(106, 16, 42, 36, 'G');
rect(130, 17, 4, 34, 'W');                 // the canal runs the whole inner height
rect(106, 22, 42, 3, 'p'); rect(106, 39, 42, 3, 'p'); // promenades and the two canal crossings
rect(109, 18, 16, 28, 'S'); rect(136, 18, 9, 28, 'p');
rect(110, 3, 14, 4, '#'); rect(137, 3, 10, 4, '#');     // houses north of the ring
rect(111, 60, 12, 4, '#'); rect(136, 60, 10, 4, '#');   // houses south of the ring, between the two connector roads
// ---- boulevard extension: it runs straight into the ring's south-west corner
eastWest(87, 99, 52);
rect(98, 54, 2, 4, 'A');                   // lanes through the west band's sidewalk and bike lane
// ---- market ring: outer x8..155, y68..106, a middle street, interior blocks as before
rect(8, 76, 148, 23, 'G');
ring(8, 68, 155, 106);
rect(16, 76, 132, 23, 'G');
rect(18, 83, 130, 4, 'C'); rect(48, 76, 5, 23, 'p'); rect(116, 76, 5, 23, 'p');
for (const [x, y, w, h] of [[20,78,22,4],[58,78,18,4],[94,78,16,4],[125,78,14,4],[20,90,22,7],[58,90,18,7],[94,90,16,7],[125,90,14,7]]) rect(x, y, w, h, '#');
rect(25, 87, 14, 3, 'S'); rect(94, 87, 16, 3, 'S');
northSouth(76, 98, 82);                    // the middle street of the market
// ---- connector roads between the boulevard, the rings and the market
rect(95, 31, 3, 4, 'p');                   // the old gate in the town wall
rect(87, 60, 7, 4, 'G');
northSouth(60, 67, 98);                    // C3: from the ring's south-west corner to the market
northSouth(60, 67, 148);                   // C4: from the ring's south-east corner to the market
northSouth(60, 67, 86);                    // C2: from the boulevard to the market
rect(23, 58, 4, 12, 'A');                  // C1: a four-wide side street
rect(80, 63, 6, 1, 'p');
// junction boxes (the connector's lanes through the bands they meet)
for (const x of [98, 148, 86]) {
  open(x + 2, 58, 4, 2);                   // from the band above
  open(x + 2, 68, 4, 2);                   // into the market's top band
  for (const [dx, c] of [[1, 'L'], [6, 'L']]) { rect(x + dx, 58, 1, 2, c); rect(x + dx, 68, 1, 2, c); }
}
open(88, 58, 4, 2); // C2 meets the boulevard (x86 road: lanes x88..91)
open(23, 58, 4, 2);
rect(86, 58, 1, 2, 'S'); rect(93, 58, 1, 2, 'S');

map.rows = grid.map(r => r.join(''));

// ---- pedestrians: nodes and spawns on the sidewalks of the new bands
map.objects = map.objects.filter(o => !/^(n-exp-|sp-exp-)/.test(o.id) && !['n-exp-connector', 'n-exp-south'].includes(o.id));
const alive = new Set(map.objects.map(o => o.id));
for (const o of map.objects) if (o.type === 'npc-node') o.links = o.links.filter(l => alive.has(l)); // links to the removed expansion nodes
const nodes = new Map();
const node = (id, x, y, district) => { map.objects.push({ type: 'npc-node', id, x, y, district, links: [] }); nodes.set(id, map.objects.at(-1)); };
const linkNodes = (a, b) => { const A = nodes.get(a) ?? map.objects.find(o => o.id === a), B = nodes.get(b) ?? map.objects.find(o => o.id === b); A.links.push(b); B.links.push(a); };
const R = [['a', 105, 15], ['b', 126, 15], ['c', 148, 15], ['d', 148, 23], ['e', 148, 33], ['f', 148, 40], ['g', 148, 52], ['h', 126, 52], ['i', 105, 52], ['j', 105, 40], ['k', 105, 33], ['l', 105, 23]];
for (const [k, x, y] of R) node(`n-rv-${k}`, x, y, 'riverside');
for (let i = 0; i < R.length; i++) linkNodes(`n-rv-${R[i][0]}`, `n-rv-${R[(i + 1) % R.length][0]}`);
for (const [id, x, y] of [['p1', 115, 23], ['p2', 131, 23], ['p3', 137, 23], ['q1', 115, 40], ['q2', 131, 40], ['q3', 137, 40]]) node(`n-rv-${id}`, x, y, 'riverside');
for (const chain of [['l', 'p1', 'p2', 'p3', 'd'], ['j', 'q1', 'q2', 'q3', 'f']]) for (let i = 0; i < chain.length - 1; i++) linkNodes(`n-rv-${chain[i]}`, `n-rv-${chain[i + 1]}`);
node('n-rv-gate', 94, 52, 'road'); // the boulevard's north sidewalk runs on to the ring
linkNodes('n-road-20', 'n-rv-gate'); linkNodes('n-rv-gate', 'n-rv-i');
// down the connectors to the market: east sidewalks of C3 and C4
node('n-c3', 105, 62, 'riverside'); node('n-c4', 155, 62, 'riverside');
linkNodes('n-rv-i', 'n-c3'); linkNodes('n-rv-g', 'n-c4');
const M = [['nw', 15, 75], ['nm', 52, 75], ['ne', 148, 75], ['em', 148, 87], ['se', 148, 99], ['sm', 120, 99], ['sw', 15, 99], ['wm', 15, 87]];
for (const [k, x, y] of M) node(`n-mk-${k}`, x, y, 'market');
for (let i = 0; i < M.length; i++) linkNodes(`n-mk-${M[i][0]}`, `n-mk-${M[(i + 1) % M.length][0]}`);
node('n-mk-top', 105, 75, 'market'); node('n-mk-c2', 93, 75, 'market');
linkNodes('n-mk-nm', 'n-mk-c2'); linkNodes('n-mk-c2', 'n-mk-top'); linkNodes('n-mk-top', 'n-mk-ne');
linkNodes('n-c3', 'n-mk-top');
node('n-mk-east', 155, 70, 'market'); linkNodes('n-c4', 'n-mk-east'); linkNodes('n-mk-east', 'n-mk-ne');
node('n-mk-mid', 86, 85, 'market'); node('n-mk-mid2', 52, 85, 'market'); node('n-mk-mid3', 118, 85, 'market');
linkNodes('n-mk-wm', 'n-mk-mid2'); linkNodes('n-mk-mid2', 'n-mk-mid'); linkNodes('n-mk-mid', 'n-mk-mid3'); linkNodes('n-mk-mid3', 'n-mk-em');
node('n-c1', 24, 65, 'market'); linkNodes('n-road-12', 'n-c1'); linkNodes('n-c1', 'n-mk-nw');
let spawn = 0;
for (const o of [...nodes.values()]) map.objects.push({ type: 'npc-spawn', id: `sp-exp-${spawn++}`, x: o.x, y: o.y, district: o.district, role: spawn % 5 === 0 ? 'stand' : 'walk', node: o.id, face: 1 });
// the riverside bike stood where the connector road is now
const bike = map.objects.find(o => o.id === 'riverside-bike'); if (bike) { bike.x = 105; bike.y = 63; }
writeTown('data/maps/town.json', map);
// street lamps that now stand on a road move to the nearest free sidewalk, grass or path tile (data/lighting.json is edited as text)
{
  let text = readFileSync('data/lighting.json', 'utf8');
  const open = (x, y) => 'GSCp'.includes(map.rows[y][x]) && !map.objects.some(o => o.x === x && o.y === y && !/npc|spawn|ambient/.test(o.type));
  const taken = new Set();
  const lamps = [...text.matchAll(/\[(\d+), ?(\d+)\]/g)].filter(m => m.index > text.indexOf('"lamps"'));
  for (const m of lamps) { const x = +m[1], y = +m[2]; if (y < H && x < W) taken.add(`${x},${y}`); }
  for (const m of lamps) {
    const x = +m[1], y = +m[2];
    if (y >= H || x >= W || open(x, y)) continue;
    let best = null;
    for (let r = 1; r <= 8 && !best; r++) for (let dy = -r; dy <= r && !best; dy++) for (let dx = -r; dx <= r && !best; dx++) {
      const nx = x + dx, ny = y + dy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !open(nx, ny) || taken.has(`${nx},${ny}`) || map.rows[ny][nx] !== 'S') continue;
      best = [nx, ny];
    }
    if (best) { text = text.replace(m[0], `@@${best[0]},${best[1]}@@`); taken.add(best.join(',')); }
  }
  text = text.replace(/@@(\d+),(\d+)@@/g, '[$1,$2]');
  writeFileSync('data/lighting.json', text);
}

// ---- routes: right-hand traffic, an inner lane loop clockwise and an outer one counter-clockwise on each ring
const routes = read('data/routes.json');
const loop = (x0, y0, x1, y1, r = 3, ccw = false) => {
  const points = [];
  for (const [cx, cy, start] of [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]]) {
    for (let i = 0; i <= 8; i++) { const a = start + i * Math.PI / 16; points.push([+(cx + Math.cos(a) * r).toFixed(4), +(cy + Math.sin(a) * r).toFixed(4)]); }
  }
  return ccw ? points.reverse() : points;
};
for (const id of ['main-road', 'main-road-cars']) { // the boulevard's east U-turn moves to the ring corner
  const r = routes.routes.find(x => x.id === id);
  r.points = r.points.map(([x, y]) => [x >= 82 && x <= 83.01 ? +(x + 13).toFixed(3) : x, y]);
}
routes.routes = routes.routes.filter(r => ['main-road', 'main-road-cars'].includes(r.id));
routes.routes.push({ id: 'riverside-tram', map: 'town', kind: 'tram', count: 1, speed: 125, points: loop(103, 13, 151, 55) });
routes.routes.push({ id: 'riverside-cars-in', lane: 'riverside-tram', map: 'town', kind: 'car', count: 1, speed: 118, phase: 0.5, points: loop(103, 13, 151, 55) });
routes.routes.push({ id: 'riverside-cars', map: 'town', kind: 'car', count: 2, speed: 118, phase: 0.25, points: loop(101, 11, 153, 57, 3, true) });
routes.routes.push({ id: 'market-delivery', map: 'town', kind: 'van', count: 3, speed: 110, points: loop(13, 73, 151, 102) });
routes.routes.push({ id: 'market-cars', map: 'town', kind: 'car', count: 2, speed: 118, phase: 0.4, points: loop(11, 71, 153, 104, 3, true) });
writeFileSync('data/routes.json', JSON.stringify(routes, null, 2) + '\n');
const grab = read('data/grab.json');
grab.maxTargets = 16;
writeFileSync('data/grab.json', JSON.stringify(grab, null, 2) + '\n');
const exp = read('data/world-expansion.json');
exp.neighborhoods = [{ id: 'riverside', x: 98, y: 17, w: 59, h: 45 }, { id: 'market', x: 8, y: 68, w: 148, h: 39 }];
writeFileSync('data/world-expansion.json', JSON.stringify(exp, null, 2) + '\n');
console.log(`Town rebuilt ${W}x${H}: ${map.objects.length} objects, ${routes.routes.length} routes`);
