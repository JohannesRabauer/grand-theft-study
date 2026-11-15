# layered-cutscene: project profile

Project-specific settings for the `layered-cutscene` skill. The skill reads this file first; it lives outside the skill
folder so the skill can be copied to another project unchanged.

- **Image source:** <manual generator: ChatGPT | Midjourney | ... > / <skill: name> / <api: tool> / <procedural>
- **Style block:** (paste into every prompt)
  ```
  Style: ...
  ```
- **Style:** <painted | pixel art>; stage <960x540>; fit <cover | contain>
- **Engine:** <phaser3 | canvas2d | other: see references/engines/porting.md>
- **Runtime copy:** `<dir>` (install with `node .claude/skills/layered-cutscene/scripts/install_runtime.mjs <dir> --engine <engine>`)
- **Raw images (not shipped):** `<art-src/cutscenes>/<id>/`
- **Finished cutscenes (shipped):** `<assets/cutscenes>/<id>/` (scene.json + PNGs)
- **Start a cutscene:** <how the game plays one, how to test one>
- **Text:** <literal subtitles | translation keys in ...>
- **Project rules:** <anything else: deploy lists, caching, art rules that apply>
