// test_LEADASSIGN.mjs <build-dir> — patch LEADASSIGN (owner 12/14): a person's assignment wins over the Lead Inbox import; the stage
// follows the real bid-portal state; "Take off bid portal" moves the lead back; a bid lead not on the portal says why + 📢 Post now.
//   A. node: patch re-run "already patched"; leadassign.js is loaded; the server notify gives the inbox item the person's choice.
//   B. owner, desktop (offline harness, made-up leads): assign a plan-room bid from the estimator to the owner → the row says the owner
//      (+ e-mail, assignManual), the inbox item is told; then a simulated server intake re-run (the item still names the estimator, newer
//      rev) does NOT undo it. An older lead whose estimator was overwritten shows the person's latest "Assigned to" (stored data untouched).
//      Portal: a lead on the portal shows On Portal (even with stage New Lead); a stale On Portal whose job is archived shows its earlier
//      stage; Take off bid portal (the real button) moves the lead back at once; a bid lead not on the portal: "Not on portal yet" + Post now.
//   C. owner, phone (390): the same assignee and stages; screenshots.
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process'; import { pathToFileURL, fileURLToPath } from 'url';
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0;
const ok = (n, c, i) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/leadassign/';
fs.mkdirSync(SHOTS, { recursive: true });

console.log('A. node');
const T = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lasg-')); const f = path.join(tmp, 'index.html'); fs.writeFileSync(f, T);
  const out = execFileSync('python3', [path.join(BUILD, 'tools', 'patch_LEADASSIGN.py'), f], { encoding: 'utf8' });
  ok('A1 re-run: "already patched", nothing changed', /already patched/.test(out) && fs.readFileSync(f, 'utf8') === T, out);
  fs.rmSync(tmp, { recursive: true, force: true });
}
ok('A2 leadassign.js loaded; the import guard is in fromItem', /<script src="leadassign\.js"/.test(T) && /window\._gcLeadAsg\.keepOnImport\(prev, it\)/.test(T));
const BI = fs.readFileSync(path.join(BUILD, 'netlify', 'functions', 'bid-inbox.js'), 'utf8');
ok('A3 server: the assign notice gives the inbox item the PERSON\'s choice (assignManual), the small list carries it', /x\.assignManual = true; delete x\.autoAssignedAt; ch = true;/.test(BI) && /'autoAssignedAt', 'assignManual', 'leadExtra'/.test(BI) && /it\.assignManual = true;/.test(BI));

const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/s/056645135592/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const OWN = 'wjohnson@grayco-cs.com', ESTE = 'sbiffle@grayco-cs.com', ON = 'Wesley Johnson', EN = 'Demo Estimator';
H.resetCloud();
const ago = d => new Date(Date.now() - d * 864e5).toISOString(), ahead = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 16);
H.cset('users', [
  { id: 'u1', name: ON, email: OWN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: EN, email: ESTE, role: 'Estimator', active: true }]);
const T0 = ago(2), T0b = new Date(Date.parse(T0) + 5).toISOString();
const L = (id, name, extra) => Object.assign({ id, name, client: 'Sample GC ' + id, address: '1 Demo St', city: 'Memphis', stage: 'New Lead', status: 'new', type: 'Commercial', leadKind: 'Commercial', bidRole: 'sub', source: 'Plan room',
  estimator: EN, estimatorEmail: ESTE, priority: 10, bidDue: ahead(6), createdAt: ago(5), receivedAt: ago(5), updatedAt: ago(3), assignedAt: ago(4), assignedBy: 'Lead Inbox (Senior Estimator)' }, extra || {});
H.cset('leads', [
  L('LEADIN-a1', 'Sample Armory Reroof', { inboxId: 'LI-a1', inboxRev: 1 }),
  L('LA2', 'Sample Waters Apartments', { assignedAt: T0, assignedBy: ON, activity: [{ type: 'assign', text: 'Assigned to ' + ON, at: T0b, by: ON }] }),
  L('LA3', 'Sample Town Hall Roof', { stage: 'On Portal', portalStageAt: ago(1), portalStageJob: 'BJ3', stageHistory: [{ from: 'Contacted', to: 'On Portal', at: ago(1), by: 'Auto: on the bid portal', jobId: 'BJ3' }] }),
  L('LA4', 'Sample Studio Residences', { portalStageAt: ago(1), stageHistory: [{ from: 'On Portal', to: 'New Lead', at: ago(1), by: ON }] }),
  L('LA5', 'Sample Clinic Addition', {}),
  L('LA6', 'Sample Library Reroof', { stage: 'On Portal', portalStageAt: ago(2), portalStageJob: 'BJ6', stageHistory: [{ from: 'New Lead', to: 'On Portal', at: ago(2), by: 'Auto: on the bid portal', jobId: 'BJ6' }] })]);
