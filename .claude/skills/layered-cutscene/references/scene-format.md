# scene.json — format `layered-cutscene/1`

One folder per cutscene: `scene.json` plus its PNGs (paths in `assets` are relative to `scene.json`). Units are **stage
pixels** (the `size` canvas the art was made for), seconds and degrees.

```jsonc
{
  "format": "layered-cutscene/1",
  "id": "intro",
  "size": [960, 540],          // the stage; the engine fits it into the view
  "duration": 9,               // seconds
  "fit": "cover",              // cover (fill the view, crop) | contain (letterbox)
  "pixelArt": false,           // true: nearest filtering in the adapters
  "assets": { "bg_sky": "bg_sky.png", "torso": "torso.png" },
  "camera": { "x": 480, "y": 270, "zoom": 1, "dolly": 0, "rot": 0 },   // optional start values
  "layers": [ ... ], "rigs": { ... }, "tracks": [ ... ], "effects": [ ... ], "cues": [ ... ]
}
```

## layers (back to front order is by depth, then list order)

| field | meaning |
|---|---|
| `id` | name, used by tracks and effects |
| `depth` | > 0. `1` subject plane; `> 1` behind; `< 1` in front |
| `asset` *or* `rig` | an image key, or a rig name for a character |
| `x`, `y` | where the anchor (plate) or the rig's root pivot (character) sits; default stage centre |
| `anchor` | plates only, `[0..1, 0..1]` of the image; default `[0.5, 0.5]` |
| `scale`, `rot`, `alpha`, `flipX` | start values |
| `pose` | rigs: start pose if there is no pose track |
| `cover` | true: this plate must always fill the stage; `check_scene.mjs` and the preview warn when it does not |

## rigs

```jsonc
"rigs": { "kid": {
  "parts": [
    { "id": "torso", "asset": "torso", "pivot": [0.5, 0.88], "z": 0 },
    { "id": "head", "parent": "torso", "asset": "head", "pivot": [0.5, 0.92], "at": [0, -100], "z": 2 },
    { "id": "mouth", "parent": "head", "asset": "mouth_closed", "frames": ["mouth_open", "mouth_o"], "at": [0, -16], "z": 3 }
  ],
  "poses": { "idle": { "head": { "rot": 0 } }, "wave": { "arm_upper_f": { "rot": -150 } } }
}}
```

- `pivot`: the point the part rotates and scales around, as a fraction of its own image. Draw position = that point.
- `at`: where this part's pivot sits, in pixels from the **parent's pivot**, in the parent's unrotated frame. The root part
  (no parent) sits at the layer's `x, y`.
- `z`: draw order inside the character (higher = in front). Back limbs negative, front limbs above the torso.
- `frames`: other images this part may swap to (listed so loaders and checks know them).
- `hidden`: true hides a part (still transforms its children).
- `poses`: per part `{ x, y, rot, sx, sy, alpha, frame }`; missing values keep the part's default.

## tracks

```jsonc
{ "target": "camera" | "<layer>" | "<layer>.<part>", "prop": "...", "keys": [[t, value, ease?], ...], "add": false }
```

- props: camera `x y zoom dolly rot`; layer `x y scale sx sy rot alpha frame`; part `x y rot sx sy alpha frame`;
  on a rig layer `pose` (values are pose names, blended with the ease, default `sineInOut`).
- the ease on a key shapes the segment that **ends** at that key. Eases: `linear step hold sineIn sineOut sineInOut quadIn
  quadOut quadInOut cubicIn cubicOut cubicInOut backOut elasticOut`.
- string values (`frame`, `pose` for non-blending) switch at the key.
- `"add": true` adds the value to the pose or start value instead of replacing it (a hop on top of a walk).

## effects (applied after tracks, in list order)

Every effect may have `from`, `to` (seconds; default the whole cutscene) and `ease`. Most keep their end value after `to`
(`"hold": false` turns that off).

| type | fields | does |
|---|---|---|
| `dollyZoom` | `amount` (-0.25), `subjectDepth` (1) | camera moves along z while the zoom keeps the subject plane the same size: vertigo. Negative = pull back + zoom in (background grows), positive = push in + zoom out (background falls away) |
| `kenBurns` | `zoom` (1.08), `panX`, `panY` | slow push and pan, every layer alike |
| `parallaxPan` | `panX` (60), `panY` | camera pan; near layers move more than far ones |
| `shake` | `amp` (4), `freq` (18), `rotAmp`, `decay` | seeded camera shake |
| `breathe` | `target`, `amount` (0.015), `period` (3.2) | stretch up / narrow around the pivot |
| `oscillate` | `target`, `prop` (y), `amp`, `period`, `phase` | sine on any numeric prop |
| `drift` | `target`, `vx`, `vy`, `wrap` | constant motion (clouds, fog) |
| `blink` | `target`, `frames` [open, closed], `every` [min, max], `length` | seeded blinks |
| `talk` | `target`, `frames` [closed, ...open shapes], `rate` | seeded mouth flaps while active |
| `fade` | `target` (none = whole picture), `fromAlpha`, `toAlpha` | fades |

All randomness is seeded from the target name, so a cutscene plays the same every time.

## cues

`{ "t": 2.9, "type": "say", "text": "Hi!", "textKey": "cutscene.intro.hi", "until": 6.2 }`. The adapter reports cues as
time passes; `say` is shown as a subtitle by the project's player, everything else is passed on (`sound`, `rumble`, ...).

## The projection (for ports and for reasoning about margins)

For a layer at depth `d`, camera `(cx, cy, zoom z, dolly k, rot r)`, stage centre `C`:

```
dist  = max(0.05, d - k)
s     = z * d / dist                       // the layer's on-screen scale
screen(p) = rotate_r_about_C( C + s * (p - C) - z * (cam - C) / dist )
```

At `k = 0` with the camera centred, every layer appears exactly as authored, so plates are painted at stage size plus
margin. Parts: `world = layerMatrix * T(at + offset) * R(rot) * S(sx, sy)` down the parent chain; an image is drawn with
its pivot at the part's origin. `cutscene-core.js` returns each item as a full matrix and as `x, y, rotation, scaleX, scaleY`
(skew from non-uniform parent scale is dropped in the decomposed form; keep `sx`/`sy` on parents small).
