# Provider: an image generator the user runs by hand (ChatGPT, Midjourney, Firefly, ...)

You write the prompts, the user generates and saves the images, you continue from the saved files. Works with any chat
or web image generator; ChatGPT (subscription, GPT image generation) is the example here.

## Hand-off format

Give the user one numbered block per image, each with: the prompt in a code block, the file name, the folder
(`<source dir>/<id>/`), and what to check before saving (background flat, nothing cut off, parts not touching). Ask for
**all images of one character in the same chat** and to attach the reference picture to every later request. Then stop
and wait until the user says the files are there; list the folder to confirm before slicing.

## 1. Style block (repeat it at the start of every prompt)

Write it once per project into the profile and paste it verbatim each time, so the look stays the same. Example:

```
Style: clean 2D cartoon illustration for a children's game, soft cel shading, dark plum outlines (#22202c),
warm evening light from the top left, limited palette, no text, no watermark.
```

## 2. Character reference (first image of a character)

```
<style block>
Character reference sheet of <name>: <age, build, hair, clothes, colours, one memorable detail>.
Full body, front view turned slightly (3/4), standing straight, arms hanging relaxed slightly away from the body,
legs slightly apart, neutral friendly face. Plain light grey background. One single figure.
```
Save as `<char>_ref.png`. Every later prompt says "the same character as in the attached reference".

## 3. Parts sheet (the important one)

```
<style block>
Paper-puppet parts sheet of the same character as in the attached reference, same scale, same 3/4 view.
Each body part drawn separately with generous empty space between parts (no part touches another), laid out in rows:
row 1: torso with neck (no arms, no head, shoulder and hip areas fully drawn), head without eyes and mouth (blank face, with ears and hair);
row 2: front upper arm, back upper arm, front forearm with sleeve end, back forearm, front hand open, back hand open;
row 3: front thigh, back thigh, front lower leg with shoe, back lower leg with shoe;
row 4: pair of open eyes, pair of closed eyes, mouth closed smile, mouth open, mouth "o".
Limbs straight and vertical, with rounded overlapping joint ends like a paper puppet, but WITHOUT any circles, dots, pins or
joint markers drawn on them (generators like to add them; they stay visible when the parts rotate). No shadows on the ground.
Flat solid pure magenta background (#FF00FF) everywhere, no gradient, no texture. Nothing magenta on the character.
```
- If the character wears pink or purple, use pure green `#00FF00` and say so to the slicer with `--key #00ff00`.
- ChatGPT can also produce a real **transparent background**: add "transparent background, PNG". If the download has
  real alpha the slicer uses it (`--key auto`).
- Request the largest size the generator offers. The slicer brings it down with `--scale`.
- If the generator merges parts or keeps one part touching another, ask it to "move the parts further apart, in a
  4 x 4 grid, one part per cell" and slice with `--grid 4x4`.
- For whole head frames (painted styles): "the head of the same character four times in a row: neutral, eyes closed,
  mouth open talking, mouth "o"".

## 4. Background plates

Ask for each depth layer separately and **without people**, wider than the stage (landscape 3:2 or the widest offered):

```
<style block>
Background plate for a cutscene, no people, no animals, no text. <place, time of day, mood>.
Only the far layer: sky and distant <skyline / hills>, nothing in the foreground, the lower third may stay simple
because a street layer covers it. Wide landscape format with extra room on every side.
```
```
<style block>
Only the middle layer of the same scene as the attached picture: <houses / trees>, same light and colours,
on a flat solid pure magenta background (#FF00FF) where the sky would be. Wide landscape format.
```
```
<style block>
A single foreground element for the same scene: <a bush / a lamp post / a fence piece>, seen close up, on a flat solid
pure magenta background (#FF00FF), nothing cut off at the edges.
```
Another route that keeps the light consistent: generate the whole background once, then ask the generator to
"remove the <houses> and fill in the sky behind them" for the far plate, and to "show only the <houses> on magenta" for the
middle plate.

## 4b. Generating in one chat

Keep the character reference, the parts sheet and all plates in **one chat**: the style and the character stay the same. Order:
character reference, parts sheet, far plate, middle plate (magenta), foreground plate (magenta). The generator will often
paint houses and trees into the far plate as well; that is fine when the middle plate frames them at the same positions
(ask for "the same scene"), so the layers line up at rest and separate only when the camera moves.

## 5. Checks before slicing

- every file is in `<source dir>/<id>/` with the agreed name;
- backgrounds really have no people; the foreground items are not cut at the edges;
- the parts sheet background is flat (zoom in on the corners) and no parts touch.
Then go on with Step 3 of SKILL.md.
