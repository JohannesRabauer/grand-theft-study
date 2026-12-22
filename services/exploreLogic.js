// Exploration rules, Phaser-free so the scene class, the HUD and the node checks share them. See data/explore.json.

export const starKey = id => `star.${id}`;
export const districtKey = id => `district.${id}`;

// The district that holds tile (tx, ty) of `map`: the first match in list order, or null.
export function districtAt(cfg, map, tx, ty) {
  for (const d of cfg.districts) {
    if (d.map === map && tx >= d.x && tx < d.x + d.w && ty >= d.y && ty < d.y + d.h) return d;
  }
  return null;
}

// How many flags with this prefix are set.
export function countFlags(flags, prefix) {
  let n = 0;
  for (const k in flags) if (flags[k] && k.startsWith(prefix)) n++;
  return n;
}

export const starsFound = flags => countFlags(flags, 'star.');
export const districtsFound = flags => countFlags(flags, 'district.');

// The rank of a level: the highest entry whose level is reached.
export function rankFor(cfg, level) {
  let best = cfg.ranks[0];
  for (const r of cfg.ranks) if (level >= r.level && r.level >= best.level) best = r;
  return best;
}

// The rank that comes after `level`, or null at the top.
export function nextRank(cfg, level) {
  let next = null;
  for (const r of cfg.ranks) if (r.level > level && (!next || r.level < next.level)) next = r;
  return next;
}

// The ranks a kid passes when its level goes from `before` to `after` (lowest first).
export function ranksGained(cfg, before, after) {
  return cfg.ranks.filter(r => r.level > before && r.level <= after).sort((a, b) => a.level - b.level);
}

// The milestone reached with exactly `n` stars, or null.
export const milestoneAt = (cfg, n) => cfg.milestones.find(m => m.n === n) ?? null;

// The giver missions a level opens (for the "new in town" line of a rank banner).
export const missionsOpenedAt = (missions, level) => missions.missions.filter(m => m.giver && (m.minLevel ?? 1) === level);

// Why a giver cannot hand out its mission now: null when it can, else 'done' | 'active' | 'level' | 'requires' | 'phase'.
export function giverState(missions, cfg, id, quests, level, phase) {
  const m = missions.missions.find(x => x.id === id);
  if (!m) return 'done';
  if (quests.active.some(q => q.id === id)) return 'active';
  if (quests.done.includes(id) && !m.repeat) return 'done';
  if (level < (m.minLevel ?? 1)) return 'level';
  if (m.requires?.some(r => !quests.done.includes(r))) return 'requires';
  if (phase && !cfg.givers.phases.includes(phase)) return 'phase';
  return null;
}

const BLOCKED = ['wall', 'water', 'tree', 'fence', 'hedge', 'dumpster', 'booth'];

export function validateExplore(cfg, missions, maps, outfits, i18n) {
  const problems = [];
  const ids = cfg.districts.map(d => d.id);
  if (new Set(ids).size !== ids.length) problems.push('district ids must be unique');
  for (const d of cfg.districts) {
    const map = maps[d.map];
    if (!map) { problems.push(`district ${d.id}: unknown map ${d.map}`); continue; }
    if (d.x < 0 || d.y < 0 || d.x + d.w > map.rows[0].length || d.y + d.h > map.rows.length) problems.push(`district ${d.id}: outside the map`);
    if (!i18n[`explore.district.${d.id}`]) problems.push(`district ${d.id}: missing text explore.district.${d.id}`);
  }
  const levels = cfg.ranks.map(r => r.level);
  if (levels[0] !== 1) problems.push('the first rank starts at level 1');
  if (levels.some((l, i) => i > 0 && l <= levels[i - 1])) problems.push('rank levels must rise');
  for (const r of cfg.ranks) if (!i18n[`rank.${r.id}`]) problems.push(`rank ${r.id}: missing text rank.${r.id}`);
  const ms = cfg.milestones.map(m => m.n);
  if (ms.some((n, i) => i > 0 && n <= ms[i - 1])) problems.push('milestones must rise');
  for (const [mapId, map] of Object.entries(maps)) {
    const stars = map.objects.filter(o => o.type === 'star');
    if (mapId === 'town' && stars.length !== ms[ms.length - 1]) problems.push(`the last milestone (${ms[ms.length - 1]}) must be the number of stars in the town (${stars.length})`);
    for (const g of map.objects.filter(o => o.type === 'mission-trigger')) {
      const m = missions.missions.find(x => x.id === g.missionId);
      if (!m) problems.push(`giver ${g.id}: unknown mission ${g.missionId}`);
      else if (!m.giver) problems.push(`giver ${g.id}: mission ${g.missionId} is not a giver mission`);
      if (!outfits.includes(cfg.givers.outfits[g.missionId])) problems.push(`giver ${g.id}: no outfit for ${g.missionId}`);
      if (BLOCKED.includes(map.legend[map.rows[g.y]?.[g.x]])) problems.push(`giver ${g.id}: stands in a wall`);
    }
  }
  for (const m of missions.missions.filter(x => x.giver)) {
    const has = Object.values(maps).some(map => map.objects.some(o => o.type === 'mission-trigger' && o.missionId === m.id));
    if (!has) problems.push(`mission ${m.id}: no giver stands on any map`);
    if (!i18n[`mission.${m.id}.giver`]) problems.push(`mission ${m.id}: missing text mission.${m.id}.giver`);
    if (!cfg.ranks.some(r => r.level === (m.minLevel ?? 1))) problems.push(`mission ${m.id}: minLevel ${m.minLevel} is not the level of a rank`);
  }
  return problems;
}
