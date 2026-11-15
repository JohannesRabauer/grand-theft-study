// Deletes the NEWEST share links on https://chatgpt.com/settings/data-controls, one row at a time, and only as many as given.
// Put the settings first:   const COUNT = 3;   (how many links this run created)   const DRY = true;   (true = only list)
// Always run once with DRY = true, check that the first COUNT row titles are the images you generated (and dated today) and that
// older rows are not yours, then run again with DRY = false.
// Why not "delete all": the list may hold other links (earlier images of the user), and the settings page has a "delete all
// chats" row whose button says "Alle löschen" / "Delete all". This script only clicks the per-row trash buttons of the
// shared-links dialog.
(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const manage = Array.from(document.querySelectorAll('button')).find(b => /^(Verwalten|Manage)$/.test(b.innerText.trim()));
  const dialogOf = () => Array.from(document.querySelectorAll('[role="dialog"]')).find(d => /(Geteilte Links|Shared links)/.test(d.innerText));
  if (!dialogOf() && manage) { manage.click(); await sleep(3500); }
  const dialog = dialogOf();
  if (!dialog) return { error: 'shared links dialog not found (open the settings page, wait, retry)' };
  const rows = () => Array.from(dialog.querySelectorAll('tbody tr'));
  const title = r => r.innerText.replace(/\s+/g, ' ').trim();
  const before = rows().map(title);
  if (DRY) return { dry: true, wouldDelete: before.slice(0, COUNT), keep: before.slice(COUNT) };
  const deleted = [];
  for (let i = 0; i < COUNT; i++) {
    const row = rows()[0];
    if (!row) break;
    const btn = row.querySelector('button[aria-label="Geteilten Link löschen"], button[aria-label="Delete shared link"]');
    if (!btn) return { error: 'no trash button in the first row', deleted };
    deleted.push(title(row));
    btn.click();
    await sleep(1800);
  }
  return { deleted, left: rows().map(title) };
})()
