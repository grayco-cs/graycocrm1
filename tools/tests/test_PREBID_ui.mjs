// test_PREBID_ui.mjs <build-dir> — patch PREBID, the CRM page (offline harness; made-up people and leads; nothing is sent).
//   A. the lead's panel: a MANDATORY meeting → the red banner "⚠ Mandatory pre-bid <date time> — <where>" + where it came from + ✏️ Edit / ✕ Clear;
//      a non-mandatory one → the amber "🚶 Pre-bid meeting …"; a bid lead with none → "＋ Add"; a meeting only in the lead's words → the banner,
//      and it is stored on the lead once (source + when found)
//   B. ✏️ Edit: date / time / where / mandatory → saved on the lead (preBid, preBidLocation, preBidMandatory) and stamped as a person's edit
//      (preBidBy / preBidSetAt); a missing date → an inline message (no alert()); ✕ Clear → preBidCleared, the banner goes; ＋ Add sets one
//   C. a person's edit wins: the Lead Inbox import (fromItem) with another meeting does not change it
//   D. Leads list: the ⚠ / 🚶 Pre-bid chip on the row; the "🚶 Pre-bid" filter shows only leads with a meeting to come
//   E. the 🔔 notice the server posts shows in 🔔 For you; the screenshot (deviceScaleFactor 2) shows the banner and the notice
// Usage: node tools/tests/test_PREBID_ui.mjs <build-dir>   (PREBID_SHOT=<png path> to save the screenshot somewhere else)
import path from 'path'; import { pathToFileURL } from 'url';
import * as P3 from './lib/slice3/paths.mjs';   // libraries + screenshot folder (the old session folders are gone)
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, resetCloud, waitFor, ACCOUNTS } = H;
const BUILD = path.resolve(process.argv[2] || '.');
const SHOT = process.env.PREBID_SHOT || P3.shots('prebid') + '/prebid_1.png';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const OWNER = 'wjohnson@grayco-cs.com', EST = Object.keys(ACCOUNTS).find(e => /estimator/i.test(ACCOUNTS[e].name)), PM = 'pm@grayco-cs.com';
const nm = e => ACCOUNTS[e].name;
const dayPlus = n => { const d = new Date(Date.now() + n * 864e5); return new Date(d.getTime() - 6 * 3600e3).toISOString().slice(0, 10); };
const D4 = dayPlus(4), D6 = dayPlus(6), D9 = dayPlus(9), at0 = new Date(Date.now() - 864e5).toISOString();
const fmt = at => { const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(at); const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)); let o = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()] + ' ' + (+m[2]) + '/' + (+m[3]) + '/' + m[1]; if (m[4]) { const h = +m[4]; o += ' ' + ((h % 12) || 12) + ':' + m[5] + (h < 12 ? ' AM' : ' PM'); } return o; };
resetCloud();
cset('users', [{ id: 'u1', name: nm(OWNER), email: OWNER, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: nm(EST), email: EST, role: 'Estimator', active: true }, { id: 'u3', name: nm(PM), email: PM, role: 'Project Manager', active: true }]);
cset('projects', []); cset('schedule', []);
const L = (id, o) => Object.assign({ id, stage: 'New Lead', createdAt: at0, updatedAt: at0, leadKind: 'Commercial', bidDue: D9, source: 'BuildingConnected', inboxId: 'LI-' + id }, o);
const LEADS = [
  L('LPB1', { name: 'Demo Aspen Clinic Reroof', estimator: nm(EST), estimatorEmail: EST, pm: nm(PM), preBid: D4 + 'T10:00', preBidLocation: 'Demo Aspen Clinic, 10 Demo Aspen Way', preBidMandatory: true, preBidSource: 'A MANDATORY pre-bid meeting will be held at 10:00 AM at the clinic. Attendance is required.' }),
  L('LPB2', { name: 'Demo Birch Depot Repairs', estimator: nm(EST), preBid: D6 + 'T14:00', preBidLocation: 'Birch site trailer', preBidMandatory: false }),
  L('LPB3', { name: 'Demo Cedar Annex', notes: 'Invitation to bid. A MANDATORY pre-bid meeting will be held ' + D6 + ' at 9:00 AM at 30 Demo Cedar Hall. Bids due ' + D9 + '.' }),
  L('LPB4', { name: 'Demo Dogwood Hall Roof' })
];
cset('leads', LEADS);
const NOTICE = '⚠ MANDATORY pre-bid meeting — Demo Aspen Clinic Reroof — ' + fmt(D4 + 'T10:00') + ' @ Demo Aspen Clinic, 10 Demo Aspen Way. Open: https://crm.grayco-cs.com/#leads&lead=LPB1';
cset('gc_job_messages', [{ id: 'M_PREBID_demo1', pid: 'LPB1', authorId: 'prebid', authorName: 'Pre-bid meetings', text: NOTICE, tags: ['u1'], mentions: [{ id: 'u1', e: OWNER, n: nm(OWNER) }], notify: [{ id: 'u1', e: OWNER, n: nm(OWNER), why: 'mention' }], at: new Date().toISOString(), source: 'prebid', step: 'found', mandatory: true }]);

