// test_PREBIDSCHED.mjs <build-dir> — patch PREBIDSCHED (owner 12/11, Schedule page: "shouldnt me and nick have auto pre bid meetings here").
//   · open leads with a pre-bid meeting → "Pre-bid: <job>" on BOTH owners' My Schedule (each owner, by role) + Everything, with the
//     place, "⚠ MANDATORY" (the record says so, or Priority 9–10) and "👥 Both owners"; a lower-priority non-mandatory one has no flag;
//   · Priority 10 → "Bid due: <job>" FYI line (at the due time, or All day), styled as not-a-meeting;
//   · lost / archived / not-bidding leads: nothing; a non-owner's My Schedule: nothing; the server's own pre-bid row for the same lead
//     is shown once; a bid portal job only the server knows (its "prebid" row) → shown for both owners;
//   · derived, never saved: no PBS_ row reaches the cloud / local schedule; the date moved on the lead → the row moves; the lead lost →
//     gone; a person's own item stays; no ✏️ / 🗑 on a derived row; clicking it opens the lead;
//   · the year tabs: a mistyped "0226-…" date makes no "226" tab; no page errors, no dialogs.
// Usage: node tools/tests/test_PREBIDSCHED.mjs <build-dir>   (GC_HARNESS = the offline harness)
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
import * as P3 from './lib/slice3/paths.mjs';   // libraries + screenshot folder (the old session folders are gone)
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, ACCOUNTS } = H;
const BUILD = path.resolve(process.argv[2] || '.');
const SHOTS = P3.shots('prebid') + '/';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const O1 = 'wjohnson@grayco-cs.com', O2 = 'ngray@grayco-cs.com', PM = 'pm@grayco-cs.com', EST = 'sbiffle@grayco-cs.com';
const nm = e => ACCOUNTS[e].name;
const at0 = new Date(Date.now() - 864e5).toISOString();
resetCloud();
cset('users', [
  { id: 'u1', name: nm(O1), email: O1, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: nm(O2), email: O2, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: nm(PM), email: PM, role: 'Project Manager', active: true },
  { id: 'u4', name: nm(EST), email: EST, role: 'Estimator', active: true }]);
cset('projects', []);
const L = (id, o) => Object.assign({ id, stage: 'New Lead', createdAt: at0, updatedAt: at0, leadKind: 'Commercial', source: 'BuildingConnected' }, o);
cset('leads', [
  L('LHP', { name: 'Region 1 Herb Parsons Lake Concession Building', priority: 10, preBid: '2027-01-07T10:00', preBidLocation: 'Demo Lake Park, 100 Demo Lake Rd', preBidMandatory: false, bidDue: '2027-01-21T14:00' }),
  /* P10SCHED (owner 12/14): only Priority 10 bids (or a pre-bid an owner answered) are on the owners' auto schedule → Birch / Cedar are 10s now;
     MANDFIX: "MANDATORY" only when the bid's own words say so (Birch's description does), never from the Priority or a bare flag */
  L('LBI', { name: 'Demo Birch Depot Repairs', priority: 10, preBid: '2027-01-12T14:00', preBidLocation: 'Birch site trailer', preBidMandatory: true, description: 'A mandatory pre-bid meeting will be held at the Birch site trailer. Attendance is required to bid.' }),
  L('LCE', { name: 'Demo Cedar Annex', priority: 10, preBid: '2027-01-14', address: '30 Demo Cedar Hall', preBidMandatory: false }),
  L('LLO', { name: 'Demo Laurel Low Priority', priority: 4, preBid: '2027-01-13T09:00', preBidLocation: 'Laurel site', bidDue: '2027-01-22' }),
  L('LDO', { name: 'Demo Dogwood Lost Bid', priority: 9, stage: 'Lost', preBid: '2027-01-15T09:00' }),
  L('LEL', { name: 'Demo Elm Archived Bid', priority: 10, archived: true, preBid: '2027-01-16T09:00', bidDue: '2027-01-25' }),
  L('LPI', { name: 'Demo Pine Due Only', priority: 10, bidDue: '2027-01-20' }),
  L('LOA', { name: 'Demo Oak Not Bidding', priority: 9, notBidding: true, preBid: '2027-01-18T09:00' })]);
