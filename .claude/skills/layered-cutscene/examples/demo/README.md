# Demo cutscene

A 9-second test scene: an evening street, a kid who waves and says a line, and a vertigo move (the kid keeps their size
while the town grows and the bush shrinks). Every image is drawn by `make_demo_art.py` (the procedural provider), shaped
like generator output, so it exercises the whole pipeline.

Rebuild from the project root (paths as in the Schulweg profile; use your own profile's folders elsewhere):

```bash
S=.claude/skills/layered-cutscene
python $S/examples/demo/make_demo_art.py art-src/cutscenes/demo
python $S/scripts/slice_parts.py art-src/cutscenes/demo/hero_sheet.png assets/art/cutscenes/demo --merge 24 \
  --names torso,head,arm_upper_f,arm_upper_b,arm_fore_f,arm_fore_b,thigh_f,thigh_b,shin_f,shin_b,hand_f,hand_b,eyes_open,eyes_closed,mouth_closed,mouth_open,mouth_o
python $S/scripts/slice_parts.py art-src/cutscenes/demo/bg_sky.png assets/art/cutscenes/demo --single bg_sky --opaque
for n in bg_town bg_street fg_bush; do python $S/scripts/slice_parts.py art-src/cutscenes/demo/$n.png assets/art/cutscenes/demo --single $n --key alpha --pad 0; done
cp $S/examples/demo/scene.json assets/art/cutscenes/demo/scene.json
node $S/scripts/check_scene.mjs assets/art/cutscenes/demo/scene.json
```
