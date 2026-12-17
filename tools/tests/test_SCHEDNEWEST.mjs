// test_SCHEDNEWEST.mjs <build-dir> — patch SCHEDNEWEST (owner 12/16): "When I'm posting schedule documents ... it should read what
// document it is and where it's supposed to go. If it's a schedule it should edit that job's schedule to match the document ..." +
// (12/16) "Make sure key dates are marked key dates and yes if a schedule is on contract it stays but a newer revised schedule can be
// approved to supersede it but only approved. If there is a schedule not in contract but hand written it gets overturned by real
// documentation without approval as soon as document is in it overrides schedule to this document."
// The CRM (harness_N, index.html), the way staff use it — 📎 Upload Files on the job:
//   1. hand rows + "Kitchen Schedule.pdf" (Revised 12/15/2026) → applied at once (no approval): the 📅 card "📅 Schedule from … (dated
//      Dec 15, 2026): 1 change, 0 kept (hand edit newer), 2 new.", key dates marked, "Not in the latest schedule", 🔔 the PM, history
//   2. a hand edit AFTER the document stays (an older file posted later does not undo it); ↩ Undo keeps that hand edit
//   3. "Signed Contract - Center A.pdf" with its schedule appendix → the contract rows; "Center A Schedule Revised.pdf" → NOT applied:
//      "📅 Revised schedule … would change 2 contract dates" on the job + ✅ Approvals; its Center B rows go to the Center B job at once;
//      ✅ Approve → the dates move, the contract stays on the portals ("Superseded by approved revision"); older schedules archived
//   4. a second revision → ✖ Decline → the contract dates stay;  5. ✖ Not a schedule → back as it was
//   6. 🧹 Tidy schedule documents across the sibling jobs; the portal rule (docver) on the saved records
//   7. a PM on a phone; no pop-ups, no errors, nothing sent to customers or subs, no navy
// Made-up data only. Screenshots → GC_SHOTS (default the scratchpad's schednewest folder).
import { pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/schednewest';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const DV = require(path.join(build, 'docver-core.js'));
const HARNESS = process.env.GC_HARNESS || build + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
{
  const NM = process.env.NODE_PATH || path.join(path.dirname(HARNESS), '../node_modules');
  const { chromium } = require(path.join(NM, 'playwright'));
  const b0 = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] }); const proto = Object.getPrototypeOf(b0); await b0.close();
  if (!proto.__dsf2) { const orig = proto.newContext; proto.newContext = function(o){ return orig.call(this, Object.assign({ deviceScaleFactor: 2 }, o || {})); }; proto.__dsf2 = true; }
}
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray'), PM = acct('Demo PM');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'PX', name: 'Kitchen - Sample', client: 'Sample Homeowner', address: '1 Demo Rd, Memphis, TN', po: 'K100', pm: 'Demo PM', status: 'Active', updatedAt: ago(1) },
  { id: 'PA', name: 'Demo Agency - Center A', client: 'Demo Agency', address: '2 Demo Ave, Memphis, TN', po: 'C201', pm: 'Demo PM', status: 'Active', updatedAt: ago(1) },
  { id: 'PB', name: 'Demo Agency - Center B', client: 'Demo Agency', address: '3 Demo Ave, Memphis, TN', po: 'C202', pm: 'Demo PM', status: 'Active', updatedAt: ago(1) }]);
