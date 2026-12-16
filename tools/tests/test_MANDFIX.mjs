// test_MANDFIX.mjs <build-dir> — patch MANDFIX (owner, Schedule screenshot: "I know one of those wasn't mandatory; make sure if they're
// mandatory or not before posting that").
//   A. the reader (prebid-core.js mandWhy / mandOf), many phrasings: mandatory / non-mandatory / not mandatory / optional / strongly
//      encouraged / required attendance / "bids not accepted from those who did not attend" / mandatory forms or bonds only / "Mandatory: No";
//      a later addendum overrides; our own "Pre-bid meeting is MANDATORY." line is not evidence; a staff correction wins; Priority is ignored;
//   B. the server: a same-day reading that says optional drops an old "mandatory" (no ratchet); the schedule row carries the verdict + sentence;
//   C. the Schedule: Priority 10 + a bare stored flag → "Pre-bid (not stated)"; "not mandatory but strongly encouraged" → optional;
//      "MANDATORY pre-bid conference" → ⚠ MANDATORY with "Says: '…' — <doc>" on hover; Addendum 1 overrides; a stale server row's
//      "(MANDATORY)" title is not trusted; tap the pill → ⚠ Mandatory / Optional → kept on the lead + logged + wins; no dialogs, no errors.
// Usage: node tools/tests/test_MANDFIX.mjs <build-dir>   (GC_HARNESS = the offline harness)
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const SHOTS = process.env.GC_SHOTS || require('os').tmpdir() + '/mandfix/';   // screenshots go to the temp folder (no old session folders)
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

console.log('A. the reader — phrasings');
const PB = require(path.join(BUILD, 'prebid-core.js'));
const CASES = [
  ['A MANDATORY pre-bid conference will be held on January 5, 2027 at 10:00 a.m. at City Hall.', 'mandatory'],
  ['MANDATORY PRE-BID MEETING: Tuesday, January 5 at 10 AM', 'mandatory'],
  ['Pre-bid meeting (Mandatory) January 5 at 2 p.m. at the Demo Annex.', 'mandatory'],
  ['Pre-Bid Conference: January 5, 2027 10:00 AM\nMandatory', 'mandatory'],
  ['Attendance at the pre-bid meeting is mandatory.', 'mandatory'],
  ['Attendance is required at the pre-bid conference.', 'mandatory'],
  ['A site visit will be held January 5. Attendance is required.', 'mandatory'],
  ['Bidders must attend the job walk on 1/5/2027.', 'mandatory'],
  ['Bids will not be accepted from contractors who did not attend the pre-bid conference.', 'mandatory'],
  ['Failure to attend the site walk will result in disqualification.', 'mandatory'],
  ['Pre-bid date: 1/5/2027  Mandatory: Yes', 'mandatory'],
  ['A non-mandatory pre-bid meeting will be held January 5.', 'optional'],
  ['Pre-Bid: 1/5/2027 (Non-Mandatory)', 'optional'],
  ['The pre-bid meeting is not mandatory but strongly encouraged.', 'optional'],
  ['A pre-bid conference will be held January 5. Attendance is not mandatory.', 'optional'],
  ['Pre-bid meeting: optional.', 'optional'],
  ['Attendance at the site visit is strongly encouraged.', 'optional'],
  ['Attendance at the pre-bid is recommended but not required.', 'optional'],
  ['Neither the pre-bid meeting nor the site visit is a bidding requirement.', 'optional'],
  ['Mandatory Pre-Bid: No', 'optional'],
  ['Mandatory forms must be submitted with the bid. A pre-bid meeting will be held January 5.', ''],
  ['A pre-bid meeting will be held January 5; bid bonds are mandatory.', ''],
  ['At the pre-bid meeting, mandatory forms will be reviewed.', ''],
  ['A bid bond is required. The pre-bid meeting is January 5 at 10 AM.', ''],
  ['A pre-bid meeting will be held on January 5 at 10 AM in Room 4.', ''],
  ['A mandatory pre-bid conference will be held January 5; an optional site tour follows.', 'mandatory']
];
for (const [t, want] of CASES) { const v = PB.mandWhy(t); ok(v.state === want, (want || 'not stated') + ' ← "' + t.replace(/\n/g, ' / ') + '"', v); }
const mandOf = r => PB.mandOf(r);
let v = mandOf({ preBid: '2027-01-05T10:00', preBidMandatory: true, priority: 10 });
ok(v.state === 'unknown', 'a bare stored "mandatory" flag with no words behind it (and Priority 10) → not stated', v);
v = mandOf({ preBid: '2027-01-05T10:00', preBidMandatory: true, notes: ['Pre-bid meeting is MANDATORY.'] });
ok(v.state === 'unknown', 'our own "Pre-bid meeting is MANDATORY." note is not evidence', v);
v = mandOf({ preBid: '2027-01-05T10:00', preBidSource: 'A MANDATORY pre-bid conference will be held Jan 5 at 10 a.m. at 12 Demo St. in the gym.',
  addenda: [{ name: 'Addendum 1 p.2', text: 'Addendum No. 1: The pre-bid conference is no longer mandatory; attendance is optional.' }] });
