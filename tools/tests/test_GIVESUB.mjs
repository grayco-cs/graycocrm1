// test_GIVESUB.mjs <build-dir> — patch GIVESUB (owner 12/14): 🤝 Give this job to a sub, next to 📢 Put on bid portal. Made-up data only.
//   The job header shows it beside 📢; a sub missing papers can't be given the job (📨 portal link instead); a sub with papers: the job's
//   subs row (Awarded, via 🤝), the ticked plan file posted to that sub's portal only, the estimate file never listed, no bid-hub post,
//   the portal link e-mail names the job for a sub with no login. No page errors, no alert / confirm.
import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2]; const SHOT = process.env.GC_SHOT || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
H.resetCloud();
H.cset('users', [{ id: 'U2', name: 'Owner Demo', email: 'wjohnson@grayco-cs.com', role: 'Admin', active: true, payType: 'owner' }]);
H.cset('projects', [{ id: 'P1', autoPO: 'I586', name: 'Demo Bath Remodel', client: 'Demo Client', address: '1 Demo Rd', pm: 'Demo PM', status: 'Active', contract: 0, subs: [] }]);
H.cset('subs', [
  { id: 'S1', name: 'No Papers Plumbing', trade: 'Plumbing', isSub: true, email: 'np@demo.test' },
  { id: 'S2', name: 'Ready Tile Co', trade: 'Tile', isSub: true, email: 'rt@demo.test', w9: true, coi: true, coiExp: '2030-01-01', wc: true }]);
H.cset('projectDocs', [
  { id: 'D1', pid: 'P1', name: 'Bath floor plan.pdf', cat: 'Plans/Drawings', ref: 'crm-files/p1/plan.pdf', type: 'application/pdf' },
  { id: 'D2', pid: 'P1', name: 'Estimate v2.pdf', cat: 'Contracts', ref: 'crm-files/p1/est.pdf', type: 'application/pdf' }]);
const calls = [], bh = [];
H.onFn('bid-hub', x => { if (x.method === 'POST') bh.push(x.body); return { ok: true, jobs: [], subs: [], bids: [] }; });
H.onFn('portal-access', x => { const b = x.body || {}; calls.push(b);
  if (b.action === 's-link' && b.op === 'account') return { ok: true, account: false };
  if (b.action === 's-link-send') return { ok: true, sent: true, url: 'https://portal.example/x' };
  return { ok: true }; });
const c = await H.computer('givesub', { build });
await H.signIn(c, 'wjohnson@grayco-cs.com', 9000);
await H.waitFor(c, () => window._crm && (window._crm.projects || []).length >= 1 && window._gcBidPost && window._gcGiveSub ? 1 : 0, null, 60000);
await c.ev(() => { window._gcOpenProject = { id: 'P1' }; window._setView('projects'); }); await H.sleep(4500);
const hd = await H.waitFor(c, () => { const g = document.getElementById('gcgs-head'), b = document.getElementById('gcbp-head'); return g && b ? { next: b.nextElementSibling === g, txt: g.textContent } : null; }, null, 15000);
ok(hd && hd.next && /Give to a sub/.test(hd.txt), 'the job header: 🤝 Give to a sub right after 📢 Put on bid portal', hd);
if (SHOT) await c.page().screenshot({ path: SHOT.replace(/\.png$/, '_1head.png') });
await c.page().click('#gcgs-head'); await H.sleep(800);
const files = await c.ev(() => [...document.querySelectorAll('[data-gs-doc]')].map(x => ({ id: x.getAttribute('data-gs-doc'), on: x.checked })));
ok(files.length === 1 && files[0].id === 'D1' && files[0].on, 'files: the plan is listed and ticked; the estimate is never listed', files);
await c.ev(() => document.querySelector('[data-gs-sub="S1"]').click()); await H.sleep(300);
const blk = await c.ev(() => ({ miss: !!document.querySelector('[data-gs-miss]'), txt: (document.querySelector('[data-gs=picked]') || {}).innerText, give: document.querySelector('[data-gs=give]').disabled, pp: !document.querySelector('[data-gs=papers]').hidden }));
ok(blk.miss && /W-9/.test(blk.txt) && /COI/.test(blk.txt) && blk.give && blk.pp, 'a sub missing papers: Give is off, 📨 Send portal link shows', blk);
await c.ev(() => document.querySelector('[data-gs=papers]').click()); await H.sleep(800);
const l1 = calls.filter(b => b.action === 's-link-send');
ok(l1.length === 1 && l1[0].subId === 'S1' && l1[0].projectId === 'P1', '📨 sends the portal link for papers (one call)', l1);
const p0 = await c.ev(() => (window._crm.projects.find(p => p.id === 'P1').subs || []).length);
ok(p0 === 0, 'nothing put on the job for the sub missing papers', p0);
await c.ev(() => document.querySelector('[data-gs-sub="S2"]').click()); await H.sleep(300);
const rd = await c.ev(() => ({ give: document.querySelector('[data-gs=give]').disabled, trade: document.querySelector('[data-gs=trade]').value }));
ok(!rd.give && rd.trade === 'Tile', 'a sub with papers: Give is on, the trade is filled', rd);
if (SHOT) await c.page().screenshot({ path: SHOT.replace(/\.png$/, '_2sheet.png') });
await c.ev(() => document.querySelector('[data-gs=give]').click());
const row = await H.waitFor(c, () => { const p = window._crm.projects.find(p => p.id === 'P1'); const r = (p.subs || []).find(x => x.subId === 'S2'); return r ? r : null; }, null, 15000);
ok(row && row.status === 'Awarded' && /give to sub/.test(row.addedVia) && row.trade === 'Tile', 'the sub is on the job: Awarded, via 🤝, trade Tile', row);
await H.sleep(2500);
for (let k = 0; k < 15 && !((H.cget('projectDocs') || []).some(d => d.subOnly)); k++) await H.sleep(1000);
const docs = (H.cget('projectDocs') || []).map(d => ({ id: d.id, shareSubs: d.shareSubs, subOnly: d.subOnly }));   /* what reached the cloud */
const d1 = docs.find(d => d.id === 'D1'), d2 = docs.find(d => d.id === 'D2');
ok(d1 && d1.shareSubs === true && d1.subOnly === 'S2' && d2 && !d2.shareSubs && !d2.subOnly, 'the plan is posted to that sub\'s portal only; the estimate is untouched', docs);
const l2 = calls.filter(b => b.action === 's-link-send' && b.subId === 'S2');
ok(l2.length === 1 && l2[0].projectId === 'P1', 'no portal login yet → the portal link e-mail naming the job (one)', calls.map(b => b.action + ':' + (b.op || '') + ':' + b.subId));
ok(!bh.some(b => /postjob|post/.test(String(b.op))), 'nothing put on the bid portal', bh.map(b => b.op));
ok(!(await c.ev(() => !!document.querySelector('.gcgs-ov'))), 'the sheet closes after Give');
ok(c.errs.length === 0, 'no page errors', c.errs);
ok(!(c.dialogs && c.dialogs.length), 'no alert / confirm / prompt');
console.log('GIVESUB ' + pass + '/' + (pass + fail)); await c.b.close(); process.exit(fail ? 1 : 0);
