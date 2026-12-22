// test_BIDGCS.mjs <build-dir> [screenshot dir] — patch BIDGCS, the CRM page (owner 12/1, a PlanHub bid lead: "SAYS 4 GCS BUT 3 ARE website or
// architects, Linkous is a GC, so I need the links to where these bids come from so our estimator can click whoever it is we have to bid for").
// Offline harness (harness_N.mjs), made-up leads only (tools/tests/bidgcs_world.mjs). An admin at the desk:
//   1. the window._gcBidGcsCore copy on the page is netlify/functions/_lib/bid-gcs.js word for word;
//   2. the Leads list: the PlanHub lead's Bid-to cell is "Linkous Construction Company, Inc. +1 ?" (not "4 GCs"); no 🔗 4 GCs chip;
//   3. its drawer: "Bid to: 🏢 1 GC: Linkous Construction Company, Inc.", a "?" chip for Standard Builders, Inc. (✓ GC / ✕ Not a GC),
//      "via PlanHub · BuildingConnected · Architect: 4FDesign · Owner: Town of Crossroads"; Plans & links: Linkous's group with
//      "Bid for: Linkous Construction Company, Inc. → 📤 Send Bid" (the Send Bid link) and 📤 Send Bid · 🔗 View this RFP · ✋ Bidding once each;
//      📐 Plans & documents (solicitation, then Addendum 1, 2, 3); 🌐 Platforms (Project on PlanHub); no Unsubscribe / tracker / homepage;
//      "Hidden: 1 unsubscribe, 2 e-mail trackers, 1 homepage, 3 duplicates"; a screenshot (device scale 2);
//   4. ✕ Not a GC → remembered in the cloud (gc_kv gc_bid_gc_kinds: kind 'not', by the admin), the chip is gone, "Not GCs: …";
//      another bid lead from "STANDARD BUILDERS INC" is answered too (no chip, not counted);
//   5. read-time only: the stored leads are not changed; no pop-ups, no page errors.
// Usage: node test_BIDGCS.mjs <dir with index.html> [screenshot dir]   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url';
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const NM = process.env.NODE_PATH || path.join(path.dirname(HARNESS), '../node_modules');
{ const pw = require(path.join(NM, 'playwright')), L = pw.chromium.launch.bind(pw.chromium);   /* device scale 2 for the screenshot */
  pw.chromium.launch = async o => { const b = await L(o); const nc = b.newContext.bind(b); b.newContext = x => nc(Object.assign({}, x, { deviceScaleFactor: 2 })); return b; }; }
const H = await import(pathToFileURL(HARNESS).href);
const W = await import(pathToFileURL(path.join(path.dirname(new URL(import.meta.url).pathname), 'bidgcs_world.mjs')).href);
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, ACCOUNTS } = H;
const build = process.argv[2], SHOTS = process.argv[3] || '';
if (!build) { console.error('usage: node test_BIDGCS.mjs <dir with index.html> [screenshot dir]'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1200) : '')); } };
const mail = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const PH = W.phLead();
/* the made-up bids are always still open: a bid whose due date has passed leaves the open Leads list (the world's fixed December dates ran out) */
const DUE = new Date(Date.now() + 9 * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); PH.bidDue = DUE + 'T14:00'; (PH.gcs || []).forEach(g => { g.due = DUE; });
const PH2 = { id: 'LEADIN-bidgcs-sb2', inboxId: 'LI-bidgcs-sb2', name: 'Delta Storage Warehouse Roof', city: 'Crossroads', state: 'TN', source: 'Other', leadKind: 'Commercial', type: 'Commercial Reno', stage: 'New Lead', origin: 'email',
  bidDue: DUE, dueToCompany: 'STANDARD BUILDERS INC', gcs: [{ key: 'standard', name: 'STANDARD BUILDERS INC', source: 'Other', link: '', due: DUE, trades: [], packages: [] }],
  emails: [{ from: 'office@standardbuilders.example', fromName: 'Standard Builders', subject: 'Delta Storage roof' }], estimator: 'Demo Estimator', createdAt: '2026-11-28T15:00:00Z', updatedAt: '2026-11-28T15:00:00Z' };