ok(v.state === 'optional' && v.from === 'Addendum 1 p.2' && /no longer mandatory/.test(v.says), 'a later addendum overrides the invitation — "Says: … — Addendum 1 p.2"', v);
v = mandOf({ preBid: '2027-01-05T10:00', preBidSource: 'The pre-bid is optional.', addenda: [{ name: 'Addendum 2 p.1', text: 'Addendum 2: Attendance at the pre-bid meeting is now mandatory.' }, { name: 'Addendum 1 p.3', text: 'Addendum 1: the pre-bid moved to Room 2.' }] });
ok(v.state === 'mandatory' && v.from === 'Addendum 2 p.1', 'the highest-numbered addendum wins, whatever order they are stored in', v);
v = mandOf({ preBid: '2027-01-05T10:00', preBidSource: 'A MANDATORY pre-bid conference will be held Jan 5.', preBidMandFix: { v: 'optional', by: 'Demo Staff', at: '2026-12-14T10:00:00Z' } });
ok(v.state === 'optional' && v.fixed && /Corrected by Demo Staff/.test(v.from), 'a staff correction wins over the words', v);
v = mandOf({ preBid: '2027-01-05T10:00', preBidSource: 'A MANDATORY pre-bid conference will be held Jan 5.', preBidMandFix: { v: '', cleared: true, by: 'Demo Staff' } });
ok(v.state === 'mandatory', '↺ a cleared correction goes back to what the words say', v);
v = mandOf({ preBid: '2027-01-05T10:00', preBidMandatory: true, preBidBy: 'Demo Staff', preBidSource: 'Entered by Demo Staff' });
ok(v.state === 'mandatory' && v.fixed, 'a person who ticked "Mandatory" in ✏️ Edit is believed', v);
const pm = PB.of({ id: 'x', preBidMandatory: true, priority: 9, preBid: '2027-01-05T10:00', preBidSource: 'The pre-bid meeting is not mandatory but strongly encouraged.' });
ok(pm && pm.mandatory === false && pm.mandState === 'optional' && /strongly encouraged/.test(pm.says), 'of(lead): re-evaluated on read — the old wrong flag is gone, nothing written', pm);
const pp = PB.parse('A pre-bid meeting will be held on January 5, 2027 at 10:00 a.m. at City Hall. Attendance is not mandatory but strongly encouraged.', { ref: '2026-12-01' });
ok(pp && pp.mandatory === false && pp.mandState === 'optional' && pp.at === '2027-01-05T10:00', 'parse(): the meeting is read, mandatory = false, the sentence kept', pp);

