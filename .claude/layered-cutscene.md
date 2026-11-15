# layered-cutscene: project profile (Schulweg)

Project-specific settings for the `layered-cutscene` skill (`.claude/skills/layered-cutscene/`).

- **Image source:** skill **`chatgpt-image`** (`.claude/skills/chatgpt-image/`, drives ChatGPT in the built-in browser with the
  user's subscription). Write the prompts as in `references/providers/manual-generator.md`, then generate each image with
  `chatgpt-image` (one chat per cutscene so the character stays the same; first image is the character reference, then the
  parts sheet, then the plates). Save raw files to the raw folder below. Fallback: the user generates by hand.
- **Style block:** (paste into every prompt; adjust once the first cutscene's look is agreed)
  ```
  Style: colourful pixel-art look like a cosy retro game, in the style of the attached title picture
  (assets/art/title-screen.jpg): warm light from the top left, dark plum outlines, friendly and kid-safe,
  German small-town setting, no text, no watermark.
  ```
  Attach `assets/art/title-screen.jpg` to the first prompt of every cutscene so the look matches the menu.
- **Style:** ChatGPT delivers high-resolution images with a pixel look, not real grid pixel art, so cutscenes use
  `"pixelArt": false` (smooth filtering; the adapter overrides the game's global nearest filtering). Stage 960x540, fit cover.
  The game's own art rules (`schulweg-pixel-art`, `docs/ART-BIBLE.md`) apply to the world, not to cutscene images.
- **Engine:** Phaser 3.90 (global `Phaser`, ES modules, no build step).
- **Runtime copy:** `cutscene/` (`cutscene-core.js`, `phaser3-adapter.js`; refresh with
  `node .claude/skills/layered-cutscene/scripts/install_runtime.mjs cutscene --engine phaser3`). `cutscene/CutsceneScene.js`
  is the game's own player scene (subtitles, skip, resume) and is not a copy.
- **Raw images (not shipped):** `art-src/cutscenes/<id>/` (ChatGPT downloads, parts sheets, `shot.md`); sliced PNGs in
  `art-src/cutscenes/<id>/sliced/`; shipped WebP made by `optimize_assets.py`.
- **Finished cutscenes (shipped):** `assets/art/cutscenes/<id>/` (`scene.json` + PNGs).
- **Start a cutscene:** from a running scene `playCutscene(this, '<id>', { onDone })` (import from `cutscene/CutsceneScene.js`;
  pauses the scene and resumes it); as a scene of its own `this.scene.start('Cutscene', { id, next: 'Menu' })`. To test one:
  open the game with `?cutscene=<id>` (plays before the menu; add `&debug` for `window.SCHULWEG_GAME`).
- **Preview while authoring:** with the dev server running (`.claude/launch.json`, `python -m http.server 8080`) open
  `http://localhost:8080/.claude/skills/layered-cutscene/tools/preview.html?scene=/assets/art/cutscenes/<id>/scene.json`.
- **Text:** the game is German first with English (`i18n/de.json`, `i18n/en.json`). Subtitles use `textKey` on `say` cues
  (keys under `cutscene.<id>.*` in both files); `text` is only for drafts and the demo.
- **Project rules:** `node scripts/check-cutscenes.mjs` checks every cutscene and that `cutscene/` matches the skill runtime;
  it runs in `scripts/check-all.mjs`. `cutscene` is in the Pages folder list (`.github/workflows/pages.yml`); `assets/` is
  copied whole. The service worker caches cutscene files on first play (network first), nothing to register.
- **Intro:** `assets/art/cutscenes/intro/` (Kilian waves, points at the school, the bell rings, "Los geht's!"), made with
  `chatgpt-image`; `scenes/BootScene.js` plays it once per browser before the menu (`?intro` replays, `?nointro`, `?debug`
  and `?bench` skip it). Subtitle keys `cutscene.intro.l1..l3` in `i18n/`.
- **Demo:** `assets/art/cutscenes/demo/` (drawn by code with `examples/demo/make_demo_art.py`, raw files in
  `art-src/cutscenes/demo/`). It is a test scene, not story content.