['projects', 'vendors', 'subs', 'invs', 'timesheets', 'punch', 'projectDocs', 'expenses', 'schedule', 'estimates'].forEach(k => H.cset(k, []));
/* the Lead Inbox (server): one plan-room item that names the estimator */
const ITEM = { id: 'LI-a1', status: 'imported', rev: 1, title: 'Sample Armory Reroof', type: 'commercial', source: 'Plan room', city: 'Memphis', estimator: EN, estimatorEmail: ESTE, leadId: 'LEADIN-a1', bidDue: ahead(6), receivedAt: ago(5), updatedAt: ago(3), bidRole: 'sub', trades: ['Roofing'] };
const INB = { acts: [], notify: [] };
H.onFn('bid-inbox', ({ query, body, method }) => {
  const q = query || {};
  if (q.notify) { INB.notify.push(body); return { ok: true, sent: true }; }
  if (q.act || (body && body.op && method === 'POST')) { INB.acts.push(body); return { ok: true }; }   /* worst case: the server copy is NOT changed by the act */
  return { ok: true, lite: true, items: [JSON.parse(JSON.stringify(ITEM))], at: new Date().toISOString() };
});
/* the bid portal's jobs */
const JOBS = [
  { id: 'BJ3', title: 'Sample Town Hall Roof', crmLeadId: 'LA3', status: 'public', visibility: 'public' },
  { id: 'BJ4', title: 'Sample Studio Residences', crmLeadId: 'LA4', status: 'public', visibility: 'public' },
  { id: 'BJ6', title: 'Sample Library Reroof', crmLeadId: 'LA6', status: 'archived', visibility: 'public', archivedReason: 'taken off' }];
H.onFn('bid-hub', ({ query, body }) => {
  if (body && body.op === 'unpost') { const j = JOBS.find(x => x.id === body.jobId); if (j) { j.status = 'archived'; j.archivedReason = 'taken off'; } return { ok: true, jobId: body.jobId }; }
  if (query && query.posted) { const j = JOBS.find(x => x.id === query.posted); return { ok: true, job: j ? Object.assign({ trades: ['Roofing'], invited: [] }, j) : null }; }
  if (query && query.jobs) return { ok: true, jobs: JSON.parse(JSON.stringify(JOBS)), me: { admin: true, canPublic: true } };
  return { ok: true };
});

const OPEN = [];
async function open(email, who, mobile){
  const c = await H.computer(who, { build: BUILD, mobile, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} }] }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => !!(window._setView && window._crm && (window._crm.leads || []).length >= 6 && window._gcLeadAsg), null, 60000);
  await sleep(2500);
  return c;
}
async function toLeads(c){
  return c.ev(async () => { window._setView('leads'); for (let i = 0; i < 40; i++) { await new Promise(z => setTimeout(z, 300)); if (document.querySelector('#gc-leads-hub tr.gcl-lr')) break; } await new Promise(z => setTimeout(z, 800)); return true; });
}
const rowsOf = c => c.ev(() => { const o = {}; document.querySelectorAll('#gc-leads-hub tr.gcl-lr').forEach(tr => { const id = tr.getAttribute('data-gcl-id'); const w = tr.querySelector('td.c-who'), st = tr.querySelector('td.c-stage');
  o[id] = { who: w ? w.innerText.replace(/\s+/g, ' ').trim() : '', stage: st ? st.innerText.replace(/\s+/g, ' ').trim() : '', post: !!tr.querySelector('[data-gcla-post]') }; }); return o; });
const leadOf = (c, id) => c.ev(id => JSON.parse(JSON.stringify((window._crm.leads || []).find(l => l && l.id === id) || null)), id);
const errsOf = c => c.errs.filter(e => !/ResizeObserver|Failed to load resource|net::ERR|AbortError|Load failed/i.test(e));