function world(){
  resetCloud();
  cset('users', [
    { id: 'u-wesley', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u-nick', name: 'Nick Gray', email: mail('u-nick'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u-sbiffle', name: 'Demo Estimator', email: mail('u-sbiffle'), role: 'Estimator', active: true }]);
  cset('projects', [{ id: 'P1', po: 'PO-1001', name: 'Demo Roof Job', client: 'Demo Client A', address: '1 Demo St', type: 'Roofing', pm: 'Nick Gray', status: 'Active', contract: 18000, createdAt: '2026-10-01T12:00:00Z', updatedAt: '2026-11-01T12:00:00Z' }]);
  cset('leads', [PH, PH2]);
}
const OPEN = [];
try {
  world();
  const A = await computer('Admin', { build, viewport: { width: 1280, height: 900 } }); OPEN.push(A);
  A.acceptConfirm = false;
  ok(await signIn(A, mail('u-wesley'), 20000), 'admin: signed in');
  await waitFor(A, () => !!(window._crm && (window._crm.leads || []).length >= 2 && window._gcLeadsHub && window._gcBidGcs && window._gcBidGcsCore), null, 90000);
  await sleep(5000);
  await A.ev(() => { try { window._gcRA && window._gcRA.hide && window._gcRA.hide(); } catch (e) {} window._setView('leads'); });
  await sleep(3000);
  /* 1. the core, word for word */
  const src = fs.readFileSync(path.join(build, 'netlify/functions/_lib/bid-gcs.js'), 'utf8').replace(/\n+$/, '');
  const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  const b0 = html.indexOf('/* __BIDGCS_CORE_BEGIN__ netlify/functions/_lib/bid-gcs.js, inlined word for word: */\n'), e0 = html.indexOf('\n/* __BIDGCS_CORE_END__ */');
  ok(b0 > 0 && e0 > b0 && html.slice(html.indexOf('\n', b0) + 1, e0) === src, 'the page carries _lib/bid-gcs.js word for word');
  /* 2. the list */
  const cell = await A.ev(id => { const r = document.querySelector('#gc-leads-hub [data-gcl-id="' + id + '"]'); if (!r) return null; const c = r.querySelector('.c-bidto'); return { bidto: c ? c.innerText.trim() : '', name: r.querySelector('.c-name').innerText }; }, W.PH_ID);
  ok(cell && /^Linkous Construction Company, Inc\. \+1 \?$/.test(cell.bidto), 'Leads list: the Bid-to cell is the one GC (+1 ? for the unsure one), not "4 GCs"', cell);
  ok(cell && !/4 GCs|GCs/.test(cell.name), 'no "🔗 4 GCs" chip on the row', cell);
  /* 3. the drawer */
  const stored0 = JSON.stringify(cget('leads'));
  await A.ev(id => window._gcLeadsHub.open(id), W.PH_ID); await sleep(1800);
  const dr = () => A.ev(() => { const d = document.getElementById('gcl-drawer'); if (!d) return null; const to = d.querySelector('.bgc-to');
    return { to: to ? to.innerText.replace(/\s+/g, ' ').trim() : '', gcsN: to ? to.getAttribute('data-bgc-gcs') : '', qs: [...d.querySelectorAll('.bgc-q')].map(q => q.innerText.replace(/\s+/g, ' ').trim()),
      info: (d.querySelector('.bgc-info') || {}).innerText || '',
      groups: [...d.querySelectorAll('.bgc-gc')].map(g => ({ gc: g.getAttribute('data-bgc-gc'), bid: (g.querySelector('.bgc-bid') || {}).innerText || '', bidHref: (g.querySelector('.bgc-bid') || {}).href || '', links: [...g.querySelectorAll('.bgc-ln a')].map(a => a.innerText.trim()) })),
      docs: [...d.querySelectorAll('.bgc-docs .bgc-r a')].map(a => a.innerText.trim()), plats: [...d.querySelectorAll('.bgc-plat .bgc-r a')].map(a => a.innerText.trim()),
      hid: (d.querySelector('.bgc-hid') || {}).innerText || '', plansText: (d.querySelector('.gclu-plans') || {}).innerText || '', addLink: !!d.querySelector('[data-d="planurl"]') }; });
  const d1 = await dr();
  ok(d1 && d1.to === 'Bid to: 🏢 1 GC: Linkous Construction Company, Inc.' && d1.gcsN === '1', 'drawer: "Bid to: 🏢 1 GC: Linkous Construction Company, Inc."', d1 && d1.to);
  ok(d1 && d1.qs.length === 1 && /Standard Builders, Inc\. \?/.test(d1.qs[0]) && /✓ GC/.test(d1.qs[0]) && /✕ Not a GC/.test(d1.qs[0]), 'a "?" chip for Standard Builders, Inc. with ✓ GC / ✕ Not a GC', d1 && d1.qs);
  ok(d1 && /via PlanHub · BuildingConnected/.test(d1.info) && /Architect: 4FDesign/.test(d1.info) && /Owner: Town of Crossroads/.test(d1.info), 'small info: "via PlanHub · BuildingConnected · Architect: 4FDesign · Owner: Town of Crossroads"', d1 && d1.info);
  const lk = d1 && d1.groups.find(g => g.gc === 'Linkous Construction Company, Inc.');
  ok(lk && lk.bid === 'Bid for: Linkous Construction Company, Inc. → 📤 Send Bid' && /\/opportunities\/6551a0c2e4b0d1002f3a9b71\/submit$/.test(lk.bidHref), 'the "Bid for: Linkous … → 📤 Send Bid" button opens Linkous\'s Send Bid', lk);
  ok(lk && JSON.stringify(lk.links) === JSON.stringify(['📤 Send Bid', '🔗 View this RFP', '✋ Bidding']), 'Linkous\'s links, labelled, each once: 📤 Send Bid · 🔗 View this RFP · ✋ Bidding', lk && lk.links);
  ok(d1 && JSON.stringify(d1.docs) === JSON.stringify(['📐 Solicitation & documents (MR plan room)', '📐 Plan holders list (MR plan room)', '📄 Addendum 1 — Nov 10, 2026', '📄 Addendum 2 — Nov 18, 2026', '📄 Addendum 3 — Nov 25, 2026']), '📐 Plans & documents: the plan room, then the addenda 1 · 2 · 3 by number and date (a mail tracker to the plan holders list resolved)', d1 && d1.docs);
  ok(d1 && JSON.stringify(d1.plats) === JSON.stringify(['🌐 Project on PlanHub']), '🌐 Platforms: Project on PlanHub', d1 && d1.plats);
  ok(d1 && !/Unsubscribe|url3665|www\.buildingconnected\.com|View plans/i.test(d1.plansText.replace(d1.hid, '')) && d1.hid === 'Hidden: 1 unsubscribe, 2 e-mail trackers, 1 homepage, 3 duplicates', 'junk gone (unsubscribe, the trackers, the bare homepage, duplicates) — one small "Hidden:" line', d1 && { hid: d1.hid, t: d1.plansText.slice(0, 600) });
  ok(d1 && d1.addLink, '"Add link" is still there');
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); const d = A.page().locator('#gcl-drawer');
    await A.ev(() => { const d = document.getElementById('gcl-drawer'), b = d && d.querySelector('.bgc-to'), sec = b && b.closest('section'); if (!sec) return;
      let sc = sec.parentElement; while (sc && sc !== document.body && !(sc.scrollHeight > sc.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
      const dr = d.getBoundingClientRect(), top = document.elementFromPoint(dr.left + 20, dr.top + 10), hb = top && top.closest('#gcl-drawer > *, #gcl-drawer header, #gcl-drawer .hd'), hd = hb && /sticky|fixed/.test(getComputedStyle(hb).position) ? hb.getBoundingClientRect().bottom - dr.top : 80;
      if (sc && sc !== document.body) sc.scrollTop += sec.getBoundingClientRect().top - sc.getBoundingClientRect().top - hd - 4; });
    await sleep(400); await d.screenshot({ path: path.join(SHOTS, 'bidgcs_drawer.png') }).catch(e => console.log('shot:', e.message)); console.log('  screenshot: ' + path.join(SHOTS, 'bidgcs_drawer.png')); }
  /* 4. ✕ Not a GC, remembered */
  await A.page().locator('#gcl-drawer .bgc-q [data-bgc-ans="not"]').click(); await sleep(2500);
  const mem = cget('gc_bid_gc_kinds') || {};
  ok(mem['standard builders'] && mem['standard builders'].kind === 'not' && mem['standard builders'].by === 'Wesley Johnson' && mem['standard builders'].name === 'Standard Builders, Inc.', '✕ Not a GC → remembered in the cloud (gc_bid_gc_kinds["standard builders"] = not, by the admin)', mem);
  const d2 = await dr();
  ok(d2 && !d2.qs.length && d2.to === 'Bid to: 🏢 1 GC: Linkous Construction Company, Inc.' && /Not GCs: Standard Builders, Inc\./.test(d2.info), 'the chip is gone; "Not GCs: Standard Builders, Inc." in the small line', d2 && { qs: d2.qs, info: d2.info });
  await A.ev(id => window._gcLeadsHub.open(id), PH2.id); await sleep(1500);
  const d3 = await dr();
  ok(d3 && !d3.qs.length && !/Standard Builders/i.test(d3.to) && d3.gcsN === '0', 'another bid from "STANDARD BUILDERS INC": answered already (no chip, not counted)', d3 && { to: d3.to, qs: d3.qs });
  await A.ev(() => { try { window._gcLeadsHub.close(); } catch (e) {} }); await sleep(1500);
  const cell2 = await A.ev(id => { const r = document.querySelector('#gc-leads-hub [data-gcl-id="' + id + '"]'); const c = r && r.querySelector('.c-bidto'); return c ? c.innerText.trim() : null; }, W.PH_ID);
  ok(cell2 === 'Linkous Construction Company, Inc.', 'the list cell now: "Linkous Construction Company, Inc."', cell2);
  /* 5. read-time only */
  const st = cget('leads'), ph = (st || []).find(l => l.id === W.PH_ID);
  ok(ph && JSON.stringify(ph.gcs) === JSON.stringify(PH.gcs) && JSON.stringify(ph.plansLinks) === JSON.stringify(PH.plansLinks) && JSON.stringify(st) === stored0, 'read-time only: the stored leads are unchanged', ph && { gcs: ph.gcs.length, links: ph.plansLinks.length });
  ok(!A.dialogs.length, 'no pop-ups', A.dialogs);
  ok(!A.errs.length, 'no page errors', A.errs);
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
for (const A of OPEN) { try { await A.close(); } catch (e) {} }
console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
