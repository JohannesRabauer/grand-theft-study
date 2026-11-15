# Provider: another skill (or an image API tool) makes the images

Use when the project profile names a skill or tool for images (`image source: skill <name>` or `api <tool>`).

1. Write the same prompts as in `manual-generator.md` (style block, reference, parts sheet, plates).
2. Invoke the named skill with each prompt and the target file path, or call the tool. Pass the reference image when the
   skill or tool takes one, so the character stays the same.
3. Ask for flat key-colour or transparent backgrounds exactly as in `manual-generator.md`; the slicer does the rest.
4. Look at every result (Read the image) before slicing. Regenerate what breaks the rules (people in a plate, touching
   parts, a gradient background).

An image API costs money per image: say how many images you are about to request before the first call, unless the
profile already allows it.