console.log('B. the server');
const PBL = require(path.join(BUILD, 'netlify/functions/_lib/prebid.js'));
const it = { preBid: '2027-01-05T10:00', preBidAuto: '2027-01-05T10:00', preBidMandatory: true };
PBL.fillItem(it, { at: '2027-01-05T10:00', mandatory: false, mandState: 'optional', says: 'Attendance at the pre-bid is optional.' }, { addendum: true, from: 'Addendum 2' });
ok(it.preBidMandatory === false && it.preBidSays && it.preBidSays[0].from === 'Addendum 2', 'a newer reading saying optional drops the old "mandatory" (no one-way ratchet) and keeps the sentence', it);
const ix = { byEmail: { 'o2@example.test': { name: 'Owner Two' } }, uid: {} };
const W = PBL.schedWant([{ gk: 'lead:L1', leadId: 'L1', title: 'Demo Replacement Phase I', prio: 10 /* P10SCHED (owner 12/14): the Owner 2 seat row is Priority 10 only */, m: PB.of({ preBid: '2027-01-05T10:00', preBidMandatory: true, preBidSource: 'The pre-bid meeting is not mandatory.' }), jobIds: [] }], ix, 'o2@example.test', Date.parse('2026-12-14'), '');
const row = W[0] && W[0].row;
ok(row && row.mandatory === false && row.mandState === 'optional' && !/MANDATORY/.test(row.title) && /not mandatory/.test(row.mandSays), 'the server\'s schedule row: no "(MANDATORY)", the verdict + sentence on the row', row);

console.log('C. the Schedule');
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, ACCOUNTS } = H;
const O1 = 'wjohnson@grayco-cs.com', O2 = 'ngray@grayco-cs.com';
const nm = e => ACCOUNTS[e].name;
const at0 = new Date(Date.now() - 864e5).toISOString();
resetCloud();
cset('users', [{ id: 'u1', name: nm(O1), email: O1, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: nm(O2), email: O2, role: 'Admin', payType: 'owner', active: true }]);
cset('projects', []);
const L = (id, o) => Object.assign({ id, stage: 'New Lead', createdAt: at0, updatedAt: at0, leadKind: 'Commercial', source: 'BuildingConnected' }, o);
/* P10SCHED (owner 12/14): the owners' schedule shows Priority 10 bids only, so every made-up bid here is a 10 (the mandatory
   verdict, not the priority, is what this test checks) */
cset('leads', [
  L('LPH', { name: 'Demo School Roof Replacement Phase I', priority: 10, preBid: '2027-01-07T10:00', preBidLocation: 'Demo School gym', preBidMandatory: true, bidDue: '2027-01-21T14:00' }),
  L('LRE', { name: 'Demo Library Renovation Reroof', priority: 10, preBid: '2027-01-08T09:00', preBidMandatory: true, preBidSource: 'A pre-bid meeting will be held January 8 at 9 AM at the library. The pre-bid meeting is not mandatory but strongly encouraged.' }),
  L('LMA', { name: 'Demo Depot Repairs', priority: 10, preBid: '2027-01-12T14:00', preBidMandatory: false, preBidSource: 'A MANDATORY pre-bid conference will be held on January 12 at 2:00 p.m. at the depot.', preBidSays: [{ text: 'A MANDATORY pre-bid conference will be held on January 12 at 2:00 p.m. at the depot.', from: 'Invitation to Bid p.1' }] }),
  L('LAD', { name: 'Demo Annex Addendum', priority: 10, preBid: '2027-01-14T10:00', preBidMandatory: true, preBidSource: 'A MANDATORY pre-bid conference will be held January 14.', addenda: [{ name: 'Addendum 1 p.2', text: 'Addendum No. 1: The pre-bid conference is no longer mandatory; attendance is optional.' }] }),
  L('LFM', { name: 'Demo Forms Only', priority: 10, preBid: '2027-01-15T10:00', preBidMandatory: true, preBidSource: 'Mandatory forms must be submitted with the bid. A pre-bid meeting will be held January 15 at 10 AM.' })]);
cset('schedule', [
  { id: 'SCH_prebid_old', source: 'prebid', prebidKey: 'bid:BJ9', bidJobId: 'BJ9', title: 'Pre-bid meeting — Demo Fir Bid Portal Job (MANDATORY)', date: '2027-01-19', time: '08:30', prebidPrio: 10, mandatory: true, type: 'meeting', scope: 'company', by: 'Pre-bid meetings', assignee: nm(O2) }]);

