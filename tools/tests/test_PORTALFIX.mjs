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
//   C. ✍️ Papers to sign (N) on the customer's job page (PORTALFIX2): counts, c-jobs toSign, the push on a new paper (no weekend / night /
//      ⏸ / automation off), the card, Sign now, badges, the sign-in notice, go=papers, the read-only #cp= preview, all signed.
//   D. the document list (PORTALFIX3): sections, clean titles + the job line, 1-2-3, one sign badge, no index / unsorted, the
//      signed-together version only, 🎨 material choices, custom categories, no empty section; B8: the CRM's "📄 Portal documents".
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
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const JSZIP_FILE = process.env.GC_JSZIP || [path.join(process.cwd(), 'node_modules/jszip'), '/opt/node22/lib/node_modules/jszip', '/opt/node-tools/node_modules/jszip'].find(p => fs.existsSync(p)) || 'jszip';   /* an installed jszip, not an old session folder */
const H = await import(pathToFileURL(HARNESS).href);
const JSZip = require(JSZIP_FILE);
const JSZIP_JS = fs.statSync(require.resolve(JSZIP_FILE)).isFile() && fs.existsSync(path.join(path.dirname(require.resolve(JSZIP_FILE)), '..', 'dist', 'jszip.min.js')) ? path.join(path.dirname(require.resolve(JSZIP_FILE)), '..', 'dist', 'jszip.min.js') : require.resolve(JSZIP_FILE);   /* the browser build file (the package folder is not a file) */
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
  await a.ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/jszip\/3\.10\.1\/jszip\.min\.js/, r => r.fulfill({ path: JSZIP_JS, contentType: 'application/javascript', headers: ACAO }));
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

  console.log('B8. 📄 Portal documents on the job (PORTALFIX3): the same numbers, "⋯" Portal section, More ▸ 🎨 Add material choices; the index rule');
  ok(await a.ev(() => !!window.GCPortalSec && window._gcZipImport.folderRule('Brinkley/00 Index - Read First.pdf', '00 Index - Read First.pdf').rule === 'readme'), 'ZIP import: "00 Index - Read First.pdf" is never portal-visible (index rule)');
  H.onFn('portal', ({ body }) => body && body.action === 'portal-docs' ? { ok: true, sections: [], docs: [
    { n: 1, id: 'z1', section: 'contract', title: 'Contract', sub: 'Head Start 6 · PO 1006 · 6 Test St, Brinkley AR', date: '2026-11-30', file: 'GrayCo_Contract.pdf', sign: { state: 'signed', at: '2026-11-30', by: ['customer', 'GrayCo'] } },
    { n: 2, id: 'z7', section: 'safety', title: 'Asbestos Abatement Notice', sub: 'Head Start 6 · PO 1006 · 6 Test St, Brinkley AR', date: '2026-11-30', file: '08_GrayCo_Asbestos_Abatement_Notice.pdf', sign: { state: 'needs' } }] } : { ok: true });
  await a.ev(() => window._gcZipImport.portalDocs.paint());
  const pd0 = await a.ev(() => { const h = document.getElementById('gcpd3'); return h ? h.innerText : null; });
  ok(pd0 && /Portal documents/.test(pd0) && !/Contract/.test(pd0), 'one small closed line under Files & Docs (no per-section slots, nothing loaded until tapped)', pd0);
  await a.ev(() => document.querySelector('#gcpd3 [data-pd-toggle]').click());
  const pd1 = await H.waitFor(a, () => { const h = document.getElementById('gcpd3'); return h && h.querySelector('[data-pd-n="2"]') ? h.innerText : null; }, null, 8000);
  ok(pd1 && /1 · Contract/.test(pd1) && /2 · Asbestos Abatement Notice/.test(pd1) && /PO 1006/.test(pd1) && /Needs signature/.test(pd1) && /✅ Signed/.test(pd1) && /08_GrayCo_Asbestos_Abatement_Notice\.pdf/.test(pd1),
    'opened: "1 · Contract", "2 · Asbestos Abatement Notice" with the job line, the badges and the stored file name (the portal\'s own numbers)', pd1);
  await a.ev(() => document.querySelector('#gcpd3 [data-pd-sec="z7"]').click());
  await a.ev(() => { const m = document.getElementById('gcpd3-menu'); m.querySelector('[data-pd-pick]').value = 'permit'; m.querySelector('[data-pd-save]').click(); });
  await sleep(1800);
  const z7 = await a.ev(async () => ((await window.idbGet('projectDocs')) || []).find(d => d.id === 'z7'));
  ok(z7 && z7.portalSection === 'permit' && z7.name === 'Plans.pdf', '"⋯" → Portal section saved on the record (the stored file is not renamed)', z7 && [z7.portalSection, z7.name]);
  await a.ev(() => document.querySelector('#gcpd3 [data-pd-more]').click());
  const more = await a.ev(() => !!document.querySelector('#gcpd3 [data-pd-mat]'));
  ok(more, 'More ▸ → 🎨 Add material choices');
  await a.ev(() => window._gcZipImport.portalDocs.addMaterial('HS6', { title: 'Shingle colors', note: 'Pick a shingle color by Dec 15', url: 'https://example.com/colors' }));
  await sleep(600);
  const lk = await a.ev(() => { const p = (window._crm && window._crm.projects || []).find(x => x.id === 'HS6') || {}; return (p.portalLinks || []).find(l => l.title === 'Shingle colors') || null; });
  ok(lk && lk.portalSection === 'selection' && lk.docKind === 'selection' && lk.note === 'Pick a shingle color by Dec 15' && lk.url === 'https://example.com/colors', 'a material-choices link: section 🎨, the note; no signature asked, nothing sent', lk);
  ok(!SIGN.some(b => JSON.stringify(b).includes('Shingle colors')), '…no sign request for it');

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
  if (sin.data.session) { const np = await W.handlerCall('portal-access', { action: 'c-password', password: 'Sample-Own-77' }, { 'x-portal-session': sin.data.session }); if (np.data && np.data.session) sin.data.session = np.data.session; }   /* the starter password: their own first */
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
    const sin = await W.handlerCall('portal-access', { action: 'signin-password', email: S.customer.email, password: 'Sample-Own-77' });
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
/* ═════════ D. the document list: sections, clean titles + the job line, 1-2-3, one sign badge, no index, the signed-together version
   only, 🎨 material choices, custom categories, no empty section (owner 12/3) ═════════ */
