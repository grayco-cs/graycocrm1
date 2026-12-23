// test_GIVESCOPE.mjs <build-dir> — patch GIVESCOPE (owner 12/22): "give it to a sub can be whole job or by line item and it creates a scope with a
// budget or with no price once I click what line items they do" + "Got a check button doesn't need the stuff not the button". Made-up data only.
//   + "Sometimes I do want to show subs budget pricing or enter pricing for the line item when assigning the line item to their scope".
//   A. admin, computer: the header shows Got a check as a button only; 🤝 Give to a sub → Pick line items (starts with their trade) → With a budget
//      (a $ on each ticked line, starting at our cost, typed over; they add up) → Give: the scope is saved with only those lines, no cost on any line, the budget kept to us;
//   B. whole job + no price; a budget with nothing typed is asked for; C. what the sub's portal gets: no number unless "Let the sub see" was ticked;
//   D. ✎ Change scope keeps the budget; E. the job's PM on a phone gets the budget choice; an APM picks lines but never sees money.
import { pathToFileURL } from 'url'; import { createRequire } from 'module'; import fs from 'fs';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href);
const build = process.argv[2] || '.', SH = process.env.GC_SHOTS || '', SSC = createRequire(import.meta.url)(fs.realpathSync(build) + '/netlify/functions/_lib/subscope.js');
let bad = 0; const ok = (c, m, i) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
const acct = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id), ADMIN = acct('u-wesley'), PM = acct('u-pm'), APM = acct('u-sbiffle');
H.resetCloud();
H.cset('users', [{ id: 'U1', name: 'Owner Demo', email: ADMIN, role: 'Admin', active: true, payType: 'owner' }, { id: 'U3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'U4', name: 'Demo Apm', email: APM, role: 'Assistant Project Manager', active: true }]);
const job = (id, name, po) => ({ id, name, autoPO: po, client: 'Demo Client', address: '1 Demo Rd', pm: 'Demo PM', pmEmail: PM, apm: 'Demo Apm', apmEmail: APM, status: 'Active', contract: 0, subs: [] });
H.cset('projects', [job('P1', 'Demo Bath Remodel', 'I586'), job('P2', 'Demo Hall Bath', 'I587'), job('P3', 'Demo Empty Job', 'I588')]);
const L = (id, cat, desc, qty, unit, uc) => ({ id, cat, desc, qty, unit, uc, markup: 40, price: (uc || 0) * 1.4 });
const lines = p => [L(p + '1', 'Tile', 'Set floor tile', 100, 'SF', 7), L(p + '2', 'Tile', 'Set shower walls', 80, 'SF', 10), L(p + '3', 'Painting', 'Paint bath walls and ceiling', 300, 'SF', 1), L(p + '4', 'Electrical', 'Move vanity light', 1, 'EA', '')];
H.cset('estimates', [{ id: 'E1', pid: 'P1', projectId: 'P1', name: 'Bath estimate', status: 'Draft', lines: lines('a'), savedAt: '2026-12-01T00:00:00Z' }, { id: 'E2', pid: 'P2', projectId: 'P2', name: 'Hall estimate', status: 'Draft', lines: lines('b'), savedAt: '2026-12-01T00:00:00Z' }]);
H.cset('subs', [{ id: 'S2', name: 'Ready Tile Co', trade: 'Tile', isSub: true, email: 'rt@demo.test', w9: true, coi: true, coiExp: '2030-01-01', wc: true }, { id: 'S3', name: 'Ready Handyman', trade: 'Carpentry', isSub: true, email: 'rh@demo.test', w9: true, coi: true, coiExp: '2030-01-01', wc: true }]);
H.cset('projectDocs', []); H.onFn('bid-hub', () => ({ ok: true, jobs: [], subs: [], bids: [] }));
H.onFn('portal-access', x => (x.body || {}).action === 's-link-send' ? { ok: true, sent: true } : { ok: true, account: false });
const shot = async (c, n) => { if (SH) { fs.mkdirSync(SH, { recursive: true }); await c.page().screenshot({ path: SH + '/give_' + n + '.png' }); } };
const go = async (c, pid, phone) => { await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 1 && window._gcGiveSub && window._gcSubScope && (window._crm.estimates || []).length ? 1 : 0, null, 60000); await c.ev(([p, ph]) => { if (ph) window._navToJob(p); else { window._setView('projects'); } }, [pid, phone]); await H.sleep(3500); if (!phone) { await c.page().getByText('Demo Bath Remodel', { exact: true }).first().click(); await H.sleep(3500); } };
const sheet = async (c, pid, sub) => { await c.ev(p => window._gcGiveSub.open(p), pid); await H.sleep(500); await c.ev(x => document.querySelector('[data-gs-sub="' + x + '"]').click(), sub); await H.sleep(500); };
const pick = (c, q) => c.ev(x => { const e = document.querySelector('.gcgs-ov ' + x); if (!e) return false; e.click(); return true; }, q).then(async r => { await H.sleep(250); return r; });
const look = c => c.ev(() => { const h = document.querySelector('.gcgs-ov #gcss-host'); return { mode: (h.querySelector('.gcss') || { getAttribute() {} }).getAttribute('data-gcss-mode'), on: [...h.querySelectorAll('[data-gcss-line]')].filter(x => x.checked).map(x => x.getAttribute('data-gcss-line')).sort(), price: !!h.querySelector('[data-gcss-price]'), amt: (h.querySelector('[data-gcss-amt]') || {}).value, show: (h.querySelector('[data-gcss-show]') || {}).checked, lp: Object.fromEntries([...h.querySelectorAll('[data-gcss-lp]')].map(x => [x.getAttribute('data-gcss-lp'), x.value])), text: h.innerText }; });
const give = async (c, pid, sub) => { await pick(c, '[data-gs=give]'); return H.waitFor(c, ([p, x]) => { const r = ((window._crm.projects.find(q => q.id === p) || {}).subs || []).find(q => q.subId === x); return r && r.scope ? r : null; }, [pid, sub], 15000); };

console.log('A. the owner on a computer');
const c = await H.computer('give-admin', { build }); await H.signIn(c, ADMIN, 9000); await go(c, 'P1');
// patch JOBMORE (12/22): the everyday buttons stay on the header, Got a check is in ⋯ More beside them
const hd = await H.waitFor(c, () => { const g = document.getElementById('gcgs-head'), m = document.querySelector('.gc-jobhead .gc-toprow > [data-jmk=more]'); if (!g || !m || !g.getClientRects().length) return null; m.click(); const it = [...document.querySelectorAll('#gc-jobmore button')].filter(b => /Got a check/.test(b.innerText)); const n = it.length, t = n ? it[0].innerText.trim() : ''; m.click(); return n ? { n, t, box: /Payments on this job|No payments yet/.test(document.querySelector('main').innerText) } : null; }, null, 15000);
ok(hd && hd.n === 1 && /^🧾 Got a check$/.test(hd.t) && !hd.box, 'Got a check is one button in ⋯ More beside the main ones — no payments box, no words', hd); await shot(c, '1_header');
await sheet(c, 'P1', 'S2'); const a0 = await look(c); ok(a0.mode === 'trades' && a0.price && a0.amt === undefined, 'the sub is picked → their trade is ticked, No price to start', a0);
await pick(c, '[data-gcss-mode-in=job]'); await pick(c, '[data-gcss-mode-in=lines]'); const a1 = await look(c); ok(a1.on.join() === 'a1,a2', 'Pick line items starts with their own trade only', a1.on);
await pick(c, '[data-gcss-line=a2]'); await pick(c, '[data-gcss-line=a3]'); await pick(c, '[data-gcss-price=budget]'); const a2 = await look(c);
ok(a2.on.join() === 'a1,a3' && a2.amt === '1000' && a2.show === false && a2.lp.a1 === '700' && a2.lp.a3 === '300' && Object.keys(a2.lp).length === 2, 'With a budget: a $ on each ticked line, starting at our cost (700 + 300 = 1,000); the sub does not see it', a2);
await pick(c, '[data-gcss-line=a4]'); ok(/1 line has no price yet/.test((await look(c)).text), 'a line with no cost is said, never made up'); await pick(c, '[data-gcss-line=a4]');
await c.page().fill('.gcgs-ov [data-gcss-lp=a1]', '650'); await c.page().fill('.gcgs-ov [data-gcss-lp=a3]', '250'); ok((await look(c)).amt === '900', 'typing a price on a line changes the total (650 + 250 = 900)'); await c.ev(() => document.querySelector('.gcgs-ov').scrollTo(0, 300)); await shot(c, '2_lines_budget');
const r1 = await give(c, 'P1', 'S2'); const sc = (r1 || {}).scope || {};
ok(sc.mode === 'lines' && (sc.lineIds || []).join() === 'a1,a3' && sc.budget === 900 && sc.budgetShow === false && r1.status === 'Awarded' && sc.lines[0].budget === 650 && sc.lines[1].budget === 250, 'the scope is saved: two lines with their prices, 900 in all, only we see it', r1);
ok(!/uc|price|markup|cost|700/i.test(JSON.stringify(sc.lines)), 'our cost and sell price are not on the lines', sc.lines);
const v1 = SSC.view([r1], { id: 'P1' }); ok(v1 && v1.count === 2 && v1.budget === undefined && !/900|650|250/.test(JSON.stringify(v1)), 'C. the sub portal gets the two lines and no number', v1);
const v2 = SSC.view([Object.assign({}, r1, { scope: Object.assign({}, sc, { budgetShow: true }) })], {}); ok(v2.budget === 900 && v2.groups.some(g => g.lines.some(l => l.price === 650)), '…the line prices and the total only when "Let the sub see this pricing" was ticked', v2);
const face = await c.ev(([src, v]) => { const h = (t, a, k) => { const e = document.createElement(t); if (a && a.text) e.textContent = a.text; [].concat(k || []).forEach(x => x && e.appendChild(x)); return e; }; return new Function('h', 't', 'usd', 'dt', 'pill', 'card', src + '; return assignedCard')(h, k => k, n => '$' + n, x => x, x => h('i', { text: x }), (x, k) => h('div', {}, k))(v).textContent; }, [(fs.readFileSync(build + '/portal-app.js', 'utf8').match(/function assignedCard\(a\)\{[\s\S]*?\n\}/) || [''])[0], v2]);
ok(/Set floor tile.*\$650.*\$250.*asBudget\$900|\$250.*Set floor tile.*\$650.*asBudget\$900/.test(face), 'the sub\'s portal page writes each line\'s price and the total', face);

console.log('D. change it later');
await c.ev(() => window._gcSubScope.open('P1', 'S2')); await H.sleep(500);
const d1 = await c.ev(() => window._gcSubScope.valueOf(document.getElementById('gcss-edit-host'))); ok(d1 && d1.budget === 900 && d1.budgetShow === false && d1.lineIds.length === 2 && d1.lines[0].budget === 650, '✎ Change scope keeps the lines and the budget', d1);
await c.ev(() => document.querySelector('#gcss-edit-host [data-gcss-show]').click()); await H.sleep(200); await c.ev(() => document.getElementById('gcss-save').click());
const d2 = await H.waitFor(c, () => { const r = window._crm.projects.find(p => p.id === 'P1').subs.find(x => x.subId === 'S2'); return r.scope.budgetShow === true ? { log: (r.scopeLog || []).length } : null; }, null, 15000); ok(d2 && d2.log === 1, 'showing it to the sub is a person\'s tap; the earlier scope is kept', d2);

console.log('B. the whole job');
await sheet(c, 'P2', 'S3'); const b0 = await look(c); ok(b0.mode === 'job', 'no line in their trade → Entire job', b0.mode);
await pick(c, '[data-gcss-mode-in=lines]'); ok((await look(c)).on.length === 0, 'Pick line items: nothing ticked for them'); await pick(c, '[data-gs=give]');
ok(/Tick what they do/.test(await c.ev(() => document.querySelector('.gcgs-ov [data-gs=msg]').textContent)), 'nothing ticked → it asks'); await pick(c, '[data-gcss-mode-in=job]'); await shot(c, '3_whole_noprice');
const r2 = await give(c, 'P2', 'S3'); ok(r2 && r2.scope.mode === 'job' && r2.scope.lines.length === 4 && r2.scope.budget === undefined, 'whole job, no price: all four lines, no budget', r2 && r2.scope);
await sheet(c, 'P3', 'S3'); await pick(c, '[data-gcss-price=budget]'); await pick(c, '[data-gs=give]'); ok(/Type the price/.test(await c.ev(() => document.querySelector('.gcgs-ov [data-gs=msg]').textContent)), 'no estimate + With a budget + nothing typed → it asks for the number');
await c.page().fill('.gcgs-ov [data-gcss-amt]', '2,500'); ok(!Object.keys((await look(c)).lp).length, 'whole job: one number, no line boxes'); const r3 = await give(c, 'P3', 'S3'); ok(r3 && r3.scope.mode === 'job' && r3.scope.budget === 2500, 'a job with no estimate: whole job with a typed budget', r3 && r3.scope);
ok(!c.errs.length && !(c.dialogs || []).length, 'no page errors, no pop-up boxes', c.errs); await c.close?.();

console.log('E. the PM and the APM on a phone');
for (const [who, em] of [['PM', PM], ['APM', APM]]) {
  const m = await H.computer('give-' + who, { build, mobile: true }); await H.signIn(m, em, 9000); await go(m, 'P1', true);
  await sheet(m, 'P1', 'S3'); await pick(m, '[data-gcss-mode-in=lines]'); await pick(m, '[data-gcss-line=a3]'); const x = await look(m);
  if (who === 'PM') { ok(x.on.join() === 'a3' && x.price, 'the job\'s PM picks lines and gets the price choice', x); await pick(m, '[data-gcss-price=budget]'); }
  else ok(x.on.join() === 'a3' && !x.price && !/\$/.test(x.text), 'an APM picks lines and sees no money', x);
  const w = await m.ev(() => { const g = document.querySelector('.gcgs-m'); return { over: g.scrollWidth - g.clientWidth, doc: document.documentElement.scrollWidth - innerWidth }; }); ok(w.over <= 1 && w.doc <= 1, who + ': it fits the phone', w);
  await m.ev(() => { const o = document.querySelector('.gcgs-ov'); o.scrollTop = 420; }); if (who === 'PM') { await m.page().fill('.gcgs-ov [data-gcss-lp=a3]', '310'); await m.ev(() => document.activeElement.blur()); await H.sleep(300); ok((await look(m)).amt === '310', 'PM on the phone types the line price'); } await shot(m, '4_phone_' + who); ok(!m.errs.length, who + ': no page errors', m.errs); await m.close?.();
}
console.log(bad ? 'FAILED ' + bad : 'ALL PASS'); process.exit(bad ? 1 : 0);
