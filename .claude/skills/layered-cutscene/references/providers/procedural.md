# Provider: images drawn by code

Fully automatic, good for placeholders, simple flat styles and pixel art. `examples/demo/make_demo_art.py` is a complete
example with Pillow: a sky plate with a glow, a skyline and a street strip on transparency, a foreground bush, and a
character parts sheet on magenta that goes through `slice_parts.py` like any generator output.

Tips:
- draw at 2x and shrink with LANCZOS for clean edges in painted styles; draw at 1x without smoothing for pixel art;
- seed every random choice, so the art is the same on every run;
- produce the same deliverables as a generator would (plates + a parts sheet on a key colour), so the rest of the pipeline
  does not care where the images came from;
- in a pixel-art game with its own drawing code (canvas helpers, palette rules), follow the project's art rules instead of
  the demo's style.