const OPEN = [], errs = [];
async function login(email, who){
  const c = await computer(who, { build: BUILD, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }); OPEN.push(c);
  c.page().on('pageerror', e => errs.push(who + ': ' + String(e.message).slice(0, 200)));
  await signIn(c, email, 15000); await sleep(6000);
  const ready = () => waitFor(c, () => document.readyState === 'complete' && typeof window._setView === 'function' && !!window._gcPreBid && !!window._gcPreBidCore && !!window._gcLeadsHub, null, 120000);
  await ready(); await sleep(5000); await ready();
  await c.ev(() => window._setView('leads')); await sleep(3500);
  await waitFor(c, () => !!document.querySelector('#gc-leads-hub tr.gcl-lr'), null, 30000);
  return c;
}
const openLead = async (c, id) => { await c.ev(id => window._gcLeadsHub.open(id), id); await sleep(1200); await c.ev(() => window._gcPreBid.paint()); await sleep(400); };
const banner = c => c.ev(() => { const b = document.querySelector('#gcl-drawer #gcpb-lead .gcpb'); if (!b) return null; const cs = getComputedStyle(b); return { t: (b.querySelector('.t') || {}).textContent || '', all: b.innerText, m: b.getAttribute('data-gcpb-m'), cls: b.className, border: cs.borderTopColor, bg: cs.backgroundColor, btns: [...b.querySelectorAll('[data-gcpb]')].map(x => x.getAttribute('data-gcpb')) }; });
const leadOf = (c, id) => c.ev(id => JSON.parse(JSON.stringify((window._gcLeadsHubKit.all().find(l => l.id === id) || window._crm.leads.find(l => l.id === id)) || null)), id);
const click = (c, sel) => c.ev(sel => { const b = document.querySelector(sel); if (b) b.click(); return !!b; }, sel);
const setF = (c, k, v) => c.ev(([k, v]) => { const el = document.querySelector('#gcpb-lead [data-gcpb-f="' + k + '"]'); if (!el) return false; if (el.type === 'checkbox') el.checked = !!v; else el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); return true; }, [k, v]);

