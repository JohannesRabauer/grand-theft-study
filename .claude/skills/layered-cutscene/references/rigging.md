# Cutting and rigging characters

## Which parts

| need | parts |
|---|---|
| talking head shot | torso (with neck), head (face without eyes and mouth), eyes open/closed, 3-5 mouth shapes, optional brows |
| gestures | + upper arm, forearm, hand per side (front and back) |
| full body, standing | + thigh, shin with shoe per side (or a single legs piece when the legs never move) |
| walking | + feet separate, hip piece |

Name parts by side **front/back** (`_f`, `_b`) rather than left/right: it says what is drawn in front of the torso.

When separate eyes and mouths look pasted on (painted styles, strong shading), use **whole head frames** instead: `head`,
`head_blink`, `head_talk_a`, `head_talk_b`, swapped with `frames`, `blink` and `talk` on the head part.

## Joints without gaps

Parts rotate around a pivot, so each part must **overlap** its parent at the joint:
- round the ends of limbs (a semicircle cap the width of the limb), with the pivot at the centre of that cap;
- draw the hidden end a little longer (the upper arm continues under the shoulder of the torso);
- put the child behind or in front of the parent consistently (`z`): back arm and back leg behind the torso, front arm in
  front, head above the torso, eyes and mouth above the head;
- sleeves and trousers end in the child piece, not exactly at the joint.

Ask the generator for parts "with rounded overlapping joint ends, like a paper puppet", and for the torso "with the shoulder
and hip areas drawn fully, nothing cut off".

## Pivots and placement

`slice_parts.py` guesses pivots from the names (head: bottom centre, limbs: top centre, torso: hips). To place parts:

1. Root part (torso) at the layer `x, y`; its pivot at the hips.
2. For each child, `at` = (where the joint is on the parent's image) - (parent's pivot point), in pixels.
   Example: torso 97x123 with pivot `[0.5, 0.88]` = (48.5, 108); the neck is at (48.5, 8) → head `at: [0, -100]`.
3. Open the preview with `pivots` and `bounds` on, and nudge `at` until the joints sit right in the idle pose **and** in the
   most extreme pose.

Rotation is in degrees, clockwise on screen. A limb hanging down: positive rotation swings its lower end towards -x (left).

## Poses and motion

- Define 2-6 named poses (`idle`, `wave`, `point`, `shrug`, `surprised`) and blend with a `pose` track; ease `backOut` for a
  lively gesture, `sineInOut` for calm ones.
- Add life with effects instead of keys: `breathe` torso 0.012-0.02, head `oscillate rot` 1-3 deg over 3-5 s, `blink`
  every 2-5 s, `talk` only while a line is spoken, a small `y` hop (`add: true`) at the start of a gesture.
- Overlap: let the hand follow the forearm a few frames late (key it 0.05-0.1 s later), let the head move before the body.

## Pixel art

- Cut and slice at the art's native pixel size (`--pixel N` if the generator delivered it scaled up), set `"pixelArt": true`.
- Rotating small pixel parts makes them jagged: prefer `frames` (pre-drawn poses) for arms and heads, rotate only by
  multiples of 90 degrees or very large parts.
- Slow sub-pixel zooms shimmer with nearest filtering: keep zooms in whole steps, or render the plate larger.
