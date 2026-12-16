// test_PREBIDGO.mjs <build-dir> — patch PREBIDGO (owner 12/11: "for invites for pre bids for admin, only one needs to go, if they click
// going then it shows for other admin they are going or not").
//   A. Owner 1's My Schedule: "✋ I'm going" / "Not going" on each pre-bid row; ✋ → "✅ <Owner 1> is going", the row green, saved on the
//      lead (preBidGoing.answers + history) and in the cloud through the normal lead save
//   B. Owner 2 (another browser, after the sync): the same row grey / dimmed, "Covered by <Owner 1> — you don't need to go", still there,
//      still opens the lead; the screenshots of both owners' views (deviceScaleFactor 2)
//   C. un-claim (↩ Undo) → the row is back to normal for both
//   D. Owner 1 "Not going" → Owner 2 sees "<Owner 1> can't go" (row as it was); Owner 2 "Not going" too → "⚠ Nobody going — MANDATORY" in
//      red for both; the lead's pre-bid banner shows the same line with the buttons
//   E. not an owner (a PM, the office): sees the words, no buttons (Schedule and lead) — the buttons go by role, never by name
//   F. nothing derived is saved to the schedule; no text / e-mail / push call; no dialogs; no page errors
// Usage: node tools/tests/test_PREBIDGO.mjs <build-dir>   (GC_HARNESS = the offline harness)
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
import * as P3 from './lib/slice3/paths.mjs';   // libraries + screenshot folder (the old session folders are gone)
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs'   /* harness_PS is gone; the shared offline harness */;
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, ACCOUNTS } = H;
const BUILD = path.resolve(process.argv[2] || '.');
const SHOTS = process.env.PREBIDGO_SHOTS || P3.shots('prebidgo') + '/';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const O1 = 'wjohnson@grayco-cs.com', O2 = 'ngray@grayco-cs.com', PM = 'pm@grayco-cs.com', OF = 'office@grayco-cs.com';
const nm = e => ACCOUNTS[e].name;
const at0 = new Date(Date.now() - 864e5).toISOString();
resetCloud();
cset('users', [
  { id: 'u1', name: nm(O1), email: O1, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: nm(O2), email: O2, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: nm(PM), email: PM, role: 'Project Manager', active: true },
  { id: 'u4', name: nm(OF), email: OF, role: 'Office Manager', active: true }]);
cset('projects', []);
const L = (id, o) => Object.assign({ id, stage: 'New Lead', createdAt: at0, updatedAt: at0, leadKind: 'Commercial', source: 'BuildingConnected' }, o);
cset('leads', [
  /* patch P10SCHED (owner 12/14): the owners' pre-bid rows (and the Owner 2 seat) are only for Priority 10 bids */
  L('LHP', { name: 'Demo Lake Concession Building', priority: 10, preBid: '2027-01-07T10:00', preBidLocation: 'Demo Lake Park, 100 Demo Lake Rd', preBidMandatory: true, preBidSource: 'A MANDATORY pre-bid meeting will be held at Demo Lake Park. Attendance is required.' }   /* MANDFIX: mandatory only when the bid's words say so */),
  L('LBI', { name: 'Demo Birch Depot Repairs', priority: 10, preBid: '2027-01-12T14:00', preBidLocation: 'Birch site trailer', preBidMandatory: false })]);
cset('schedule', []);   /* no own item: an item with no job opens the CRM's "No job linked" box over the screenshot */
const SEND = /sms|text|twilio|mail|email|push|notify|resend|sendgrid/i;

