// test_PREBIDCAL.mjs <build-dir> — patch PREBIDCAL (owner 12/17, a lead's 📐 Plan room details: "Does this mandatory meeting show in our
// schedule? It should.").
//   · an open bid lead whose pre-bid / site walk comes only from the plan room (leadExtra.planRoom.fields.preBid), nobody on it, below
//     Priority 10 → on the CRM Schedule's 👁 Everything (the company view) on its day and time, marked "⚠ MANDATORY pre-bid";
//   · a non-mandatory pre-bid shows on 👁 Everything too, muted, no MANDATORY flag, and NOT on an owner's 👤 My Schedule (P10SCHED);
//   · nobody on the lead → an admin's 👤 My Schedule and the personal "My schedule" list (_gcBidDates) show it — by role, never by name;
//   · an estimator's personal list: a commercial lead he is on, never a residential one;
//   · a real schedule entry for the same lead + day → shown once; the date moved → the row moves; the lead closed → gone;
//   · derived, never saved (no PBS_ / SCHpb rows in the local or cloud schedule);
//   · the 📅 Schedule to Phone feed (calendar-feed.js) carries it: company feed + the admin's feed, not the estimator's; not doubled.
// Made-up data only.  Usage: node tools/tests/test_PREBIDCAL.mjs <build-dir>   (GC_HARNESS = the offline harness)
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
import * as P3 from './lib/slice3/paths.mjs';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, ACCOUNTS } = H;
const BUILD = path.resolve(process.argv[2] || '.');
const SHOTS = P3.shots('prebidcal') + '/';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const acct = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const O1 = acct('u-wesley'), O2 = acct('u-nick'), PM = acct('u-pm'), EST = acct('u-sbiffle');
const nm = e => ACCOUNTS[e].name;
const at0 = new Date(Date.now() - 864e5).toISOString();
const PR = (date, time, mand) => ({ planRoom: { fetchedAt: at0, fields: { bidDue: '2027-01-20T14:00', preBid: { date, time, place: '2080 Demo Park Ave, Clubhouse', mandatory: mand,
  text: mand ? 'A mandatory pre-bid meeting will be held at the Demo Park clubhouse. Attendance is required to bid.' : 'An optional site visit will be held at the shed.' } } } });
const L = (id, o) => Object.assign({ id, stage: 'New Lead', createdAt: at0, updatedAt: at0, leadKind: 'Commercial', source: 'Plan room' }, o);
const USERS = [
  { id: 'u1', name: nm(O1), email: O1, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: nm(O2), email: O2, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: nm(PM), email: PM, role: 'Project Manager', active: true },
  { id: 'u4', name: nm(EST), email: EST, role: 'Estimator', active: true }];
const LEADS = [
  L('LOV', { name: 'Demo Overlook Park Sidewalk Improvements', priority: 5, bidDue: '2027-01-20T14:00', leadExtra: PR('2027-01-07', '14:00', true) }),
  L('LMA', { name: 'Demo Maple Shed', priority: 4, leadExtra: PR('2027-01-11', '09:00', false) }),
  L('LDU', { name: 'Demo Dup Walk', priority: 6, leadExtra: PR('2027-01-12', '10:00', true) }),
  L('LRS', { name: 'Demo Residential Kitchen', leadKind: 'Residential', source: 'Website', estimator: nm(EST), preBid: '2027-01-14T10:00', preBidLocation: 'Demo house' }),
  L('LCM', { name: 'Demo Commercial Depot', estimator: nm(EST), preBid: '2027-01-15T10:00', preBidLocation: 'Demo depot' })];
const SCHED = [
  { id: 'S_REAL_DUP', title: 'Pre-bid walk — Demo Dup Walk', leadId: 'LDU', date: '2027-01-12', time: '10:00', type: 'meeting', scope: 'company', by: nm(O1), assignee: nm(O1) },
  { id: 'S_OWN', title: 'Owner own meeting', date: '2027-01-05', time: '08:00', type: 'meeting', scope: 'company', by: nm(O1), assignee: nm(O1) }];