const ROW = (id, pid, title, date, extra) => Object.assign({ id, pid, title, date, time: '08:00', endTime: '17:00', type: 'work', scope: 'company', by: 'Demo PM', createdAt: ago(6) }, extra || {});
H.cset('schedule', [ROW('h1', 'PX', 'Demo', '2027-01-04', { endDateSch: '2027-01-05' }), ROW('h2', 'PX', 'Cabinets', '2027-01-20'), ROW('h3', 'PX', 'Paint', '2027-02-01')]);
const OD = (id, pid, name, d) => ({ id, pid, name, cat: 'Other', ref: 'sb:crm-files/' + id.replace(/o/g, 'f').padEnd(64, '0') + '.pdf', hash: id.replace(/o/g, 'f').padEnd(64, '0'), size: 1000, type: 'application/pdf', uploadedAt: ago(d), uploaded: ago(d).slice(0, 10), portalShare: true, portalLive: true, portalLiveAt: ago(d) });
const OLD = [OD('oa1', 'PA', 'Center A Schedule.pdf', 20), OD('oa2', 'PA', 'Center A Schedule Rev 1.pdf', 15), OD('ob1', 'PB', 'Center B Schedule.pdf', 20), OD('ob2', 'PB', 'Center B Schedule Rev 1.pdf', 12)];
H.cset('projectDocs', OLD); H.cset('leads', []); H.cset('gc_sign_requests', []); H.cset('gc_sched_history', []);
function pdfLines(lines){
  const st = 'BT /F1 10 Tf 14 TL 72 740 Td ' + lines.map(l => '(' + l + ') Tj 0 -14 Td').join(' ') + ' ET';
  return Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R>>endobj\n4 0 obj<</Length ' + st.length + '>>\nstream\n' + st + '\nendstream\nendobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1');
}
const OPEN = [];
async function computer(email, who, mobile){
  const c = await H.computer(who, { build, mobile: !!mobile }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 3 && !!window._gcSchedNewest && !!window.GCSchedNewest && !!window._gcZipImport, null, 45000);
  await H.sleep(1500);
  return c;
}
const sched = c => c.ev(async () => (await window.idbGet('schedule')) || []);
const docs = c => c.ev(async () => ((await window.idbGet('projectDocs')) || []).map(d => { const o = Object.assign({}, d); delete o.data; return o; }));
async function toFiles(c, pid){
  for (let i = 0; i < 6; i++) {
    /* a freshly opened phone page may reload itself once while it starts (the app's own update check): wait it out and retry */
    try { await c.ev(pid => { window._setView('projects'); setTimeout(() => window._navToJob(pid), 700); }, pid); } catch (e) { if (!/context was destroyed|navigation/i.test(String(e && e.message))) throw e; await H.sleep(5000); try { await H.waitFor(c, () => (typeof window._navToJob === 'function' && typeof window._setView === 'function') || null, null, 60000); } catch (e2) {} continue; }
    if (await H.waitFor(c, pid => window._gcOpenProject && String(window._gcOpenProject.id) === pid && [...document.querySelectorAll('main button, #root button')].some(x => /^Files & Docs \(/.test(x.textContent.trim())) || null, pid, 6000)) break;
  }
  await c.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /^Files & Docs \(/.test(x.textContent.trim())); if (b) b.click(); });
  await H.sleep(600);
}
async function upload(c, name, lines){
  const inp = await c.page().$$('main input[type=file]:not([data-bp-pick])');
  await inp[0].setInputFiles([{ name, mimeType: 'application/pdf', buffer: pdfLines(lines) }]);
  await H.sleep(800);
  await c.ev(() => { const x = document.querySelector('#gcsr-up [data-sr-close]'); if (x) x.click(); });   /* the ✍ Signed copies? card (SIGNEDREP) */
}
const waitDoc = (c, name, fn, ms) => H.waitFor(c, async ([n, f]) => { const d = ((await window.idbGet('projectDocs')) || []).find(x => x.name === n && x.schedNew); return d && (new Function('d', 'return ' + f))(d) ? d : null; }, [name, fn], ms || 40000);
const cardText = c => H.waitFor(c, () => { const h = document.getElementById('gcsn-card'); return h ? h.innerText : null; }, null, 15000);
try {
  const a = await computer(NICK, 'nick');
  const fn0 = a.fn.length;
  await a.ev(() => { window.__snBell = []; const o = window._gcNotify; window._gcNotify = function(n, x){ window.__snBell.push({ n, t: x && x.title }); }; window._gcNotify.__orig = o; });

  console.log('1. hand rows + a schedule document → applied at once');
  await toFiles(a, 'PX');
  await upload(a, 'Kitchen Schedule.pdf', ['Kitchen Schedule', 'Revised 12/15/2026', 'Task Start Finish', 'Demo 1/6/2027 1/7/2027', 'Cabinets 1/20/2027', 'Job start 1/6/2027', 'Final inspection 2/10/2027']);
  const d1 = await waitDoc(a, 'Kitchen Schedule.pdf', "d.schedNew.state === 'applied'");
  ok(d1 && d1.schedNew.docDate === '2026-12-15' && d1.schedNew.docDateWhy === 'printed' && d1.schedNew.contract === false, 'read on upload: a schedule, dated by "Revised 12/15/2026", not a contract schedule', d1 && d1.schedNew);
  let S = await sched(a);
  const h1 = S.find(r => r.id === 'h1');
  ok(h1.date === '2027-01-06' && h1.endDateSch === '2027-01-07' && h1.schedSrc && h1.schedSrc.file === 'Kitchen Schedule.pdf' && h1.schedSrc.by === 'Nick Gray', 'the hand row follows the document — no approval asked', h1);
  const ps = S.find(r => r.pid === 'PX' && r.title === 'Job start'), fi = S.find(r => r.pid === 'PX' && r.title === 'Final inspection');
  ok(ps && fi && ps.keyDate === true && fi.keyDate === true && ps.date === '2027-01-06', 'new rows added; Job start + Final inspection marked key dates', { ps, fi });
  ok(S.find(r => r.id === 'h3').schedMissing && S.find(r => r.id === 'h3').archived !== true, 'Paint (not in the file): marked, still on the schedule');
  ok(!(await a.ev(() => window._gcSchedNewest.apxRows({ kind: 'admin' }))).length, 'no ✅ Approvals card for a non-contract schedule');
  const c1 = await cardText(a);
  ok(/📅 Schedule from Kitchen Schedule\.pdf \(dated Dec 15, 2026\): 1 change, 0 kept \(hand edit newer\), 2 new\./.test(c1) && /Key dates: Job start, Final inspection/.test(c1) && /Not in the latest schedule/.test(c1) && /↩ Undo/.test(c1) && /✖ Not a schedule/.test(c1), 'the job\'s 📅 card', c1);
  const bells = await a.ev(() => window.__snBell);
  ok(bells.some(b => b.n === 'Demo PM' && /📅 Schedule updated from Kitchen Schedule\.pdf: 1 change, 2 new/.test(b.t)), '🔔 the job\'s PM', bells);
  const hx = await H.waitFor(a, () => { const L = window._gcSchedHist.list('PX').filter(h => h.how === 'document'); return L.length >= 3 ? L : null; }, null, 15000);
  ok(hx && hx.some(h => h.rowIds[0] === 'h1' && h.changes[0].from === '2027-01-04' && h.changes[0].to === '2027-01-06' && h.file === 'Kitchen Schedule.pdf' && h.by === 'Nick Gray'), 'gc_sched_history: old → new, the file, who', hx);
  await a.page().evaluate(() => document.getElementById('gcsn-card').scrollIntoView({ block: 'center' }));
  await (await a.page().$('#gcsn-card')).screenshot({ path: path.join(SHOTS, '1_desktop_card_applied.png') });

  console.log('2. a hand edit after the document');
  await H.waitFor(a, () => window._gcSchedHist.state().armed || null, null, 30000);
  await a.ev(() => { document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true })); window._setSchedule(prev => prev.map(r => r.id === 'h1' ? Object.assign({}, r, { date: '2027-01-09', endDateSch: '2027-01-10' }) : r)); });
  const he = await H.waitFor(a, () => window._gcSchedHist.list('PX').find(h => h.how === 'manual' && (h.rowIds || []).includes('h1')) || null, null, 20000);
  ok(!!he, 'the hand edit is in the history as a person\'s change', he);
  const n2 = await a.ev(() => window._gcSchedNewest.post('PX', { id: '', pid: 'PX', name: 'Kitchen Schedule (copy).pdf', uploadedAt: new Date(Date.now() - 3600e3).toISOString() }, [{ t: 'Demo', s: '2027-01-02' }, { t: 'Cabinets', s: '2027-01-20' }]));
  S = await sched(a);
  ok(n2 === 0 && S.find(r => r.id === 'h1').date === '2027-01-09', 'a file posted before that hand edit does not undo it (kept — the hand edit is newer)', { n2, h1: S.find(r => r.id === 'h1') });
  await a.ev(() => window._gcSchedNewest.paint());
  await a.ev(() => document.querySelector('#gcsn-card [data-sn-undo]').click());
  await H.waitFor(a, async () => ((await window.idbGet('schedule')) || []).filter(r => r.pid === 'PX' && r.title === 'Job start' && r.archived === true).length || null, null, 15000);
  S = await sched(a);
  const isM = r => !!(r && r.schedMissing && r.schedMissing.file && !r.schedMissing.cleared);
  ok(S.find(r => r.id === 'h1').date === '2027-01-09' && !isM(S.find(r => r.id === 'h3')) && S.filter(r => r.pid === 'PX' && r.schedSrc && r.schedSrc.added).every(r => r.archived === true), '↩ Undo: the added rows archived, the mark gone — the later hand edit stays', S.filter(r => r.pid === 'PX'));

  console.log('3. a contract schedule + a revision → approval');
  await toFiles(a, 'PA');
  await upload(a, 'Signed Contract - Center A.pdf', ['AGREEMENT between Owner and Contractor', 'Contract Sum $100,000', 'Appendix B - Construction Schedule', 'Mobilization 1/4/2027 1/8/2027', 'Framing 1/11/2027 1/29/2027', 'Substantial Completion 3/31/2027']);
  const dc = await waitDoc(a, 'Signed Contract - Center A.pdf', "d.schedNew.state === 'applied'");
  S = await sched(a);
  const pa = S.filter(r => r.pid === 'PA');
  ok(dc && dc.schedNew.contract === true && pa.length === 3 && pa.every(r => r.schedSrc.contract === true) && pa.find(r => r.title === 'Substantial Completion').keyDate === true, 'the schedule appendix inside the signed contract → the contract rows (Substantial Completion a key date)', { sn: dc && dc.schedNew, pa });
  await upload(a, 'Center A Schedule Revised.pdf', ['Revised 12/18/2026', 'Center A', 'Mobilization 1/4/2027 1/8/2027', 'Framing 1/18/2027 2/5/2027', 'Substantial Completion 4/9/2027', 'Center B', 'Framing 1/25/2027 2/12/2027', 'Roofing 2/15/2027 2/19/2027']);
  const dr = await waitDoc(a, 'Center A Schedule Revised.pdf', "d.schedNew.state === 'pending'");
  S = await sched(a);
  ok(dr && dr.schedNew.res.PA.gated.length === 2 && S.find(r => r.pid === 'PA' && r.title === 'Framing').date === '2027-01-11' && S.find(r => r.pid === 'PA' && r.title === 'Substantial Completion').date === '2027-03-31', 'the revision would change 2 contract dates — nothing changed yet', dr && dr.schedNew.res);
  ok(S.filter(r => r.pid === 'PB').map(r => r.title).sort().join() === 'Framing,Roofing' && S.find(r => r.pid === 'PB' && r.title === 'Framing').date === '2027-01-25', 'its Center B rows went on the Center B job at once (no contract there)', S.filter(r => r.pid === 'PB'));
  ok(dr.portalShare !== true && dr.shareSubs !== true, 'the revision is off the portals until approved');
  const ax = await a.ev(() => window._gcSchedNewest.apxRows({ kind: 'admin' }).map(r => ({ t: r.title, a: r.approve.l, o: r.open.l, chain: r.chain })));
  const ax2 = await a.ev(() => window._gcSchedNewest.apxRows({ kind: 'pm', pm: 'Other PM' }).length);
  const ax3 = await a.ev(() => window._gcSchedNewest.apxRows({ kind: 'office' }).length);
  ok(ax.length === 1 && ax[0].t === '📅 Revised schedule Center A Schedule Revised.pdf would change 2 contract dates' && ax[0].a === '✅ Approve' && ax[0].o === '✖ Decline' && /Framing: Jan 11, 2027 → Jan 18, 2027/.test(ax[0].chain) && ax2 === 0 && ax3 === 0, '✅ Approvals: admins + the job\'s PM (not another PM, not the office)', { ax, ax2, ax3 });
  await a.ev(() => window._gcSchedNewest.paint());
  const c3 = await cardText(a);
  ok(/📅 Revised schedule Center A Schedule Revised\.pdf would change 2 contract dates/.test(c3) && /Framing: Jan 11, 2027 – Jan 29, 2027 → Jan 18, 2027 – Feb 5, 2027/.test(c3) && /✅ Approve/.test(c3) && /✖ Decline/.test(c3), 'the job\'s card: old → new, ✅ Approve / ✖ Decline', c3);
  await a.page().evaluate(() => document.getElementById('gcsn-card').scrollIntoView({ block: 'center' }));
  await (await a.page().$('#gcsn-card')).screenshot({ path: path.join(SHOTS, '2_desktop_card_approval.png') });
  await a.ev(() => document.querySelector('#gcsn-card [data-sn-ok]').click());
  await waitDoc(a, 'Center A Schedule Revised.pdf', "d.schedNew.res.PA.state === 'approved'");
  S = await sched(a);
  const fr = S.find(r => r.pid === 'PA' && r.title === 'Framing'), sc = S.find(r => r.pid === 'PA' && r.title === 'Substantial Completion');
  ok(fr.date === '2027-01-18' && fr.endDateSch === '2027-02-05' && sc.date === '2027-04-09' && sc.keyDate === true && fr.schedSrc.contract === true && fr.schedSrc.approvedBy === 'Nick Gray', '✅ Approve: the contract dates move (still the contract rows, key date kept)', { fr, sc });
  let DD = await docs(a);
  const ctd = DD.find(d => d.name === 'Signed Contract - Center A.pdf'), rv = DD.find(d => d.name === 'Center A Schedule Revised.pdf');
  ok(ctd.docArchived !== true && ctd.schedSupersededBy && ctd.schedSupersededBy.file === 'Center A Schedule Revised.pdf' && (!rv.schedHold || rv.schedHold.released), 'the contract stays (the signed record, "superseded by approved revision"); the revision is the current schedule', { ctd: ctd.schedSupersededBy, hold: rv.schedHold });
  ok(DD.find(d => d.id === 'oa1').docArchived === true && DD.find(d => d.id === 'oa2').docArchived === true && /Signed Contract - Center A\.pdf|Center A Schedule Revised\.pdf/.test(DD.find(d => d.id === 'oa1').supersededByName), 'the older unsigned Center A schedules: archived (off the portals)', DD.find(d => d.id === 'oa1'));
  const ha = await H.waitFor(a, () => window._gcSchedHist.list('PA').filter(h => h.how === 'approval').length >= 3 ? window._gcSchedHist.list('PA').filter(h => h.how === 'approval') : null, null, 15000);
  ok(ha && ha.some(h => h.kind === 'decision' && /Nick Gray approved the revised schedule/.test(h.text)) && ha.some(h => h.rowIds[0] === fr.id && h.by === 'Nick Gray'), 'the approval in gc_sched_history (who, when)', ha);

  console.log('4. another revision → ✖ Decline');
  await upload(a, 'Center A Schedule Rev 3.pdf', ['Revised 12/19/2026', 'Mobilization 1/4/2027 1/8/2027', 'Framing 1/25/2027 2/12/2027', 'Substantial Completion 4/9/2027']);
  await waitDoc(a, 'Center A Schedule Rev 3.pdf', "d.schedNew.state === 'pending'");
  await a.ev(() => window._gcSchedNewest.paint());
  await H.waitFor(a, () => document.querySelector('#gcsn-card [data-sn-no]') || null, null, 10000);
  /* the card redraws while the button is pressed (a paper changed): the click on the button just replaced still declines */
  await a.ev(() => { const b = document.querySelector('#gcsn-card [data-sn-no]'); window._gcSchedNewest.paint(); b.click(); });
  const dd3 = await waitDoc(a, 'Center A Schedule Rev 3.pdf', "d.schedNew.state === 'declined'");
  S = await sched(a);
  ok(dd3 && S.find(r => r.pid === 'PA' && r.title === 'Framing').date === '2027-01-18' && dd3.schedNew.res.PA.declinedBy === 'Nick Gray' && dd3.portalShare !== true, '✖ Decline: the contract dates stay; the declined file stays off the portals', dd3 && dd3.schedNew.res.PA);

  console.log('5. ✖ Not a schedule');
  await toFiles(a, 'PX');
  await upload(a, 'Kitchen Schedule Rev 2.pdf', ['Revised 12/16/2026', 'Cabinets 1/27/2027', 'Paint 2/3/2027']);
  await waitDoc(a, 'Kitchen Schedule Rev 2.pdf', "d.schedNew.state === 'applied'");
  ok((await sched(a)).find(r => r.id === 'h2').date === '2027-01-27', 'applied: Cabinets moved');
  await a.ev(() => window._gcSchedNewest.paint());
  await a.ev(() => { const b = [...document.querySelectorAll('#gcsn-card [data-sn-doc]')].find(x => /Kitchen Schedule Rev 2/.test(x.innerText)); b.querySelector('[data-sn-not]').click(); });
  await waitDoc(a, 'Kitchen Schedule Rev 2.pdf', "d.schedNew.state === 'notsched'");
  ok((await sched(a)).find(r => r.id === 'h2').date === '2027-01-20', '✖ Not a schedule: Cabinets back as it was, never read again');

  console.log('6. 🧹 Tidy schedule documents');
  await toFiles(a, 'PA');
  await a.ev(() => window._gcSchedNewest.paint());
  const tb = await H.waitFor(a, () => { const b = document.querySelector('#gcsn-card [data-sn-tidybox]'); return b ? b.innerText : null; }, null, 10000);
  ok(tb && /🧹 1 older schedule document still on the portals/.test(tb) && /sibling job/.test(tb), 'the job (+ its sibling Center B): "🧹 1 older schedule document still on the portals"', tb);
  await a.ev(() => document.querySelector('#gcsn-card [data-sn-tidy]').click());
  const mt = await H.waitFor(a, () => { const o = document.getElementById('gcsn-ov'); return o ? o.innerText : null; }, null, 8000);
  ok(mt && /Demo Agency - Center B/.test(mt) && /Center B Schedule\.pdf → superseded by Center B Schedule Rev 1\.pdf/.test(mt), 'the tidy list: per job, what supersedes it', mt);
  await (await a.page().$('#gcsn-ov .m')).screenshot({ path: path.join(SHOTS, '3_desktop_tidy.png') });
  await a.ev(() => document.querySelector('#gcsn-ov [data-sn-tgo]').click());
  await H.waitFor(a, () => document.querySelector('#gcsn-ov [data-sn-tundo]') || null, null, 10000);
  DD = await docs(a);
  ok(DD.find(d => d.id === 'ob1').docArchived === true && DD.find(d => d.id === 'ob2').docArchived !== true && !!DD.find(d => d.id === 'ob1').schedTidyRun, 'archived: the older Center B schedule; the newest stays');
  await a.ev(() => document.querySelector('#gcsn-ov [data-sn-tundo]').click());
  await H.waitFor(a, async () => (((await window.idbGet('projectDocs')) || []).find(d => d.id === 'ob1') || {}).docArchived === false || null, null, 10000);
  ok((await docs(a)).find(d => d.id === 'ob1').docArchived === false, '↩ Undo tidy: back');
  await a.ev(() => document.querySelector('#gcsn-ov [data-sn-x]').click());
  await a.ev(() => window._gcSchedNewest.tidy('PA'));
  /* saved to the cloud: what the portals read */
  let CL = [];
  for (let i = 0; i < 40; i++) { CL = H.cget('projectDocs') || []; const g = id => CL.find(d => d.id === id) || {}; if (g('oa1').docArchived === true && g('ob1').docArchived === true && CL.some(d => d.name === 'Center A Schedule Rev 3.pdf' && d.schedNew)) break; await H.sleep(1500); }
  const resA = DV.resolve(CL.filter(d => d.pid === 'PA' && d.portalShare === true)), idOf = n => (CL.find(d => d.name === n) || {}).id;
  ok(DV.hidden(resA, 'oa1') && DV.hidden(resA, 'oa2') && !DV.hidden(resA, idOf('Center A Schedule Revised.pdf')) && OLD.every(o => CL.some(d => d.id === o.id && d.deleted !== true)), 'the portal rule on the saved records: the newest schedule on, the older ones off, nothing deleted', CL.map(d => d.name + ':' + d.docArchived + ':' + d.portalShare));
  let CS = [];
  for (let i = 0; i < 30; i++) { CS = H.cget('schedule') || []; if ((CS.find(r => r.pid === 'PA' && r.title === 'Framing') || {}).date === '2027-01-18') break; await H.sleep(1000); }
  ok((CS.find(r => r.pid === 'PA' && r.title === 'Framing') || {}).date === '2027-01-18', 'the ONE schedule in the cloud has the approved dates (the portals read it)');
  /* the entries this step logs are saved to the cloud history (gc_sched_history) like every other change */
  const histC = () => { let v = H.cget('gc_sched_history'); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return Array.isArray(v) ? v : []; };
  let CH = [];
  for (let i = 0; i < 30; i++) { CH = histC(); if (CH.some(e => e.pid === 'PA' && e.how === 'approval' && e.kind === 'decision') && CH.some(e => e.how === 'document')) break; await H.sleep(1000); }
  ok(CH.some(e => e.pid === 'PA' && e.how === 'approval' && e.kind === 'decision' && /approved the revised schedule/.test(e.text)) && CH.some(e => e.how === 'document' && e.pid === 'PX'), 'the schedule-document entries (document changes + the approval) are in the cloud history (gc_sched_history)', CH.map(e => e.pid + ':' + e.how + ':' + e.kind).slice(-20));
  const sent = a.fn.slice(fn0).filter(x => x.method !== 'GET' && /mail|sms|text|comms|portal-sign|resend|invite/i.test(x.name) && !/^(list|view|status)$/.test(String(x.body && x.body.action))).map(x => x.name + ' ' + JSON.stringify(x.body).slice(0, 160));
  ok(!sent.length, 'nothing is sent to customers or subs', sent);
  ok(!a.dialogs.filter(d => !/What is this document\?/.test(String(d && (d.message || d.text || d)))).length, 'no alert / confirm / prompt', a.dialogs);
  const E = a.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::ERR/.test(e));
  ok(!E.length, 'no page errors', E);
  const navy = await a.ev(() => [...document.querySelectorAll('#gcsn-card, #gcsn-card *')].some(e => /rgb\(0, 0, 128\)|rgb\(30, 58, 95\)|rgb\(15, 29, 47\)/.test(getComputedStyle(e).backgroundColor)));
  ok(!navy, 'no navy');

  console.log('7. a PM on a phone');
  const p = await computer(PM, 'pm', true);
  /* a fresh phone page can reload itself once while it starts (the app's own update check): let it settle first */
  for (let i = 0; i < 3; i++) { try { await H.sleep(6000); if (await H.waitFor(p, () => (window._gcSchedNewest && typeof window._navToJob === 'function' && document.readyState === 'complete') || null, null, 60000)) break; } catch (e) {} }
  await toFiles(p, 'PA');
  for (let i = 0; i < 3; i++) { try { if (await H.waitFor(p, () => window._gcSchedNewest || null, null, 30000)) { await p.ev(() => window._gcSchedNewest.paint()); break; } } catch (e) { await H.sleep(3000); await toFiles(p, 'PA'); } }
  const pj = await H.waitFor(p, () => { const h = document.getElementById('gcsn-card'); return h && /Schedule from Center A Schedule Revised/.test(h.innerText) ? { t: h.innerText, wide: document.documentElement.scrollWidth <= innerWidth + 1 } : null; }, null, 20000);
  ok(pj && /Approved by Nick Gray/.test(pj.t) && pj.wide, 'the PM\'s phone: the job\'s 📅 card; no sideways scrolling', pj);
  await p.page().evaluate(() => document.getElementById('gcsn-card').scrollIntoView({ block: 'start' }));
  await p.page().screenshot({ path: path.join(SHOTS, '4_phone_card.png') });
  const field = await p.ev(() => { const r = window._gcRP; const orig = r && r.role; if (r) r.role = () => 'Field Tech'; const u = (window._crm.users || []).find(x => x.name === 'Demo PM'); const ur = u && u.role; if (u) u.role = 'Field Tech'; const st = window._gcSchedNewest.state(); if (r) r.role = orig; if (u) u.role = ur; return st.canSee; });
  ok(field === false, 'a field tech does not get the card (by role)');
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
