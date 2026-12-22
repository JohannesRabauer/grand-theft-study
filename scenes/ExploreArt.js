// Procedural art for exploring the town (entities/Explore.js): the hidden star, its glow, and the marks over a mission
// giver's head. Drawn on the 2x authoring grid of ScaledPen like the loot sprites, lit from the top left, outlined on
// Medium and High (art bible: 5-step gold ramp, hue-shifted shadow, no pure white).
import { ScaledPen } from './NpcArt.js';

const OUT = '#16161e';
const GOLD = { shadow: '#8a5a2b', dark: '#c4862e', base: '#f2c23a', light: '#ffd96b', hi: '#fff1c4' };
const GREY = { shadow: '#3c4458', dark: '#5a6478', base: '#8a94a8', light: '#b4c2d8', hi: '#d8e2f0' };

// A five-pointed star as rows of [x, width] on a 24x24 grid (hand-set so the points stay crisp at both scales).
const STAR_ROWS = [
  [11, 2], [11, 2], [10, 4], [10, 4], [9, 6], [9, 6], [2, 20], [3, 18], [4, 16], [5, 14], [6, 12], [7, 10],
  [7, 10], [6, 12], [6, 12], [5, 14], [5, 6, 13, 6], [4, 6, 14, 6], [4, 4, 16, 4], [3, 4, 17, 4], [3, 2, 19, 2]
];

function star(p, ramp) {
  STAR_ROWS.forEach((row, i) => {
    const y = i + 2;
    for (let k = 0; k < row.length; k += 2) p.px(ramp.base, row[k], y, row[k + 1], 1);
  });
  // shade: the lower right arm and the right rim, one ramp step down
  p.px(ramp.dark, 15, 10, 5, 1).px(ramp.dark, 14, 11, 5, 1).px(ramp.dark, 13, 12, 5, 1).px(ramp.dark, 13, 13, 4, 1);
  p.px(ramp.dark, 13, 14, 4, 1).px(ramp.dark, 13, 15, 5, 1).px(ramp.dark, 14, 16, 4, 1).px(ramp.dark, 15, 17, 4, 1);
  p.px(ramp.shadow, 16, 18, 3, 1).px(ramp.shadow, 17, 19, 3, 1).px(ramp.shadow, 18, 20, 2, 1).px(ramp.shadow, 19, 21, 2, 1);
  p.px(ramp.shadow, 19, 8, 3, 1).px(ramp.dark, 16, 9, 4, 1);
  // light: the top point and the left arm
  p.px(ramp.light, 11, 2, 1, 4).px(ramp.light, 10, 5, 2, 3).px(ramp.light, 3, 8, 8, 1).px(ramp.light, 5, 9, 5, 1);
  p.px(ramp.hi, 11, 3, 1, 2).px(ramp.hi, 4, 8, 3, 1).px(ramp.hi, 9, 10, 2, 2);
}

// A soft posterised halo: three rings of dithered gold (alpha by checker, never a semi-transparent fill).
function glow(p) {
  const rings = [[15, '#ffb347', 3], [11, '#ffd36b', 2], [7, '#ffe9a0', 1]];
  for (const [r, col, step] of rings) {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      if (x * x + y * y > r * r) continue;
      if ((x + y) % 2 === 0 && ((x - y) % (2 * step) === 0)) p.px(col, 16 + x, 16 + y, 1, 1);
    }
  }
}

// The mark over a giver's head: a bubble with an exclamation mark (a mission waits) or a padlock (not yet).
function bubble(p, ramp) {
  p.ell(ramp.base, 10, 9, 8.5, 8.5);
  p.ell(ramp.light, 9, 8, 6.5, 6.5);
  p.px(ramp.base, 8, 17, 5, 2).px(ramp.base, 9, 19, 3, 2).px(ramp.dark, 10, 21, 2, 1);
  p.px(ramp.dark, 14, 12, 4, 3).px(ramp.dark, 12, 15, 4, 2);
  p.px(ramp.hi, 5, 4, 3, 2).px(ramp.hi, 4, 6, 1, 2);
}

function mark(p) {
  bubble(p, GOLD);
  p.px(OUT, 9, 4, 3, 7).px(OUT, 9, 13, 3, 3);
  p.px('#5a3a1e', 9, 4, 1, 7);
}

function locked(p) {
  bubble(p, GREY);
  p.px(OUT, 7, 9, 7, 6).px(OUT, 8, 6, 1, 3).px(OUT, 12, 6, 1, 3).px(OUT, 9, 5, 3, 1);
  p.px(GREY.hi, 10, 11, 1, 2);
}

function done(p) {
  const ramp = { shadow: '#1f5a30', dark: '#2f8a45', base: '#62d26f', light: '#9be58f', hi: '#d8f6c8' };
  bubble(p, ramp);
  p.line(OUT, 6, 9, 9, 12).line(OUT, 6, 10, 9, 13).line(OUT, 9, 12, 14, 5).line(OUT, 9, 13, 14, 6);
}

export function makeExploreArt(scene, scale) {
  const f = scale / 2;
  const mk = (key, w, h, draw, outline = true) => {
    const p = new ScaledPen(scene, key, w, h, f);
    draw(p);
    if (outline && scale > 1) p.outline(OUT);
    p.done();
  };
  mk('explore-star', 24, 26, p => star(p, GOLD));
  mk('explore-glow', 32, 32, glow, false);
  mk('giver-mark', 20, 24, mark);
  mk('giver-locked', 20, 24, locked);
  mk('giver-busy', 20, 24, done);
}