cset('schedule', [
  { id: 'S_OWN1', title: 'Owner own meeting', date: '2027-01-07', time: '08:00', type: 'meeting', scope: 'company', by: nm(O1), assignee: nm(O1) },
  { id: 'SCH_prebid_srv1', source: 'prebid', prebidKey: 'lead:LBI', leadId: 'LBI', title: 'Pre-bid meeting — Demo Birch Depot Repairs (MANDATORY)', date: '2027-01-12', time: '14:00', mandatory: true, type: 'meeting', scope: 'company', by: 'Pre-bid meetings', assignee: nm(O2), address: 'Birch site trailer' },
  { id: 'SCH_prebid_srv2', source: 'prebid', prebidKey: 'bid:BJ9', bidJobId: 'BJ9', title: 'Pre-bid meeting — Demo Fir Bid Portal Job', date: '2027-01-19', time: '08:30', mandatory: false, type: 'meeting', scope: 'company', by: 'Pre-bid meetings', assignee: nm(PM), address: 'Fir site gate', prebidPrio: 10 /* P10SCHED: server-only rows show for 10s */, link: 'https://bids.example.test/?open=BJ9' },
  { id: 'S_TYPO', title: 'Typo date item', date: '0226-03-04', time: '09:00', scope: 'company', by: nm(O1), assignee: nm(O1) }]);