console.log('B. owner, desktop');
const A = await open(OWN, 'owner', false);
await toLeads(A);
await A.ev(async () => { await window._gcBidPost.jobs(true); await new Promise(z => setTimeout(z, 900)); });
let r = await rowsOf(A);
ok('B1 before: the plan-room bid shows the estimator', /Demo Estimator/.test((r['LEADIN-a1'] || {}).who), r['LEADIN-a1']);
ok('B2 an older lead whose estimator was overwritten shows the person\'s latest choice (owner), no "Estimator:" line for the replaced name', /Wesley Johnson/.test((r.LA2 || {}).who) && !/Estimator: Demo/.test(r.LA2.who), r.LA2);
const l2 = await leadOf(A, 'LA2');
ok('B3 ... and its stored data is not rewritten by the view', l2 && l2.estimator === EN && l2.assignedAt === T0, l2 && { e: l2.estimator, at: l2.assignedAt });
/* assign the plan-room bid to the owner: the real 👤 button + picker */
const pick = await A.ev(async () => { const b = document.querySelector('#gc-leads-hub tr.gcl-lr[data-gcl-id="LEADIN-a1"] [data-gcl-asg]'); if (!b) return { err: 'no assign button' }; b.click(); await new Promise(z => setTimeout(z, 500));
  const p = document.getElementById('gcl-asgpick'); const names = p ? [...p.querySelectorAll('[data-asg-to]')].map(x => x.getAttribute('data-asg-to')) : []; const t = p && p.querySelector('[data-asg-to="Wesley Johnson"]'); if (t) t.click(); await new Promise(z => setTimeout(z, 2500)); return { names, clicked: !!t }; });
ok('B4 the picker offers the owner; picked', pick.clicked, pick);
r = await rowsOf(A); let l1 = await leadOf(A, 'LEADIN-a1');
ok('B5 the row now says the owner', /Wesley Johnson/.test((r['LEADIN-a1'] || {}).who) && !/^DE Demo/.test(r['LEADIN-a1'].who), r['LEADIN-a1']);
ok('B6 the lead: estimator = owner, its e-mail, assignManual / assignedTo stamped by a person', l1 && l1.estimator === ON && l1.estimatorEmail === OWN && l1.assignManual === true && l1.assignedTo === ON && l1.assignedBy === ON, l1 && { e: l1.estimator, em: l1.estimatorEmail, m: l1.assignManual, to: l1.assignedTo, by: l1.assignedBy });
ok('B7 the Lead Inbox item is told (op assigned, as estimator) and the notice goes out as a person\'s (manual)', INB.acts.some(a => a && a.op === 'assigned' && a.id === 'LI-a1' && a.pm === ON && a.as === 'estimator') && INB.notify.some(b => b && b.manual === true && b.lead && b.lead.estimator === ON), { acts: INB.acts, n: INB.notify.length });
/* the server intake runs again: the item still names the estimator, with a newer rev (an addendum / the hold release) */
Object.assign(ITEM, { rev: 3, updatedAt: new Date().toISOString(), addendumCount: 1, estimatorEmail: ESTE, assignedBy: 'Auto · Senior Estimator', assignedAt: new Date().toISOString() });
await A.ev(async () => { for (let i = 0; i < 6; i++) { await window._gcLeadInbox.refresh(); await new Promise(z => setTimeout(z, 2000)); const l = (window._crm.leads || []).find(x => x.id === 'LEADIN-a1'); if (l && l.inboxRev === 3) break; } });   /* a pull already running (after the act) answers false: try again */
l1 = await leadOf(A, 'LEADIN-a1'); r = await rowsOf(A);
ok('B8 intake re-run imported the item (rev 3) ...', l1 && l1.inboxRev === 3 && l1.addendumCount === 1, l1 && { rev: l1.inboxRev, add: l1.addendumCount });
ok('B9 ... and did NOT undo the person\'s assignee (stored + row)', l1 && l1.estimator === ON && l1.estimatorEmail === OWN && /Wesley Johnson/.test((r['LEADIN-a1'] || {}).who), { e: l1 && l1.estimator, who: (r['LEADIN-a1'] || {}).who });
const mine = await A.ev(() => { const L = (window._crm.leads || []).find(l => l.id === 'LA2'); return window._gcLeadAsg.info(L); });
ok('B10 the lead info (list, panel, My leads) reads the owner for the overwritten lead', mine.who === ON && mine.src === 'event', mine);
/* portal */
ok('B11 a lead really on the bid portal shows On Portal (stored stage New Lead)', /On Portal/.test((r.LA4 || {}).stage), r.LA4);
ok('B12 a stale On Portal whose job was taken off shows its earlier stage (New Lead)', /New Lead/.test((r.LA6 || {}).stage) && !/On Portal/.test(r.LA6.stage), r.LA6);
ok('B13 a bid lead not on the portal: "Not on portal yet" + 📢 Post now (nothing posts by itself)', (r.LA5 || {}).post && /Not on portal yet/.test(r.LA5.stage) && !(r.LA4 || {}).post, { la5: r.LA5, la4: r.LA4 });
ok('B14 On Portal lead before taking it off', /On Portal/.test((r.LA3 || {}).stage), r.LA3);
await A.page().screenshot({ path: path.join(SHOTS, 'leadassign_desktop.png') });
const un = await A.ev(async () => { window._gcBidPost.open({ leadId: 'LA3' }); for (let i = 0; i < 30; i++) { await new Promise(z => setTimeout(z, 300)); if (document.querySelector('#gcbp-modal [data-bp="unpost"]')) break; }
  const b = document.querySelector('#gcbp-modal [data-bp="unpost"]'); if (!b) return { err: 'no Take off button', html: (document.getElementById('gcbp-modal') || {}).innerText };
  b.click(); await new Promise(z => setTimeout(z, 300)); const b2 = document.querySelector('#gcbp-modal [data-bp="unpost"]'); if (b2) b2.click(); await new Promise(z => setTimeout(z, 2500)); return { ok: true }; });