const OPEN = [], ALL = [];
const ready = c => waitFor(c, () => typeof window._setView === 'function' && !!window._gcPrebidSched && !!window._gcPrebidGo && !!window._gcPreBidCore && (window._crm && window._crm.leads || []).length >= 2 && (window._crm.users || []).length >= 4, null, 120000);
async function open(name, email){
  const c = await computer(name, { build: BUILD, viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 }); OPEN.push(c); ALL.push(c);
  await signIn(c, email, 15000); await ready(c); await sleep(3000); return c;
}
const clickBtn = (c, re) => c.ev(src => { const rx = new RegExp(src); const b = [...document.querySelectorAll('main button, button')].find(x => rx.test(x.textContent.trim())); if (b) b.click(); return b ? b.textContent.trim() : null; }, re.source);
async function sched(c, tab){
  await c.ev(() => window._setView('schedule')); await sleep(1500);
  await clickBtn(c, tab === 'all' ? /^👁 Everything/ : /^👤 My Schedule/); await sleep(500);
  await clickBtn(c, /^2027$/); await sleep(300); await clickBtn(c, /^Jan( \(\d+\))?$/); await sleep(800);
}
const row = (c, id) => c.ev(id => { const tr = document.querySelector('tr[data-gc-pbs-row="' + id + '"]'); if (!tr) return null; const cs = getComputedStyle(tr);
  return { view: tr.getAttribute('data-gc-pbg') || '', text: tr.innerText.replace(/\s+/g, ' ').trim(), tags: [...tr.querySelectorAll('[data-gc-pbg-tag]')].map(x => x.getAttribute('data-gc-pbg-tag')),
    btns: [...tr.querySelectorAll('[data-gc-pbg-btn]')].map(x => x.getAttribute('data-gc-pbg-btn') + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')), bg: cs.backgroundColor, border: cs.borderLeftColor, opacity: cs.opacity }; }, id);
const press = (c, id, k) => c.ev(([id, k]) => { const b = document.querySelector('tr[data-gc-pbs-row="' + id + '"] [data-gc-pbg-btn="' + k + '"]'); if (b) b.click(); return !!b; }, [id, k]);
const waitRow = (c, id, view, ms) => waitFor(c, ([id, view]) => { const tr = document.querySelector('tr[data-gc-pbs-row="' + id + '"]'); return tr && tr.getAttribute('data-gc-pbg') === view ? view : null; }, [id, view], ms || 8000);
const cloudGo = id => { const l = (cget('leads') || []).find(x => x && x.id === id); return l && l.preBidGoing || null; };
async function cloudWait(id, test, ms){ const t0 = Date.now(); while (Date.now() - t0 < (ms || 20000)) { const g = cloudGo(id); if (g && test(g)) return g; await sleep(300); } return cloudGo(id); }
async function reload(c){ await c.page().reload({ waitUntil: 'domcontentloaded', timeout: 120000 }); await ready(c); await sleep(3000); }
const ans = (g, email) => g && g.answers && g.answers[email] || null;

try {
  console.log('A. Owner 1 says ✋ I\'m going');
  const c1 = await open('owner1', O1);
  await sched(c1, 'mine');
  let r = await row(c1, 'PBS_LBI_prebid'), rh = await row(c1, 'PBS_LHP_prebid');
  ok(!!r && r.btns.join() === 'yes,no' && rh && rh.btns.join() === 'yes,no' && r.view === 'open', 'Owner 1: "✋ I\'m going" / "Not going" on each pre-bid row', { r, rh });
  ok(await press(c1, 'PBS_LBI_prebid', 'yes'), 'clicked ✋ I\'m going on Birch');
  await waitRow(c1, 'PBS_LBI_prebid', 'going');
  r = await row(c1, 'PBS_LBI_prebid');
  ok(r && r.view === 'going' && r.tags.includes('going') && /✅ Wesley Johnson is going/.test(r.text) && !/Covered by/.test(r.text) && r.bg === 'rgb(240, 253, 244)' && r.btns.includes('yes*') && r.btns.includes('undo'),
    'Owner 1\'s row: "✅ Wesley Johnson is going", green (highlighted), ✋ pressed, ↩ Undo offered', r);
  let g = await cloudWait('LBI', g => ans(g, O1) && ans(g, O1).going === true);
  ok(!!g && ans(g, O1).going === true && ans(g, O1).by === 'Wesley Johnson' && g.for === '2027-01-12T14:00' && Array.isArray(g.history) && g.history.length === 1 && g.going === true && /^\d{4}-/.test(g.at),
    'saved on the lead through the normal lead save (cloud): preBidGoing { by, at, going, for, answers, history }', g);
  await c1.page().screenshot({ path: SHOTS + 'prebidgo_owner1_going.png', fullPage: false });

  console.log('B. Owner 2 (another browser) sees it covered');
  const c2 = await open('owner2', O2);
  await sched(c2, 'mine');
  r = await row(c2, 'PBS_LBI_prebid');
  ok(r && r.view === 'covered' && /✅ Wesley Johnson is going/.test(r.text) && /Covered by Wesley Johnson — you don’t need to go/.test(r.text) && r.bg === 'rgb(243, 244, 246)' && +r.opacity < 1 && r.btns.join() === 'yes,no',
    'Owner 2\'s row: grey / dimmed, "Covered by Wesley Johnson — you don\'t need to go", his buttons still there', r);
  rh = await row(c2, 'PBS_LHP_prebid');
  ok(rh && rh.view === 'open' && !rh.tags.length, 'the other pre-bid (nobody answered) stays as it was', rh);
  await c2.page().screenshot({ path: SHOTS + 'prebidgo_owner2_covered.png', fullPage: false });
  await c1.ev(() => {}); await sched(c1, 'all');
  r = await row(c1, 'PBS_LBI_prebid');
  ok(r && r.view === 'going' && /✅ Wesley Johnson is going/.test(r.text), 'Everything (Owner 1): "✅ Wesley Johnson is going"', r);
  await c2.ev(() => { const b = document.querySelector('[data-gc-pbs-open="PBS_LBI_prebid"]'); if (b) b.click(); });
  const opened = await waitFor(c2, () => { try { return window._gcLeadsHub.ui().open === 'LBI' ? 'LBI' : null; } catch (e) { return null; } }, null, 20000);
  ok(opened === 'LBI', 'the covered row still opens the lead', opened);
  const line = await waitFor(c2, () => { const x = document.getElementById('gcpbgo-lead'); return x && x.innerText.trim() ? { view: x.firstElementChild.getAttribute('data-gc-pbg-view'), text: x.innerText.replace(/\s+/g, ' '), btns: [...x.querySelectorAll('[data-gc-pbg-btn]')].map(b => b.getAttribute('data-gc-pbg-btn')), inDrawer: !!x.closest('#gcl-drawer') } : null; }, null, 10000);
  if (!line) console.log('    diag', JSON.stringify(await c2.ev(() => ({ ban: !!document.getElementById('gcpb-lead'), m: !!document.querySelector('#gcpb-lead [data-gcpb-m]'), drawer: !!document.getElementById('gcl-drawer'), open: (window._gcLeadsHub.ui() || {}).open, st: window._gcPrebidGo.status('LBI'), pb: window._gcPreBid && window._gcPreBid.state() }))));
  ok(line && line.view === 'covered' && /Covered by Wesley Johnson/.test(line.text) && line.btns.join() === 'yes,no' && line.inDrawer, 'the lead\'s pre-bid banner: the same line ("Covered by Wesley Johnson") + the buttons', line);
  await c2.page().screenshot({ path: SHOTS + 'prebidgo_owner2_lead.png', fullPage: false });

  console.log('C. un-claim');
  await sched(c1, 'mine');
  ok(await press(c1, 'PBS_LBI_prebid', 'undo'), 'Owner 1 clicks ↩ Undo');
  await waitRow(c1, 'PBS_LBI_prebid', 'open');
  r = await row(c1, 'PBS_LBI_prebid');
  ok(r && r.view === 'open' && !r.tags.length && r.btns.join() === 'yes,no', 'Owner 1\'s row back to normal (no answer, the two buttons)', r);
  g = await cloudWait('LBI', g => ans(g, O1) && ans(g, O1).going === null);
  ok(g && ans(g, O1).going === null && g.history.length === 2, 'the cloud lead: his answer cleared (going: null), the history keeps both', g);
  await reload(c2); await sched(c2, 'mine');
  r = await row(c2, 'PBS_LBI_prebid');
  ok(r && r.view === 'open' && !/Covered by/.test(r.text) && r.opacity === '1', 'Owner 2 after the sync: Birch no longer covered (normal row)', r);

  console.log('D. both not going');
  await press(c1, 'PBS_LHP_prebid', 'no'); await waitRow(c1, 'PBS_LHP_prebid', 'cant');
  rh = await row(c1, 'PBS_LHP_prebid');
  ok(rh && rh.view === 'cant' && /Wesley Johnson can’t go/.test(rh.text) && rh.btns.includes('no*'), 'Owner 1 "Not going" on the mandatory Lake pre-bid → "Wesley Johnson can\'t go"', rh);
  await cloudWait('LHP', g => ans(g, O1) && ans(g, O1).going === false);
  await reload(c2); await sched(c2, 'mine');
  rh = await row(c2, 'PBS_LHP_prebid');
  ok(rh && rh.view === 'cant' && /Wesley Johnson can’t go/.test(rh.text) && rh.bg === 'rgb(254, 242, 242)' && rh.opacity === '1' && rh.btns.join() === 'yes,no', 'Owner 2 sees "Wesley Johnson can\'t go", his row normal (still red MANDATORY)', rh);
  await press(c2, 'PBS_LHP_prebid', 'no'); await waitRow(c2, 'PBS_LHP_prebid', 'nobody');
  rh = await row(c2, 'PBS_LHP_prebid');
  ok(rh && rh.view === 'nobody' && /⚠ Nobody going — MANDATORY/.test(rh.text) && rh.tags.includes('nobody') && rh.bg === 'rgb(254, 226, 226)', 'both not going → "⚠ Nobody going — MANDATORY" in red (Owner 2)', rh);
  g = await cloudWait('LHP', g => ans(g, O2) && ans(g, O2).going === false);
  ok(g && ans(g, O1).going === false && ans(g, O2).going === false, 'the cloud lead holds both answers', g && g.answers);
  await c2.page().screenshot({ path: SHOTS + 'prebidgo_owner2_nobody.png', fullPage: false });
  await reload(c1); await sched(c1, 'mine');
  rh = await row(c1, 'PBS_LHP_prebid');
  ok(rh && rh.view === 'nobody' && /⚠ Nobody going — MANDATORY/.test(rh.text), 'Owner 1 after the sync: "⚠ Nobody going — MANDATORY"', rh);
  await c1.page().screenshot({ path: SHOTS + 'prebidgo_owner1_nobody.png', fullPage: false });

  console.log('E. not an owner: no buttons (a PM, the office)');
  await c2.close(); OPEN.splice(OPEN.indexOf(c2), 1);   /* one browser less (disk / memory) */
  const c3 = await open('pm', PM);
  ok(await c3.ev(() => window._gcPrebidGo.canAnswer()) === false && await c1.ev(() => window._gcPrebidGo.canAnswer()) === true, 'canAnswer: by role (Admin / owner yes, PM no)');
  await sched(c3, 'mine');
  const pmB = await c3.ev(() => document.querySelectorAll('[data-gc-pbg-btn]').length);
  ok(pmB === 0, 'the PM\'s Schedule: no buttons', pmB);
  await c3.ev(() => window._gcOpenLead('LHP'));
  const pmLine = await waitFor(c3, () => { const x = document.getElementById('gcpbgo-lead'); return x && x.innerText.trim() ? { text: x.innerText.replace(/\s+/g, ' '), btns: x.querySelectorAll('[data-gc-pbg-btn]').length } : null; }, null, 15000);
  ok(pmLine && pmLine.btns === 0 && /Nobody going — MANDATORY/.test(pmLine.text), 'the PM on the lead: "⚠ Nobody going — MANDATORY", no buttons', pmLine);
  await c3.close(); OPEN.splice(OPEN.indexOf(c3), 1);
  const c4 = await open('office', OF);
  ok(await c4.ev(() => window._gcPrebidGo.canAnswer()) === false, 'canAnswer: the office (not Admin / owner) → no');
  await sched(c4, 'all');
  const ofRows = await c4.ev(() => [...document.querySelectorAll('tr[data-gc-pbs-row]')].map(tr => ({ id: tr.getAttribute('data-gc-pbs-row'), view: tr.getAttribute('data-gc-pbg'), text: tr.innerText.replace(/\s+/g, ' '), btns: tr.querySelectorAll('[data-gc-pbg-btn]').length })));
  ok(ofRows.length === 2 && ofRows.every(x => x.btns === 0) && ofRows.some(x => x.view === 'nobody' && /Nobody going/.test(x.text)), 'the office\'s Everything: both pre-bid rows with the words ("⚠ Nobody going"), no buttons', ofRows);

  console.log('F. nothing else');
  const sch = (cget('schedule') || []).map(x => x && x.id);
  ok(sch.length === 0, 'the schedule list in the cloud is untouched (no derived row saved)', sch);
  /* the CRM's own background reads (texts inbox, mail) run anyway: what counts is nothing about the pre-bid answer was sent */
  const sends = [].concat(...ALL.map(c => c.fn)).filter(f => SEND.test(f.name) && /going|pre-?bid|covered/i.test(JSON.stringify([f.body, f.query])));
  ok(sends.length === 0, 'no text / e-mail / push about the answer (in-CRM only)', sends.map(f => [f.name, f.method, JSON.stringify(f.body).slice(0, 200)]));
  const dl = [].concat(...ALL.map(c => c.dialogs));
  ok(dl.length === 0, 'no alert / confirm / prompt', dl);
  const errs = [].concat(...ALL.map(c => c.errs)).filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e));
  ok(errs.length === 0, 'no page errors', errs);
} catch (e) { fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e)); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } try { if (H.closeAll) await H.closeAll(); } catch (e) {} }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
