/* owner 12/23: "job cannot progress if there is no customer phone or email, needs one or the other".
   A person moves a job forward (Projects list picker, Edit Project, phone Job info, Mark completed): with no phone and no e-mail the move waits
   on a small box; one saved → the move goes through. Lost / on hold / backward stay free; a signed paper or a payment is never held.
   Made-up people. node tools/tests/test_CONTACTGATE.mjs <dir with index.html> [desk|phone] */
import { pathToFileURL } from 'url';
import path from 'path';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href);
const build = path.resolve(process.argv[2] || '.'), WHO = process.argv[3] || 'both', SHOTS = process.env.GC_SHOTS || '';
let bad = 0; const ok = (m, c, i) => { console.log((c ? '✓ ' : '✗ ') + m + (c ? '' : ' — ' + JSON.stringify(i === undefined ? null : i).slice(0, 400))); if (!c) bad++; };
const AD = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm'), pm = H.ACCOUNTS[PM].name;
const seed = () => {
  H.resetCloud();
  const b = { pm, type: 'Roofing', startDate: '2026-12-01', endDate: '2027-02-01', drawSchedule: '50/50', contractAmt: 1000, contractStatus: 'signed', updatedAt: '2026-12-01T12:00:00Z' };
  H.cset('users', [{ id: 'cu1', name: H.ACCOUNTS[AD].name, email: AD, role: 'Admin', active: true }, { id: 'cu2', name: pm, email: PM, role: 'Project Manager', active: true }]);
  H.cset('customers', [{ id: 'CUcg1', name: 'Linked Buyer', phone: '901-555-0142' }]);
  H.cset('leads', [{ id: 'LDcg1', name: 'Lead Folks', email: 'lead@example.com', stage: 'Won' }]);
  H.cset('projects', [
    Object.assign({}, b, { id: 'PCG1', name: 'Demo Gate One', client: 'No Way To Reach', status: 'bidding', contractStatus: '', address: '1 Test St' }),
    Object.assign({}, b, { id: 'PCG2', name: 'Demo Gate Two', contractSignedAt: '2026-12-01T15:00:00Z', contractSignedVia: 'paper', contractSignedDoc: 'demo-signed.pdf', client: 'Quiet Customer', status: 'approved', address: '2 Test St' }),
    Object.assign({}, b, { id: 'PCG3', name: 'Demo Gate Three', contractSignedAt: '2026-12-01T15:00:00Z', contractSignedVia: 'paper', contractSignedDoc: 'demo-signed.pdf', client: 'Linked Buyer', customerId: 'CUcg1', status: 'approved', address: '3 Test St' }),
    Object.assign({}, b, { id: 'PCG4', name: 'Demo Gate Four', contractSignedAt: '2026-12-01T15:00:00Z', contractSignedVia: 'paper', contractSignedDoc: 'demo-signed.pdf', client: 'From A Lead', leadId: 'LDcg1', status: 'approved', address: '4 Test St' }),
    Object.assign({}, b, { id: 'PCG5', name: 'Demo Gate Five', client: 'Already Going', status: 'active', address: '5 Test St' }),
    Object.assign({}, b, { id: 'PCG6', name: 'Demo Gate Six', client: 'Signed Paper', status: 'bidding', address: '6 Test St' }),
    Object.assign({}, b, { id: 'PCG7', name: 'Demo Gate Seven', contractSignedAt: '2026-12-01T15:00:00Z', contractSignedVia: 'paper', contractSignedDoc: 'demo-signed.pdf', client: 'Work Started', status: 'approved', contractStatus: '', pct: 0, address: '7 Test St' }),
    Object.assign({}, b, { id: 'PCG8', name: 'Demo Gate Eight', contractSignedAt: '2026-12-01T15:00:00Z', contractSignedVia: 'paper', contractSignedDoc: 'demo-signed.pdf', client: 'Edit Me', status: 'approved', address: '8 Test St' })]);
};
const BOX = '#gc-cg-ov';
const tools = c => { const p = c.page(); return { p,
  st: id => c.ev(id => { const x = (window._crm.projects || []).find(q => q && q.id === id); return x ? { st: x.status, ph: x.clientPhone || '', em: x.clientEmail || '' } : null; }, id),
  now: (id, st) => H.waitFor(c, ([id, st]) => { const x = (window._crm.projects || []).find(q => q && q.id === id); return x && x.status === st; }, [id, st], 7000).then(v => !!v, () => false),
  box: (ms) => p.waitForSelector(BOX, { state: 'visible', timeout: ms || 3000 }).then(() => true, () => false),
  fill: async (ph, em) => { await p.fill(BOX + ' [data-cg="ph"]', ph || ''); await p.fill(BOX + ' [data-cg="em"]', em || ''); await p.click(BOX + ' [data-cg="ok"]'); },
  cancel: () => p.click(BOX + ' [data-cg="x"]').catch(() => {}) }; };