const OPEN = [];
try {
  const c = await computer('owner1', { build: BUILD, viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 }); OPEN.push(c);
  await signIn(c, O1, 15000);
  await waitFor(c, () => typeof window._setView === 'function' && !!window._gcPrebidSched && !!window._gcMandFix && !!window._gcPreBidCore && (window._crm && window._crm.leads || []).length >= 5 && (window._crm.users || []).length >= 2, null, 40000);
  await sleep(3500);
  await c.ev(() => window._setView('schedule')); await sleep(2500);
  const clickBtn = (re) => c.ev(src => { const rx = new RegExp(src); const b = [...document.querySelectorAll('main button, button')].find(x => rx.test(x.textContent.trim())); if (b) b.click(); return b ? b.textContent.trim() : null; }, re.source);
  const goJan = async () => { await clickBtn(/^👁 Everything/); await sleep(400); await clickBtn(/^2027$/); await sleep(300); await clickBtn(/^Jan( \(\d+\))?$/); await sleep(700); };
  const rows = () => c.ev(() => [...document.querySelectorAll('tbody tr')].filter(tr => tr.querySelector('[data-gc-pbs]')).map(tr => { const p = tr.querySelector('[data-gc-mand]');
    return { title: (tr.querySelector('[data-gc-pbs-open]') || {}).textContent || '', mand: p ? p.getAttribute('data-gc-mand') : null, text: p ? p.textContent : '', tip: p ? p.title : '', both: !!tr.querySelector('[data-gc-pbs-tag="both"]') }; }));
  await goJan();
  let R = await rows();
  const get = re => R.find(r => re.test(r.title)) || {};
  let x = get(/Replacement Phase I/);
  ok(x.mand === 'unknown' && x.text === 'Pre-bid (not stated)' && x.both, 'Priority 10 + a bare stored flag: "Pre-bid (not stated)" (was ⚠ MANDATORY), 👥 Both owners stays', x);
  x = get(/Renovation Reroof/);
  ok(x.mand === 'optional' && x.text === 'Pre-bid (optional)' && /Says: “The pre-bid meeting is not mandatory but strongly encouraged\.”/.test(x.tip), '"not mandatory but strongly encouraged": "Pre-bid (optional)", the sentence on hover', x);
  x = get(/Depot Repairs/);
  ok(x.mand === 'mandatory' && x.text === '⚠ MANDATORY' && /Says: “A MANDATORY pre-bid conference/.test(x.tip) && /Invitation to Bid p\.1/.test(x.tip), 'the words say "MANDATORY pre-bid conference": ⚠ MANDATORY — "Says: … — Invitation to Bid p.1"', x);
  x = get(/Annex Addendum/);
  ok(x.mand === 'optional' && /Addendum 1 p\.2/.test(x.tip), 'Addendum 1 overrides the invitation: optional — "… — Addendum 1 p.2"', x);
  x = get(/Forms Only/);
  ok(x.mand === 'unknown', '"Mandatory forms … " only: not stated', x);
  x = get(/Demo Fir Bid Portal Job/);
  ok(x.mand === 'unknown' && !/MANDATORY/.test(x.title), 'an old server row with a bare "(MANDATORY)" title: not trusted → not stated', x);
  ok(R.filter(r => r.mand === 'mandatory').length === 1, 'only the one the words call mandatory is red', R.map(r => [r.title, r.mand]));
  await c.page().screenshot({ path: SHOTS + 'mandfix_desktop_schedule.png' });

  console.log('D. tap to correct');
  await c.ev(() => { const tr = [...document.querySelectorAll('tbody tr')].find(t => /Replacement Phase I/.test(t.textContent)); tr.querySelector('[data-gc-mand]').click(); });
  await sleep(500);
  const card = await c.ev(() => { const el = document.querySelector('.gcmf'); return el ? { text: el.innerText, btns: [...el.querySelectorAll('button')].map(b => b.textContent) } : null; });
  ok(!!card && /not stated/i.test(card.text) && card.btns.includes('⚠ Mandatory') && card.btns.includes('Optional'), 'tap the pill: the card says why + ⚠ Mandatory / Optional', card);
  await c.page().screenshot({ path: SHOTS + 'mandfix_desktop_correct_card.png' });
  await c.ev(() => { [...document.querySelectorAll('.gcmf button')].find(b => b.textContent === '⚠ Mandatory').click(); });
  await sleep(2500); await c.ev(() => window._gcPrebidSched._reset());
  await clickBtn(/^👤 My Schedule/); await sleep(400); await goJan();
  R = await rows(); x = get(/Replacement Phase I/);
  ok(x.mand === 'mandatory' && /✓/.test(x.text) && /Corrected by/.test(x.tip), 'after "⚠ Mandatory": the pill is ⚠ MANDATORY ✓ "Corrected by …"', x);
  const ld = await c.ev(() => { const l = (window._crm.leads || []).find(z => z.id === 'LPH'); return l ? { fix: l.preBidMandFix, act: (l.activity || []).slice(-1)[0] } : null; });
  ok(ld && ld.fix && ld.fix.v === 'mandatory' && ld.fix.was === 'unknown' && ld.fix.by && ld.act && /Pre-bid marked MANDATORY \(was: not stated\)/.test(ld.act.text), 'the correction is kept on the lead and logged in its activity', ld);
  await c.ev(() => { const tr = [...document.querySelectorAll('tbody tr')].find(t => /Renovation Reroof/.test(t.textContent)); tr.querySelector('[data-gc-mand]').click(); }); await sleep(400);
  await c.ev(() => { [...document.querySelectorAll('.gcmf button')].find(b => b.textContent === '⚠ Mandatory').click(); }); await sleep(2500);
  await c.ev(() => window._gcPrebidSched._reset()); await clickBtn(/^👤 My Schedule/); await sleep(400); await goJan();
  R = await rows(); x = get(/Renovation Reroof/);
  ok(x.mand === 'mandatory', 'a correction wins over the words ("strongly encouraged" → staff says mandatory)', x);
  await sleep(2500);
  const cl = (cget('leads') || []).find(z => z && z.id === 'LPH');
  ok(cl && cl.preBidMandFix && cl.preBidMandFix.v === 'mandatory', 'the correction saved the way a lead edit saves (reaches the cloud copy)', cl && cl.preBidMandFix);
  ok(c.dialogs.length === 0, 'no alert / confirm / prompt', c.dialogs);
  const errs = c.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e));
  ok(errs.length === 0, 'no page errors', errs);

  console.log('E. phone');
  const m = await computer('phone', { build: BUILD, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); OPEN.push(m);
  await signIn(m, O1, 15000);
  await waitFor(m, () => typeof window._setView === 'function' && !!window._gcMandFix && (window._crm && window._crm.leads || []).length >= 5, null, 40000);
  await sleep(3000); await m.ev(() => window._setView('schedule')); await sleep(2500);
  const clickM = (re) => m.ev(src => { const rx = new RegExp(src); const b = [...document.querySelectorAll('button')].find(x => rx.test(x.textContent.trim())); if (b) b.click(); return !!b; }, re.source);
  await clickM(/^👁 Everything/); await sleep(400); await clickM(/^2027$/); await sleep(300); await clickM(/^Jan( \(\d+\))?$/); await sleep(800);
  await m.ev(() => { const p = [...document.querySelectorAll('[data-gc-mand]')].find(z => z.closest('tr') && /Annex Addendum/.test(z.closest('tr').textContent)); if (p) { p.scrollIntoView({ block: 'center' }); p.click(); } }); await sleep(600);
  const pc = await m.ev(() => { const el = document.querySelector('.gcmf'); if (!el) return null; const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, text: el.innerText }; });
  ok(pc && pc.l >= 0 && pc.r <= 390 && /Addendum 1 p\.2/.test(pc.text), 'phone: the card fits the screen and names the addendum', pc);
  const hs = await m.ev(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  ok(hs, 'phone: no sideways page scroll');
  await m.page().screenshot({ path: SHOTS + 'mandfix_phone_card.png' });
} catch (e) { fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e)); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } try { if (H.closeAll) await H.closeAll(); } catch (e) {} }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
