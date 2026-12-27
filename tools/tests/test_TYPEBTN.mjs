// test_TYPEBTN.mjs <build-dir> [pictures] — a PM opens a job on the computer and types a note at once; the job's own buttons must come while he types (12/27). Made-up people only.
import { H, P, part, ok, note, step, open, sleep, iso, day } from './wholepath_world.mjs';
await part('TYPEBTN', '', async () => {
  H.cset('projects', [{ id: 'PRJ_0', name: 'Clara Claim', client: 'Clara Claim', clientPhone: '9015550200', clientEmail: 'c0@example.test', customerId: 'CU0', address: '22 Sample Ave, Memphis, TN 38104', autoPO: 'B5390', status: 'active', type: 'Residential Reno', contract: 5000, pm: P.pm[1], startDate: day(0), createdAt: iso(-1), updatedAt: iso(-1) }]);
  H.cset('customers', [{ id: 'CU0', name: 'Clara Claim', phone: '9015550200', email: 'c0@example.test' }]);
  const c = await open('pm', { settle: 8000 }); step('the PM opens the job and types at once'); await c.view('projects'); await sleep(2500); await c.job('PRJ_0');
  const box = c.page().locator('main textarea, main input[type=text], main input:not([type])').filter({ visible: true }).first(); let on = false; for (let i = 0; i < 30 && !on; i++) { on = await box.click({ timeout: 1500 }).then(() => true, () => false); if (!on) await sleep(150); }
  ok('a box on the job page takes the cursor', on);
  for (let i = 0; i < 10; i++) { await c.page().keyboard.type('a'); await sleep(700); }
  const see = () => c.ev(() => { const v = [...document.querySelectorAll('main button')].filter(__vis).map(b => b.innerText.trim()); return { cust: v.includes('👤 Customer'), link: v.some(x => /Portal sign-up link/.test(x)), typing: !!(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) }; });
  const s = await see(); note(JSON.stringify(s)); await c.shot('typing'); ok('he is still typing', s.typing); ok('👤 Customer is there while he types', s.cust, s); ok('🔗 Portal sign-up link is there while he types', s.link, s);
  ok('one of each', await c.ev(() => document.querySelectorAll('.gc-a8-bar').length >= 1 && [...document.querySelectorAll('.gc-a8-bar')].every(b => b.querySelectorAll('[data-d1cust]').length === 1)));
  await c.done();
});
