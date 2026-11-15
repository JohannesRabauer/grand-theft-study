# Camera moves

Each move as a recipe with sensible numbers. Keep them slow: most cutscene moves take the whole shot.

| move | effect line | reads as |
|---|---|---|
| Vertigo, background grows | `{ "type": "dollyZoom", "amount": -0.3, "from": 0.3, "to": 8.5 }` | unease, realisation, "the world closes in" |
| Vertigo, background falls away | `{ "type": "dollyZoom", "amount": 0.25 }` | shock, isolation |
| Slow push in | `{ "type": "kenBurns", "zoom": 1.08 }` | focus, intimacy |
| Slow pull out | `{ "type": "kenBurns", "zoom": 0.94 }` (plates need margin) | reveal, ending |
| Parallax drift | `{ "type": "parallaxPan", "panX": 60 }` | travelling, establishing shot |
| Push in + parallax | kenBurns + parallaxPan together | lively establishing shot |
| Impact | `{ "type": "shake", "amp": 6, "from": 3.0, "to": 3.4, "decay": true }` | hit, door slam, landing |
| Breathing camera | `{ "type": "oscillate", "target": "camera", "prop": "y", "amp": 1.5, "period": 5 }` | handheld calm |

Vertigo needs real depth differences: sky 5-8, buildings 2.5-4, street 1.3-2, subject 1, foreground 0.5-0.8. With every
plate near depth 1 nothing happens.

## How much margin a plate needs

A plate at depth `d` is drawn at scale `s = zoom * d / (d - dolly)` about the stage centre, shifted by
`zoom * pan / (d - dolly)`. It covers the stage when, for width `W` (height alike):

```
plate_width * s  >=  W + 2 * |shift|      →   plate_width >= (W + 2 |shift|) / s
```

During a dolly zoom with amount `a` the zoom is `1 - a`, so `s = (1 - a) * d / (d - a)`:

| depth | a = -0.3 (bg grows) | a = +0.3 (bg falls away) |
|---|---|---|
| 6 | s = 1.24 | s = 0.74 → plate 1.36x the stage |
| 3 | s = 1.18 | s = 0.78 → 1.29x |
| 1.6 | s = 1.10 | s = 0.86 → 1.16x |
| 0.7 | s = 0.91 → 1.1x | s = 1.23 (foreground grows, so it may stay smaller) |

Rules of thumb: paint the backmost plate at least 1.4x the stage in both directions; paint ground and street strips wider
than the stage (they get cut at the sides first); foreground pieces only need to be big enough for their own shape. Always
run `check_scene.mjs` instead of trusting the table.

## Composition

- Keep the subject's eyes near a third line; leave room in the direction they look or move.
- One main move per shot; combine at most a slow move with a short shake.
- Fade in 0.5-0.8 s, fade out 0.6-1 s; hold the last picture 0.5 s before the fade.
- Subtitles sit at the bottom; keep faces and hands out of the lowest 15 % when there is a line.
