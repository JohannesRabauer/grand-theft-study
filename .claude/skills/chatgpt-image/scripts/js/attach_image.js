// OPTIONAL: attach a reference image to the composer before send_prompt.js (the picture the new image should match).
// The page cannot fetch local files, so the image travels inline. Make the constants with
//   python scripts/make_inline_ref.py <image> [--max 768]
// and paste its output line (const B64, NAME, MIME) in front of this script. Keep the image small (<= 80 KB).
// Attaches through the page's own file input, waits until a thumbnail shows, returns {attached: true}.
(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 20 && !document.querySelector('input[type="file"]'); i++) await sleep(1000);
  const inputs = Array.from(document.querySelectorAll('input[type="file"]'));
  const input = inputs.find(i => !i.accept || /image/.test(i.accept)) || inputs[0];
  if (!input) return { attached: false, error: 'no file input' };
  const bytes = Uint8Array.from(atob(B64), c => c.charCodeAt(0));
  const dt = new DataTransfer();
  dt.items.add(new File([bytes], NAME, { type: MIME }));
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  for (let i = 0; i < 20; i++) {
    await sleep(700);
    if (document.querySelector('form img[src^="blob:"], [data-testid*="attachment"]')) return { attached: true };
  }
  return { attached: false, error: 'no thumbnail after upload; take a screenshot' };
})()
