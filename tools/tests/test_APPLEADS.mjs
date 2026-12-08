// test_APPLEADS.mjs <build-dir> — patch APPLEADS (owner 12/7): "No commercial bid leads should be shown on the app except for the
// estimators. We can still get all other leads on the app. Admin can see priority 10 commercial leads only on the app."
//   A. node: the patch is in index.html, idempotent markers, the source copy in step.
//   B. the CRM (offline harness, made-up data) on an iPhone (390x844, iPhone UA, touch) and on a computer, for each role:
//      · estimator → every bid lead in the app · admin → only the Priority 10 bid in the app · PM and office → no bid in the app,
//        their residential / insurance leads still there · each list's count = its rows (Leads screen, 🧲 Leads sheet, This week,
//        the Leads badge / needs-action, to-dos) · a hidden bid opened by its link → "Open this bid on the desktop", no drawer
//      · schedule entries from bid leads (⏰ Bid due, 🚶 site walk) follow the same rule: Home strip, 📅 My Schedule, 🚗 Next stop
//      · the desktop CRM: every role sees the bids as before · the lead records are never changed.
// Usage: node test_APPLEADS.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const build = process.argv[2];
if (!build) { console.error('usage: node test_APPLEADS.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

/* ── A. node ── */
console.log('A. node');
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(T.includes('W._gcAppLeadOk = function(l, u)') && T.includes("n.textContent = '🖥 Open this bid on the desktop.'"), 'the shared rule window._gcAppLeadOk and the desktop note are in index.html');
ok((T.match(/\/\* APPLEADS \*\//g) || []).length >= 20, 'every patched spot carries the APPLEADS marker', (T.match(/\/\* APPLEADS \*\//g) || []).length);
const fsSrc = path.join(build, 'tools', 'fieldsimple.js');
if (fs.existsSync(fsSrc)) { const m = T.match(/<script id="gc-patch-fieldsimple">\n?([\s\S]*?)<\/script>/); const src = fs.readFileSync(fsSrc, 'utf8'); ok(src.includes("W._gcAppLeadOk(l)); });   /* APPLEADS */") && !!m && m[1].includes("W._gcAppLeadOk(l)); });   /* APPLEADS */"), 'tools/fieldsimple.js has the same 🧲 Leads filter'); }
ok(!/\b(Wesley|Nick|Gray)\b/.test((T.match(/patch APPLEADS \(owner 12\/7\)[\s\S]*?W\._gcAppLeadNote = function[\s\S]*?\n\};/) || [''])[0]), 'the rule goes by role, never by a person\'s name');

/* ── B. the CRM ── */
const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray'), PM = acct('Demo PM'), OFFICE = acct('Office Demo'), EST = acct('Demo Estimator');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
H.resetCloud();
H.cset('users', [
  { id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true, phone: '9015550100' },
  { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', payType: 'salary_commission', active: true, phone: '9015550111' },
  { id: 'u4', name: 'Office Demo', email: OFFICE, role: 'Office Manager', payType: 'salary', active: true },
  { id: 'u3', name: 'Demo Estimator', email: EST, role: 'Estimator', payType: 'salary', active: true }]);
H.cset('projects', [{ id: 'P1', po: 'PO-3001', name: 'Kitchen - Maple', client: 'Sample Homeowner A', address: '101 Demo St', type: 'Residential Reno', pm: 'Demo PM', status: 'Active', contract: 30000, contractSigned: true, updatedAt: ago(1) },
  { id: 'P2', po: 'PO-3002', name: 'Roof - Oak', client: 'Sample Homeowner B', address: '202 Demo Ave', type: 'Roofing', pm: 'Demo PM', status: 'Active', updatedAt: ago(2) },
  { id: 'P3', po: 'PO-3003', name: 'Office TI - Elm', client: 'Sample Biz', address: '303 Demo Blvd', type: 'Commercial TI', pm: 'Demo PM', status: 'Active', updatedAt: ago(3) }]);
H.cset('schedule', [
  { id: 'SB9', title: '⏰ Bid due — School roof ITB', leadId: 'B9', date: ymd(0), type: 'reminder', scope: 'company', assignee: 'Demo PM', updatedAt: ago(1) },
  { id: 'SB10', title: '🚶 Pre-bid / site walk — Warehouse TI bid', leadId: 'B10', date: ymd(0), time: '9:00 AM', type: 'meeting', apptKind: 'Site walk', scope: 'company', assignee: 'Demo PM', updatedAt: ago(1) },
  { id: 'SR1', pid: 'P1', title: 'Demo cabinets', date: ymd(0), time: '8:00 AM', type: 'work', scope: 'company', assignee: 'Demo PM', updatedAt: ago(1) }]); H.cset('invoices', []); H.cset('projectDocs', []); H.cset('punch', []); H.cset('timesheets', []); H.cset('subs', []);
const LEADS0 = [
  { id: 'B10', name: 'Warehouse TI bid', client: 'Sample GC Inc.', type: 'Commercial', priority: 10, stage: 'New Lead', pm: 'Demo PM', estimator: 'Demo Estimator', bidDue: ymd(2), dueToCompany: 'Sample GC Inc.', source: 'BuildingConnected', createdAt: ago(1), address: '1 Bid Way' },
  { id: 'B9', name: 'School roof ITB', client: 'Sample School District', type: 'Government', priority: 9, stage: 'New Lead', pm: 'Demo PM', estimator: 'Demo Estimator', bidDue: ymd(1), dueToCompany: 'Sample District', source: 'Public bid board', createdAt: ago(1), address: '2 Bid Way' },
  { id: 'B0', name: 'Retail shell bid', client: 'Sample Builder', type: 'Commercial', stage: 'New Lead', pm: 'Demo PM', origin: 'email', source: 'PlanHub', createdAt: ago(2), address: '3 Bid Way' },
  { id: 'BI', name: 'Plant floor bid', client: 'Sample Industrial', type: 'Industrial', priority: 10, stage: 'Won', converted: true, createdAt: ago(40) },
  { id: 'R1', name: 'Bath remodel', client: 'Lead Person A', type: 'Residential', stage: 'New Lead', pm: 'Demo PM', source: 'Website', createdAt: ago(1), address: '9 Lead Ln', phone: '9015550123' },
  { id: 'I1', name: 'Water loss - Birch', client: 'Lead Person B', type: 'Insurance', stage: 'New Lead', pm: 'Demo PM', source: 'Referral', createdAt: ago(2), address: '8 Lead Ln' },
  { id: 'W1', name: 'Roof check', client: 'Lead Person C', type: 'Residential', stage: 'New Lead', source: 'Website', websiteLead: true, priority: 3, createdAt: ago(3), address: '7 Lead Ln' }];
H.cset('leads', LEADS0);
const BIDS = ['B10', 'B9', 'B0'], OTHER = ['R1', 'I1', 'W1'], ALLIDS = BIDS.concat(OTHER);

const IPHONE = () => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} };
const OPEN = [];
async function boot(email, who, mobile){
  const c = await H.computer(who, mobile ? { build, mobile: true, init: IPHONE } : { build }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => (window._crm && window._crm.leads || []).length >= 6 && typeof window._gcAppLeadOk === 'function' && !!window._gcLeadScope, null, 45000);
  if (mobile) await H.waitFor(c, () => !!document.querySelector('#gc-fh-tabs') && window._gcAppLeadsView(), null, 30000);
  await H.waitFor(c, () => !!(window._gcBidDates && window._gcPmField && window._gcFieldSimple && window._gcA8 && window._gcTD2), null, 30000);
  await sleep(2500);
  return c;
}
const ours = ids => ids.filter(id => ALLIDS.includes(id)).sort();
const read = async c => { for (let k = 0; ; k++) { try { return await read0(c); } catch (e) { if (k >= 2 || !/context was destroyed|navigation/i.test(String(e))) throw e; await sleep(3000); await H.waitFor(c, () => typeof window._gcAppLeadOk === 'function' && !!window._gcBidDates, null, 30000); } } };
const read0 = c => c.ev(([ids, d]) => {
  const W = window, out = { view: W._gcAppLeadsView(), rule: W._gcAppLeadRule(), key: W._gcAppLeadKey() };
  out.visible = W._gcLeadScope.visible();
  const L = (W._crm.leads || []); out.has = L.filter(l => ids.includes(l.id) && W._gcLeadScope.has(l)).map(l => l.id);
  out.ok = L.filter(l => ids.includes(l.id) && W._gcAppLeadOk(l)).map(l => l.id);
  try { const n = W._gcA8.tvNumbers(); out.week = { n: n.newWeek, ids: (n.lists && n.lists.newWeek || []).map(l => l.id), bidsN: n.bidsWeek, bids: (n.lists && n.lists.bids || []).map(l => l.id) }; } catch (e) { out.week = String(e); }
  try { const na = W._gcLeadsNeedAction(); out.need = na.ids; } catch (e) { out.need = String(e); }
  try { const st = W._gcTD2.state(); out.todo = (st.items || []).map(x => String(x.thing || '') + ' ' + String(x.key || '')).filter(t => /lead|hot1/.test(t)); } catch (e) { out.todo = String(e); }
  try { out.unseen = (W._gcLA.unseen() || []).map(l => l.id); } catch (e) { out.unseen = String(e); }
  try { out.bidDates = W._gcBidDates.list({ all: true, from: d[0], to: d[1] }).map(x => x.id); } catch (e) { out.bidDates = String(e); }
  try { out.sched = W._gcPmField.mine(d[0], d[1], true); } catch (e) { out.sched = String(e); }
  try { const ns = W._gcFieldSimple.nextStop(); out.next = ns && ns.x ? ns.x.id : ''; } catch (e) { out.next = String(e); }
  return out;
}, [ALLIDS, [ymd(0), ymd(6)]]);
async function leadsScreen(c){
  await c.ev(() => { document.querySelectorAll('.gc-ra-sheet,.gc-fs-sheet,#gc-fs-sh,._gcSheetOv').forEach(o => o.remove()); try { const h = document.querySelector('#_gcJobPick.gc-fh'); if (h) h.remove(); } catch (e) {} window._setView('leads'); });
  await H.waitFor(c, () => !!document.getElementById('gc-leads-hub') && document.querySelectorAll('#gc-leads-hub [data-gcl-id]').length > 0, null, 20000);
  await sleep(1200);
  return c.ev(() => [...new Set([...document.querySelectorAll('#gc-leads-hub [data-gcl-id]')].map(e => e.getAttribute('data-gcl-id')))]);
}
async function fsLeads(c){
  await c.ev(() => { document.querySelectorAll('#gc-fs-sh').forEach(o => o.remove()); window._gcFieldSimple.leads(); });
  await H.waitFor(c, () => !!document.querySelector('#gc-fs-sh[data-fs-leads]'), null, 6000);
  const r = await c.ev(() => { const o = document.querySelector('#gc-fs-sh[data-fs-leads]'); if (!o) return null; return { ids: [...o.querySelectorAll('[data-fs-ld]')].map(e => e.getAttribute('data-fs-ld')), n: (o.querySelector('[data-fs-ldn]') || {}).textContent || '' }; });
  await c.ev(() => document.querySelectorAll('#gc-fs-sh').forEach(o => o.remove()));
  return r;
}
async function openHidden(c, id){
  await c.ev(() => { const n = document.getElementById('gc-al-note'); if (n) n.remove(); try { window._gcLeadsHub.close(); } catch (e) {} });
  await c.ev(x => window._gcOpenLead(x), id);
  await H.waitFor(c, x => !!document.getElementById('gc-al-note') || (!!document.getElementById('gcl-drawer') && window._gcLeadsHub.ui().open === x), id, 10000);
  return c.ev(x => ({ note: (document.getElementById('gc-al-note') || {}).textContent || '', drawer: !!document.getElementById('gcl-drawer') && window._gcLeadsHub.ui().open === x, dialogs: 0 }), id);
}
const same = (a, b) => JSON.stringify(ours(a)) === JSON.stringify([...b].sort());

try {
  /* ════ on an iPhone (the app) ════ */
  const WANT = { est: ['B10', 'B9'], admin: ['B10'], pm: [], office: [] };   /* MYSCOPE (coordinator 12/8): the only Estimator holds the Senior Estimator seat and still sees only the bids assigned to him — B0 (nobody's) is the Owners' to assign */
  for (const [who, email, rule] of [['est', EST, 'all'], ['admin', NICK, 'p10'], ['pm', PM, 'none'], ['office', OFFICE, 'none']]) {
    console.log('B. ' + who + ' on an iPhone');
    const c = await boot(email, who.toUpperCase() + '-PH', true);
    const r = await read(c);
    ok(r.view === true && r.rule === rule, who + ': in the app, the rule is "' + rule + '"', { view: r.view, rule: r.rule });
    const bidsSeen = ours(r.visible).filter(id => BIDS.includes(id));
    ok(same(bidsSeen, WANT[who]), who + ': the bid leads on the Leads list in the app = ' + (WANT[who].join(', ') || 'none'), r.visible);
    ok(same(r.ok.filter(id => BIDS.includes(id)), WANT[who]), who + ': _gcAppLeadOk agrees', r.ok);
    ok(OTHER.every(id => r.ok.includes(id)), who + ': residential / insurance / website leads are never hidden', r.ok);
    if (who === 'pm') ok(same(r.has, ['R1', 'I1']), 'PM: his own residential + insurance leads stay (Field My leads / follow-ups / Bids due read this)', r.has);
    if (who === 'office' || who === 'admin') ok(OTHER.every(id => r.visible.includes(id)), who + ': every residential / insurance / website lead is on the list', r.visible);
    ok(typeof r.week === 'object' && r.week.n === r.week.ids.length && r.week.bidsN === r.week.bids.length && r.week.ids.filter(id => BIDS.includes(id)).every(id => WANT[who].includes(id)) && r.week.bids.every(id => WANT[who].includes(id)),
      who + ': This week — New leads / Bids due 7 d count what their lists show, no hidden bid', r.week);
    ok(Array.isArray(r.need) && r.need.every(id => !BIDS.includes(id) || WANT[who].includes(id)), who + ': the Leads badge (needs action) counts no hidden bid', r.need);
    ok(Array.isArray(r.todo) && r.todo.every(t => !BIDS.some(id => t.includes(id) && !WANT[who].includes(id))), who + ': no to-do / approval line about a hidden bid', r.todo);
    ok(Array.isArray(r.unseen) && r.unseen.every(id => !BIDS.includes(id) || WANT[who].includes(id)), who + ': new-lead badge / toasts: no hidden bid', r.unseen);
    /* the schedule / calendar entries that come from bid leads (owner screenshot 12/7: Home's "⏰ Bid due — …") */
    const SCH = { est: ['SB9', 'SB10'], admin: ['SB10'], pm: [], office: [] }[who];
    const hidS = ['SB9', 'SB10'].filter(x => !SCH.includes(x));
    ok(Array.isArray(r.bidDates) && r.bidDates.every(x => WANT[who].some(id => x.startsWith('bid:' + id + ':'))) && WANT[who].filter(id => id !== 'B0').every(id => r.bidDates.some(x => x.startsWith('bid:' + id + ':'))),
      who + ': bid dates on the calendar (⏰ Bid due, 🚶 site walk …) = the bids this role sees in the app', r.bidDates);
    ok(Array.isArray(r.sched) && hidS.every(x => !r.sched.includes(x)) && r.sched.every(x => !/^bid:/.test(x) || WANT[who].some(id => x.startsWith('bid:' + id + ':'))) && (who === 'office' || (who === 'est' ? !r.sched.includes('SR1') : r.sched.includes('SR1'))),
      who + ': Home Today strip / 📅 My Schedule day + week: no entry from a hidden bid, the job work stays (MYSCOPE 12/8: an Estimator no longer sees another PM\'s job work)', r.sched);
    if (who === 'est') ok(Array.isArray(r.sched) && r.sched.includes('SB9') && r.sched.includes('SB10'), 'estimator: the bid entries stay on his schedule', r.sched);
    if (who === 'admin') ok(Array.isArray(r.sched) && r.sched.includes('SB10') && !r.sched.includes('SB9'), 'admin: the Priority 10 bid\'s site walk shows, the Priority 9 bid\'s "Bid due" does not', r.sched);
    ok(typeof r.next === 'string' && !hidS.includes(r.next), who + ': 🚗 Next stop is never a hidden bid entry', r.next);
    const fl = await fsLeads(c);
    ok(!!fl && fl.ids.every(id => !BIDS.includes(id) || WANT[who].includes(id)) && (fl.n.match(/^(\d+)/) || [])[1] === String(fl.ids.length), who + ': 🧲 Leads sheet — no hidden bid, "n leads" = the rows', fl);
    if (who !== 'pm') ok(!!fl && OTHER.filter(id => id !== 'W1' || who !== 'pm').every(id => fl.ids.includes(id)), who + ': 🧲 Leads sheet lists the residential / insurance leads', fl);
    const rows = await leadsScreen(c);
    ok(same(rows.filter(id => BIDS.includes(id)), WANT[who]) && (who === 'est' || ours(rows).filter(id => !BIDS.includes(id)).length >= 2), who + ': the Leads screen in the app — bids: ' + (WANT[who].join(', ') || 'none') + (who === 'est' ? ' (an estimator\'s Leads list is bids, as on the desktop)' : ', other leads shown'), rows);
    const r2 = await read(c);
    ok(ours(rows).every(id => r2.visible.includes(id)), who + ': the rows on screen = the list the counts use', { rows, vis: r2.visible });
    if (who !== 'est') {
      const h = await openHidden(c, 'B9');
      ok(/Open this bid on the desktop/.test(h.note) && !h.drawer, who + ': a hidden bid opened by its link → "Open this bid on the desktop", no drawer', h);
    }
    if (who === 'admin') {
      const h = await openHidden(c, 'B10');
      ok(!h.note && h.drawer, 'admin: the Priority 10 bid opens in the app', h);
      ok(await c.ev(() => window._gcAppLeadRule({ role: 'Senior Estimator' }) === 'all' && window._gcAppLeadRule({ role: 'Superintendent' }) === 'none' && window._gcAppLeadRule({ role: 'Office Manager' }) === 'none' && window._gcAppLeadRule({ role: 'Admin' }) === 'p10'),
        'the rule by role: Senior Estimator all · Superintendent / Office none · Admin P10');
    }
    if (who === 'est') { const h = await openHidden(c, 'B10'); ok(!h.note && h.drawer, 'estimator: his bid opens in the app', h); }
    ok(!c.dialogs.length, who + ': no pop-ups', c.dialogs);
    ok(!c.errs.filter(e => !/ResizeObserver/.test(e)).length, who + ': no page errors', c.errs.slice(0, 4));
    await c.close();
  }

  /* ════ on a computer (the desktop CRM: unchanged) ════ */
  const DESK = { est: ['B10', 'B9'] /* MYSCOPE: his own bids, the Senior Estimator seat too */, admin: ['B10', 'B9', 'B0'], pm: ['B10', 'B9', 'B0'], office: ['B10', 'B9', 'B0'] };
  for (const [who, email] of [['est', EST], ['admin', NICK], ['pm', PM], ['office', OFFICE]]) {
    console.log('B. ' + who + ' on a computer');
    const c = await boot(email, who.toUpperCase() + '-PC', false);
    const r = await read(c);
    ok(r.view === false && r.rule === 'desk' && r.key === 'desk', who + ': the desktop is not the app', { view: r.view, rule: r.rule });
    ok(same(ours(r.visible).filter(id => BIDS.includes(id)), DESK[who]), who + ': desktop Leads list keeps every bid as before (an Estimator: his own — MYSCOPE)', r.visible);
    ok(ALLIDS.every(id => r.ok.includes(id)), who + ': _gcAppLeadOk hides nothing on the desktop', r.ok);
    if (who === 'admin') {
      ok(typeof r.week === 'object' && r.week.ids.includes('B9') && r.week.ids.includes('B0') && r.week.bids.includes('B9'), 'admin desktop: This week counts the bids as before', r.week);
      ok(Array.isArray(r.bidDates) && r.bidDates.some(x => x.startsWith('bid:B9:')) && r.bidDates.some(x => x.startsWith('bid:B10:')), 'admin desktop: every bid\'s dates are on the calendar as before', r.bidDates);
      ok(Array.isArray(r.sched) && r.sched.includes('SB9') && r.sched.includes('SB10'), 'admin desktop: the schedule keeps every bid entry', r.sched);
      const rows = await leadsScreen(c);
      ok(BIDS.every(id => rows.includes(id)), 'admin desktop: the Leads screen lists every bid', rows);
      const h = await openHidden(c, 'B9');
      ok(!h.note && h.drawer, 'admin desktop: a Priority 9 bid opens as before', h);
    }
    ok(!c.errs.filter(e => !/ResizeObserver/.test(e)).length, who + ' desktop: no page errors', c.errs.slice(0, 4));
    await c.close();
  }

  /* ════ hidden ≠ deleted ════ */
  const L1 = H.cget('leads') || [];
  ok(LEADS0.every(l0 => { const l = L1.find(x => x.id === l0.id); return l && ['type', 'priority', 'stage', 'pm', 'estimator', 'bidDue'].every(k => JSON.stringify(l[k]) === JSON.stringify(l0[k])) && !l.archived && !l.deleted; }),
    'the leads in the cloud are unchanged (nothing archived, deleted or re-prioritized)', L1.map(l => [l.id, l.priority, l.archived, l.deleted]));
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const c of OPEN) await c.close().catch(() => {});
try { const b = OPEN[0] && OPEN[0].b; if (b) await b.close(); } catch (e) {}
console.log(`APPLEADS ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