console.log('D1. the shared rules (portalsec-core.js)');
const PSC = require(path.join(build, 'portalsec-core.js'));
{
  ok(PSC.cleanTitle('GrayCo_Davis_Bacon_Forms_Filled_Brinkley.pdf') === 'Davis Bacon Forms Filled Brinkley' && PSC.cleanTitle('08_GrayCo_Asbestos_Abatement_Notice.pdf') === 'Asbestos Abatement Notice'
    && PSC.cleanTitle('03_GrayCo_RRP_PreRenovation_Acknowledgment.pdf') === 'RRP PreRenovation Acknowledgment' && PSC.cleanTitle('GrayCo Care plan.pdf') === 'GrayCo Care plan',
    'clean titles: no "GrayCo_", no underscores, no "08_" (the portal numbers 1, 2, 3 itself), no .pdf — "GrayCo Care" stays');
  ok(PSC.isIndex('00 Index - Read First.pdf') && PSC.isIndex('README.txt') && PSC.isIndex('Table of Contents.pdf') && PSC.isIndex('index.txt') && !PSC.isIndex('Indexed roof photos.pdf') && !PSC.isIndex('Daily Sign-In Sheet.pdf'),
    'an index / README / table of contents is recognised (and nothing else)');
  const sec = n => PSC.sectionOf({ name: n });
  ok(sec('Tentative Schedule.pdf') === 'schedule' && sec('08_GrayCo_Asbestos_Abatement_Notice.pdf') === 'safety' && sec('03_GrayCo_RRP_PreRenovation_Acknowledgment.pdf') === 'safety'
    && sec('Shingle color chart.pdf') === 'selection' && sec('Change Order 3.pdf') === 'co' && sec('Pay App 2.pdf') === 'invoice' && sec('Building permit.pdf') === 'permit'
    && sec('Warranty.pdf') === 'closeout' && sec('Scope of Work.pdf') === 'scope' && sec('Proposal.pdf') === 'proposal' && sec('Contract.pdf') === 'contract' && sec('Job Board Posting.pdf') === 'other',
    'sections from the words: schedule, safety (asbestos / RRP), material choices, change orders, pay apps, permits, closeout, scope, proposals, contracts, other');
  ok(PSC.cleanTitle('01 NEW - Tentative Construction Schedule - Dec 1 2026.pdf') === 'Tentative Construction Schedule - Dec 1 2026' && PSC.cleanTitle('FINAL - Contract.pdf') === 'Contract' && PSC.cleanTitle('NEW Asbestos Notice.pdf') === 'Asbestos Notice' && PSC.cleanTitle('New construction notes.pdf') === 'New construction notes',
    '"NEW -", "NEW ", "FINAL -" prefixes come off the shown title (a title that starts with the word "New" stays)');
  ok(PSC.isSchedule({ name: '01 NEW - Tentative Construction Schedule - Dec 1 2026.pdf' }) && PSC.isSchedule({ name: 'x.pdf', docKind: 'schedule' }) && PSC.isSchedule({ name: 'Plan.pdf', zipPath: 'Job/Schedule/Plan.pdf' })
    && !PSC.isSchedule({ name: 'G703 Schedule of Values.pdf' }) && !PSC.isSchedule({ name: 'Payment schedule.pdf' }) && !PSC.sections().some(x => x.k === 'schedule'),
    'a schedule PDF (title, kind or import folder) is recognised — not "Schedule of values" / a payment schedule; "Schedule" is not a portal section (📅 Your job schedule replaces it)');
  ok(PSC.sectionOf({ name: 'x.pdf', docKind: 'change_order' }) === 'co' && PSC.sectionOf({ name: 'Contract.pdf', portalSection: 'permit' }) === 'permit', 'the CRM\'s read kind (docKind), and a person\'s "Portal section" wins');
  ok(PSC.subtitle({ name: 'Brinkley - CDI', po: 'O875', address: '123 Main St, Brinkley, AR 72021' }) === 'Brinkley - CDI · PO O875 · 123 Main St, Brinkley AR' && PSC.subtitle({ name: 'J1', address: 'x' }) === 'J1',
    'the job line: job · PO · street, city ST (a placeholder address "x" left out)', PSC.subtitle({ name: 'Brinkley - CDI', po: 'O875', address: '123 Main St, Brinkley, AR 72021' }));
  const cats = [{ id: 'cat_b', name: 'Fence paperwork', customerVisible: true, order: 2 }, { id: 'cat_a', name: 'HOA', customerVisible: true, order: 1 }, { id: 'cat_x', name: 'Internal', customerVisible: false, order: 0 }];
  const ks = PSC.sections(cats).map(x => x.k);
  ok(ks.indexOf('cat_a') === ks.length - 3 && ks.indexOf('cat_b') === ks.length - 2 && ks[ks.length - 1] === 'other' && ks.indexOf('cat_x') < 0 && ks[0] === 'contract',
    'custom categories (customer-visible) come after the built-in sections, by their order, before "Other"; a hidden one is not a section', ks);
  ok(PSC.sectionOf({ name: 'a.pdf', portalSection: 'cat_x' }, cats) === 'other' && PSC.unsorted({ portalSection: 'unsorted' }), 'a paper in a hidden category falls to Other; "unsorted" is recognised');
  const items = [{ section: 'other', date: '2026-11-01', title: 'b' }, { section: 'contract', date: '2026-11-20', title: 'z' }, { section: 'contract', date: '2026-11-02', title: 'a' }, { section: 'permit', date: '2026-10-01', title: 'c' }];
  const nn = PSC.number(items).map(x => x.n + ':' + x.title).join(',');
  ok(nn === '1:a,2:z,3:c,4:b', 'numbered 1, 2, 3 … across the whole list: section, then date posted, then title (a new paper lands at the end of its section)', nn);
  ok(PSC.groups(items).map(g => g.k).join() === 'contract,permit,other', 'only sections with papers (never an empty one)');
  const hx = PSC.execHidden([{ id: 'a', name: 'Contract.pdf', uploadedAt: '2026-11-01' }, { id: 'b', name: 'Contract - Signed by GrayCo.pdf', uploadedAt: '2026-11-03' },
    { id: 'c', name: 'Contract - Fully Executed.pdf', uploadedAt: '2026-11-05' }, { id: 'd', name: 'Contract v2.pdf', uploadedAt: '2026-11-20' }, { id: 'e', name: 'Daily Sign-In Sheet.pdf', uploadedAt: '2026-11-01' }]);
  ok(hx.a && hx.b && !hx.c && !hx.d && !hx.e, 'the signed-together version only: the unsigned and the one-side copies are hidden; a NEWER different version stays (v2)', hx);
}