const OPEN = [];
try {
  const c = await computer('owner1', { build: BUILD, viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 }); OPEN.push(c);
  await signIn(c, O1, 15000);
  await waitFor(c, () => typeof window._setView === 'function' && !!window._gcPrebidSched && !!window._gcPreBidCore && (window._crm && window._crm.leads || []).length >= 8 && (window._crm.schedule || []).length >= 4 && (window._crm.users || []).length >= 4, null, 120000);
  await sleep(4000);
  const owners = await c.ev(() => window._gcPrebidSched.owners());
  ok(owners.length === 2 && owners.includes('Wesley Johnson') && owners.includes('Nick Gray'), 'the owners come from the staff list by role (Admin / owner)', owners);
  await c.ev(() => window._setView('schedule')); await sleep(2500);
  const clickBtn = (re) => c.ev(src => { const rx = new RegExp(src); const b = [...document.querySelectorAll('main button, button')].find(x => rx.test(x.textContent.trim())); if (b) b.click(); return b ? b.textContent.trim() : null; }, re.source);
  const goJan = async () => { await clickBtn(/^2027$/); await sleep(300); await clickBtn(/^Jan( \(\d+\))?$/); await sleep(600); };
  const rows = () => c.ev(() => [...document.querySelectorAll('tbody tr')].filter(tr => tr.querySelectorAll('td').length >= 8).map(tr => { const td = tr.querySelectorAll('td'); const cs = getComputedStyle(tr);
    return { id: tr.getAttribute('data-gc-pbs-row') || '', date: td[1].innerText.trim(), time: td[2].innerText.trim(), title: td[3].innerText.trim(), assignee: td[5].innerText.trim(), map: !!td[7].querySelector('a[href*="maps.google.com"]'),
      mapQ: (td[7].querySelector('a') || {}).href || '', tags: [...td[3].querySelectorAll('[data-gc-pbs-tag]')].map(x => x.getAttribute('data-gc-pbs-tag')), edit: !!tr.querySelector('button[title="Edit"]'), del: !!tr.querySelector('button[title="Delete"]'),
      border: cs.borderLeftStyle + ' ' + cs.borderLeftColor, bg: cs.backgroundColor }; }));
  const tabCount = re => c.ev(src => { const rx = new RegExp(src); const b = [...document.querySelectorAll('button')].find(x => rx.test(x.textContent.trim())); const m = b && /\((\d+)\)\s*$/.exec(b.textContent.trim()); return m ? +m[1] : null; }, re.source);
  const find = (rs, re) => rs.filter(r => re.test(r.title));

  console.log('A. My Schedule — Owner 1');
  await clickBtn(/^👤 My Schedule/); await sleep(500); await goJan();
  let R = await rows();
  const hp = find(R, /^Pre-bid: Region 1 Herb Parsons Lake Concession Building/)[0];
  ok(!!hp && hp.time === '10:00' && !hp.tags.includes('mand') && hp.tags.includes('unk') && hp.tags.includes('both') && !/⚠ MANDATORY/.test(hp.title) && /Pre-bid \(not stated\)/.test(hp.title) && /👥 Both owners/.test(hp.title) && hp.map && /Demo%20Lake%20Park/.test(hp.mapQ),
    'Herb Parsons (Priority 10, nothing says mandatory): "Pre-bid: …" Jan 7 10:00 with the place, "Pre-bid (not stated)" (MANDFIX: Priority no longer means MANDATORY) and 👥 Both owners', hp);
  const bi = find(R, /^Pre-bid: Demo Birch/);
  ok(bi.length === 1 && bi[0].tags.includes('mand') && !R.some(r => /^Pre-bid meeting — Demo Birch/.test(r.title)), 'Birch (the bid\'s words say mandatory): ⚠ MANDATORY, shown once (the server\'s own row for it is folded in)', bi);
  const ce = find(R, /^Pre-bid: Demo Cedar/)[0];
  ok(!!ce && !ce.tags.includes('mand') && ce.tags.includes('both') && ce.map, 'Cedar (Priority 10, not mandatory): shown, no MANDATORY flag, the lead\'s address on the map', ce);
  const due = find(R, /^Bid due: Region 1 Herb Parsons/)[0], due2 = find(R, /^Bid due: Demo Pine/)[0];
  ok(!!due && due.time === '14:00' && due.tags.includes('fyi') && due.tags.includes('both') && !due.tags.includes('mand') && /dashed/.test(due.border), 'Priority 10: "Bid due: …" at the due time, FYI · not a meeting (dashed, grey)', due);
  ok(!!due2 && due2.time === 'All day', 'Priority 10 with a due date only: "Bid due: Demo Pine Due Only" all day', due2);
  ok(!R.some(r => /Dogwood|Elm|Oak|Laurel/.test(r.title)), 'lost / archived / not-bidding leads drop off; a Priority 4 lead puts no pre-bid / bid-due on the owners\' schedule (P10SCHED owner 12/14)', R.map(r => r.title));
  const fir = find(R, /^Pre-bid: Demo Fir Bid Portal Job/)[0];
  ok(!!fir && fir.time === '08:30' && fir.tags.includes('both') && !R.some(r => /^Pre-bid meeting — Demo Fir/.test(r.title)), 'a bid portal job only the server knows: "Pre-bid: Demo Fir Bid Portal Job" for both owners', fir);
  ok(R.some(r => r.title === 'Owner own meeting'), 'the owner\'s own schedule item is still there');
  ok(R.filter(r => r.id).every(r => !r.edit && !r.del && r.assignee === 'Wesley Johnson'), 'derived rows: no ✏️ / 🗑 (they follow their lead); assigned to the owner viewed', R.filter(r => r.id).map(r => [r.title, r.edit, r.del, r.assignee]));
  const n1 = await tabCount(/^👤 My Schedule/);
  ok(n1 === 1 + 1 + 6, 'the My Schedule tab count adds the derived rows (own 2 + 6 derived)', n1);
  const years = await c.ev(() => [...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(t => /^\d{3,4}$/.test(t)));
  ok(years.includes('2027') && years.includes('2026') && !years.includes('226'), 'the year tabs: 2026 / 2027, no "226" from a mistyped date', years);
  await c.page().screenshot({ path: SHOTS + 'prebid_owner1_my_schedule.png', fullPage: false });

  console.log('B. View As — Owner 2 and a PM');
  const viewAs = async name => { await c.ev(n => { const sp = [...document.querySelectorAll('span')].find(x => /View As:/.test(x.textContent)); const sel = sp && sp.parentElement.querySelector('select'); if (!sel) return; const o = [...sel.options].find(x => x.textContent.trim() === n || x.value === n); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(sel, o ? o.value : ''); sel.dispatchEvent(new Event('change', { bubbles: true })); }, name); await sleep(800); };
  await viewAs('Nick Gray'); await goJan();
  R = await rows();
  ok(find(R, /^Pre-bid: /).length === 4 && find(R, /^Bid due: /).length === 2 && R.filter(r => r.id).every(r => r.assignee === 'Nick Gray') && find(R, /^Pre-bid: Demo Birch/).length === 1,
    'Owner 2\'s My Schedule: the same 4 pre-bids + 2 bid-due lines, Birch once (his server row folded in)', R.map(r => [r.title.split('\n')[0], r.assignee]));
  await viewAs('Demo PM'); await goJan();
  R = await rows();
  ok(!R.some(r => r.id) && R.some(r => /^Pre-bid meeting — Demo Fir/.test(r.title)), 'a PM\'s My Schedule: no derived rows (his own server row stays as it was)', R.map(r => r.title));
  await viewAs(''); await sleep(400);

  console.log('C. Everything');
  await clickBtn(/^👁 Everything/); await sleep(500); await goJan();
  R = await rows();
  /* PREBIDCAL (owner 12/17): 👁 Everything is the company view — every open lead's pre-bid shows (a below-10 one muted, "Nobody yet") */
  ok(find(R, /^Pre-bid: /).length === 5 && find(R, /^Bid due: /).length === 2 && !R.some(r => /^Pre-bid meeting — /.test(r.title)) && R.filter(r => r.id && !/Laurel/.test(r.title)).every(r => r.assignee === 'Wesley Johnson + Nick Gray'),
    'Everything: 4 owner pre-bids + 2 bid-due lines once each, "Wesley Johnson + Nick Gray", the server rows folded in', R.map(r => [r.title.split('\n')[0], r.assignee]));
  const lau = find(R, /^Pre-bid: Demo Laurel/)[0];
  ok(!!lau && !lau.tags.includes('mand') && !lau.tags.includes('both') && /^Nobody yet/.test(lau.assignee), 'PREBIDCAL: the Priority 4 pre-bid nobody is on is on Everything too (no MANDATORY, no 👥 Both owners)', lau);
  await c.page().screenshot({ path: SHOTS + 'prebid_everything.png', fullPage: false });

  console.log('D. derived, never saved; the lead changes → the row follows');
  const setLead = (id, patch) => c.ev(([id, patch]) => { const ap = l => l.map(x => x && x.id === id ? Object.assign({}, x, patch, { updatedAt: new Date().toISOString() }) : x);
    try { const K = window._gcLeadsHubKit; if (K && K.setLeads) { K.setLeads(ap); return 'kit'; } } catch (e) {}
    if (typeof window._setLeads === 'function') { window._setLeads(ap); return 'set'; } window._crm.leads = ap(window._crm.leads); return 'crm'; }, [id, patch]);
  await setLead('LHP', { preBid: '2027-01-08T11:00' }); await setLead('LCE', { stage: 'Lost' });
  await sleep(3500); await c.ev(() => window._gcPrebidSched._reset());
  await clickBtn(/^👤 My Schedule/); await sleep(400); await clickBtn(/^👁 Everything/); await sleep(400); await goJan();
  R = await rows();
  const hp2 = find(R, /^Pre-bid: Region 1 Herb Parsons/);
  ok(hp2.length === 1 && /Jan 8|1\/8/.test(hp2[0].date) && hp2[0].time === '11:00', 'the pre-bid moved on the lead → the one row moved to Jan 8 11:00', hp2);
  ok(!find(R, /^Pre-bid: Demo Cedar/).length, 'the lead marked Lost → its row is gone');
  await sleep(2500);
  const local = await c.ev(async () => { const a = ((await window.idbGet('schedule')) || []).concat(window._crm.schedule || []); return a.filter(x => x && /^PBS_/.test(String(x.id))).length; });
  const cloud = (cget('schedule') || []).filter(x => x && /^PBS_/.test(String(x.id))).length;
  const keep = (cget('schedule') || []).map(x => x && x.id);
  ok(local === 0 && cloud === 0, 'nothing derived is saved (local + cloud schedule have no PBS_ rows)', { local, cloud });
  ok(['S_OWN1', 'SCH_prebid_srv1', 'SCH_prebid_srv2', 'S_TYPO'].every(id => keep.includes(id)), 'every saved schedule row is still there (nothing deleted)', keep);

  console.log('E. click opens the lead');
  await c.ev(() => { const b = document.querySelector('[data-gc-pbs-open^="PBS_LHP_prebid"]'); if (b) b.click(); });
  const opened = await waitFor(c, () => { try { return window._gcLeadsHub && window._gcLeadsHub.ui && window._gcLeadsHub.ui().open === 'LHP' ? 'LHP' : null; } catch (e) { return null; } }, null, 20000);
  ok(opened === 'LHP', 'clicking "Pre-bid: Region 1 Herb Parsons…" opens that lead', opened);

  ok(c.dialogs.length === 0, 'no alert / confirm / prompt', c.dialogs);
  const errs = c.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e));
  ok(errs.length === 0, 'no page errors', errs);
} catch (e) { fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e)); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } try { if (H.closeAll) await H.closeAll(); } catch (e) {} }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
