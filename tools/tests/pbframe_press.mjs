// pbframe_press.mjs — patch PBSIMPLE: press a PlanBuilder button the way a person does now. Most of the old bar lives in More: open More, open its
// group, press it. A button that is in view is pressed where it is. `fr` = the PlanBuilder page or frame (Playwright).
export async function reveal(fr, sel) {
  if (await fr.locator(sel).first().isVisible().catch(() => false)) return true;
  if (!await fr.locator('#pbf-panel').isVisible().catch(() => false)) await fr.click('#pbf-more');
  const g = await fr.evaluate(q => { const e = document.querySelector(q), s = e && e.closest('.pbf-g'); return s && !s.classList.contains('open') ? s.dataset.g : s ? '' : null; }, sel);
  if (g) await fr.click(`#pbf-panel [data-g="${g}"] > .pbf-gh`);
  return g !== null && await fr.locator(sel).first().isVisible();
}
export async function press(fr, sel) { if (!await reveal(fr, sel)) throw new Error('not in view and not in More: ' + sel); await fr.locator(sel).first().click(); }
