---
name: layered-cutscene
description: Make layered, animated cutscenes (2.5D, "paper puppet" style) rendered live by the engine. The background is split into depth layers and characters into body parts (torso, head, arms, hands, legs, eyes, mouth); a scene file rigs and animates them with parallax, dolly-zoom (vertigo), Ken Burns, breathing, waving, blinking, talking and subtitles. Use when the user wants a cutscene, an animated story picture, an intro or outro scene, a talking character over a background, a parallax or vertigo shot, or images split into layers or body parts for animation. Covers planning the shot, getting the images (from any image generator, a delegated skill or code), slicing sheets into parts, rigging, animating, checking and playing it in the project's engine. Not for gameplay sprites or video export.
---

# layered-cutscene

A cutscene is **data plus images, not a video**: separate PNG layers and body parts, a `scene.json` that places, rigs and
animates them, and a small runtime that the engine evaluates each frame. The same scene file plays in the preview tool and
in the game.

```
image source ──► raw sheets ──► slice_parts.py ──► parts + plates ──► scene.json ──► check + preview ──► engine adapter
(per project)    (art-src/)                         (assets dir)        (rig, tracks,     (check_scene.mjs,   (Phaser, canvas,
                                                                         effects, cues)    tools/preview.html)  ports)
```

## Step 0: read the project profile

Everything project-specific (image source, engine, style, folders, how a cutscene is started) lives in
**`.claude/layered-cutscene.md`** in the project root, *outside* this skill folder, so the skill can be copied to other
projects unchanged. Read it first and follow it over the defaults here.

If it does not exist, ask the user these (one AskUserQuestion), then write the profile from `templates/project-profile.md`:
1. **Image source:** an image generator used by hand (ChatGPT, Midjourney, ...), another skill that makes images, an image API,
   or images drawn by code. See `references/providers/`.
2. **Engine:** Phaser 3, plain canvas/web page, or another engine (then follow `references/engines/porting.md`).
3. **Style:** painted or pixel art (this changes filtering, slicing and how parts may move); stage size (default 960x540).
4. **Folders:** where raw generator output goes (not shipped) and where finished cutscenes go (shipped).

## Step 1: plan the shot

Write `<source dir>/<id>/shot.md` before making any image: beats with times, the camera move, the layer list with depths,
the character parts needed, the poses, the lines of dialogue. Keep a cutscene 5 to 20 seconds; chain several for a longer
story. Choose the camera move from `references/camera-moves.md` and work out how much **margin** each plate needs there
(a dolly or pan reveals edges; the formula and table are in that file).

Layer depth: `1` is the subject plane (the characters), `> 1` is behind (sky 5-8, skyline 2.5-4, street 1.3-2), `< 1` in
front (foreground bush 0.5-0.8). Depth decides parallax and how a dolly zoom stretches the picture.

## Step 2: get the images

Follow the provider file the profile names:
- `references/providers/manual-generator.md`: you write the prompts (style block, parts sheet, background plates), the user
  generates and saves the files, you continue when they say so. This is how ChatGPT with a subscription is used.
- `references/providers/delegate-skill.md`: hand the same prompts to another skill the profile names.
- `references/providers/procedural.md`: draw the images with code (Pillow, canvas). `examples/demo/make_demo_art.py` is a
  full example.

Whatever the source, it delivers the same things: **background plates** (one image per depth layer, no people, wider than
the stage) and **parts sheets** (each body part separate, on a flat key colour or real transparency, in a neutral pose,
all at one scale). `references/rigging.md` says how to cut a character so the joints do not show gaps when parts rotate.

## Step 3: slice and place

```bash
python scripts/slice_parts.py <raw>/hero_sheet.png <out>/<id> --merge 24 --names torso,head,arm_upper_f,...
python scripts/slice_parts.py <raw>/bg_sky.png <out>/<id> --single bg_sky --opaque
python scripts/slice_parts.py <raw>/fg_bush.png <out>/<id> --single fg_bush
```

