# Engine: anything else (Unity, Godot, a custom engine)

`scene.json` is the contract; the runtime is about 400 lines of plain maths and ports directly.

## Option A: keep the JS core

If the engine can run JavaScript (web exports, embedded JS engines), call `createCutscene(json).evaluate(t)` and draw the
returned items. Each item has `key, x, y, rotation (radians), scaleX, scaleY, originX, originY, alpha` (sprite style) and
`matrix [a, b, c, d, e, f]` (image pixels → stage pixels), sorted back to front.

## Option B: port the evaluation

Per frame, at time `t`:
1. **Base state**: camera defaults (`x, y` = stage centre, `zoom 1, dolly 0, rot 0`, fade 1); each layer's start values;
   each rig part's defaults, then the pose blend (pose track: find the segment, ease it, lerp every prop between the two
   poses; frames switch at the half).
2. **Tracks**: sample keys (segment ease is on the end key; strings step), replace or add (`add: true`).
3. **Effects**: in list order, see the table in `scene-format.md` and `EFFECTS` in `cutscene-core.js`. Random effects use
   the hash noise from the core (`hash`, `strHash`, `noise1`); copy them exactly if the port must match the web version.
4. **Projection**: for each layer, `dist = max(0.05, depth - dolly)`, `s = zoom * depth / dist`,
   `M = Roll(C, -rot) * [s, 0, 0, s, C - s*C - zoom*(cam - C)/dist] * TRS(layer)`.
5. **Parts**: parents first; `world = parentWorld * TRS(at + (x, y), rot, sx, sy)` (root uses `M`); draw the image so its
   pivot pixel lands on the part origin.
6. **Sort**: by depth descending, then layer order, then part `z`.

Stage → screen: scale the stage to the view with `cover` or `contain` (`fitStage` in the core).

## Mapping tips

- Unity: one `SpriteRenderer` per part under one root; set `sortingOrder` from the sorted index; pixels-per-unit = 1 on a
  stage-sized orthographic camera makes the numbers carry over.
- Godot: `Sprite2D` per part with `offset` from the pivot, `z_index` from the sorted index, or use the matrix as `Transform2D`.
- Keep the scene files and the PNGs unchanged so the preview tool still works for authoring.
