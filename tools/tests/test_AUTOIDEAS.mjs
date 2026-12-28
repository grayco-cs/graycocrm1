// test_AUTOIDEAS.mjs <build-dir> [shot-dir] — patch AUTOIDEAS (owner 12/4, revised) in the CRM page (offline harness: made-up people, jobs,
// amounts only; nothing leaves this computer). The page's clock is pinned with window.__GC_AI_NOW__ (Central time).
//   A. 📋 My day: a PM at 7:30 AM on a weekday → ONE card at the top (appointments, estimates unsigned 3+ days, overdue draws, jobs without
//      recent photos); it is not a pop-up (no overlay, the page behind still answers clicks, no dialogs); ✕ closes it; it does not come back
//      the same day; 10 AM → no card, but 💎 → 📋 My day opens it; Saturday 7:30 → none; an admin (not a PM) → no automatic card
//   D. 💵 Cash forecast in ⚙ Admin: an admin sees the three totals (contracts only); a PM / the office get "owners and admins only"
//   E. 📷 "No photos in N days" on an active job in GrayCo Field; it never blocks: no dialogs, the job still closes (status → Completed
//      through the CRM's own save, nothing in the way)
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = H.sleep;
const ADM = 'wjohnson@grayco-cs.com', PM = 'pm@grayco-cs.com', OFFICE = 'office@grayco-cs.com';
/* Central wall clock → ms (December: UTC-6) */
const C = (ymd, h, m) => Date.parse(ymd + 'T' + String(h + 6).padStart(2, '0') + ':' + String(m || 0).padStart(2, '0') + ':00Z');
const day = (base, n) => { const d = new Date(base + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const WED = '2026-12-09', SAT = '2026-12-12';
function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true },
    { id: 'u4', name: 'Office Demo', email: OFFICE, role: 'Office', active: true }]);
  H.cset('projects', [
    { id: 'P1', po: 'PO-1001', name: 'Demo Roof Job', client: 'Sample Homeowner', address: '100 Demo St', pm: 'Demo PM', status: 'Active', contractSigned: true, contractAmount: 40000, startDate: day(WED, -40) },
    { id: 'P2', po: 'PO-1002', name: 'Demo Kitchen', client: 'Sample Two', address: '2 Demo Rd', pm: 'Demo PM', status: 'Active', contractSigned: true, contractSignedAt: day(WED, -31), contractAmount: 20000, startDate: day(WED, -30), lastPhotoAt: day(WED, -1) + 'T15:00:00Z' },
    { id: 'P3', po: 'PO-1003', name: 'A Bid Job', client: 'Sample Three', pm: 'Demo PM', status: 'Bidding', contractAmount: 90000 }]);
  H.cset('schedule', [{ id: 'SC1', pid: 'P1', date: WED, time: '09:00', title: 'Site visit' }, { id: 'SC2', pid: 'P2', date: day(WED, 2), time: '09:00', title: 'Site visit' }]);
  H.cset('estimates', [{ id: 'E1', pid: 'P2', name: 'Kitchen add-on', status: 'sent', sentAt: day(WED, -5) }, { id: 'E2', pid: 'P3', name: 'Bid estimate', status: 'sent', sentAt: day(WED, -1), totalCharge: 90000 }]);
  /* each sent invoice carries its sent date (Net 30), as the app's own Send writes it: without one the invoice rules (rule 2: "sent" with
     no sent date = sent today, by the REAL clock) re-dated I1 once the real date passed its fixed due date 12/05 (this test, 12/4) */
  H.cset('invs', [
    { id: 'I1', number: '3001', pid: 'P1', type: 'client', status: 'sent', total: 12000, sentDate: day(WED, -34), dueDate: day(WED, -4), client: 'Sample Homeowner' },
    { id: 'I2', number: '3002', pid: 'P2', type: 'client', status: 'sent', total: 5000, sentDate: day(WED, -24), dueDate: day(WED, 6), client: 'Sample Two' },
    { id: 'I3', number: '3003', pid: 'P3', type: 'client', status: 'sent', total: 7777, sentDate: day(WED, -27), dueDate: day(WED, 3), client: 'Sample Three' }]);
  H.cset('cos', []); H.cset('punch', []); H.cset('leads', []); H.cset('projectDocs', []);
  H.cset('ccidx', { v: 1, at: new Date().toISOString(), n: 4, p: { '777001': [4, Math.floor((C(WED, 7) - 12 * 864e5) / 1000), '', 'P1'] }, feed: [] });
}
let CFG = { from: 6, to: 9 };
H.onFn('autoideas', ({ method, body }) => method === 'GET' ? { ok: true, cfg: CFG } : (body && body.op === 'cfg' ? { ok: true, cfg: (CFG = { from: body.from, to: body.to }) } : { ok: false }));
const pin = t => 'window.__GC_AI_NOW__ = ' + t + '; try { localStorage.setItem("grayco_sb_key", localStorage.getItem("grayco_sb_key") || "test-anon-key"); } catch (e) {}';
async function open(name, email, t, extra){
  const A = await H.computer(name, { build, init: [pin(t)].concat(extra || []) });
  await H.signIn(A, email, 9000);
  await H.waitFor(A, () => !!window._gcAutoIdeasUI && (window._crm && window._crm.projects || []).length >= 3, null, 60000);
  return A;
}
const W = []; const done = async () => { for (const c of W) await c.close().catch(() => {}); };
const shot = async (A, n) => { if (SHOTS) await A.page().screenshot({ path: path.join(SHOTS, n + '.png') }).catch(() => {}); };
try {
  world();
  console.log('A. 📋 My day');
  let P = await open('pm-wed', PM, C(WED, 7, 30)); W.push(P.ctx);
  let card = await H.waitFor(P, () => { const b = document.getElementById('gc-ai-day'); return b ? { how: b.getAttribute('data-gcai-how'), text: b.textContent, items: [...b.querySelectorAll('[data-gcai-pid]')].map(x => x.getAttribute('data-gcai-pid') + '|' + x.textContent) } : null; }, null, 30000);
  await shot(P, 'a_card');
  ok(card && card.how === 'auto', 'a PM opens the CRM at 7:30 AM on a weekday → the 📋 My day card', card);
  ok(card && /Site visit/.test(card.text) && /Call Sample Two about the estimate — sent 3 working days ago/.test(card.text) && /Draw #3001 overdue 4 days/.test(card.text) && /No photos in 12 days/.test(card.text),
    'the card lists today\'s appointment, the call about the estimate, the overdue draw, the job with no photos in 12 days', card && card.text);
  ok(card && !/\$|12,000|12000/.test(card.text) && !/Bid estimate/.test(card.text) && !/Demo Kitchen.*No photos/.test(card.text), 'no amounts, no 1-day-old estimate, no job with a photo yesterday', card && card.text);
  const nb = await P.ev(() => { const b = document.getElementById('gc-ai-day'), r = b.getBoundingClientRect(); const below = document.elementFromPoint(window.innerWidth / 2, window.innerHeight - 40);
    return { h: r.height, vh: window.innerHeight, fixedOverlay: document.querySelectorAll('[id^="gc-ai-"]:not(#gc-ai-day):not(#gc-ai-css), [class*="gc-ai"][style*="inset"]').length > 0 || r.width >= innerWidth, belowIsCard: !!(below && b.contains(below)) }; });
  ok(nb.h < nb.vh * 0.7 && !nb.belowIsCard && !nb.fixedOverlay && !P.dialogs.length, 'not a pop-up: a card at the top, no overlay, the page under it answers, no dialogs', [nb, P.dialogs]);
  await P.page().locator('#gc-ai-day [data-gcai-x]').click();
  ok(!(await P.ev(() => !!document.getElementById('gc-ai-day'))), '✕ closes it');
  await P.page().reload({ waitUntil: 'domcontentloaded' });
  await H.waitFor(P, () => !!window._gcAutoIdeasUI && (window._crm && window._crm.projects || []).length >= 3, null, 60000); await sleep(6000);
  const again = await P.ev(() => ({ open: !!document.getElementById('gc-ai-day'), st: window._gcAutoIdeasUI.state() }));
  ok(!again.open && /already shown today/.test(again.st.why), 'opened again the same morning → no card (once a day)', again);
  await P.ev(t => { window.__GC_AI_NOW__ = t; localStorage.removeItem('gc_ai_day_shown:pm@grayco-cs.com'); }, C(WED, 10));
  const late = await P.ev(() => window._gcAutoIdeasUI.check('test').then(r => ({ r, open: !!document.getElementById('gc-ai-day') })));
  ok(!late.open && /outside 6–9/.test(late.r.why), 'at 10 AM the CRM opens as usual (no card)', late);
  const hub = await P.ev(() => { const p = document.createElement('div'); p.className = 'gc-hub-panel'; document.body.appendChild(p); document.dispatchEvent(new CustomEvent('gc-hub-open', { detail: { panel: p } })); const it = p.querySelector('#gc-ai-hub-day'); if (it) it.click(); return { item: !!it }; });
  const viaLink = await H.waitFor(P, () => { const b = document.getElementById('gc-ai-day'); return b ? b.getAttribute('data-gcai-how') : null; }, null, 8000);
  ok(hub.item && viaLink === 'link', '… 💎 → 📋 My day opens the same card any time', [hub, viaLink]);
  await P.ev(() => window._gcAutoIdeasUI.close());
  await P.ev(t => { window.__GC_AI_NOW__ = t; localStorage.removeItem('gc_ai_day_shown:pm@grayco-cs.com'); }, C(SAT, 7, 30));
  const sat = await P.ev(() => window._gcAutoIdeasUI.check('test').then(r => ({ r, open: !!document.getElementById('gc-ai-day') })));
  ok(!sat.open && sat.r.why === 'weekend', 'Saturday 7:30 AM → no card', sat);
  ok(!P.errs.length, 'PM: no page errors', P.errs.slice(0, 3));

  console.log('E. 📷 the photo chip');
  await P.ev(t => { window.__GC_AI_NOW__ = t; }, C(WED, 11));
  await P.ev(() => { document.querySelectorAll('#_gcJobDash').forEach(o => o.remove()); window._gcJobDashboard('P1'); });
  const chip = await H.waitFor(P, () => { const c = document.querySelector('#_gcJobDash [data-gcai-chip]'); return c ? c.textContent : null; }, null, 15000);
  ok(chip === '📷 No photos in 12 days', 'GrayCo Field → the job: "📷 No photos in 12 days"', chip);
  await P.ev(() => { document.querySelectorAll('#_gcJobDash').forEach(o => o.remove()); window._gcJobDashboard('P2'); }); await sleep(1500);
  ok(!(await P.ev(() => !!document.querySelector('#_gcJobDash [data-gcai-chip]'))), 'a job with a photo yesterday: no chip');
  /* closing the job with no photos: the CRM's own save — nothing in the way */
  const closed = await P.ev(() => { const st = window._gcAutoIdeasUI.state(); const list = (window._crm.projects || []).map(p => p.id === 'P1' ? Object.assign({}, p, { status: 'Completed' }) : p);
    window._crm.projects = list; try { if (typeof window._setProjects === 'function') window._setProjects(list); } catch (e) {}
    return { blocks: st.blocksClose, status: (window._crm.projects.find(p => p.id === 'P1') || {}).status, chip: window._gcAutoIdeas.photoChip(list.find(p => p.id === 'P1'), {}, window.__GC_AI_NOW__) }; });
  ok(closed.blocks === false && closed.status === 'Completed' && closed.chip === null && !P.dialogs.length, 'the job closes with no photos — no block, no dialog, no override; the chip goes away', closed);
  await shot(P, 'e_chip');
  ok(!P.errs.length, 'E: no page errors', P.errs.slice(0, 3));
  const pmCash = await P.ev(() => window._gcAutoIdeasUI.cashHtml());
  ok(/owners and admins only/.test(pmCash) && !/\$/.test(pmCash), 'D: a PM does not see the cash forecast', pmCash.slice(0, 120));
  await P.ctx.close(); W.length = 0;

  console.log('D. 💵 Cash forecast (admin)');
  world();
  const A = await open('admin', ADM, C(WED, 7, 30)); W.push(A.ctx);
  await sleep(6000);
  const ast = await A.ev(() => ({ open: !!document.getElementById('gc-ai-day'), st: window._gcAutoIdeasUI.state() }));
  ok(!ast.open && ast.st.why === 'not a PM role', 'an admin at 7:30 AM → no automatic My day card (it is for PM roles)', ast);
  await A.ev(() => { if (window._gcAdm && window._gcAdm.open) window._gcAdm.open('cashfc'); });
  let cash = await H.waitFor(A, () => { const b = document.querySelector('[data-gcai-cash]'); return b ? { k: b.getAttribute('data-gcai-cash'), due: (b.querySelector('[data-gcai-t="due"] b') || {}).textContent, past: (b.querySelector('[data-gcai-t="past"] b') || {}).textContent, back: (b.querySelector('[data-gcai-t="back"] b') || {}).textContent, text: b.textContent } : null; }, null, 20000);
  if (!cash) cash = await A.ev(() => { const d = document.createElement('div'); d.innerHTML = window._gcAutoIdeasUI.cashHtml(); const b = d.firstChild; return { k: b.getAttribute('data-gcai-cash'), due: (b.querySelector('[data-gcai-t="due"] b') || {}).textContent, past: (b.querySelector('[data-gcai-t="past"] b') || {}).textContent, back: (b.querySelector('[data-gcai-t="back"] b') || {}).textContent, text: b.textContent, direct: true }; });
  await shot(A, 'd_cash');
  ok(cash && cash.k === 'on' && cash.due === '$5,000' && cash.past === '$12,000' && cash.back === '$43,000', 'admin: due in 14 days $5,000 · past due $12,000 · backlog $43,000 (contracts only — the bid job\'s $7,777 invoice and $90,000 estimate never count)', cash);
  ok(cash && /2 green jobs/.test(cash.text) && !/A Bid Job/.test(cash.text), '… "2 green jobs", the bid job is not listed', cash && cash.text.slice(0, 200));
  ok(!A.errs.length && !A.dialogs.length, 'admin: no page errors, no dialogs', A.errs.slice(0, 3));
  await A.ctx.close(); W.length = 0;

  const O = await open('office', OFFICE, C(WED, 7, 30)); W.push(O.ctx);
  const oc = await O.ev(() => window._gcAutoIdeasUI.cashHtml());
  ok(/owners and admins only/.test(oc) && !/\$/.test(oc), 'the office: "owners and admins only" — no amounts', oc.slice(0, 120));
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
await done();
console.log('AUTOIDEAS ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