console.log('D2. server: the customer\'s document list');
{
  W.resetCaches();
  const R = n => W.storeFile(W.pdfOf(n, [n]), 'pdf', 'application/pdf');
  const D = (id, name, day, extra) => Object.assign({ id, pid: S.pid, name, ref: R(name + id), type: 'application/pdf', size: 3000, uploadedAt: '2026-11-' + day + 'T15:00:00Z', portalShare: true, portalLive: true, portalLiveAt: '2026-11-' + day + 'T15:00:00Z', source: 'zip-import' }, extra || {});
  const added = [D('dx1', 'GrayCo_Contract_Brinkley.pdf', '21'), D('dx2', 'GrayCo_Contract_Brinkley - Signed by CDI.pdf', '25', { countersigned: true }),
    D('dx3', '00 Index - Read First.pdf', '21'), D('dx11', '01 NEW - Tentative Construction Schedule - Dec 1 2026.pdf', '21'), D('dx12', 'Pay App 2 - G703 Schedule of Values.pdf', '21'), D('dx4', '08_GrayCo_Asbestos_Abatement_Notice.pdf', '22'), D('dx5', 'Tentative Schedule.pdf', '23'),
    D('dx6', 'Shingle colors.pdf', '24', { docKind: 'selection', source: 'material-choices', portalTitleText: 'Shingle colors — GAF Timberline', portalNote: 'Pick a shingle color by Dec 15' }),
    D('dx7', 'Loose scan.pdf', '24', { portalSection: 'unsorted' }), D('dx8', 'Fence permit.pdf', '24', { portalSection: 'cat_fence' }), D('dx9', 'HOA letter.pdf', '24', { portalSection: 'cat_int' }),
    D('dx10', 'Lead_Safe_Pamphlet_Ack.pdf', '26')];
  W.put('projectDocs', (W.get('projectDocs') || []).concat(added));
  W.put('gc_doc_categories', [{ id: 'cat_fence', name: 'Fence paperwork', customerVisible: true, order: 2 }, { id: 'cat_int', name: 'Office only', customerVisible: false, order: 1 }]);
  const projs = W.get('projects'); const pj = projs.find(p => p.id === S.pid); pj.portalLinks = (pj.portalLinks || []).concat([{ id: 'ml1', title: 'Cabinet door styles', url: 'https://example.com/cabinets', at: '2026-11-27T15:00:00Z', note: 'Choose by Dec 20', docKind: 'selection', portalSection: 'selection', portalLive: true, portalLiveAt: '2026-11-27T15:00:00Z' }]); W.put('projects', projs);
  /* a paper that needs a signature: a sign request on dx10's own file */
  const rqL = await W.handlerCall('portal-sign', { action: 'request-many', projectId: S.pid, items: [{ refId: 'pfx3_lead', title: 'Lead-safe pamphlet acknowledgment', docRef: added.find(x => x.id === 'dx10').ref, docName: added.find(x => x.id === 'dx10').name }] }, PM);
  W.resetCaches();
  const v = (await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': S.link })).data;
  const L = (v.docs || []).filter(d => d.n), T = L.map(d => d.title).join(' | ');
  ok(L.length >= 8 && L.every((d, i) => d.n === i + 1), 'every listed paper numbered 1 … N, in display order', L.map(d => d.n));
  const order = v.docSections.map(x => x.k);
  const builtin = PSC.SECTIONS.map(x => x.k);
  ok(order.filter(k => builtin.includes(k)).every((k, i, a) => i === 0 || builtin.indexOf(a[i - 1]) < builtin.indexOf(k)) && order.indexOf('cat_fence') === order.length - 2 && order[order.length - 1] === 'other',
    'sections in the owner\'s order; the custom "Fence paperwork" after the built-ins, before Other', order);
  ok(v.docSections.every(x => x.n > 0) && !order.includes('permit') === !L.some(d => d.section === 'permit'), 'no empty section is sent');
  ok(!/Index - Read First/i.test(T) && !/Loose scan/.test(T), 'the "00 Index - Read First" paper and an Unsorted paper are not in the portal', T);
  ok(!/Schedule/i.test(T.replace(/Schedule of Values/g, '')) && !order.includes('schedule') && /G703 Schedule of Values/.test(T), 'schedule PDFs ("Tentative Schedule", "01 NEW - Tentative Construction Schedule") are never listed; a G703 "Schedule of Values" stays (pay apps)', T);
  ok((W.get('projectDocs') || []).some(d => d.id === 'dx11'), '…the schedule PDF stays in the CRM\'s job documents');
  ok(/HOA letter/.test(T) && L.find(d => /HOA letter/.test(d.title)).section === 'other', 'a paper in a category the customer may not see as a section falls under Other (it was ticked for the portal)');
  const c1 = L.filter(d => /Contract Brinkley/.test(d.title));
  ok(c1.length === 1 && /Signed by CDI/.test(c1[0].title) && c1[0].sign && c1[0].sign.state === 'signed' && c1[0].sign.by.includes('GrayCo') && c1[0].sign.by.includes('CDI'),
    'signed by the customer and GrayCo → only the signed-together version shows, "✅ Signed" with who signed', c1);
  ok((W.get('projectDocs') || []).some(d => d.id === 'dx1' && d.deleted !== true), '…the unsigned copy stays in the CRM records (hidden from the portal, never purged)');
  const asb = L.find(d => d.title === 'Asbestos Abatement Notice');
  ok(asb && asb.section === 'safety' && asb.file === '08_GrayCo_Asbestos_Abatement_Notice.pdf' && !asb.sign, 'clean title, the stored file\'s own name kept for the download; an informational paper has no badge', asb);
  ok(L.every(d => d.sub === 'Sample Customer — Roof & Kitchen · PO S1001 · 123 Sample St, Memphis TN'), 'each paper carries the job line (job · PO · address)', L[0].sub);
  const ld = L.find(d => /Lead Safe Pamphlet/.test(d.title));
  ok(ld && ld.sign && ld.sign.state === 'needs', 'a paper with a waiting signature request → "✍️ Needs your signature"', [ld, rqL.data, (W.get('gc_sign_requests') || []).filter(q => /pfx3/.test(q.id))]);
  ok(L.filter(d => d.sign && d.sign.state === 'needs').length === 1, 'only papers that need a signature carry that badge');
  const mat = L.filter(d => d.section === 'selection').map(d => [d.title, d.note]);
  ok(mat.some(x => x[0] === 'Shingle colors — GAF Timberline' && x[1] === 'Pick a shingle color by Dec 15') && mat.some(x => x[0] === 'Cabinet door styles' && x[1] === 'Choose by Dec 20') && !L.filter(d => d.section === 'selection').some(d => d.sign),
    '🎨 Material choices: a PDF and a link, each with its note, never a signature badge', mat);
  /* the CRM's list: the same numbers */
  const st = (await W.handlerCall('portal', { action: 'portal-docs', projectId: S.pid }, PM)).data;
  ok(st.ok && st.docs.length === L.length && st.docs.every((d, i) => d.n === L[i].n && d.title === L[i].title && d.section === L[i].section), 'the CRM\'s "📄 Portal documents" (portal-docs) has the same numbers, titles and sections', st.error || st.docs.length);
  ok(st.docs.find(d => d.title === 'Asbestos Abatement Notice').id === 'dx4', '…with the record id for the "⋯ Portal section" change');
  const nst = await W.handlerCall('portal', { action: 'portal-docs', projectId: S.pid }, { 'x-portal-token': S.link });
  ok(nst.status === 401 || nst.status === 403 || !nst.data.ok, 'portal-docs is staff only', nst.status);
  /* a job with only a contract */
  const docs2 = W.get('projectDocs'); docs2.push(Object.assign(D('ox1', 'Contract.pdf', '20'), { pid: S.other })); W.put('projectDocs', docs2); W.resetCaches();
  const v2 = (await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': S.otherLink })).data;
  ok(v2.ok !== false && (v2.docSections || []).map(x => x.k).join() === 'contract' && (v2.docs || []).filter(d => d.n).length === 1, 'a job with only a contract: just "Contracts & agreements"', [v2.docSections, (v2.docs || []).map(d => d.title)]);
}

console.log('D3. the portal page: the Documents tab');
{
  W.resetCaches();
  const srv = await W.startServer(), browser = await W.launch();
  const errs = [];
  const watchPg = pg => { pg.on('pageerror', e => errs.push(String(e && e.message))); pg.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss().catch(() => {}); }); };
  try {
    const ctx = await W.context(browser, 'phone'), pg = await ctx.newPage(); watchPg(pg);
    await pg.goto(srv.ORIGIN + '/#t=' + S.link); await pg.waitForSelector('#tabs button[data-tab="docs"]', { timeout: 20000 });
    await pg.click('#tabs button[data-tab="docs"]'); await pg.waitForSelector('.doc[data-doc-n]', { timeout: 15000 });
    const d = await pg.evaluate(() => ({ heads: Array.from(document.querySelectorAll('h3.doc-sec')).map(x => x.getAttribute('data-doc-sec')), rows: Array.from(document.querySelectorAll('.doc[data-doc-n]')).map(x => ({ n: x.getAttribute('data-doc-n'), sec: x.getAttribute('data-doc-section'), t: x.querySelector('.n').textContent, txt: x.textContent, file: (x.querySelector('a[data-file]') || {}).getAttribute ? x.querySelector('a[data-file]').getAttribute('data-file') : '' })),
      tosign: !!document.querySelector('[data-doc-sec="tosign"]'), wide: document.documentElement.scrollWidth <= innerWidth + 1 }));
    ok(d.heads.length >= 6 && new Set(d.heads).size === d.heads.length && d.heads.every(k => d.rows.some(r => r.sec === k)), 'one heading per section that has papers — no empty heading', d.heads);
    ok(d.rows.every((r, i) => r.n === String(i + 1) && r.t.startsWith((i + 1) + ' · ')), 'rows read "1 · …", "2 · …" in order', d.rows.map(r => r.t).slice(0, 5));
    const asb = d.rows.find(r => /Asbestos Abatement Notice/.test(r.t));
    ok(asb && asb.t === asb.n + ' · Asbestos Abatement Notice' && /PO S1001/.test(asb.txt) && asb.file === '08_GrayCo_Asbestos_Abatement_Notice.pdf' && !/Needs your signature|✅ Signed/.test(asb.txt), 'a clean title, the job line under it, the file name kept on Open, no badge', asb);
    ok(d.rows.some(r => /Needs your signature/.test(r.txt)) && d.rows.some(r => /✅ Signed/.test(r.txt)), '"✍️ Needs your signature" and "✅ Signed <date>" badges');
    ok(d.tosign, '✍️ To sign first in the list (Sign now → the papers card)');
    ok(!d.rows.some(r => /Index|Loose scan/.test(r.t)), 'no index, no unsorted paper');
    ok(d.wide, 'phone: no sideways scrolling');
    await ctx.close();
    /* a job with only a contract */
    const ctx2 = await W.context(browser, 'desktop'), pg2 = await ctx2.newPage(); watchPg(pg2);
    await pg2.goto(srv.ORIGIN + '/#t=' + S.otherLink); await pg2.waitForSelector('#tabs button[data-tab="docs"]', { timeout: 20000 });
    await pg2.click('#tabs button[data-tab="docs"]'); await pg2.waitForSelector('.doc[data-doc-n]', { timeout: 15000 });
    const o = await pg2.evaluate(() => ({ heads: Array.from(document.querySelectorAll('h3.doc-sec')).map(x => x.textContent), n: document.querySelectorAll('.doc[data-doc-n]').length, empty: document.querySelectorAll('.empty').length, sign: !!document.getElementById('gcesign') }));
    ok(o.heads.length === 1 && /Contracts & agreements/.test(o.heads[0]) && o.n === 1 && !o.empty, 'only a contract → only "Contracts & agreements"; no empty sections', o);
    await pg2.click('#tabs button[data-tab="home"]'); await pg2.waitForTimeout(800);
    ok(!(await pg2.$('#gcesign')), 'nothing to sign and nothing ever signed → no ✍️ card at all');
    await ctx2.close();
    /* the staff preview shows the same list, read only */
    const pv = await W.handlerCall('portal-access', { action: 's-cust-preview', projectId: S.pid }, { authorization: 'Bearer good-admin' });
    const ctx3 = await W.context(browser, 'desktop'), pg3 = await ctx3.newPage(); watchPg(pg3);
    await pg3.goto(srv.ORIGIN + '/' + pv.data.url.slice(pv.data.url.indexOf('#'))); await pg3.waitForSelector('#tabs button[data-tab="docs"]', { timeout: 20000 });
    await pg3.click('#tabs button[data-tab="docs"]'); await pg3.waitForSelector('.doc[data-doc-n]', { timeout: 15000 });
    const p3 = await pg3.evaluate(() => ({ n: document.querySelectorAll('.doc[data-doc-n]').length, heads: document.querySelectorAll('h3.doc-sec').length, bar: !!document.getElementById('gcPreviewBar') }));
    ok(p3.n === d.rows.length && p3.heads === d.heads.length && p3.bar, 'staff preview (#cp=): the same sections and numbers, under the read-only bar', p3);
    const w = await W.handlerCall('portal', { action: 'photo-add', projectId: S.pid }, { 'x-portal-session': pv.data.url.split('#cp=')[1].split('&')[0] });
    ok(w.status === 403 && w.data.preview, 'the preview session cannot write (403 preview)', w.status);
    const E = errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed|net::ERR/.test(e));
    ok(!E.length, 'no page errors, no pop-ups', E);
  } finally { try { await browser.close(); } catch (e) {} try { await srv.close(); } catch (e) {} }
}
console.log('\nPORTALFIX: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