Run once without `--names`, **look at `<sheet>_contact.png`** next to the sheet (Read the image) to see the numbered reading order, then run again with
the names. Use `--grid 4x3` when the generator put one part per cell, `--merge N` for parts made of separate pieces (a pair of
eyes), `--scale F` to bring a big sheet to stage size (the same factor for every sheet of one character), `--pixel N` for
pixel art. `parts.json` records sizes and pivot guesses from the names; check pivots in the preview.

Slice into a **working folder that is not shipped** (`<source dir>/<id>/sliced/`), then make the shippable files:

```bash
python scripts/optimize_assets.py <source dir>/<id>/sliced <out>/<id> --scene <out>/<id>/scene.json --quality 88
```

It converts every asset named in `scene.json` to a small WebP (alpha kept; real run: 6.9 MB of PNG became 0.7 MB) and rewrites
the `assets` map. Run it after every re-slice; the engine loads the WebP files.

## Step 4: rig and animate (`scene.json`)

The format is in `references/scene-format.md`; start from `templates/scene.template.json` or the demo
(`examples/demo/`). In short:
- `layers`: plates (`asset`) or characters (`rig`), each with a `depth`; mark the backmost plate `"cover": true`.
- `rigs`: parts with `parent`, `pivot` (0..1 in the part's own image), `at` (pixel offset from the parent's pivot), `z`
  order, optional swap `frames`; named `poses`.
- `tracks`: keyframes `[time, value, ease]` on the camera, a layer or `layer.part` props (`x y rot sx sy alpha frame`), and a
  `pose` track that blends between poses.
- `effects`: procedural motion on top (`dollyZoom kenBurns parallaxPan shake breathe oscillate drift blink talk fade`).
- `cues`: timed events; `say` shows a subtitle, other types are passed to the game.

To place parts: from `parts.json` and the contact sheet note where each joint sits in its part's image, then `at` = joint
position minus the parent's pivot position (pixels, unscaled). Scale the whole character with the rig layer's `scale` (the parts
stay at full resolution), compare in the preview with `pivots` on, and fix joints in the idle pose and the extreme pose.

Prefer **poses + effects** over many hand keys: a pose track for the gestures, `breathe` on the torso, a small `oscillate`
on the head, `blink`, `talk` while a line is spoken. Small amounts read best: breathing 1-2 %, head sway 1-3 degrees, a
vertigo of 0.2-0.35.

## Step 5: check it

1. `node scripts/check_scene.mjs <out>/<id>/scene.json`: schema errors, missing files, unused assets, and **every moment a
   cover plate leaves the stage empty**. Fix all errors and coverage warnings.
2. Preview: serve the project root and open
   `.claude/skills/layered-cutscene/tools/preview.html?scene=/<out>/<id>/scene.json` (`&paused&t=4` to stop at a time;
   toggles for pivots and bounds). Take screenshots at the start, at each beat and at the end; check joints, the
   subject keeps its size during a dolly zoom, and nothing pops.
3. In the engine, as the profile describes (Phaser: `?cutscene=<id>`).

## Step 6: engine runtime

`runtime/cutscene-core.js` is engine agnostic (pure maths, no DOM). Adapters: `runtime/phaser3-adapter.js`,
`runtime/canvas2d-adapter.js`. Copy them into the project with
`node scripts/install_runtime.mjs <project runtime dir> --engine phaser3`, and run it again with `--check` after changing the
skill (the copies say "do not edit here"). The engine files are in `references/engines/`; for Unity, Godot or anything else,
`references/engines/porting.md` gives the maths so the same `scene.json` plays there.

## Rules

- Never bake a cutscene into a video; the engine renders it from the layers.
- Plates need margin for the camera move; check coverage, do not guess it.
- One scale per character: every sheet of a character is sliced with the same `--scale`.
- Painted art is filtered smoothly even in a pixel-art game; pixel-art cutscenes keep nearest filtering, avoid
  rotating small pixel parts (swap frames instead) and keep zooms slow or in whole steps (`references/rigging.md`).
- Raw generator output stays in the source folder; only sliced files and `scene.json` are shipped.
- Text a player reads goes through the project's translations when it has them (`textKey` on a `say` cue).
