// leadbtn.mjs — the small buttons that open a list (tools/leadbtn_ui.js), pressed the way a person does it: the button, then the line in the list.
const nap = ms => new Promise(r => setTimeout(r, ms));
/* press the button `sel`, also when it stands in the list behind "How did it go?" / "More"; true = pressed */
export async function press(page, sel, o){
  const how = await page.evaluate(sel => { const L = [...document.querySelectorAll(sel)], e = L.find(x => x.getClientRects().length) || L.find(x => { const g = x.closest('.lb-g'); return g && g.getClientRects().length; }), g = e && !e.getClientRects().length && e.closest('.lb-g'); document.querySelectorAll('[data-t-lb]').forEach(x => x.removeAttribute('data-t-lb')); if (!g) return null;
    g.querySelector('[data-lb]').setAttribute('data-t-lb', '1'); return [...g.querySelectorAll('[data-lb-rest] button,[data-lb-rest] a')].indexOf(e); }, sel);
  const t = (o && o.timeout) || 6000; try { if (how == null) { await page.click(sel, { timeout: t }); return true; }
    await page.click('[data-t-lb]', { timeout: t }); await nap(250); await page.click('.lb-m [data-lb-i="' + how + '"]', { timeout: t }); return true; } catch (e) { return false; }
}
/* the list of people of one lead: open it from the button in `box`, one tap on the person */
export async function sendTo(page, box, email){ try { await page.click(box + ' [data-lb=send],' + box + ' [data-lb=calls]', { timeout: 6000 }); await nap(300); await page.click('.lb-m [data-lb-to="' + email + '"]', { timeout: 6000 }); return true; } catch (e) { return false; } }
/* open or close "Leads at risk" / "No project yet" */
export const strip = (page, k, on) => page.evaluate(([k, on]) => { const B = window._gcLeadBtn; if (B && B.on(k) !== on) B.toggle(k, on); }, [k, on !== false]);
