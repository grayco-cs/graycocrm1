// test_SUBSIGN_fn.mjs [build-dir] [shot-dir] — patch SUBSIGN (owner 12/16: "documents for approval for sub to sign have to go in their portal too,
// that's like davis bacon papers scopes etc."). The owner's ✅ Approvals card "FOR JOSE TO SIGN - Q&A Certified Payroll" offered
// "Put in portal" and that put the paper in the CUSTOMER's portal. The REAL portal.js / portal-access.js / _lib/subsign.js on
// custportal_world's fake database (made-up job, customer and subs; nothing leaves this computer). Data-entry mode is ON throughout.
//   1. the gate's card for the paper says "Put in <Jose's company>'s portal" (not the customer's)
//   2. ✅ Put in portal → the paper is in Jose's sub portal (gc_sub_sign, portal only); the card is done; nothing e-mailed / texted
//   3. the paper is NOT in the customer's portal (their Documents; the gate key is recorded, never shown)
//   4. Jose sees it (✍️ Waiting for your signature), can open the file and sign it; another sub on the job does not see it, cannot
//      open or sign it
//      (patch PAYROLLWALL, owner 12/28: a WH-347 / certified payroll that names no sub is GrayCo's own now: no card, see test_PAYROLLWALL_fn)
//   5. a paper read as a sub's by its kind only (prevailing wage form, no name): the server asks for the sub (nothing recorded yet); the picked sub
//      gets it; a sub that is not on the job is refused
//   6. a customer paper still goes to the customer's portal (unchanged)
//   [shot-dir] → 2x screenshots of Jose's portal (phone + desktop)
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./custportal_world.mjs');
const { put, get, RESEND, CALLS, handlerCall, S } = W;
const SHOTS = process.argv[3] || '';   /* argv[2]: the build dir (custportal_world serves the checkout this file is in) */
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const fn = n => require(path.join(W.FNDIR, n));
const ADMIN = { authorization: 'Bearer good-admin' };
const JOSE = { id: 'SUBJ', name: 'Example Concrete LLC', contact: 'Jose Example', phone: '901-555-0410', email: 'jose@example-concrete.test' };
const OTHER = { id: 'SUBO', name: 'Other Paint Co', contact: 'Olive Other', phone: '901-555-0420', email: 'olive@otherpaint.test' };
const FAR = { id: 'SUBF', name: 'Far Away Roofing', contact: 'Fay Far', email: 'fay@far.test' };
const T_JOSE = 'FOR JOSE TO SIGN - Q&A Certified Payroll.pdf', T_WH = 'Prevailing wage form Week 2.pdf', T_CUST = 'Change order #3 — Fence (signed).pdf';
try {
  W.seedSample({ photos: 5, crmDocs: false }); W.resetCaches(); W.fullClock(); W.setAt('2026-12-16T18:00:00Z');   /* a Wednesday, noon Central */
  put('gc_automation_pause', { on: true, until: '2027-01-01', by: 'Demo Owner' });
  try { fn('_lib/pause.js').reset(); } catch (e) {}
  const jobs = get('projects');
  jobs[0].subs.push({ id: 'PSJ', subId: 'SUBJ', name: JOSE.name, trade: 'Concrete', status: 'Awarded' }, { id: 'PSO', subId: 'SUBO', name: OTHER.name, trade: 'Paint', status: 'Awarded' });
  put('projects', jobs);
  put('subs', get('subs').concat([JOSE, OTHER, FAR]));
  const pdf = (t) => W.storeFile(W.pdfOf(t.replace(/\.pdf$/, ''), ['Job: ' + jobs[0].name, 'Made-up paper for a test']), 'pdf', 'application/pdf');
  const docs = get('projectDocs');
  const dJ = { id: 'DOCJOSE', pid: S.pid, name: T_JOSE, cat: 'Payroll', ref: pdf(T_JOSE), type: 'application/pdf', uploadedAt: '2026-12-16T15:00:00.000Z', portalShare: true };
  const dW = { id: 'DOCWH', pid: S.pid, name: T_WH, cat: 'Other', ref: pdf(T_WH), type: 'application/pdf', uploadedAt: '2026-12-16T15:01:00.000Z', portalShare: true };
  const dC = { id: 'DOCCUST3', pid: S.pid, name: T_CUST, cat: 'Change Orders', ref: pdf(T_CUST), type: 'application/pdf', uploadedAt: '2026-12-16T15:02:00.000Z', portalShare: true };
  put('projectDocs', docs.concat([dJ, dW, dC]));
  W.resetCaches();
  const C = fn('portal.js')._core, PA = fn('portal-access.js'), SS = fn('_lib/subsign.js');
  const aq = () => get('gc_approval_queue') || [];
  const card = id => aq().find(x => x && x.kind === 'portal_publish' && (x.meta || {}).refId === id);
  const mail0 = RESEND.length, calls0 = CALLS.length;

  console.log('1. the card');
  const sc = await handlerCall('portal', { action: 'gate', op: 'scan', projectId: S.pid }, ADMIN);
  ok(sc.status === 200, 'the CRM\'s gate scan runs', sc.data);
  const cJ = card('DOCJOSE'), cW = card('DOCWH'), cC = card('DOCCUST3');
  ok(cJ && cW && cC, 'each new paper waits on ✅ Approvals', aq().map(x => x.title));
  ok(cJ && /Put in Example Concrete LLC’s portal/.test(cJ.title) && !/customer portal/.test(cJ.title), '"FOR JOSE TO SIGN" card: "Put in Example Concrete LLC’s portal" (not the customer\'s)', cJ && cJ.title);
  ok(cC && /Put in the customer portal/.test(cC.title), 'the customer paper\'s card is unchanged ("Put in the customer portal")', cC && cC.title);

  console.log('2. ✅ Put in portal on "FOR JOSE TO SIGN - Q&A Certified Payroll"');
  const rJ = await handlerCall('portal', { action: 'approval', op: 'approve', id: cJ.id }, ADMIN);
  ok(rJ.status === 200 && rJ.data.ok === true, 'it goes through (data-entry mode on)', rJ.data);
  const ssl = get(SS.KEY) || [];
  const rec = ssl.find(x => x && x.subId === 'SUBJ' && x.docRef === dJ.ref);
  ok(rec && rec.status === 'pending' && rec.pid === S.pid, 'the paper is in Jose\'s sub portal to sign (gc_sub_sign, his sub id, the same file)', ssl);
  ok(rec && rec.mail && rec.mail.state === 'portal', '…portal only: never e-mailed', rec && rec.mail);
  ok(rJ.data.subPortal === 'Example Concrete LLC', 'the answer says where it went (Example Concrete LLC’s portal)', rJ.data.subPortal);
  ok((aq().find(x => x.id === cJ.id) || {}).status === 'sent', 'the card is done');
  ok(RESEND.length === mail0 && !CALLS.slice(calls0).some(c => /resend|twilio|telnyx|sms/i.test(c)), 'nothing e-mailed or texted', RESEND.slice(mail0).map(m => m.subject));

  console.log('3. not in the customer\'s portal');
  W.resetCaches();
  const g = (get('gc_portal_gate') || []).find(x => x && x.id === 'd:DOCJOSE');
  ok(g && g.st === 'recorded' && g.subId === 'SUBJ', 'its gate key is recorded for the sub (never shown to the customer)', g);
  let data = await C.crmData(true);
  let view = await C.buildView(data, C.findProject(data, S.pid), { noGateQueue: true });
  const names = v => JSON.stringify(v.docs || []);
  ok(!/FOR JOSE TO SIGN/.test(names(view)), 'the customer\'s Documents do not have it', (view.docs || []).map(d => d.title || d.name));
  ok(!/FOR JOSE TO SIGN/.test(JSON.stringify(view)), '…nowhere on the customer\'s page');

  console.log('4. Jose sees it and signs; the other sub does not');
  const homeJ = await PA._core.pHome(await PA._core.partnerCtx({ sub_id: 'SUBJ' }));
  const pJ = (homeJ.signPapers || []).find(x => x.id === rec.id);
  ok(pJ && pJ.status === 'pending' && /FOR JOSE TO SIGN/.test(pJ.title) && pJ.hasDoc, 'Jose\'s portal: ✍️ Waiting for your signature lists it (with its file)', homeJ.signPapers);
  ok((homeJ.jobs || []).some(j => String(j.id) === S.pid), '…on the job in his portal', (homeJ.jobs || []).map(j => j.id));
  ok(await SS.fileRef({ id: 'SUBJ' }, rec.id, 'doc') === dJ.ref, 'he can open / download the paper');
  const homeO = await PA._core.pHome(await PA._core.partnerCtx({ sub_id: 'SUBO' }));
  ok(!JSON.stringify(homeO).includes('FOR JOSE TO SIGN'), 'the other sub on the job does not see it', (homeO.signPapers || []).map(x => x.title));
  ok(!(await SS.fileRef({ id: 'SUBO' }, rec.id, 'doc')), '…cannot open its file');
  const SIGN = (id, name) => ({ id, name, title: 'Owner', agree: true, esignConsent: { agree: true, version: 'v1' }, strokes: [] });
  const sO = await SS.sign({ sub: { id: 'SUBO' }, ip: '10.1.2.4', ua: 'test', cleanStrokes: x => x }, SIGN(rec.id, 'Olive Other'));
  ok(!sO.ok && sO.status === 404, '…cannot sign it', sO);
  const sJ = await SS.sign({ sub: { id: 'SUBJ' }, ip: '10.1.2.3', ua: 'test', cleanStrokes: x => x }, SIGN(rec.id, 'Jose Example'));
  const rec2 = (get(SS.KEY) || []).find(x => x.id === rec.id);
  ok(sJ.ok && rec2.status === 'signed' && rec2.signed.name === 'Jose Example' && /^sb:crm-files\//.test(rec2.signed.ref), 'Jose signs it in his portal (signed copy kept)', sJ);
  ok(RESEND.length === mail0, 'data-entry mode: no "Signed" e-mail either');

  console.log('5. a sub paper with no name on it (prevailing wage form): pick the sub');
  const n0 = (get(SS.KEY) || []).length;
  const rW = await handlerCall('portal', { action: 'approval', op: 'approve', id: cW.id }, ADMIN);
  ok(rW.status === 409 && rW.data.needSub === true && (rW.data.subs || []).map(x => x.id).sort().join() === 'SUB1,SUBJ,SUBO', 'the server asks which sub (the job\'s subs listed)', rW.data);
  const w1 = aq().find(x => x.id === cW.id);
  ok(w1.status === 'waiting' && !(w1.approvals || []).length, '…nothing recorded yet; the card still waits', w1 && { st: w1.status, ap: w1.approvals });
  const rF = await handlerCall('portal', { action: 'approval', op: 'approve', id: cW.id, subPick: 'SUBF' }, ADMIN);
  ok(rF.status === 400, 'a sub who is not on this job is refused', rF.data);
  const rW2 = await handlerCall('portal', { action: 'approval', op: 'approve', id: cW.id, subPick: 'SUBO' }, ADMIN);
  const recW = (get(SS.KEY) || []).find(x => x.docRef === dW.ref);
  ok(rW2.status === 200 && recW && recW.subId === 'SUBO' && (get(SS.KEY) || []).length === n0 + 1, 'the picked sub (Other Paint Co) gets it in their portal', [rW2.data, recW]);
  W.resetCaches(); data = await C.crmData(true); view = await C.buildView(data, C.findProject(data, S.pid), { noGateQueue: true });
  ok(!/Prevailing wage form/.test(names(view)), '…and the customer does not');

  console.log('6. a customer paper → the customer portal, as before');
  const rC = await handlerCall('portal', { action: 'approval', op: 'approve', id: cC.id }, ADMIN);
  ok(rC.status === 200 && rC.data.ok && !rC.data.subPortal, 'approving it goes through', rC.data);
  const gC = (get('gc_portal_gate') || []).find(x => x && x.id === 'd:DOCCUST3');
  ok(gC && gC.st === 'approved', 'its gate key is approved for the customer portal', gC);
  W.resetCaches(); data = await C.crmData(true); view = await C.buildView(data, C.findProject(data, S.pid), { noGateQueue: true });
  ok(/Change order #3/.test(names(view)), 'the customer sees it in their Documents', (view.docs || []).map(d => d.title || d.name));
  ok(!(get(SS.KEY) || []).some(x => x.docRef === dC.ref), 'it is not put in any sub\'s portal');
  ok(RESEND.length === mail0, 'still nothing e-mailed');

  if (SHOTS && rec) {   /* Jose's portal (portal.html as a signed-in sub) — before he signs, so the paper waits for him */
    fs.mkdirSync(SHOTS, { recursive: true });
    const l = get(SS.KEY); const r0 = l.find(x => x.id === rec.id); r0.status = 'pending'; delete r0.signed; put(SS.KEY, l);
    const SESSION = W.tok(), LINK = W.tok();
    W.TABLES.gc_portal_session = W.TABLES.gc_portal_session || []; W.TABLES.gc_sub_link = W.TABLES.gc_sub_link || [];
    W.TABLES.gc_sub_link.push({ token: LINK, sub_id: 'SUBJ', revoked: false, created_at: new Date().toISOString() });
    W.TABLES.gc_portal_session.push({ id: W.sha(SESSION), kind: 'partner', sub_id: 'SUBJ', links: [LINK], revoked: false, expires_at: new Date(Date.now() + 864e5).toISOString(), last_seen_at: new Date().toISOString() });
    const srv = await W.startServer(), br = await W.launch();
    try {
      for (const kind of ['phone', 'desktop']) {
        const ctx = kind === 'phone' ? await W.context(br, 'phone', { clock: true }) : await br.newContext({ viewport: { width: 1366, height: 860 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
        if (kind === 'desktop') { await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' })); await ctx.addInitScript(W.clockShim, W.realNow() - Date.now()); await ctx.addInitScript(() => { try { localStorage.setItem('gc_pwa_dismiss', String(Date.now())); } catch (e) {} }); }
        await ctx.addInitScript(([s]) => { try { localStorage.setItem('gc_portal_s', s); localStorage.setItem('gc_lang', 'en'); } catch (e) {} }, [SESSION]);
        const pg = await ctx.newPage();
        await pg.goto(srv.ORIGIN + '/', { waitUntil: 'domcontentloaded' });
        let seen = false; for (let i = 0; i < 40 && !seen; i++) { await new Promise(r => setTimeout(r, 500)); seen = await pg.evaluate(() => /FOR JOSE TO SIGN/.test(document.body.innerText)); }
        ok(seen, 'Jose\'s portal page (' + kind + ') shows "FOR JOSE TO SIGN - Q&A Certified Payroll"');
        await pg.evaluate(() => { const L = [...document.querySelectorAll('body *')].filter(e => /FOR JOSE TO SIGN/.test(e.textContent || '')); const el = L[L.length - 1]; if (el) { el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -140); } });
        await new Promise(r => setTimeout(r, 600));
        await pg.screenshot({ path: path.join(SHOTS, 'sub_portal_' + kind + '.png') });
        await ctx.close();
      }
    } finally { await br.close(); await srv.close(); }
  }
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
console.log('SUBSIGN_fn ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