resetCloud();
cset('users', USERS); cset('projects', []); cset('leads', LEADS); cset('schedule', SCHED);

const OPEN = [];
try {
  const c = await computer('owner1', { build: BUILD, viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 }); OPEN.push(c);
  await signIn(c, O1, 15000);
  await waitFor(c, () => typeof window._setView === 'function' && !!window._gcPrebidSched && !!window._gcBidDates && !!window._gcPreBidCore && (window._crm && window._crm.leads || []).length >= 5 && (window._crm.schedule || []).length >= 2 && (window._crm.users || []).length >= 4, null, 120000);
  await sleep(3500);
  await c.ev(() => window._setView('schedule')); await sleep(2500);
  const clickBtn = (re) => c.ev(src => { const rx = new RegExp(src); const b = [...document.querySelectorAll('main button, button')].find(x => rx.test(x.textContent.trim())); if (b) b.click(); return b ? b.textContent.trim() : null; }, re.source);
  const goJan = async (tab) => { await clickBtn(tab); await sleep(500); await clickBtn(/^2027$/); await sleep(300); await clickBtn(/^Jan( \(\d+\))?$/); await sleep(800); };
  const rows = () => c.ev(() => [...document.querySelectorAll('tbody tr')].filter(tr => tr.querySelectorAll('td').length >= 8).map(tr => { const td = tr.querySelectorAll('td');
    return { id: tr.getAttribute('data-gc-pbs-row') || '', date: td[1].innerText.trim(), time: td[2].innerText.trim(), title: td[3].innerText.trim(), text: tr.innerText.replace(/\s+/g, ' '), mapQ: decodeURIComponent(((tr.querySelector('a[href*="maps.google.com"]') || {}).href || '').replace(/\+/g, ' ')),
      tags: [...td[3].querySelectorAll('[data-gc-pbs-tag]')].map(x => x.getAttribute('data-gc-pbs-tag')), bg: getComputedStyle(tr).backgroundColor }; }));
  const find = (rs, re) => rs.filter(r => re.test(r.title));
  const jan = (r, d) => new RegExp('(Jan(uary)? ' + d + '\\b|\\b1/' + d + '\\b|2027-01-0?' + d + '\\b)').test(r.date);
  const twoPm = r => /^(14:00|2:00 ?PM)$/i.test(r.time);

  console.log('A. 👁 Everything — the company view');
  await goJan(/^👁 Everything/);
  let R = await rows();
  const ov = find(R, /Demo Overlook Park/);
  ok(ov.length === 1 && jan(ov[0], 7) && twoPm(ov[0]) && /MANDATORY/.test(ov[0].text) && /pre-bid/i.test(ov[0].text) && ov[0].tags.includes('mand'),
    'Overlook (plan room pre-bid, nobody on it, Priority 5): on Everything Jan 7 at 2:00 PM, "⚠ MANDATORY pre-bid"', ov.length ? ov : R.map(r => r.title.split('\n')[0]));
  ok(ov.length === 1 && /2080 Demo Park Ave/.test(ov[0].text + ' ' + ov[0].mapQ), 'the place is on the row (its 📍 Map link)', ov[0]);
  const ma = find(R, /Demo Maple Shed/);
  ok(ma.length === 1 && jan(ma[0], 11) && !ma[0].tags.includes('mand') && !/MANDATORY/.test(ma[0].text), 'Maple (not mandatory): on Everything too, no MANDATORY flag', ma);
  ok(ma.length === 1 && ov.length === 1 && ma[0].bg !== ov[0].bg, 'the non-mandatory row is styled quieter than the mandatory one', [ma[0] && ma[0].bg, ov[0] && ov[0].bg]);
  const du = R.filter(r => /Demo Dup Walk/.test(r.text));
  ok(du.length === 1, 'Dup (a real schedule entry for the same lead + day): shown once', du.map(r => [r.id, r.title]));
  await c.page().screenshot({ path: SHOTS + 'prebidcal_everything.png', fullPage: false });

  console.log('B. 👤 My Schedule — an admin, nobody on the lead');
  await goJan(/^👤 My Schedule/);
  R = await rows();
  const ov2 = find(R, /Demo Overlook Park/);
  ok(ov2.length === 1 && jan(ov2[0], 7) && twoPm(ov2[0]) && /MANDATORY/.test(ov2[0].text), 'the admin\'s My Schedule: the mandatory pre-bid nobody is on', R.map(r => r.title.split('\n')[0]));
  ok(!find(R, /Demo Maple Shed/).length, 'a non-mandatory Priority 4 pre-bid stays off the owner\'s My Schedule (P10SCHED)');
  const per = await c.ev(([a, e]) => ({ adm: window._gcBidDates.list({ name: a, from: '2027-01-01', to: '2027-01-31' }).map(x => x.id),
    est: window._gcBidDates.list({ name: e, from: '2027-01-01', to: '2027-01-31' }).map(x => x.id),
    pm: window._gcBidDates.list({ name: 'Demo PM', from: '2027-01-01', to: '2027-01-31' }).map(x => x.id) }), [nm(O1), nm(EST)]);
  ok(per.adm.includes('bid:LOV:prebid') && !per.adm.includes('bid:LMA:prebid'), 'the admin\'s personal "My schedule" list (Field / Desk): the mandatory unassigned pre-bid, not the optional one', per.adm);
  ok(per.est.includes('bid:LCM:prebid') && !per.est.includes('bid:LRS:prebid') && !per.est.includes('bid:LOV:prebid'), 'the estimator: his commercial lead\'s pre-bid, never the residential one, not leads he is not on', per.est);
  ok(!per.pm.some(x => /prebid/.test(x)), 'a PM not on these leads: none of them', per.pm);

  console.log('C. the date moves; the lead closes');
  const setLead = (id, fn) => c.ev(([id, src]) => { const f = new Function('x', src); const ap = l => l.map(x => x && x.id === id ? Object.assign({}, f(x), { updatedAt: new Date().toISOString() }) : x);
    try { const K = window._gcLeadsHubKit; if (K && K.setLeads) { K.setLeads(ap); return 'kit'; } } catch (e) {}
    if (typeof window._setLeads === 'function') { window._setLeads(ap); return 'set'; } window._crm.leads = ap(window._crm.leads); return 'crm'; }, [id, fn]);
  await setLead('LOV', 'var y = JSON.parse(JSON.stringify(x)); y.leadExtra.planRoom.fields.preBid.date = "2027-01-08"; return y;');
  await sleep(3500); try { await c.ev(() => window._gcPrebidSched._reset()); } catch (e) {}
  await goJan(/^👁 Everything/);
  R = await rows();
  const ov3 = find(R, /Demo Overlook Park/);
  ok(ov3.length === 1 && jan(ov3[0], 8) && twoPm(ov3[0]), 'the pre-bid moved on the lead → the one row moved to Jan 8', ov3);
  await setLead('LOV', 'var y = Object.assign({}, x); y.stage = "Lost"; return y;');
  await sleep(3500); try { await c.ev(() => window._gcPrebidSched._reset()); } catch (e) {}
  await goJan(/^👤 My Schedule/); await goJan(/^👁 Everything/);
  R = await rows();
  ok(!find(R, /Demo Overlook Park/).length, 'the lead marked Lost → gone from Everything', R.map(r => r.title.split('\n')[0]));
  await goJan(/^👤 My Schedule/);
  ok(!find(await rows(), /Demo Overlook Park/).length, 'and from the admin\'s My Schedule');

  console.log('D. derived, never saved');
  await sleep(2000);
  const local = await c.ev(async () => { const a = ((await window.idbGet('schedule')) || []).concat(window._crm.schedule || []); return a.filter(x => x && /^(PBS_|SCHpb)/.test(String(x.id))).length; });
  const cloud = (cget('schedule') || []).filter(x => x && /^(PBS_|SCHpb)/.test(String(x.id))).length;
  ok(local === 0 && cloud === 0, 'nothing derived is saved (local + cloud schedule)', { local, cloud });
  ok(['S_REAL_DUP', 'S_OWN'].every(id => (cget('schedule') || []).some(x => x && x.id === id)), 'the saved schedule rows are all still there');
  ok(c.dialogs.length === 0, 'no alert / confirm / prompt', c.dialogs);
  const errs = c.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e));
  ok(errs.length === 0, 'no page errors', errs);
} catch (e) { fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e)); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } try { if (H.closeAll) await H.closeAll(); } catch (e) {} }

