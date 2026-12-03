// test_PORTALFIX.mjs <build-dir> — patch PORTALFIX (a read-only check of the owner's Head Start jobs, 12/3).
//   A. server (node, custportal_world: in-memory Supabase / Resend, the REAL portal.js / portal-sign.js / pause.js):
//      · a 3 MB file kept in storage (ref), ticked for the portal and flagged only for size → shown (docShown / staffLiveDoc / the view);
//        an inline oversize file, or one waiting for another reason, still hidden;
//      · ⏸ data-entry mode: request-many answers held:true (mailed:false, nothing to Resend); the CRM wording is "Held …";
//      · the sign e-mail's button: #t=…&go=papers (&paper=<id> for one paper); portal.html scrolls to it.
//   B. the CRM (the offline harness_N.mjs, index.html):
//      · the 1 MB flag skips ref-stored files (an old size-only flag comes off), an inline one is still flagged;
//      · lead text ("this does have lead", notes list, pre-1978 Head Start) on; "no lead" / "lead-free" / "lead test negative" off;
//      · an older live job gets its hazard papers from the sweep (request-many with Lead 01 / 02); the gate flips a job back once;
//      · ZIP import folder rules (never / sub portal / owner portal / README), ↻ Re-check portal folders (preview → apply → Undo, a
//        hand-changed doc untouched); a held send → "Held …" toast, never "e-mailed"; no page errors.
// Made-up data only; nothing leaves the machine.
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const fn = n => require(path.join(build, 'netlify/functions', n));

