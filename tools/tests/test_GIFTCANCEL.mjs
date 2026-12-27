// test_GIFTCANCEL.mjs <build-dir> [pictures] — an admin presses Cancel on a gift code (Marketing > Referral program): the CRM's own box asks, not the browser's (12/27). Made-up only.
import { part, ok, step, open, sleep } from './wholepath_world.mjs';
await part('GIFTCANCEL', '', async () => {
  const c = await open('admin', { settle: 7000 }); let native = 0; c.page().on('dialog', () => { native++; }); const calls = [];
  await c.page().route(/act=void/, r => { calls.push(r.request().postData() || r.request().url()); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  await c.ev(() => { const d = document.createElement('div'); d.id = 'gc-ref-mkt'; d.style.cssText = 'position:fixed;top:120px;left:300px;z-index:5;background:#fff'; d.innerHTML = '<button data-gref="void" data-id="GIFT_TEST">Cancel this code</button>'; document.body.appendChild(d); });
  const press = () => c.ev(() => { const d = document.getElementById('gc-ref-mkt'); if (!d.querySelector('[data-gref="void"]')) d.innerHTML = '<button data-gref="void" data-id="GIFT_TEST">Cancel this code</button>'; d.querySelector('[data-gref="void"]').click(); });
  const box = () => c.ev(() => { const t = [...document.querySelectorAll('body *')].filter(e => __vis(e) && e.children.length === 0 && /Cancel this gift code\?/.test(e.textContent)).pop(); return !!t; });
  const tap = async re => { const l = c.page().locator('button').filter({ hasText: re }).filter({ visible: true }).last(); return l.click({ timeout: 4000 }).then(() => true, () => false); };
  step('Cancel, then no'); await press(); await sleep(900); await c.shot('giftcancel'); ok('the box of the CRM asks', await box()); await tap(/^\W*Cancel$/); await sleep(1200); ok('no = nothing is sent', calls.length === 0, calls);
  step('Cancel, with the reason'); await press(); await sleep(900); await c.page().locator('input,textarea').filter({ visible: true }).last().fill('Wrong person').catch(() => {}); ok('the yes button is there', await tap(/Cancel the gift code/)); await sleep(1500);
  ok('one call, with the reason', calls.length === 1 && /GIFT_TEST/.test(calls[0]) && /Wrong person/.test(calls[0]), calls); ok('never the browser\'s own box', native === 0, native);
  await c.done();
});
