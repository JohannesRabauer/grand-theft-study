// Run right after send_prompt.js. Waits for a NEW generated image (a big image whose address send_prompt.js had not seen), opens
// the share dialog of that image ("This image" if ChatGPT made two variants), clicks "Copy link" (creates a PUBLIC link:
// delete it afterwards) and returns the link(s) shown in the dialog.
// The javascript tool times out after about 45 s: this polls about 30 s and then returns {pending: true}; run it again (the
// page keeps window.__seen). Generation takes 40-90 s, so expect one or two {pending: true}.
// If ChatGPT answers that it could not generate the image, send a short retry in the same chat and call this again.
// Labels in German and English (the English ones are untested: when something is not found, take a screenshot).
(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // images inside dialogs (the share preview) are not chat images
  const fresh = () => Array.from(document.images).filter(im => im.naturalWidth > 1000 && !im.closest('[role="dialog"]') && !(window.__seen || new Set()).has(im.src));
  for (let i = 0; i < 12 && !fresh().length; i++) await sleep(2000);
  if (!fresh().length) return { pending: true, text: document.body.innerText.slice(-160) };
  await sleep(1500);
  const last = fresh().pop();
  last.scrollIntoView({ block: 'center' }); await sleep(800);
  const size = [last.naturalWidth, last.naturalHeight];
  const byText = (re, sel = 'button, [role="menuitem"]') => Array.from(document.querySelectorAll(sel)).find(e => re.test(e.innerText.trim()));
  // the share button that belongs to THIS image: walk up from the image until a container holds one
  const shareRe = /Generiertes Bild \d+ teilen|Share generated image/i;
  const findShare = root => Array.from(root.querySelectorAll('button')).find(b => shareRe.test(b.getAttribute('aria-label') || ''));
  let el = last, share = null;
  while (el && !(share = findShare(el))) el = el.parentElement;
  if (!share) return { error: 'no share button next to the image', size };
  share.click(); await sleep(1500);
  const one = byText(/^(Dieses Bild|This image)/); if (one) { one.click(); await sleep(1500); }
  const copy = byText(/^(Link kopieren|Copy link)/); if (!copy) return { error: 'no copy-link button', size };
  copy.click(); await sleep(2500);
  const links = Array.from(document.querySelectorAll('input')).map(i => i.value).filter(v => /chatgpt\.com\/s\//.test(v));
  return { links, size };
})()
