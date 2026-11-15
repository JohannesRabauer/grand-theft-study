// Run in the javascript tool on a ChatGPT chat page (a new chat, or an open chat for a follow-up).
// Put the prompt in front as a JSON string so no character needs escaping:   const PROMPT = "....";
// Waits for the composer, closes an open dialog, CLEARS any leftover draft (drafts survive navigation and would be sent too),
// inserts the prompt, remembers which big images the chat already shows (wait_and_share.js waits for a NEW one) and presses send.
// Returns {sent: true, seen} or {sent: false, error}.
(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 20 && !document.querySelector('[contenteditable="true"]'); i++) await sleep(2000);
  await sleep(1500);
  const box = document.querySelector('[contenteditable="true"]');
  if (!box) return { sent: false, error: 'no composer (logged out? captcha?)' };
  if (document.querySelector('[role="dialog"]')) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(600); }
  // ChatGPT keeps only the images near the viewport in the page, so counting images is unreliable: remember their addresses
  window.__seen = new Set(Array.from(document.images).filter(im => im.naturalWidth > 1000 && !im.closest('[role="dialog"]')).map(im => im.src));
  box.focus();
  document.execCommand('selectAll'); document.execCommand('delete'); await sleep(400);
  document.execCommand('insertText', false, PROMPT); await sleep(1500);
  // the send button appears only once the composer holds text; give the page a few seconds, retry the insert once
  const findBtn = () => Array.from(document.querySelectorAll('button')).find(b =>
    b.getAttribute('data-testid') === 'send-button' || /^(Senden|Prompt senden|Send prompt|Send message)$/.test(b.getAttribute('aria-label') || ''));
  let btn = null;
  for (let i = 0; i < 8 && !(btn = findBtn()); i++) {
    if (i === 3 && !box.innerText.trim()) { box.focus(); document.execCommand('insertText', false, PROMPT); }
    await sleep(700);
  }
  if (!btn) return { sent: false, error: 'no send button', composerChars: box.innerText.length };
  btn.click();
  return { sent: true, seen: window.__seen.size };
})()