console.log('E. 📅 Schedule to Phone feed (calendar-feed.js)');
try {
  const req = createRequire(path.join(BUILD, 'netlify/functions/calendar-feed.js'));
  process.env.SUPABASE_URL = 'https://demo-supabase.invalid'; process.env.SUPABASE_SERVICE_KEY = 'demo-service-key-for-tests'; delete process.env.CALENDAR_FEED_SECRET;
  let leads = LEADS.map(x => JSON.parse(JSON.stringify(x)));
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u) => { u = String(u); const kv = { schedule: SCHED, leads, users: USERS };
    const m = /key=eq\.([a-z_]+)/.exec(u), mi = /key=in\.\(([^)]*)\)/.exec(u);
    const keys = m ? [m[1]] : mi ? mi[1].split(',') : [];
    return { ok: true, status: 200, json: async () => keys.filter(k => k in kv).map(k => ({ key: k, value: kv[k] })) }; };
  const F = req(path.join(BUILD, 'netlify/functions/calendar-feed.js'));
  const feed = async who => { const r = await F.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { who, t: F._feedSig(String(who).toLowerCase().trim()) } }); return String(r.body || ''); };
  const ev = (ics) => ics.split('BEGIN:VEVENT').slice(1).map(b => b.split('END:VEVENT')[0]);
  let all = await feed('');
  let E = ev(all), ovE = E.filter(b => /Demo Overlook Park/.test(b));
  ok(ovE.length === 1 && /DTSTART:20270107T140000/.test(ovE[0]) && /MANDATORY pre-bid/i.test(ovE[0]) && /2080 Demo Park Ave/.test(ovE[0]), 'company feed: the mandatory pre-bid, Jan 7 2:00 PM, at its place', ovE);
  ok(E.filter(b => /Demo Maple Shed/.test(b)).length === 1 && !/MANDATORY/.test(E.find(b => /Demo Maple Shed/.test(b)) || 'MANDATORY'), 'company feed: the optional one too, not marked mandatory');
  ok(E.filter(b => /Demo Dup Walk/.test(b)).length === 1, 'company feed: the lead with a real entry the same day — once', E.filter(b => /Dup/.test(b)));
  const adm = ev(await feed(nm(O1)));
  ok(adm.filter(b => /Demo Overlook Park/.test(b)).length === 1 && !adm.some(b => /Demo Maple Shed/.test(b)), 'the admin\'s feed: the mandatory pre-bid nobody is on, not the optional one', adm.map(b => (/SUMMARY:(.*)/.exec(b) || [])[1]));
  ok(adm.filter(b => /Demo Dup Walk/.test(b)).length === 1, 'the admin\'s feed: not doubled next to the real entry');
  const est = ev(await feed(nm(EST)));
  ok(est.some(b => /Demo Commercial Depot/.test(b)) && !est.some(b => /Demo Residential Kitchen|Demo Overlook Park/.test(b)), 'the estimator\'s feed: his commercial lead only', est.map(b => (/SUMMARY:(.*)/.exec(b) || [])[1]));
  leads = leads.map(l => l.id === 'LOV' ? Object.assign({}, l, { stage: 'Lost' }) : l);
  ok(!ev(await feed('')).some(b => /Demo Overlook Park/.test(b)), 'the lead closed → off the feed');
  globalThis.fetch = realFetch;
} catch (e) { fail++; console.log('  ✗ FAIL feed exception ' + (e && e.stack || e)); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