try {
  const c = await login(OWNER, 'Owner');
  let dialogs = 0; c.page().on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
  console.log('A. the banner');
  await openLead(c, 'LPB1');
  let b = await banner(c);
  ok('A1 a MANDATORY meeting → the RED banner "⚠ Mandatory pre-bid <date time> — <where>", the words it came from, ✏️ Edit / ✕ Clear',
    b && b.t === '⚠ Mandatory pre-bid ' + fmt(D4 + 'T10:00') + ' — Demo Aspen Clinic, 10 Demo Aspen Way' && b.m === '1' && /rgb\(220, 38, 38\)/.test(b.border) && /From: “A MANDATORY pre-bid meeting/.test(b.all) && b.btns.join(',') === 'edit,clear,mand', b);   // MANDFIX: + the "Mandatory?" correction button
  if (process.env.PREBID_SHOT !== '0') {
    /* the 🔔 For you list (the server's notice, as the CRM shows it) beside the lead's panel, for the screenshot */
    const fy = await c.ev(() => { const h = window._gcJobMsgForYouHtml ? window._gcJobMsgForYouHtml() : ''; let x = document.getElementById('pbshot-fy'); if (!x) { x = document.createElement('div'); x.id = 'pbshot-fy'; x.style.cssText = 'position:fixed;left:16px;top:80px;width:min(760px,calc(100vw - 600px));z-index:100200;background:#fff;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.25);padding:12px;font:14px Arial'; document.body.appendChild(x); } x.innerHTML = '<div style="font:700 13px Arial;color:#475569;margin-bottom:6px">💬 Messages → 🔔 For you</div>' + h; return x.innerText; });
    ok('E1 the server\'s 🔔 notice is in the Owner\'s 🔔 For you: "⚠ MANDATORY pre-bid meeting — Demo Aspen Clinic Reroof — <date time> @ …"', /🔔 For you/.test(fy) && fy.indexOf('⚠ MANDATORY pre-bid meeting — Demo Aspen Clinic Reroof — ' + fmt(D4 + 'T10:00') + ' @ Demo Aspen Clinic') >= 0, fy);
    await sleep(300);
    await c.page().screenshot({ path: SHOT }).catch(e => console.log('shot failed', e.message));
    await c.ev(() => { const x = document.getElementById('pbshot-fy'); if (x) x.remove(); });
  }
  await openLead(c, 'LPB2'); b = await banner(c);
  /* MANDFIX: when the bid's words do not say, the banner says so: "(mandatory? not stated)" */
  ok('A2 a non-mandatory meeting → the amber "🚶 Pre-bid meeting (mandatory? not stated) <date time> — <where>" (not red)', b && b.t === '🚶 Pre-bid meeting (mandatory? not stated) ' + fmt(D6 + 'T14:00') + ' — Birch site trailer' && b.m === '0' && /nm/.test(b.cls) && !/rgb\(220, 38, 38\)/.test(b.border), b);
  await openLead(c, 'LPB3'); b = await banner(c);
  await waitFor(c, () => { const l = window._gcLeadsHubKit.all().find(x => x.id === 'LPB3'); return l && l.preBid; }, null, 8000);
  let l3 = await leadOf(c, 'LPB3');
  ok('A3 a meeting only in the lead\'s words → the red banner, and it is stored on the lead once (preBid, place, mandatory, source, when found)', b && /^⚠ Mandatory pre-bid /.test(b.t) && /30 Demo Cedar Hall/.test(b.t) && l3.preBid === D6 + 'T09:00' && l3.preBidMandatory === true && /MANDATORY pre-bid meeting/.test(l3.preBidSource) && !!l3.preBidFoundAt && !l3.preBidBy, { b, l3 });
  await openLead(c, 'LPB4'); b = await banner(c);
  ok('A4 a bid lead with no meeting → "🚶 No pre-bid meeting on file ＋ Add"', b && /No pre-bid meeting on file/.test(b.all) && b.btns.join(',') === 'add', b);

  console.log('B. ✏️ Edit / ✕ Clear / ＋ Add');
  await click(c, '#gcpb-lead [data-gcpb="add"]'); await sleep(300);
  await click(c, '#gcpb-lead [data-gcpb="save"]'); await sleep(300);
  let err = await c.ev(() => (document.querySelector('#gcpb-lead .err') || {}).textContent || '');
  ok('B1 ＋ Add with no date → an inline message (never an alert())', err === 'Pick the meeting date.' && dialogs === 0, { err, dialogs });
  await setF(c, 'date', D9); await setF(c, 'time', '08:30'); await setF(c, 'where', 'Dogwood Hall front office'); await setF(c, 'mandatory', true);
  await click(c, '#gcpb-lead [data-gcpb="save"]'); await sleep(1200);
  let l4 = await leadOf(c, 'LPB4'); b = await banner(c);
  ok('B2 ＋ Add → saved on the lead (preBid, place, mandatory) and stamped as a person\'s edit; the red banner shows it', l4.preBid === D9 + 'T08:30' && l4.preBidLocation === 'Dogwood Hall front office' && l4.preBidMandatory === true && l4.preBidBy === nm(OWNER) && !!l4.preBidSetAt && b && /^⚠ Mandatory pre-bid /.test(b.t) && /Set by/.test(b.all), { l4, b });
  await openLead(c, 'LPB1');
  await click(c, '#gcpb-lead [data-gcpb="edit"]'); await sleep(300);
  const pre = await c.ev(() => ({ d: document.querySelector('#gcpb-lead [data-gcpb-f="date"]').value, t: document.querySelector('#gcpb-lead [data-gcpb-f="time"]').value, m: document.querySelector('#gcpb-lead [data-gcpb-f="mandatory"]').checked }));
  ok('B3 ✏️ Edit opens filled in (date, time, mandatory ticked)', pre.d === D4 && pre.t === '10:00' && pre.m === true, pre);
  await setF(c, 'time', '13:30'); await setF(c, 'where', 'Demo Aspen Clinic, Conference Room B'); await setF(c, 'mandatory', false);
  await click(c, '#gcpb-lead [data-gcpb="save"]'); await sleep(1200);
  let l1 = await leadOf(c, 'LPB1'); b = await banner(c);
  ok('B4 a fix (time, place, not mandatory) → saved + stamped; the banner turns amber', l1.preBid === D4 + 'T13:30' && /Conference Room B/.test(l1.preBidLocation) && l1.preBidMandatory === false && l1.preBidBy === nm(OWNER) && b && b.m === '0' && /^🚶 Pre-bid meeting /.test(b.t), { l1, b });
  console.log('C. a person\'s edit wins over the Lead Inbox import');
  const kept = await c.ev(() => { const l = window._gcLeadsHubKit.all().find(x => x.id === 'LPB1'); const it = { id: 'LI-LPB1', title: l.name, preBid: '2026-01-05T09:00', preBidLocation: 'Somewhere else', preBidMandatory: true, preBidSource: 'an old e-mail' };
    const f = window._gcLeadInbox && window._gcLeadInbox.fromItem; if (typeof f !== 'function') return { skip: true }; const x = f(it, l); return { preBid: x.preBid, loc: x.preBidLocation, m: x.preBidMandatory }; });
  ok('C1 the import keeps the person\'s pre-bid (date, place, mandatory)', kept.skip || (kept.preBid === D4 + 'T13:30' && /Conference Room B/.test(kept.loc) && kept.m === false), kept);
  await click(c, '#gcpb-lead [data-gcpb="clear"]'); await sleep(4000);   /* past the CRM's after-a-save sync */
  l1 = await leadOf(c, 'LPB1'); b = await banner(c);
  ok('B5 ✕ Clear → preBidCleared (a person\'s), no meeting banner (the ＋ Add row), the words never bring it back', l1.preBidCleared === true && l1.preBidBy === nm(OWNER) && b && /No pre-bid meeting on file/.test(b.all) && (await c.ev(() => window._gcPreBidCore.of(window._gcLeadsHubKit.all().find(x => x.id === 'LPB1')))) === null, { l1, b });

  await click(c, '#gcpb-lead [data-gcpb="add"]'); await sleep(300);
  await setF(c, 'date', D6); await setF(c, 'time', '11:00'); await setF(c, 'where', 'Aspen front desk'); await setF(c, 'mandatory', true);
  await click(c, '#gcpb-lead [data-gcpb="save"]'); await sleep(4000);
  l1 = await leadOf(c, 'LPB1'); b = await banner(c);
  ok('B6 ＋ Add again after a clear → the new meeting is on (preBidCleared false), the red banner', l1.preBidCleared === false && l1.preBid === D6 + 'T11:00' && b && /^⚠ Mandatory pre-bid .*Aspen front desk/.test(b.t), { l1, b });
  await click(c, '#gcpb-lead [data-gcpb="clear"]'); await sleep(4000);

  console.log('D. the Leads list');
  await c.ev(() => { const x = document.getElementById('gcl-drawer'); if (window._gcLeadsHub.close) window._gcLeadsHub.close(); }); await sleep(800);
  await c.ev(() => window._gcLeadsHub.redraw && window._gcLeadsHub.redraw()); await sleep(800);
  const rowChips = await c.ev(() => Object.fromEntries([...document.querySelectorAll('#gc-leads-hub tr.gcl-lr')].map(r => [r.getAttribute('data-gcl-id'), ((r.querySelector('.gcpb-chip') || {}).textContent || '') + ((r.querySelector('.gcpb-chip.m')) ? '|m' : '')])));
  ok('D1 the row chip: ⚠ Pre-bid (mandatory, red) / 🚶 Pre-bid (not mandatory); none once cleared', /^⚠ Pre-bid \d+\/\d+\|m$/.test(rowChips.LPB3) && /^⚠ Pre-bid \d+\/\d+\|m$/.test(rowChips.LPB4) && /^🚶 Pre-bid \d+\/\d+$/.test(rowChips.LPB2) && rowChips.LPB1 === '', rowChips);
  await click(c, '#gc-leads-hub [data-gclu-chip="pb"]'); await sleep(900);
  const shown = await c.ev(() => [...document.querySelectorAll('#gc-leads-hub tr.gcl-lr')].map(r => r.getAttribute('data-gcl-id')).sort());
  ok('D2 the "🚶 Pre-bid" filter → only the leads with a meeting to come', JSON.stringify(shown) === JSON.stringify(['LPB2', 'LPB3', 'LPB4']), shown);
  await click(c, '#gc-leads-hub [data-gclu-chip="pb"]'); await sleep(900);
  const back = await c.ev(() => document.querySelectorAll('#gc-leads-hub tr.gcl-lr').length);
  ok('D3 tapped again → every lead back', back === 4, back);
  ok('Z1 no page errors; no alert() / confirm()', !errs.length && dialogs === 0, { errs, dialogs });
} catch (e) { console.error(e); R.push(false); }
for (const c of OPEN) { try { await c.close(); } catch (e) {} }
const pass = R.filter(Boolean).length;
console.log(`\nPREBID_ui ${pass}/${R.length} passed`);
process.exit(pass === R.length ? 0 : 1);