/* ═════════ A. server ═════════ */
const W = await import(path.join(build, 'tools/tests/custportal_world.mjs'));
const S = W.S, PM = { authorization: 'Bearer good-pm' };
W.seedSample({ photos: 5, crmDocs: false }); W.resetCaches();
const C = fn('portal.js')._core, PS = fn('portal-sign.js')._ps, pauseLib = fn('_lib/pause.js');
const REF = 'sb:crm-files/' + 'a'.repeat(64) + '.pdf';
console.log('A1. the 1 MB flag never hides a stored file ticked for the portal');
{
  const big = { id: 'zd1', pid: S.pid, name: 'Survey report.pdf', cat: 'Reports', ref: REF, size: 3 * 1048576, portalShare: true, portalLive: true, portalLiveAt: '2026-12-01T10:00:00Z', uploadedAt: '2026-12-01T10:00:00Z', source: 'zip-import', oversize: true, needsReview: true, sizeBytes: 3 * 1048576 };
  ok(C.sizeOnlyReview(big) && !C.reviewHides(big) && C.docShown(big, S.pid, {}), 'a 3 MB ref-stored doc, ticked for the portal, flagged only for size → shown');
  ok(C.staffLiveDoc('d:zd1', big), 'staffLiveDoc: it is live at once (PORTALPOL) — the size flag does not hold it');
  const inl = Object.assign({}, big, { id: 'zd2', ref: '', data: 'data:application/pdf;base64,AAAA' });
  ok(C.reviewHides(inl) && !C.docShown(inl, S.pid, {}) && !C.staffLiveDoc('d:zd2', inl), 'an inline oversize doc (data in the job file) is still held for review');
  const qa = Object.assign({}, big, { id: 'zd3', source: 'quickadd', confirmed: false });
  const imp = Object.assign({}, big, { id: 'zd4', reviewWhy: 'import preview' });
  const unt = Object.assign({}, big, { id: 'zd5', portalShare: undefined });
  ok(!C.docShown(qa, S.pid, {}) && !C.docShown(imp, S.pid, {}), 'needsReview set for another reason (a quick-add waiting, an import preview flag) still hides it');
  ok(!C.sizeOnlyReview(unt), 'not ticked for the portal → the size-only exception does not apply');
  ok(!C.docShown(Object.assign({}, big, { deleted: true }), S.pid, {}), 'a deleted doc stays out');
  /* through the customer's view */
  const docs = W.get('projectDocs') || []; docs.push(Object.assign({}, big, { name: 'Head Start survey report.pdf' }), Object.assign({}, inl, { name: 'Inline big scan.pdf' })); W.put('projectDocs', docs); W.resetCaches();
  const v = (await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': S.link })).data;
  const t = JSON.stringify(v);
  ok(/Head Start survey report/.test(t), 'the customer\'s portal view lists the 3 MB stored survey report', Object.keys(v || {}));
  ok(!/Inline big scan/.test(t), '…and not the inline oversize one');
}
console.log('A2. ⏸ data-entry mode: held, never "e-mailed"');
{
  ok(typeof pauseLib.heldAnswer === 'function' && pauseLib.heldAnswer({ headers: { get: k => k === 'x-gc-paused' ? '1' : null } }) && !pauseLib.heldAnswer({ headers: { get: () => null } }), 'pause.heldAnswer reads the x-gc-paused mark');
  const r1 = W.storeFile(W.pdfOf('Lead 01', ['Lead disclosure']), 'pdf', 'application/pdf');
  const save = W.get('gc_automation_pause'); W.put('gc_automation_pause', { on: true }); try { pauseLib.reset(); } catch (e) {}
  W.RESEND.length = 0;
  const q = (await W.handlerCall('portal-sign', { action: 'request-many', projectId: S.pid, items: [{ refId: 'dl_gcb_lead_01', title: 'Lead 01', docRef: r1, docName: 'Lead 01.pdf' }] }, PM)).data;
  W.put('gc_automation_pause', save || { on: false }); try { pauseLib.reset(); } catch (e) {}
  ok(q.ok && q.made === 1 && q.held === true && q.mailed === false, 'request-many in data-entry mode → held:true, mailed:false (the paper is in the portal)', q);
  ok(/Held — ⏸ Data-entry mode is on/.test(q.say || '') && /Nothing is queued/.test(q.say) && !/e-mailed/.test(q.say), 'the server\'s wording is truthful: held, nothing queued (pause.js queues nothing)', q.say);
  ok(!W.RESEND.some(m => JSON.stringify(m).includes('review and sign') && !JSON.stringify(m).includes('paused')), 'nothing reached Resend as sent', W.RESEND.length);
  const PJ = fs.readFileSync(path.join(build, 'netlify/functions/_lib/pause.js'), 'utf8');
  ok(/nothing retries it later and nothing piles up/.test(PJ), 'pause.js: a skipped send is not queued for when the pause ends (so the CRM does not promise it)');
}
console.log('A3. the sign e-mail opens ✍️ Papers to sign');
{
  W.RESEND.length = 0;
  const r2 = W.storeFile(W.pdfOf('Asbestos 01', ['Asbestos']), 'pdf', 'application/pdf');
  const q = (await W.handlerCall('portal-sign', { action: 'request-many', projectId: S.pid, items: [{ refId: 'dl_gcb_asb_01', title: 'Asbestos 01', docRef: r2, docName: 'Asbestos 01.pdf' }] }, PM)).data;
  const m = W.RESEND.find(x => JSON.stringify(x).includes('review and sign'));
  const html = m ? (m.html || (typeof m.body === 'string' ? JSON.parse(m.body).html : '') || JSON.stringify(m)) : '';
  ok(q.ok && q.mailed === true && !q.held, 'not paused: mailed (as before)', q);
  ok(/#t=[A-Za-z0-9_-]{20,80}&amp;go=papers&amp;paper=[A-Za-z0-9_.:-]+/.test(html) || /#t=[A-Za-z0-9_-]{20,80}&go=papers&paper=/.test(html), 'the button: #t=<token>&go=papers&paper=<that request>', (html.match(/href="[^"]*#t=[^"]*"/) || [])[0]);
  ok(PS.papersHash('') === '&amp;go=papers' && PS.papersHash('ps_1') === '&amp;go=papers&amp;paper=ps_1', 'several papers → go=papers; one → that paper too');
  /* a single sign request (waits on ✅ Approvals): its e-mail html carries the same deep link after the placeholder */
  const r3 = W.storeFile(W.pdfOf('Change order 2', ['CO']), 'pdf', 'application/pdf');
  const one = (await W.handlerCall('portal-sign', { action: 'request', projectId: S.pid, kind: 'doc', refId: 'pfx_one', title: 'Site policy', docRef: r3, docName: 'Site policy.pdf' }, PM)).data;
  const aq = JSON.stringify(W.get('gc_approval_queue') || []);
  ok(one.ok && (one.queued || one.mailed || one.direct) && (!one.queued || /\{\{PORTAL_LINK\}\}&amp;go=papers&amp;paper=/.test(aq)), 'a single paper\'s e-mail (✅ Approvals) links to that paper', one);
  const PH = fs.readFileSync(path.join(build, 'portal.html'), 'utf8');
  ok(/function goPapers\(\)/.test(PH) && /go=papers/.test(PH) && /paper=\(/.test(PH) && /scrollIntoView/.test(PH), 'portal.html: go=papers opens on ✍️ Papers to sign, scrolled to the paper');
}

/* ═════════ B. the CRM (offline harness) ═════════ */
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const JSZIP_FILE = process.env.GC_JSZIP || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/jsz/package/dist/jszip.min.js';
const H = await import(pathToFileURL(HARNESS).href);
const JSZip = require(JSZIP_FILE);
const sleep = H.sleep;
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo PM', email: acct('Demo PM'), role: 'Project Manager', active: true }]);
const P = (id, name, client, address, po, extra) => Object.assign({ id, name, client, address, po, pm: 'Demo PM', status: 'Active', updatedAt: ago(1), createdAt: '2026-10-02T15:00:00Z', clientEmail: 'cust.' + id.toLowerCase() + '@example.com' }, extra || {});
H.cset('projects', [
  P('HS5', 'Phillips - CDI', 'Head Start', '505 Mock Blvd, Helena, AR 72342', 'H205', { scope: 'Replace ceilings in classrooms. This does have lead.' }),
  P('HS6', 'Brinkley - CDI', 'Head Start', '606 Sample Rd, Brinkley, AR 72021', 'H206', { yearBuilt: 1968, scope: 'Ceiling tiles' }),
  P('P7', 'Kitchen - Lead-free', 'Sample Owner', '707 Demo St, Memphis, TN', 'K707', { scope: 'No lead in this house; lead-free paint only. Lead test came back negative.' }),
  P('P8', 'Gate Job', 'Sample Owner 2', '808 Demo St, Memphis, TN', 'K808', { status: 'Approved', notes: [{ text: 'the trim does have lead paint' }] })]);
const big = { id: 'bd1', pid: 'HS5', name: 'Survey report.pdf', ref: 'sb:crm-files/' + 'b'.repeat(64) + '.pdf', size: 3 * 1048576, portalShare: true, portalLive: true, uploadedAt: ago(3), source: 'zip-import' };
const oldFlag = Object.assign({}, big, { id: 'bd2', name: 'Signed contract.pdf', ref: 'sb:crm-files/' + 'c'.repeat(64) + '.pdf', oversize: true, needsReview: true, sizeBytes: 2 * 1048576 });
const otherWhy = Object.assign({}, big, { id: 'bd3', name: 'Phone upload.pdf', ref: 'sb:crm-files/' + 'd'.repeat(64) + '.pdf', source: 'mobile', confirmed: false, needsReview: true, oversize: true });
const inline = { id: 'bd4', pid: 'HS5', name: 'Inline scan.pdf', size: 2 * 1048576, data: 'data:application/pdf;base64,' + 'A'.repeat(64) };
/* imported earlier (before PORTALFIX): stored paths that say what the folder wanted */
const zdoc = (id, name, zipPath, extra) => Object.assign({ id, pid: 'HS6', name, ref: 'sb:crm-files/' + id.padEnd(64, '0').slice(0, 64).replace(/[^0-9a-f]/g, 'e') + '.pdf', size: 2000, uploaded: '2026-11-30', uploadedAt: '2026-11-30T15:00:00Z', source: 'zip-import', zipBatch: 'zb1', zipPath }, extra || {});
const preDocs = [
  zdoc('z1', 'CO 3.pdf', 'Brinkley/Show in Owner Portal/CO 3.pdf', { portalShare: false, internal: true, portalNever: true, portalOffWhy: 'money paperwork' }),
  zdoc('z2', 'Pay App 2.pdf', 'Brinkley/Show in Owner Portal/Pay App 2.pdf', { portalShare: false, internal: true, portalNever: true, portalOffWhy: 'money paperwork' }),
  zdoc('z3', 'Drawings v1.pdf', 'Brinkley/Past Versions - do NOT show in any portal/Drawings v1.pdf', { portalShare: true, portalLive: true, portalLiveAt: '2026-11-30T15:00:00Z' }),
  zdoc('z4', 'Sub scope.pdf', 'Brinkley/Show in Sub Portal/Sub scope.pdf', { portalShare: false, internal: true, portalNever: true, portalOffWhy: 'sub paperwork' }),
  zdoc('z5', 'README.txt', 'Brinkley/README.txt', { portalShare: true, portalLive: true, portalLiveAt: '2026-11-30T15:00:00Z' }),
  zdoc('z6', 'CO 4.pdf', 'Brinkley/Show in Owner Portal/CO 4.pdf', { portalShare: false, portalLive: false, portalLiveAt: '2026-12-01T09:00:00Z', portalLiveBy: 'Nick Gray' }),   /* a person took it out by hand after */
  zdoc('z7', 'Plans.pdf', 'Brinkley/Plans.pdf', { portalShare: true, portalLive: true, portalLiveAt: '2026-11-30T15:00:00Z' })];
H.cset('projectDocs', [big, oldFlag, otherWhy, inline].concat(preDocs)); H.cset('schedule', []); H.cset('leads', []); H.cset('gc_automation_pause', { on: false });
/* portal-sign: record every request-many; answer "held" (the server's data-entry mode) */
const SIGN = [];
H.onFn('portal-sign', ({ body }) => { if (body && body.action === 'request-many') { SIGN.push(body); return { ok: true, made: (body.items || []).length, mailed: false, held: true, say: 'held' }; } return { ok: true, items: [] }; });

const OPEN = [];
try {
  const a = await H.computer('nick', { build }); OPEN.push(a);
  const ACAO = { 'access-control-allow-origin': '*' };
  await a.ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/jszip\/3\.10\.1\/jszip\.min\.js/, r => r.fulfill({ path: JSZIP_FILE, contentType: 'application/javascript', headers: ACAO }));
  await H.signIn(a, NICK, 9000);
  await H.waitFor(a, () => (window._crm && window._crm.projects || []).length >= 4 && !!window._gcZipImport && !!window._gcHazGate && !!window._gcFlagBigDocs, null, 45000);
  await sleep(1500);

  console.log('B1. the 1 MB flag');
  const fl = await a.ev(async () => { await window.idbSet('projectDocs', await window.idbGet('projectDocs') || window._crm.projectDocs); const n = await window._gcFlagBigDocs(); await new Promise(r => setTimeout(r, 1700)); const d = await window.idbGet('projectDocs'); const g = id => d.find(x => x.id === id) || {};
    return { n, big: [g('bd1').oversize, g('bd1').needsReview], old: [g('bd2').oversize, g('bd2').needsReview], other: [g('bd3').oversize, g('bd3').needsReview], inl: [g('bd4').oversize, g('bd4').needsReview, g('bd4').reviewWhy] }; });
  ok(!fl.big[0] && !fl.big[1], 'a 3 MB file kept in storage (ref) is not flagged oversize / needsReview', fl);
  ok(!fl.old[0] && !fl.old[1], 'an old size-only flag on a stored file comes off', fl);
  ok(!fl.other[0] && fl.other[1] === true, 'a stored file waiting for another reason (phone upload, confirmed:false) keeps needsReview', fl);
  ok(fl.inl[0] === true && fl.inl[1] === true && fl.inl[2] === 'size' && fl.n === 1, 'an inline 2 MB file is still flagged (reviewWhy size)', fl);

  console.log('B2. lead text');
  const ld = await a.ev(() => { const N = window._gcLeadNeed, K = window._gcDocKeys, P = id => window._crm.projects.find(p => p.id === id);
    const says = t => window._gcLeadSays(t);
    return { phil: N(P('HS5')), brk: N(P('HS6')), clean: N(P('P7')), gate: N(P('P8')),
      kPhil: K(P('HS5')), kBrk: K(P('HS6')), kClean: K(P('P7')), kGate: K(P('P8')),
      hz: [window._gcHazOf(P('HS5')).lead, window._gcHazOf(P('P7')).lead],
      yes: ['this does have lead', 'The house has lead', 'contains lead', 'lead present in trim', 'lead-based paint on doors', 'positive for lead', 'There is lead in the windows'].map(says),
      no: ['no lead', 'lead-free', 'lead free paint', 'lead test came back negative', 'does not have lead', "doesn't have lead", 'negative for lead', 'new lead from Angi', 'lead time 2 weeks', 'without any lead', 'lead negative'].map(says) }; });
  ok(ld.phil.lead && ld.phil.says && ld.phil.child, 'Phillips: "This does have lead." → lead (and child-occupied: Head Start)', ld.phil);
  ok(ld.kPhil.includes('gcb_lead_01') && ld.kPhil.includes('gcb_lead_02'), 'Phillips\' papers: Lead 01 + Lead 02', ld.kPhil);
  ok(ld.brk.lead && !ld.brk.says && ld.kBrk.includes('gcb_lead_01') && ld.kBrk.includes('gcb_lead_02'), 'a pre-1978 (1968) Head Start building with no lead words → Lead 01 + 02', ld.kBrk);
  ok(!ld.clean.lead && !ld.kClean.some(x => /lead/.test(x)) && ld.hz[1] === false, '"No lead … lead-free … test came back negative" → no lead papers (no false yes)', ld.kClean);
  ok(ld.kGate.includes('gcb_lead_01') && ld.hz[0] === true, 'the notes LIST ([{text}]) is read too; _gcHazOf agrees', ld.kGate);
  ok(ld.yes.every(Boolean), 'positive phrases read as lead', ld.yes);
  ok(ld.no.every(x => !x), 'negatives / sales leads / lead time never read as lead', ld.no);

  console.log('B3. the sweep (older live jobs) and the gate');
  const hz = await a.ev(async () => { const G = window._gcHazGate; const out = {}; for (const id of ['HS5', 'HS6', 'P7', 'P8']) out[id] = await G.needed(id); return out; });
  ok(hz.HS5.includes('gcb_lead_01') && hz.HS5.includes('gcb_lead_02') && !hz.P7.length, 'hazard papers needed: Phillips (Lead 01 / 02), none on the lead-free kitchen', hz);
  SIGN.length = 0;
  const sw0 = await a.ev(() => window._crm.projects.filter(p => p.id === 'HS5').map(p => p.createdAt)[0]);
  await a.ev(() => window._gcHazGate.sweep(true));
  await H.waitFor(a, n => window.__x || false, null, 100);
  const t0 = Date.now(); while (Date.now() - t0 < 30000 && !SIGN.some(b => b.projectId === 'HS5')) await sleep(300);
  const hs5 = SIGN.find(b => b.projectId === 'HS5');
  ok(sw0 < '2026-11-09' && hs5 && hs5.items.some(x => x.refId === 'dl_gcb_lead_01') && hs5.items.some(x => x.refId === 'dl_gcb_lead_02') && hs5.attach === true, 'the sweep sends an OLD job (created 10/02) its hazard papers: Lead 01 + Lead 02, attached', hs5 && hs5.items.map(x => x.refId));
  ok(!SIGN.some(b => b.projectId === 'P7'), 'nothing for the lead-free kitchen (no hazard papers needed)');
  ok(hs5 && hs5.items.every(x => /lead|asb|mold/.test(x.refId)), 'an older job gets ONLY the hazard papers (hazOnly)', hs5 && hs5.items.map(x => x.refId));
  /* paused (⏸ on the CRM side) → the sweep sends nothing */
  const paused = await a.ev(() => { const st0 = window._gcPause && window._gcPause.state; if (!window._gcPause) return 'no pause'; window._gcPause.state = () => ({ paused: true }); window.__pfxRestore = st0; return 'ok'; });
  const nSign = SIGN.length; await a.ev(() => window._gcHazGate.sweep(true)); await sleep(2500);
  ok(paused === 'ok' && SIGN.length === nSign, 'data-entry mode on → the sweep sends nothing (the pause gate)', { paused, n: SIGN.length - nSign });
  await a.ev(() => { window._gcPause.state = window.__pfxRestore; });
  /* the gate: P8 (Approved, lead papers not given) → someone sets Active → back to Approved ONCE; Active again → stays, the blocker shows */
  { const t1 = Date.now(); while (Date.now() - t1 < 20000 && !SIGN.some(b => b.projectId === 'P8')) await sleep(300); await sleep(1500); }
  ok(SIGN.some(b => b.projectId === 'P8' && b.items.some(x => x.refId === 'dl_gcb_lead_01')), 'the notes-list lead job (older, Approved) got Lead 01 from the sweep too');
  /* for the gate: P8's papers not in hand (as if never sent) */
  await a.ev(() => { const f = L => L.map(p => p.id === 'P8' ? Object.assign({}, p, { docAuto: {} }) : p); if (window._setProjects) window._setProjects(f); window._crm.projects = f(window._crm.projects); });
  await sleep(500);
  await a.ev(async () => { await window._gcHazGate.needed('P8'); window._gcHazGate.gate(); });
  const setSt = st => a.ev(st => { const f = L => L.map(p => p.id === 'P8' ? Object.assign({}, p, { status: st }) : p); if (window._setProjects) window._setProjects(f); window._crm.projects = f(window._crm.projects); }, st);
  const stOf = () => a.ev(() => { const p = window._crm.projects.find(x => x.id === 'P8'); return { st: p.status, hg: p.hazGate || null, log: (p.statusLog || []).filter(x => x.by === 'gate').length }; });
  await setSt('Active'); await sleep(200); await a.ev(() => window._gcHazGate.gate()); await sleep(600);
  let g1 = await stOf();
  ok(/approved/i.test(g1.st) && g1.log === 1 && g1.hg && g1.hg.flipped, 'first time: the gate puts the job back to Approved (once, logged)', g1);
  for (let i = 0; i < 6; i++) { await setSt('Active'); await sleep(150); await a.ev(() => window._gcHazGate.gate()); await sleep(250); }
  await sleep(2500);
  let g2 = await stOf();
  ok(/active/i.test(g2.st) && g2.log === 1 && g2.hg && g2.hg.held, 'set Active again and again: no more flips (still 1) — the status stays, the blocker is on the job', g2);
  const dlg = a.dialogs.filter(d => /cannot be/.test(d.message));
  ok(!dlg.length, 'no blocking alert box from the gate', dlg);

  console.log('B4. held, never "e-mailed" (the job card button)');
  const toastTxt = await a.ev(async () => {
    const seen = []; const mo = new MutationObserver(() => { const t = document.body.innerText; if (/Held — ⏸|e-mailed/.test(t)) seen.push(t.match(/[^\n]*(Held — ⏸|e-mailed)[^\n]*/)[0]); }); mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    const box = document.createElement('div'); box.id = 'gc-da'; box.setAttribute('data-pid', 'P7'); box.innerHTML = '<button type="button" data-da-one="gcb_mold">x</button>'; document.body.appendChild(box);
    box.querySelector('button').click();
    for (let i = 0; i < 60 && !seen.length; i++) await new Promise(r => setTimeout(r, 250));
    mo.disconnect(); box.remove(); return seen;
  });
  ok(toastTxt.length && toastTxt.some(t => /Held — ⏸ Data-entry mode is on/.test(t)) && !toastTxt.some(t => /— e-mailed/.test(t)), 'a held send: the toast says "Held — ⏸ Data-entry mode is on …", never "e-mailed"', toastTxt);

  console.log('B5. ZIP import: folder instructions');
  const fr = await a.ev(() => { const F = window._gcZipImport.folderRule; return {
    never: F('Brinkley/Past Versions - do NOT show in any portal/Drawings v1.pdf').rule, notfor: F('X/Not for portal/a.pdf').rule, past: F('X/past versions/a.pdf').rule,
    subs: F('Brinkley/Show in Sub Portal/Sub scope.pdf').rule, owner: F('Brinkley/Show in Owner Portal/CO 3.pdf').rule, owner2: F('Owner Portal/Pay App 2.pdf').rule,
    ownerW9: F('Show in Owner Portal/W-9 Sample Drywall.pdf').rule, readme: F('Brinkley/README.txt').rule, index: F('Brinkley/index.txt').rule, plain: F('Brinkley/Plans.pdf').rule,
    neverWins: F('Show in Owner Portal/old versions/CO 1.pdf').rule }; });
  ok(fr.never === 'never' && fr.notfor === 'never' && fr.past === 'never' && fr.neverWins === 'never', '"do NOT show in any portal" / "Not for portal" / "past versions" → never (wins over an owner folder above)', fr);
  ok(fr.subs === 'subs' && fr.owner === 'owner' && fr.owner2 === 'owner', '"Show in Sub Portal" → subs; "Show in Owner Portal" / "Owner Portal" → owner', fr);
  ok(fr.ownerW9 === '' && fr.readme === 'readme' && fr.index === 'readme' && fr.plain === '', 'a W-9 in an owner folder is not shown (file-name rule keeps it out); README / index .txt → never', fr);
  /* a real ZIP through the sheet */
  const pdf = t => Buffer.from('%PDF-1.4\n% ' + t + '\n%%EOF\n', 'latin1');
  const z = new JSZip();
  z.file('606 Sample Rd/Show in Owner Portal/Change Order 5.pdf', pdf('co'));
  z.file('606 Sample Rd/Show in Owner Portal/Pay Application 3.pdf', pdf('pa'));
  z.file('606 Sample Rd/Show in Sub Portal/Drywall scope.pdf', pdf('scope'));
  z.file('606 Sample Rd/Past Versions - do NOT show in any portal/Contract v1.pdf', pdf('c1'));
  z.file('606 Sample Rd/README.txt', Buffer.from('folders explained'));
  const ZB = await z.generateAsync({ type: 'nodebuffer' });
  await a.ev(() => window._gcZipImport.open());
  await a.page().setInputFiles('#gczi-ov [data-zi-in="files"]', { name: 'brinkley.zip', mimeType: 'application/zip', buffer: ZB });
  const ZS = await H.waitFor(a, () => { const s = window._gcZipImport.state(); return s && s.rows.length === 5 && !document.querySelector('#gczi-ov [data-zi="msg"]').textContent ? s : null; }, null, 20000);
  const row = n => (ZS && ZS.rows.find(r => r.name === n)) || {};
  ok(row('Change Order 5.pdf').portal === true && row('Pay Application 3.pdf').portal === true && row('Change Order 5.pdf').portalRule === 'owner', 'preview: change order + pay application in "Show in Owner Portal" → ☑ customer portal (folder beats the money rule)', ZS && ZS.rows.map(r => [r.name, r.portal, r.portalRule, r.portalWhy]));
  ok(row('Drywall scope.pdf').portal === false && row('Drywall scope.pdf').subs === true && !row('Drywall scope.pdf').portalWhy, 'preview: "Show in Sub Portal" → subs, not internal, not the customer', row('Drywall scope.pdf'));
  ok(row('Contract v1.pdf').portal === false && row('Contract v1.pdf').portalRule === 'never' && row('README.txt').portal === false && row('README.txt').portalRule === 'readme', 'preview: past versions + README → no portal', [row('Contract v1.pdf'), row('README.txt')]);
  const dis = await a.ev(() => [...document.querySelectorAll('#gczi-ov [data-zi-portal]')].filter(x => x.disabled).length);
  ok(dis === 2, 'their customer-portal boxes cannot be ticked (2 disabled)', dis);
  await a.ev(() => { const sel = document.querySelector('#gczi-ov [data-zi="mode"]'); sel.value = 'HS6'; sel.dispatchEvent(new Event('change')); });
  await sleep(400);
  await a.ev(() => document.querySelector('#gczi-ov [data-zi="go"]').click());
  await H.waitFor(a, () => window._gcZipImport.state().done, null, 60000); await sleep(1800);
  const zd = await a.ev(async () => ((await window.idbGet('projectDocs')) || []).filter(d => d.source === 'zip-import' && d.pid === 'HS6' && d.zipBatch !== 'zb1'));
  const zg = n => zd.find(d => d.name === n) || {};
  ok(zg('Change Order 5.pdf').portalShare === true && zg('Pay Application 3.pdf').portalShare === true && !zg('Pay Application 3.pdf').internal, 'imported: the owner-folder CO + pay app are customer-visible', zd.map(d => [d.name, d.portalShare, d.internal, d.shareSubs]));
  const ds = zg('Drywall scope.pdf');
  ok(ds.portalShare === false && ds.shareSubs === true && ds.hideFromCustomer === true && !ds.internal && !ds.portalNever, 'imported: the sub-folder scope → shareSubs (sub-visible), never the customer, not internal', ds);
  const cv = zg('Contract v1.pdf'), rm = zg('README.txt');
  ok(cv.portalShare === false && cv.portalNever === true && cv.hideFromSubs === true && !cv.shareSubs && rm.portalNever === true && rm.hideFromSubs === true, 'imported: past versions + README → never in any portal (customer or sub)', [cv, rm]);
  ok(zd.every(d => d.zipPortal && typeof d.zipPortal === 'object'), 'each import keeps what it set (zipPortal) — later hand changes are told apart');
  await a.ev(() => { const o = document.getElementById('gczi-ov'); if (o) o.remove(); });

  console.log('B6. ↻ Re-check portal folders (already-imported docs)');
  const R = await a.ev(async () => { const all = await window.idbGet('projectDocs'); const p = window._gcZipImport.recheck.plan(all, 'HS6'); return { ch: p.changes.map(c => [c.id, c.rule]), hand: p.hand.map(x => x.id), same: p.same }; });
  const chIds = R.ch.map(c => c[0]);
  ok(['z1', 'z2', 'z3', 'z4', 'z5'].every(id => chIds.includes(id)) && !chIds.includes('z7'), 'preview: CO + pay app (owner), drawings v1 (past versions), sub scope (sub portal), README → changes; plain plans untouched', R);
  ok(R.hand.includes('z6') && !chIds.includes('z6'), 'a doc a person changed by hand after the import (CO 4 taken out) is left alone', R);
  /* the button on the job's Files & Docs + the sheet */
  await a.ev(() => { window._gcOpenProject = { id: 'HS6' }; try { sessionStorage.setItem('grayco_subtab', 'projfiles'); } catch (e) {}
    if (!document.querySelector('main')) document.body.appendChild(document.createElement('main'));
    const m = document.querySelector('main'), st = document.createElement('div'); st.id = 'pfx-strip'; st.innerHTML = '<button>Files & Docs (7/7)</button>'; m.appendChild(st);
    window._gcZipImport.recheck.paint(); });
  const btn = await a.ev(() => { const b = document.querySelector('#gczi-rcbar [data-rc-open]'); return b ? b.textContent : null; });
  ok(btn === '↻ Re-check portal folders', 'the job\'s Files & Docs shows "↻ Re-check portal folders" (staff)', btn);
  await a.ev(() => document.querySelector('#gczi-rcbar [data-rc-open]').click());
  const sheet = await H.waitFor(a, () => { const o = document.getElementById('gczi-rc'); return o && o.querySelector('[data-rc-go]') ? o.innerText : null; }, null, 8000);
  ok(sheet && /Apply 5 changes/.test(sheet) && /Left alone/.test(sheet) && /CO 4\.pdf/.test(sheet), 'the sheet previews the 5 changes and names the hand-changed doc it leaves alone', sheet && sheet.slice(0, 400));
  const before = await a.ev(async () => JSON.stringify(((await window.idbGet('projectDocs')) || []).filter(d => d.pid === 'HS6' && d.zipBatch === 'zb1')));
  ok(/"id":"z1"[^}]*"portalShare":false/.test(before), 'nothing changed before Apply');
  await a.ev(() => document.querySelector('#gczi-rc [data-rc-go]').click());
  await H.waitFor(a, () => document.querySelector('#gczi-rc [data-rc-undo]'), null, 8000); await sleep(1800);
  const after = await a.ev(async () => { const g = {}; ((await window.idbGet('projectDocs')) || []).forEach(d => { if (d.zipBatch === 'zb1') g[d.id] = d; }); return g; });
  ok(after.z1.portalShare === true && after.z2.portalShare === true && !after.z1.internal && !after.z2.portalNever, 'applied: CO 3 + Pay App 2 now customer-visible', [after.z1, after.z2]);
  ok(after.z3.portalShare === false && after.z3.portalNever === true && after.z3.hideFromSubs === true && after.z5.portalNever === true, 'applied: drawings v1 + README out of every portal', [after.z3, after.z5]);
  ok(after.z4.shareSubs === true && after.z4.hideFromCustomer === true && after.z4.portalShare === false && !after.z4.internal, 'applied: the sub scope → sub portal only', after.z4);
  ok(after.z6.portalShare === false && !after.z6.portalRecheck && after.z7.portalShare === true && !after.z7.portalRecheck, 'the hand-changed doc and the plain plans are untouched', [after.z6, after.z7]);
  await a.ev(() => document.querySelector('#gczi-rc [data-rc-undo]').click());
  await H.waitFor(a, () => /Undone/.test((document.querySelector('#gczi-rc [data-rc-msg]') || {}).textContent || ''), null, 8000); await sleep(1800);
  const und = await a.ev(async () => { const g = {}; ((await window.idbGet('projectDocs')) || []).forEach(d => { if (d.zipBatch === 'zb1') g[d.id] = d; }); return g; });
  ok(und.z1.portalShare === false && und.z1.internal === true && und.z3.portalShare === true && !und.z3.portalNever && und.z4.internal === true && !und.z4.shareSubs && und.z5.portalShare === true, '↩ Undo: every changed doc back as before', [und.z1, und.z3, und.z4, und.z5].map(d => [d.id, d.portalShare, d.internal, d.portalNever, d.shareSubs]));
  const rcPlan2 = await a.ev(async () => window._gcZipImport.recheck.plan(await window.idbGet('projectDocs'), 'HS6').changes.length);
  ok(rcPlan2 === 5, 'after Undo the re-check offers the same 5 again (a person decides)', rcPlan2);

  console.log('B7. page errors');
  const errs = a.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed|net::ERR/.test(e));
  ok(!errs.length, 'no page errors', errs);
  const dl = a.dialogs.filter(d => d.type === 'alert');
  ok(!dl.length, 'no blocking alert boxes', dl);
} finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } }
/* ═════════ C. ✍️ Papers to sign (N) on the customer's job page (owner request, 12/3) ═════════ */
console.log('C1. server: the to-sign counts, the job switcher, the push on a new paper');
{
  W.resetCaches();
  const reqs = W.get('gc_sign_requests') || [];
  const n0 = (await PS.toSignCounts([S.pid]))[S.pid];
  const mine = reqs.filter(x => x.pid === S.pid && x.status === 'pending');
  ok(typeof n0 === 'number' && n0 >= 1 && n0 <= mine.length, 'toSignCounts: the job\'s pending papers the customer can see', { n0, pending: mine.map(x => x.id) });
  /* a replaced (older) version and a signed one do not count */
  reqs.push({ id: 'pfx_signed', pid: S.pid, kind: 'doc', refId: 'pfx_s', title: 'Already signed', status: 'signed', createdAt: '2026-11-01T15:00:00Z', signed: { at: '2026-11-02T15:00:00Z', name: 'Sample Customer' } });
  W.put('gc_sign_requests', reqs); W.resetCaches();
  ok((await PS.toSignCounts([S.pid]))[S.pid] === n0, 'a signed paper is not counted');
  ok(JSON.stringify(await PS.toSignCounts(['NOPE123'])) === '{"NOPE123":0}', 'a job that is not in the CRM → 0');
  const sin = await W.handlerCall('portal-access', { action: 'signin-password', email: S.customer.email, password: 'Sample' });
  const cj = sin.data.session ? (await W.handlerCall('portal-access', { action: 'c-jobs' }, { 'x-portal-session': sin.data.session })).data : {};
  const j = (cj.jobs || []).find(x => x.id === S.pid);
  ok(j && j.toSign === n0, 'c-jobs: each job carries toSign (the job switcher\'s ✍️ badge)', cj);
  /* the push on a new paper: the existing customer-app path only, never weekends / overnight / ⏸ / with the automation off */
  const CAPP = fn('_lib/capp.js');
  ok(CAPP.PUSH_KINDS ? !!CAPP.PUSH_KINDS.sign_request : /sign_request:/.test(fs.readFileSync(path.join(build, 'netlify/functions/_lib/capp.js'), 'utf8')), 'capp.js knows the kind sign_request (Home section)');
  const SAT = '2026-12-05T18:00:00Z', THU_NOON = '2026-12-03T18:00:00Z', THU_2AM = '2026-12-03T08:00:00Z';
  ok(PS.centralWeekday(Date.parse(THU_NOON)) && !PS.centralWeekday(Date.parse(SAT)) && !PS.centralWeekday(Date.parse('2026-12-06T03:00:00Z')), 'centralWeekday: Thursday yes; Saturday and Saturday night (Central) no');
  ok((await PS.pushSignNew(S.pid, ['x'], { now: SAT })).skipped === 'weekend', 'Saturday → no push (the no-weekend rule)');
  ok((await PS.pushSignNew(S.pid, ['x'], { now: THU_2AM })).skipped === 'quiet hours', '2 AM Central → no push (and nothing held to land later)');
  const save = W.get('gc_automation_pause'); W.put('gc_automation_pause', { on: true }); try { pauseLib.reset(); } catch (e) {}
  const pz = await PS.pushSignNew(S.pid, ['x'], { now: THU_NOON });
  W.put('gc_automation_pause', save || { on: false }); try { pauseLib.reset(); } catch (e) {}
  ok(pz.skipped === 'paused', '⏸ data-entry mode → no push', pz);
  const AUTO = path.join(build, 'netlify/functions/_lib/automations.js');
  const fresh = () => { delete require.cache[require.resolve(AUTO)]; };
  W.put('gc_automations', { customer_app_push: false }); fresh();
  ok((await PS.pushSignNew(S.pid, ['x'], { now: THU_NOON })).skipped === 'automation off', 'the "Customer app pushes" automation off → no push');
  W.put('gc_automations', { customer_app_push: true }); fresh();
  const on = await PS.pushSignNew(S.pid, ['x'], { now: THU_NOON });
  ok(on && on.skipped !== 'weekend' && on.skipped !== 'quiet hours' && on.skipped !== 'paused' && on.skipped !== 'automation off', 'a weekday, daytime, not paused, automation on → handed to the customer-app push (capp.onPublished: consent / keys decide)', on);
  W.put('gc_automations', {}); fresh();
  const PSJ = fs.readFileSync(path.join(build, 'netlify/functions/portal-sign.js'), 'utf8');
  ok(/pushSignNew\(pid, made\.map/.test(PSJ) || /pushSignNew\(pid,/.test(PSJ), 'request-many calls the push after making new papers (no new e-mail path)');
}

console.log('C2. the portal page: the card, Sign now, badges, the notice, go=papers, the staff preview, all signed');
{
  W.resetCaches();
  const srv = await W.startServer(), browser = await W.launch();
  const errs = [];
  const watchPg = pg => { pg.on('pageerror', e => errs.push(String(e && e.message))); pg.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss().catch(() => {}); }); };
  try {
    const want = (await PS.toSignCounts([S.pid]))[S.pid];
    const reqs0 = (W.get('gc_sign_requests') || []).filter(x => x.pid === S.pid && x.status === 'pending');
    const ctx = await W.context(browser, 'desktop'), pg = await ctx.newPage(); watchPg(pg);
    await pg.goto(srv.ORIGIN + '/#t=' + S.link); await pg.waitForSelector('#gcesign .es-row', { timeout: 20000 });
    const head = await pg.textContent('#gcesign-h');
    ok(head === '✍️ Papers to sign (' + want + ')', 'the card: "✍️ Papers to sign (N)"', head);
    const order = await pg.evaluate(() => { const c = document.getElementById('gcesign'), r = document.getElementById('gcpr-card'); return { c: !!c, r: !!r, above: !!(c && r && (c.compareDocumentPosition(r) & 4)) }; });
    const order2 = await pg.waitForFunction(() => { const c = document.getElementById('gcesign'), r = document.getElementById('gcpr-card'); return !!(c && r && (c.compareDocumentPosition(r) & 4)); }, null, { timeout: 10000 }).then(() => true).catch(() => false);
    ok(order2, 'above "➕ Request a change"', order);
    const rows = await pg.$$eval('#gcesign .es-row [data-sign-now]', b => b.map(x => ({ id: x.getAttribute('data-sign-now'), dis: x.disabled, t: x.textContent })));
    ok(rows.length === want && rows.every(r => r.t === 'Sign now' && !r.dis), 'one "Sign now" per waiting paper', rows);
    const tb = await pg.evaluate(() => { const b = document.getElementById('gcesign-tabbadge'); return b ? b.textContent : null; });
    ok(tb === '✍️ ' + want, 'the Home tab shows a ✍️ N badge', tb);
    const nt = await pg.evaluate(() => { const n = document.getElementById('gcesign-notice'); return n ? n.textContent : ''; });
    ok(new RegExp('You have ' + want + ' papers? to sign').test(nt), 'on sign-in: "You have N papers to sign" (in the page, closable — no pop-up)', nt);
    const first = rows[0] && rows[0].id;
    await pg.click('#gcesign [data-sign-now="' + first + '"]');
    await pg.waitForTimeout(300);
    const sn = await pg.evaluate(id => { const el = document.querySelector('#gcesign-todo .es-item[data-id="' + id + '"]'); const a = document.activeElement; return { hl: !!(el && el.classList.contains('es-hl')), focus: !!(a && el && el.contains(a) && a.matches('input.sel-name')) }; }, first);
    ok(sn.hl && sn.focus, 'Sign now → that paper\'s signing box (the existing flow), highlighted, name box ready', sn);
    await pg.click('#gcesign-notice button[aria-label="Close"]');
    ok(!(await pg.$('#gcesign-notice')), 'the notice closes');
    await ctx.close();
    /* &go=papers&paper=<id> → scrolled to + highlighted */
    const last = rows[rows.length - 1] && rows[rows.length - 1].id;
    const ctx2 = await W.context(browser, 'phone'), pg2 = await ctx2.newPage(); watchPg(pg2);
    await pg2.goto(srv.ORIGIN + '/#t=' + S.link + '&go=papers&paper=' + last);
    await pg2.waitForSelector('#gcesign .es-row', { timeout: 20000 });
    const hlSeen = await pg2.waitForFunction(id => { const el = document.querySelector('#gcesign-todo .es-item[data-id="' + id + '"]'); return !!(el && el.classList.contains('es-hl')); }, last, { timeout: 8000 }).then(() => true).catch(() => false);
    const g0 = await pg2.waitForFunction(id => { const el = document.querySelector('#gcesign-todo .es-item[data-id="' + id + '"]'); const r = el && el.getBoundingClientRect(); return r && r.top >= -5 && r.top < innerHeight ? { top: Math.round(r.top), vh: innerHeight } : null; }, last, { timeout: 6000 }).then(h => h.jsonValue()).catch(() => null);
    const g = hlSeen && g0;
    ok(g && g.top < g.vh, 'go=papers&paper=<id> (the sign e-mail\'s button) → that paper, scrolled into view and highlighted', g);
    const noScroll = await pg2.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    ok(noScroll, 'phone: no sideways scrolling');
    await ctx2.close();
    /* the job switcher: ✍️ N on each job; the jobbar's "All projects" shows the other jobs' count */
    const sin = await W.handlerCall('portal-access', { action: 'signin-password', email: S.customer.email, password: 'Sample' });
    const ctx3 = await W.context(browser, 'desktop');
    await ctx3.addInitScript(t => { try { localStorage.setItem('gc_portal_s', t); } catch (e) {} }, sin.data.session);
    await ctx3.route('**/.netlify/functions/portal-access', async r => {
      const b = JSON.parse(r.request().postData() || '{}');
      if (b.action !== 'c-jobs') return r.continue();
      const hd = r.request().headers(), d = (await W.handlerCall('portal-access', b, { 'x-portal-session': hd['x-portal-session'] || '', 'x-portal-token': hd['x-portal-token'] || '' })).data;
      if (d && d.jobs) d.jobs.push({ id: 'PFXOTHER', name: 'Second job (made up)', address: '9 Test Ave', unread: 0, questions: 0, toSign: 2 });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(d) });
    });
    const pg3 = await ctx3.newPage(); watchPg(pg3);
    await pg3.goto(srv.ORIGIN + '/'); await pg3.waitForSelector('.jobrow', { timeout: 20000 });
    const pk = await pg3.evaluate(() => ({ badges: Array.from(document.querySelectorAll('.jobrow .badge.sign')).map(b => b.textContent), note: (document.getElementById('gcesign-notice') || {}).textContent || '' }));
    ok(pk.badges.includes('✍️ 2') && pk.badges.includes('✍️ ' + want), 'the job switcher: ✍️ N on each job with papers to sign', pk);
    ok(new RegExp('You have ' + (want + 2) + ' papers to sign').test(pk.note), 'portal home (the job list): "You have N papers to sign" across the jobs', pk.note);
    await pg3.evaluate(pid => { const b = Array.from(document.querySelectorAll('.jobrow')).find(x => x.textContent.includes('Sample') || x.getAttribute('data-id') === pid) || document.querySelector('.jobrow'); b.click(); }, S.pid);
    const ab = await pg3.waitForFunction(() => { const b = document.querySelector('#allJobs .badge.sign'); return b ? b.textContent : null; }, null, { timeout: 15000 }).then(h => h.jsonValue()).catch(() => null);
    ok(ab === '✍️ 2' || ab === '✍️ ' + want, 'in a job: "All projects" shows ✍️ N for the other jobs', ab);
    await ctx3.close();
    /* staff preview (#cp=): the card read only, Sign now off */
    const pv = await W.handlerCall('portal-access', { action: 's-cust-preview', projectId: S.pid }, { authorization: 'Bearer good-admin' });
    if (pv.data && pv.data.url) {
      const ctx4 = await W.context(browser, 'desktop'), pg4 = await ctx4.newPage(); watchPg(pg4);
      await pg4.goto(srv.ORIGIN + '/' + pv.data.url.slice(pv.data.url.indexOf('#')));
      await pg4.waitForSelector('#gcesign .es-row', { timeout: 20000 });
      const p4 = await pg4.evaluate(() => ({ h: document.getElementById('gcesign-h').textContent, now: Array.from(document.querySelectorAll('#gcesign [data-sign-now]')).map(b => b.disabled), sign: Array.from(document.querySelectorAll('#gcesign .es-sign')).map(b => b.disabled), txt: document.getElementById('gcesign').textContent }));
      ok(/Papers to sign \(\d+\)/.test(p4.h) && p4.now.length && p4.now.every(Boolean) && p4.sign.every(Boolean) && /Preview — only the customer can sign/.test(p4.txt), 'staff preview (#cp=): the same card, read only — Sign now and Sign are off', p4);
      await ctx4.close();
    } else ok(false, 'staff preview link', pv);
    /* all signed → "✓ All papers signed" + the signed copies */
    const L = { 'x-portal-token': S.link };
    for (const r of reqs0) {
      const q = await W.handlerCall('portal-sign', { action: 'sign', id: r.id, name: 'Sample Customer', agree: true, esignConsent: { agree: true, version: 'v1', at: new Date().toISOString() }, strokes: [[[10, 10], [60, 50], [120, 20]]] }, L);
      if (!q.data.ok) console.log('    (sign ' + r.id + ': ' + JSON.stringify(q.data).slice(0, 160) + ')');
    }
    W.resetCaches();
    ok((await PS.toSignCounts([S.pid]))[S.pid] === 0, 'every paper signed → 0 to sign');
    const ctx5 = await W.context(browser, 'desktop'), pg5 = await ctx5.newPage(); watchPg(pg5);
    await pg5.goto(srv.ORIGIN + '/#t=' + S.link); await pg5.waitForSelector('#gcesign-allok', { timeout: 20000 });
    const p5 = await pg5.evaluate(() => ({ h: document.getElementById('gcesign-h').textContent, links: Array.from(document.querySelectorAll('#gcesign-allok a[data-signed-copy]')).map(a => a.getAttribute('href')), det: !!document.querySelector('details#gcesign-done'), badge: !!document.getElementById('gcesign-tabbadge'), notice: !!document.getElementById('gcesign-notice'), rows: document.querySelectorAll('#gcesign .es-row').length }));
    ok(p5.h === '✓ All papers signed' && p5.links.length >= 1 && p5.links.every(u => /^https:\/\//.test(u)) && p5.det && !p5.rows, 'all signed → "✓ All papers signed" with links to the signed copies (the papers folded away)', p5);
    ok(!p5.badge && !p5.notice, '…no badge, no notice', p5);
    await ctx5.close();
    /* sub papers never reach the customer's card */
    const v = (await W.handlerCall('portal-sign', { action: 'view' }, L)).data;
    ok(!JSON.stringify(v).includes(S.sub) && !JSON.stringify(v).includes(String(S.subPrice)), 'the customer\'s papers never include the sub\'s', (v.items || []).map(x => x.title));
    const E = errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed|net::ERR/.test(e));
    ok(!E.length, 'no page errors, no pop-ups', E);
  } finally { try { await browser.close(); } catch (e) {} try { await srv.close(); } catch (e) {} }
}
console.log('\nPORTALFIX: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
