---
name: chatgpt-image
description: Generate an image with ChatGPT (web) driven through the built-in browser of the Claude desktop app, and save it as a PNG file on disk. Uses the user's own ChatGPT subscription, no API key. Handles sending a prompt (optionally with a reference image), waiting for the result, getting the full-size PNG through a temporary share link, and deleting that link. Use when an image should be made with ChatGPT, one image at a time, and saved to a path. Project independent; callers decide the prompts, folders and what to do with the image.
---

# chatgpt-image

Prompt in, PNG file out, through the ChatGPT website in the app's **built-in browser** (`mcp__Claude_Browser__*` tools). The
browser steps are tool calls; everything else is a script. Extracted from the card-art workflow of the xdev-ai-cards project
and made independent of it: no card, project or folder knowledge in here.

## Inputs a caller gives

- the **prompt text** (the caller writes it; this skill does not know your style),
- the **output path** (`art-src/x/hero_sheet.png`),
- optional: a **reference image** to attach, a **ChatGPT project / chat URL** (a project page keeps the chats and its
  instructions together; default `https://chatgpt.com/`).

## Preconditions

- The user is logged in to ChatGPT in the built-in browser. Never enter passwords, never solve captchas. If a login page,
  captcha, rate limit or safety message shows up: stop and tell the user.
- Run `tabs_context` first; if the Browser pane is hidden, ask the user to show it (a hidden pane throttles the page).
- Why the download goes through a share link: the app's browser pane opens an OS save dialog for downloads, and ChatGPT's
  content security policy blocks sending data from the page to localhost. A **public share link** for the one image is the
  route that works. It is temporary: delete it afterwards (step 6). Tell the user once, before the first image, that a
  short-lived public link will be created and removed.

## One image

1. **Open a chat:** `navigate` to the chat or project URL (a new chat). `read_page`/`screenshot` once to confirm the
   composer is there and nobody is asked to log in.
2. **Reference image (optional, rarely worth it):** the page cannot fetch local files or other hosts (ChatGPT's content security
   policy blocks it), so a reference must travel inline in the tool call. `python .claude/skills/chatgpt-image/scripts/make_inline_ref.py <image> --max 288 --quality 55`
   makes a ~10 KB line (the number of tokens is the cost: 80 KB would be far too much); paste it in front of
   `scripts/js/attach_image.js` and run that. Expect `{attached: true}` (untested so far). Usually better: describe the style in
   words, and let the first generated image of the chat be the reference for the rest (see "Several images that must match").
3. **Send:** run `scripts/js/send_prompt.js` in the javascript tool with the prompt as a JSON string in front:
   `const PROMPT = "<prompt, JSON-escaped>";`. Expect `{sent: true}`. If the prompt is still in the box afterwards, take a
   screenshot and click the send button.
   **Saving tokens over many images:** the page keeps `window` between javascript calls, so define the two scripts once as
   functions (`window.__send = async PROMPT => {...}` from send_prompt.js, `window.__wait = async () => {...}` from
   wait_and_share.js) and then call `await window.__send("...")` and `await window.__wait()` for each further image.
4. **Wait and share:** run `scripts/js/wait_and_share.js`. It waits for a new big image (the page drops older images from the
   DOM, so "new" means an address `send_prompt.js` had not seen; generation takes 40-90 s) and returns
   `{links: ["https://chatgpt.com/s/..."], size: [w, h]}`. If it returns `{pending: true}` run it again; the tool times out
   after about 45 s per call. If it returns an error, take a screenshot: the share dialog may need a click by hand (share
   icon at the image's bottom right, "Link kopieren"/"Copy link"; the page may say it could not copy, that is fine).
5. **Download:** `python .claude/skills/chatgpt-image/scripts/fetch_shared_image.py <link> <output path>`; it saves the full
   PNG and says whether it has transparency. **Look at the image** (Read it) before going on.
6. **Delete the links:** `navigate` to `https://chatgpt.com/settings/data-controls`. Run `scripts/js/delete_shared_links.js`
   first with `const COUNT = <links made by this run>; const DRY = true;`: it lists the rows it would delete (newest first) and
   the rows it keeps. Check that the first COUNT titles are your images dated today; the list often holds the user's older
   links, which must stay. Then run it again with `DRY = false`. For a batch, do this once at the end, not after every image.

## Several images that must match (character, scene, style)

- Stay in **one chat** for everything that belongs together; ChatGPT then keeps the character and style. Generate the
  reference picture first, then say "the same character/scene as the picture above" in each follow-up prompt.
- A follow-up is the same loop: step 3 (send) with the next prompt on the open chat (no `navigate`), step 4, step 5.
  `send_prompt.js` remembers how many images the chat already shows, so `wait_and_share.js` waits for a new one.
- Put the **same style block** at the start of every prompt (the caller owns it).
- Ask for flat key-colour or "transparent background, PNG" in the prompt when the image will be cut out; the downloaded PNG
  is the original, so real transparency survives (`fetch_shared_image.py` reports it).

## Notes and failure handling

- ChatGPT sometimes answers "I couldn't generate the image": send a short follow-up ("Please try again and generate the
  image.") in the same chat. It may show two variants: skip the question, scroll down, use the share icon, choose
  "Dieses Bild"/"This image", then "Link kopieren"/"Copy link" (the script does this).
- Timing: after clicking the share icon wait a second before "Copy link"; if `links` comes back empty, click copy again. After
  inserting a long prompt the send button can move a few pixels; the script finds it by label, not by position.
- The scripts match German and English labels. The English ones are untested; the German ones come from the card-art
  workflow. If a label is not found, use `find`/`read_page`, take a screenshot and click by hand instead of guessing.
- Generate **one image at a time** and let the caller look at the first ones before producing many. No retry loops on rate
  limits, refusals or changed UI: stop and report.
- Drafts survive navigation: `send_prompt.js` clears the composer first so an old draft is never sent along.
- Never click a page-level "Alle löschen"/"Delete all" button on the settings page (it is the **delete all chats** row), and
  never "delete all shared links": the list can hold links that are not yours. Delete row by row, newest N only.
- The javascript tool times out after 45 s. A wait script must return before that (`{pending: true}`), and a script that was cut
  off may still be running in the page: look at the page (screenshot) before running it again.
- If the browser pane is hidden or in the background, the page's animation frames are throttled and ChatGPT may stall; the
  pane should be displayed while an image is generated.
- Lessons from a real run (6 images in one chat): the first image of a chat is the character/style reference; the follow-up
  prompts ("Now the ... of the same character, in the same style") kept the look identical; sheets with a flat magenta
  background came back clean; each image is 1536x1024.
- Only the user's own ChatGPT account is used, through its normal web UI. Generated images are subject to ChatGPT's own
  terms and limits.
