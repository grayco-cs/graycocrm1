// test_FIRSTLEAD.mjs <build-dir> [pictures] — patch FIRSTLEAD: a new PM with no leads at all presses "+ New lead", fills it in and saves. The form must be
// on the screen (it opened inside a hidden list: nothing happened, nothing was said). Computer and phone. Made-up people only.
import { H, P, part, step, ok, note, open, row, until, sleep } from './wholepath_world.mjs';
await part('FIRSTLEAD', '', async () => {
  H.cset('leads', []);
  for (const phone of [false, true]) {
    const nm = phone ? 'Fay Phonefirst' : 'Fran Firstlead'; step(phone ? '2 on the phone' : '1 on the computer'); const c = await open('pm2', { phone }); await c.view('leads'); await c.wait(() => !!document.querySelector('[data-gcl-new]'), null, 40000); await sleep(1500);
    await c.page().locator('[data-gcl-new]').first().click({ timeout: 8000 }).catch(e => note(e.message.slice(0, 200)));
    ok('the form is on the screen', await c.wait(() => { const i = window.__byLabel('NAME'); return !!i && __vis(i); }, null, 8000), (await c.text()).slice(0, 300)); await c.shot('firstlead_' + (phone ? 'phone' : 'desk'));
    ok('the old "No lead pipeline — Click + Add" is not on it', !(await c.has('No lead pipeline', 300)));
    await c.ev(nm => { const f = (l, v) => { const i = __byLabel(l); if (!i) return; if (i.tagName === 'SELECT') { const o = [...i.options].find(o => o.value === v || o.text === v); if (o) __setv(i, o.value); } else __setv(i, v); }; f('NAME', nm); f('PHONE', '9015550344'); f('HOW DID YOU HEAR', 'Phone call'); f('TYPE', 'Residential Reno'); f('ADDRESS', '5 Fig Test Ln, Memphis, TN 38104'); f('NOTES', 'New deck'); const s = document.querySelector('#gc-lo-form select[data-lo="ch"]'); if (s) { s.value = 'office_call'; s.dispatchEvent(new Event('change', { bubbles: true })); } }, nm);
    await c.page().locator('[data-gcl-new]').first().click({ timeout: 8000 }).catch(e => note(e.message.slice(0, 200))); await sleep(900); ok('a second press on + New lead keeps what she typed', await c.ev(nm => { const i = __byLabel('NAME'); return !!i && __vis(i) && i.value === nm; }, nm));
    await c.ev(() => { const b = [...document.querySelectorAll('#root main button')].find(b => __vis(b) && b.innerText.trim() === 'Save'); if (b) b.click(); });
    const l = await until(() => row('leads', x => x && x.name === nm), 30000); ok('her first lead is saved', !!l, await c.ev(() => (document.body.innerText.match(/⚠️[^\n]{0,140}/) || [''])[0])); ok('and it is in her list', await c.wait(id => !!document.querySelector('#gc-leads-hub [data-gcl-id="' + id + '"]'), l && l.id, 15000)); await c.done(); H.cset('leads', []);
  }
});