const up = async (nm, e, o) => { const c = await H.computer(nm, Object.assign({ build }, o || {})); await H.signIn(c, e, 25000); await H.waitFor(c, () => window._gcAD && window._gcJobInfo && (window._crm && window._crm.projects || []).length >= 6, null, 30000); await H.sleep(2500); return c; };

async function desk(){
  seed(); const c = await up('cg-ad', AD), T = tools(c), p = T.p; await p.setViewportSize({ width: 1366, height: 860 });
  const list = async () => { for (let i = 0; i < 6; i++) {
    if (await c.ev(() => [...document.querySelectorAll('main tr')].filter(r => /Demo Gate/.test(r.innerText)).length >= 5)) return;
    await c.ev(() => { try { window._openJobDetail(null); } catch (e) {} window._setView('projects'); }); await H.sleep(700);
    await c.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /🏢 All$/.test(x.innerText.replace(/\s+/g, ' ').trim())); b && b.click(); }); await H.sleep(700); } };
  const pick = async (id, v) => { await list(); return c.ev(([id, v]) => { const n = window._crm.projects.find(x => x.id === id).name, tr = [...document.querySelectorAll('main tr')].find(r => r.innerText.includes(n)), s = tr && [...tr.querySelectorAll('select')].find(q => [...q.options].some(o => o.value === 'on_hold')); if (!s) return 'no picker';
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, v); s.dispatchEvent(new Event('change', { bubbles: true })); return 'ok'; }, [id, v]); };
  /* Edit Project */
  const edit = () => c.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /Edit Project/.test(x.textContent)); if (b) b.click(); return !!b; });
  let opened = false; for (let i = 0; i < 3 && !opened; i++) { await list(); await p.locator('main tr', { hasText: 'Demo Gate Eight' }).getByText('Demo Gate Eight', { exact: true }).first().click({ timeout: 4000 }).catch(e => console.log('  ', String(e).slice(0, 160))); await H.sleep(2500); opened = await edit(); }
  ok('the job page opens, ✏️ Edit Project', opened, await c.ev(() => document.querySelector('main').innerText.slice(0, 300)));
  await H.sleep(800);
  const stSel = p.locator('main select:visible', { hasText: 'on_hold' }).first();
  await stSel.selectOption('active', { timeout: 3000 }).catch(() => {}); await H.sleep(600); const set = await stSel.inputValue({ timeout: 2000 }).catch(e => String(e).slice(0, 120));
  await p.locator('main button:visible', { hasText: /^\s*Save\s*$/ }).first().click().catch(() => {});
  const b2 = await T.box(); ok('Edit Project → Active → Save asks', set === 'active' && b2, set); ok('…and nothing is saved yet', (await T.st('PCG8')).st === 'approved', await T.st('PCG8'));
  if (b2) { await T.fill('', 'going@example.com'); ok('an e-mail alone is enough: saved as Active', await T.now('PCG8', 'active') && (await T.st('PCG8')).em === 'going@example.com', await T.st('PCG8')); }
  /* the list picker (an admin) */
  ok('list: the picker is there', await pick('PCG1', 'approved') === 'ok');
  const b1 = await T.box(); ok('list: Bidding → Approved with no phone or e-mail asks for one', b1); ok('…and the job has not moved', (await T.st('PCG1')).st === 'bidding', await T.st('PCG1'));
  if (b1) { if (SHOTS) await p.screenshot({ path: SHOTS + '/contactgate_desk.png' }); await T.cancel(); await H.sleep(400); }
  ok('Cancel: still Bidding', (await T.st('PCG1')).st === 'bidding', await T.st('PCG1'));
  if (b1) { await pick('PCG1', 'approved'); await T.box(); await T.fill('555', ''); await H.sleep(300); ok('a short number is refused', await p.isVisible(BOX));
    await T.fill('901-555-0110', ''); ok('a phone saved → the job goes to Approved', await T.now('PCG1', 'approved'), await T.st('PCG1')); ok('…with the phone on the job', /901-?555-?0110/.test((await T.st('PCG1')).ph), await T.st('PCG1')); }
  await pick('PCG2', 'on_hold'); ok('on hold is always allowed', !(await T.box(900)) && await T.now('PCG2', 'on_hold'), await T.st('PCG2'));
  await pick('PCG2', 'active'); ok('on hold is not a way around it', await T.box()); await T.cancel(); await H.sleep(300);
  await pick('PCG5', 'approved'); ok('backward is allowed', !(await T.box(900)) && await T.now('PCG5', 'approved'), await T.st('PCG5'));
  await pick('PCG3', 'active'); ok('the linked customer has a phone: it moves', !(await T.box(900)) && await T.now('PCG3', 'active'), await T.st('PCG3'));
  await pick('PCG4', 'active'); ok('its lead has an e-mail: it moves', !(await T.box(900)) && await T.now('PCG4', 'active'), await T.st('PCG4'));
  /* mark completed / a payment / a signed paper */
  await c.ev(() => window._cjMarkComplete('PCG2', 0)); ok('🏁 Mark Job Completed asks', await T.box() && (await T.st('PCG2')).st === 'on_hold', await T.st('PCG2')); await T.cancel(); await H.sleep(300);
  await c.ev(() => window._gcMarkJobCompleted('PCG2', true)); ok('the Completed button asks', await T.box() && (await T.st('PCG2')).st === 'on_hold', await T.st('PCG2')); await T.cancel(); await H.sleep(300);
  await c.ev(() => window._gcxPatchJob('PCG6', { status: 'approved', contractSignedAt: new Date().toISOString() }, 'signed paper on the job')); ok('a signed contract moves the job by itself, never held', !(await T.box(900)) && await T.now('PCG6', 'approved'), await T.st('PCG6'));
  await pick('PCG2', 'lost'); ok('lost is always allowed', !(await T.box(900)) && await T.now('PCG2', 'lost'), await T.st('PCG2'));
  await c.close();
}
async function phone(){
  seed(); const c = await up('cg-ph', PM, { phone: true, mobile: true, init: ["try{localStorage.setItem('grayco_view','field')}catch(e){}"] }), T = tools(c), p = T.p;
  const open = async id => { await c.ev(id => { document.querySelectorAll('.gcji-info').forEach(x => x.remove()); window._gcJobInfo.open(id); }, id); return p.waitForSelector('.gcji-form[data-pid="' + id + '"]', { timeout: 8000 }).then(() => true, () => false); };
  ok('phone: Job info opens', await open('PCG2')); await H.sleep(500);
  await p.click('.gcji-form[data-pid="PCG2"] [data-ji-st="active"]').catch(e => ok('phone: the Active chip', false, String(e).slice(0, 200)));
  const b = await T.box(); await H.sleep(900); ok('phone: Active with no phone or e-mail asks for one (a PM)', b); ok('…and the job has not moved', (await T.st('PCG2')).st === 'approved', await T.st('PCG2'));
  if (b) { if (SHOTS) await p.screenshot({ path: SHOTS + '/contactgate_phone.png' }); await T.fill('9015550123', ''); ok('phone: saved → Active, the phone on the job', await T.now('PCG2', 'active') && /555/.test((await T.st('PCG2')).ph), await T.st('PCG2')); }
  await open('PCG1'); await H.sleep(400); await p.click('.gcji-form[data-pid="PCG1"] [data-ji-st="on_hold"]').catch(() => {}); ok('phone: on hold is allowed', !(await T.box(900)) && await T.now('PCG1', 'on_hold'), await T.st('PCG1'));
  /* progress typed by a person makes a job Active — not without a contact; the note offers to add it */
  await open('PCG7'); await H.sleep(400); await p.click('.gcji-form[data-pid="PCG7"] .gcji-k').catch(() => {}); await c.ev(() => window._gcSetProjectPct('PCG7', 20));
  const note = await p.waitForSelector('#gcji-toast [data-ji-t="go"]', { state: 'visible', timeout: 6000 }).then(() => p.innerText('#gcji-toast'), () => ''); ok('progress: not Active yet, says why', /phone or e-mail/.test(note) && (await T.st('PCG7')).st === 'approved', [note, await T.st('PCG7')]);
  await p.click('#gcji-toast [data-ji-t="go"]').catch(() => {}); if (await T.box()) { await T.fill('', 'started@example.com'); ok('…added from the note → Active', await T.now('PCG7', 'active'), await T.st('PCG7')); } else ok('…the note opens the box', false);

  await c.close();
}
if (WHO !== 'phone') await desk(); if (WHO !== 'desk') await phone();
console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
