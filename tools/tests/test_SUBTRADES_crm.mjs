// test_SUBTRADES_crm.mjs <build-dir> [shot-dir] — patch SUBTRADES (owner 12/9) in the CRM (index.html, offline harness, fake portal-access /
// sub-accounts answers, made-up subs and people only):
//   1. ✅ Approvals (the office): "🧰 New trade typed: "Stucco art" — 2 subs typed it" with 🧰 Decide → the sheet: Map to existing ▾ (the
//      master list, grouped) / Add as new trade / Ignore → sub-accounts trades-decide; the row leaves the list
//   2. a new sub sign-up's card / 📋 Review sheet: "Will be asked to finish: description, service area"
//   3. Subs page: 🧰 Trades — the master list as a filter (no navy in the new block)
//   + screenshots (deviceScaleFactor 2 via the harness) when a shot dir is given
import path from 'path'; import fs from 'fs';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
const { computer, signIn, sleep, cset, resetCloud } = await import(process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs');
const now = new Date().toISOString(), old = new Date(Date.now() - 2 * 864e5).toISOString();
const OFF = 'office@grayco-cs.com';
resetCloud();
cset('users', [{ id: 'u2', name: 'Office Demo', email: OFF, role: 'Office Manager', active: true }, { id: 'u4', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
cset('subs', [{ id: 'V1', name: 'Demo Paint Pros', company: 'Demo Paint Pros', isSub: true, trade: 'Painting', serviceArea: 'Shelby' }, { id: 'V2', name: 'Demo Block Co', company: 'Demo Block Co', isSub: true, trades: ['Cmu'], serviceArea: 'DeSoto' }]);
const BIDS = [{ id: 'u_new1', company: 'Demo Fresh Paint LLC', name: 'Fay Demo', email: 'fay@demofresh.test', phone: '901-555-0101', trades: ['Paint'], city: 'Memphis', state: 'TN', selfSignup: true, at: old, finishMissing: ['description', 'serviceArea'],
  papers: { w9: { says: true }, gl: null, wc: null, licenses: [], ready: false } }];
const VOC = { added: [], aliases: {}, ignored: {}, services: [], areas: [], areaAliases: {} };
let ITEMS = [{ id: 'trade_aa11', kind: 'trade', value: 'Stucco art', norm: 'stucco art', count: 2, subs: [{ id: 'u_a', company: 'Demo Wall Art LLC', typed: 'Stucco art' }, { id: 'u_b', company: 'Demo Plaster Co', typed: 'stucco art' }], status: 'open', createdAt: old },
  { id: 'area_bb22', kind: 'area', value: 'Timbuktu county', norm: 'timbuktu county', count: 1, subs: [{ id: 'u_c', company: 'Demo Far Supply', typed: 'Timbuktu county' }], status: 'open', createdAt: old }];
const CALLS = [];
async function routes(c, who){
  await c.ctx.route('**/.netlify/functions/portal-access*', async rt => { const b = JSON.parse(rt.request().postData() || '{}');
    const J = v => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(v) });
    if (b.action === 's-sync') return J({ ok: true, events: [], unread: {}, links: {}, waiting: [], codes: [], admin: true, me: who, bids: BIDS });
    return J({ ok: true }); });
  await c.ctx.route('**/.netlify/functions/sub-accounts*', async rt => { const b = JSON.parse(rt.request().postData() || '{}'); CALLS.push(b);
    const J = (v, st) => rt.fulfill({ status: st || 200, contentType: 'application/json', body: JSON.stringify(v) });
    if (b.action === 'trades-review') return J({ ok: true, items: ITEMS, decided: [], route: 'office', officeActive: 1, as: 'office', mine: true, vocab: VOC, groups: [], areaGroups: [] });
    if (b.action === 'trades-decide') { ITEMS = ITEMS.filter(x => x.id !== b.id); return J({ ok: true, vocab: VOC }); }
    return J({ ok: true, users: [] }); });
}
const wait = async (c, f, arg, ms = 25000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await c.ev(f, arg).catch(() => null); if (v) return v; await sleep(400); } return v; };
const A = await computer(OFF, { build: BUILD }); const errs = []; A.page().on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
let dialogs = 0; A.page().on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
await routes(A, OFF); await signIn(A, OFF, 15000); await sleep(7000);
await wait(A, () => !!window._gcSubTrades, null, 120000);   /* the late patches can take longer than 7 s on a busy machine */
await A.ev(() => { window._gcSubTrades.refresh(); if (window._gcBpAppr) window._gcBpAppr.refresh(); }); await sleep(1500);
await A.ev(() => window._setView('approvals'));
const rows = await wait(A, () => { const l = [...document.querySelectorAll('.apx-row[data-k^="st:"]')].map(r => r.getAttribute('data-k') + '|' + r.textContent.slice(0, 200)); return l.length >= 2 ? l : null; }, null, 40000);
ok('1a the office\'s ✅ Approvals: one row per typed value with its count — "🧰 New trade typed: "Stucco art" — 2 subs typed it", "📍 New service area typed"', !!rows && rows.some(x => /^st:trade_aa11\|.*New trade typed: "Stucco art" — 2 subs typed it/.test(x)) && rows.some(x => /^st:area_bb22\|.*New service area typed/.test(x)), rows);
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/subtrades_c1_crm_approvals_typed_trade.png', fullPage: false });
await A.ev(() => [...document.querySelectorAll('.apx-row[data-k="st:trade_aa11"] button')].find(b => /Decide/.test(b.textContent)).click());
const sh = await wait(A, () => { const m = document.getElementById('gcst-sheet'); return m ? m.innerText : null; }, null, 8000);
const opts = await A.ev(() => { const s = document.querySelector('#gcst-sheet [data-gcst-to]'); return s ? [...s.querySelectorAll('optgroup')].map(g => g.label) : []; });
ok('1b 🧰 Decide → the sheet: who typed it, Map to existing ▾ (the master list grouped: Site & civil … Specialty & restoration), Add as new trade, Ignore (keeps the text)', !!sh && /Demo Wall Art LLC/.test(sh) && /Map to existing/.test(sh) && /Add as new trade/.test(sh) && /Ignore/.test(sh) && /keeps the text on the sub/.test(sh) && opts.length === 7 && opts[0] === 'Site & civil',   /* patch SITETRADES: six groups + Suppliers */ { sh, opts });
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/subtrades_c2_crm_decide_sheet.png' });
await A.ev(() => { const s = document.querySelector('#gcst-sheet [data-gcst-to]'); s.value = 'stucco'; if (s.value !== 'stucco') s.value = 'plaster'; if (!s.value) s.selectedIndex = 1; });
const pickedTo = await A.ev(() => document.querySelector('#gcst-sheet [data-gcst-to]').value);
await A.ev(() => document.querySelector('#gcst-sheet [data-gcst="map"]').click());
await wait(A, () => !document.getElementById('gcst-sheet'), null, 8000);
ok('1c Map → sub-accounts trades-decide { id, op: map, to: [<master id>] }; the sheet closes', CALLS.some(c => c.action === 'trades-decide' && c.id === 'trade_aa11' && c.op === 'map' && c.to[0] === pickedTo), CALLS.filter(c => c.action === 'trades-decide'));
await A.ev(() => window._gcSubTrades.refresh()); await sleep(1500); await A.ev(() => { try { window._gcApprovalsRefresh && window._gcApprovalsRefresh(); } catch (e) {} }); await sleep(800);
ok('1d the decided row leaves the list (the other one stays)', (await A.ev(() => window._gcSubTrades.items().map(x => x.id))).join() === 'area_bb22');
await A.ev(() => window._gcSubTrades.sheet(window._gcSubTrades.items()[0])); await sleep(400);
await A.ev(() => document.querySelector('#gcst-sheet [data-gcst="ignore"]').click());
await wait(A, () => !document.getElementById('gcst-sheet'), null, 8000);
ok('1e Ignore → trades-decide op ignore (no popup asked)', CALLS.some(c => c.action === 'trades-decide' && c.id === 'area_bb22' && c.op === 'ignore') && dialogs === 0);
/* 2. the sign-up card line */
const line = await A.ev(b => window._gcStFinishLine(b), BIDS[0]);
ok('2a the approval card line: "Will be asked to finish: description, service area"', /Will be asked to finish: description, service area/.test(line), line);
const card = await wait(A, () => { const r = document.querySelector('.apx-row[data-k="bp:su:u_new1"]'); return r ? r.textContent : null; }, null, 15000);
ok('2b the sign-up row in ✅ Approvals says it too', !!card && /Will be asked to finish: description, service area/.test(card), card);
await A.ev(() => { const r = document.querySelector('.apx-row[data-k="bp:su:u_new1"]'); const b = r && [...r.querySelectorAll('button')].find(x => /Review/.test(x.textContent)); if (b) b.click(); });
const rs = await wait(A, () => { const m = document.getElementById('gcbpa-sheet'); return m ? m.innerText : null; }, null, 8000);
ok('2c 📋 Review sheet: "✍️ Will be asked to finish: description, service area"', !!rs && /Will be asked to finish: description, service area/.test(rs), rs);
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/subtrades_c3_crm_signup_card_finish_line.png' });
await A.ev(() => { const m = document.getElementById('gcbpa-sheet'); if (m) m.remove(); });
/* 3. Subs page panel */
const pan = await A.ev(() => { const d = document.createElement('div'); d.id = 'gcst-test'; d.innerHTML = window._gcSubTrades.panel(); document.body.appendChild(d); return d.innerText; });
await A.ev(() => { const s = document.querySelector('#gcst-test [data-gcst-trade]'); s.value = 'paint'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(300);
const res = await A.ev(() => document.querySelector('#gcst-test [data-gcst-res]').innerText);
ok('3a 🧰 Trades: master-list filter — Paint finds "Demo Paint Pros" (typed "Painting → Paint"), not the block company', /🧰 Trades/.test(pan) && /Demo Paint Pros/.test(res) && /Painting → Paint/.test(res) && !/Demo Block Co/.test(res), res);
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8'); const i0 = html.indexOf('<script id="gc-patch-subtrades">'); const blk = html.slice(i0, html.indexOf('</script>', i0));
ok('3b no navy in the new CRM block (staff UI rule)', i0 > 0 && !/#140665|#1e3a8a|#0a0338|#1b1640|navy/i.test(blk));
ok('no page errors, no blocking popups', !errs.length && dialogs === 0, errs);
const n = R.filter(Boolean).length; console.log('SUBTRADES_crm ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