r = await rowsOf(A); const l3 = await leadOf(A, 'LA3');
ok('B15 Take off bid portal (the real button, tapped twice): the row moves back to its earlier stage at once', un.ok && /Contacted/.test((r.LA3 || {}).stage), { un, row: r.LA3 });
ok('B16 ... saved: stage Contacted + a person\'s history line "taken off the bid portal"; no automatic re-move (portalStageAt kept)', l3 && l3.stage === 'Contacted' && (l3.stageHistory || []).some(h => h.from === 'On Portal' && h.to === 'Contacted' && h.by === ON && /taken off/.test(h.why)) && !!l3.portalStageAt, l3 && { st: l3.stage, h: l3.stageHistory });
const post = await A.ev(async () => { const b = document.querySelector('#gc-leads-hub tr.gcl-lr[data-gcl-id="LA5"] [data-gcla-post]'); if (!b) return { err: 'no Post now' }; b.click(); await new Promise(z => setTimeout(z, 1200)); const m = document.getElementById('gcbp-modal'); const r = { open: !!m && /For the lead “Sample Clinic Addition”/.test(m.innerText), txt: m ? m.innerText.slice(0, 80) : '' }; try { const x = m && m.querySelector('[data-bp="close"],[data-bp="x"],.x'); if (x) x.click(); else if (m) m.remove(); } catch (e) {} return r; });
ok('B17 📢 Post now opens the existing Put on bid portal panel for that lead (nothing posted by itself)', post.open, post);
await A.ev(() => window.scrollTo(0, 0));
ok('B18 no page errors, no dialogs', !errsOf(A).length && !(A.dialogs || []).length, errsOf(A));

console.log('C. owner, phone');
const P = await open(OWN, 'phone', true);
await toLeads(P);
await P.ev(async () => { await window._gcBidPost.jobs(true); await new Promise(z => setTimeout(z, 900)); });
r = await rowsOf(P);
ok('C1 phone: the plan-room bid says the owner (after the re-run), the overwritten lead says the owner', /Wesley Johnson/.test((r['LEADIN-a1'] || {}).who) && /Wesley Johnson/.test((r.LA2 || {}).who), { a1: r['LEADIN-a1'], la2: r.LA2 });
ok('C2 phone: stages follow the portal (Studio on portal, taken-off ones back)', /On Portal/.test((r.LA4 || {}).stage) && /Contacted/.test((r.LA3 || {}).stage) && /New Lead/.test((r.LA6 || {}).stage), { la3: r.LA3, la4: r.LA4, la6: r.LA6 });
await P.ev(() => window.scrollTo(0, 0));
await P.page().screenshot({ path: path.join(SHOTS, 'leadassign_phone.png') });
ok('C3 no page errors on the phone', !errsOf(P).length, errsOf(P));

for (const c of OPEN) { try { await c.close(); } catch (e) {} }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
