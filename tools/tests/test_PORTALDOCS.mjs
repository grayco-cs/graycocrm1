// test_PORTALDOCS.mjs [build-dir] — patch PORTALDOCS (owner 12/2): "when i post new documents into jobs the portals update with new ones
// correct, if the documents are already signed then leave them in portal and this will be a new one, if they arent signed then replace them
// with the new ones". Offline: custportal_world.mjs fakes Supabase / Resend; the REAL portal.js, portal-sign.js, portal-access.js,
// subportal.js and _lib/lien.js; made-up data only. A Playwright part checks the CRM helper (index.html block) and the customer sign card.
//   A. docver-core.js: the matching key (never a loose name), the signed state (any party, partly signed), the rule
//   B. CUSTOMER portal (portal.js view + portal-sign.js): unsigned → replaced (CRM history keeps it, its sign request says "replaced",
//      can't be signed, points to the new one) · signed → kept + v2 (new) · partly signed → kept · no match → added · sign-request chains
//   C. SUB portal (portal.grayco-cs.com sub side: portal-access subDocPick; bid site: subportal myWork agreements; lien waiver links):
//      the same four cases + a replaced lien waiver can't be signed
//   D. no cross-visibility: sub papers never reach the customer, customer papers never reach a sub, one sub never sees another's agreement
//   E. index.html (static): the patch is in, its anchors once; the CRM block + the customer's sign card in a browser
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const W = await import(path.join(build, 'tools/tests/custportal_world.mjs'));
const V = require(path.join(build, 'docver-core.js'));
const S = W.S, L = () => ({ 'x-portal-token': S.link }), PM = { authorization: 'Bearer good-pm' };

console.log('A. docver-core.js');
{
  const k = n => (V.slotOf({ name: n }) || {}).key || null;
  ok(k('Contract.pdf') === k('Contract (revised).pdf') && k('Contract.pdf') === k('Contract v2 — final 2026-12-02.pdf'), 'Contract / Contract (revised) / Contract v2 final <date> → the same slot');
  ok(k('Contract — Roof.pdf') !== k('Contract — Gutters.pdf'), 'Contract — Roof ≠ Contract — Gutters (the rest of the title must match)');
  ok(k('Change order #2 — Shingles.pdf') === 'co:2' && k('Change Order No. 2 rev.pdf') === 'co:2' && k('Change order #3.pdf') === 'co:3', 'change orders match on their number');
  ok(k('Change order — shingles.pdf') === null && k('Lien waiver — final — Roof.pdf') === null && k('Addendum.pdf') === null, 'a numbered kind without its number matches nothing');
  ok(k('Photos of the contract signing.pdf') === null && k('Roof warranty.pdf') === null && k('Invoice 1002 contract.pdf') === null, 'a name that only mentions a kind matches nothing (never a loose name)');
  ok(V.slotOf({ name: 'Contract.pdf', estimateId: 'E1' }) === null && V.slotOf({ name: 'Contract.pdf', source: 'portal-signature', signRequestId: 'x' }) === null, 'never an estimate\'s own PDF or the portal\'s signed copy');
  ok(V.slotOf({ name: 'Contract.pdf', docSlot: '' }) === null, '"Keep as a separate paper" (docSlot "") matches nothing');
  ok(V.slotOf({ type: 'sub_agreement', sub: 'A Co' }).key !== V.slotOf({ type: 'sub_agreement', sub: 'B Co' }).key, 'sub agreements: one slot per sub');
  ok(V.signOf({ signedAt: '2026-11-03T10:00:00Z' }).signed && V.signOf({ status: 'Signed' }).signed && V.signOf({ gcSignedAt: '2026-11-03' }).signed, 'signed: signedAt / status / GrayCo countersign');
  const ps = V.signOf({ customerSignedAt: '2026-11-03T10:00:00Z', needsCountersign: true });
  ok(ps.signed && ps.partial, 'partly signed (customer signed, countersign pending) counts as signed', ps);
  ok(V.signOf({ id: 'd1', ref: 'sb:crm-files/x.pdf' }, [{ status: 'signed', refId: 'd1', signed: { at: '2026-11-04T00:00:00Z' } }]).at === '2026-11-04', 'a signed portal signature on the paper counts');
  ok(!V.signOf({ name: 'Contract to sign.pdf' }).signed && V.signOf({ name: 'Signed contract.pdf' }).signed, '"to sign" is not signed; "Signed contract" is');
  const L0 = [{ id: 'a', name: 'Contract.pdf', uploadedAt: '2026-11-20T10:00:00Z' }, { id: 'b', name: 'Contract (revised).pdf', uploadedAt: '2026-11-25T10:00:00Z' }];
  const r0 = V.resolve(L0);
  ok(r0.of('a').state === 'live' && r0.of('b').state === 'live', 'two versions posted BEFORE the rule stay as they were');
}

/* ═══ the world on Dec 2 ═══ */
W.seedSample({ photos: 5, crmDocs: false }); W.resetCaches();
W.fullClock();   /* the papers are signed "on Dec 2": new Date() (portal-sign's signedAt) follows the simulated day too, not the real one */
W.setAt('2026-12-02T18:00:00Z');
const NOV = '2026-11-20T15:00:00.000Z', DEC = '2026-12-02T17:00:00.000Z';
const pdf = name => W.storeFile(W.pdfOf(name, ['Sample paper — ' + name]), 'pdf', 'application/pdf');
const cdoc = (id, name, at, extra) => Object.assign({ id, pid: S.pid, name, cat: 'Customer portal', ref: pdf(name + id), type: 'application/pdf', uploadedAt: at, portalShare: true, portalLive: true, portalLiveAt: at, source: 'portal-card' }, extra || {});
function setDocs(add){ const all = W.get('projectDocs').filter(d => !/^pdoc_t/.test(d.id)).concat(add); W.put('projectDocs', all); W.resetCaches(); }
async function view(){ const r = await W.handlerCall('portal', { action: 'view' }, L()); return r.data; }
async function signView(){ const r = await W.handlerCall('portal-sign', { action: 'view' }, L()); return r.data; }
const SIGN = (id) => ({ action: 'sign', id, name: 'Sample Customer', agree: true, esignConsent: { agree: true, version: 'v1', at: new Date().toISOString() }, strokes: [[[10, 10], [60, 40]]] });
const titles = v => (v.docs || []).map(d => d.title + (/\.pdf$/i.test(d.file || '') && !/\.pdf$/i.test(d.title) ? '.pdf' : ''));   /* PORTALFIX3: the portal shows the title without ".pdf" (d.file keeps the stored name) — compared as before */

console.log('B. CUSTOMER portal');
{
  /* B1 unsigned → replaced */
  const v1 = cdoc('pdoc_t1', 'Contract — Deck.pdf', NOV), v2 = cdoc('pdoc_t2', 'Contract — Deck (revised).pdf', DEC);
  setDocs([v1]);
  /* a pending signature request on v1 (the paper the customer was asked to sign) */
  const q = await W.handlerCall('portal-sign', { action: 'request', projectId: S.pid, kind: 'doc', refId: 'pdoc_t1', title: 'Contract — Deck', docRef: v1.ref, docName: v1.name }, PM);
  ok(q.data.ok && q.data.id, 'a signature request for Contract v1 is made', q.data);
  const oldReq = q.data.id;
  let v = await view();
  ok(titles(v).includes('Contract — Deck.pdf'), 'before: the customer sees Contract v1', titles(v));
  setDocs([v1, v2]);
  v = await view();
  ok(!titles(v).includes('Contract — Deck.pdf') && titles(v).some(t => /^Contract — Deck \(revised\) — v2\.pdf$/.test(t)), 'unsigned v1 is replaced: only "Contract — Deck (revised) — v2" is on the portal', titles(v));
  const crm = W.get('projectDocs');
  const old = crm.find(d => d.id === 'pdoc_t1');
  ok(old && old.deleted !== true && old.ref === v1.ref, 'the old one is archived, never deleted: still on the CRM job with its file', old);
  const res = V.resolve(crm.filter(d => d.pid === S.pid && d.portalShare === true));
  ok(/^Contract v1 · Replaced by v2 on Dec 2, 2026 · archived, not on the portal$/.test(V.chainLine(res.of('pdoc_t1'))), 'CRM history: "Replaced by v2 on <date>"', V.chainLine(res.of('pdoc_t1')));
  ok(V.postNote(res, 'pdoc_t2') === 'Replaces the unsigned Contract v1', 'staff note: "Replaces the unsigned Contract v1"', V.postNote(res, 'pdoc_t2'));
  const sv = await signView(), it = (sv.items || []).find(x => x.id === oldReq);
  ok(it && it.status === 'replaced' && it.replaced && it.replaced.to && it.replaced.to.doc === true && /revised/.test(it.replaced.to.title) && !it.doc, 'the old sign request now says replaced and points to the new version (no document to sign)', it);
  const sg = await W.handlerCall('portal-sign', SIGN(oldReq), L());
  ok(sg.status === 409 && sg.data.replaced === true && /replaced — open the new one/.test(sg.data.error), 'a replaced version cannot be signed', sg);
  ok((W.get('gc_sign_requests') || []).find(x => x.id === oldReq).status === 'pending', 'its request stays on record (archive), unsigned');
  /* a request for the new version → the old one points to it */
  const q2 = await W.handlerCall('portal-sign', { action: 'request', projectId: S.pid, kind: 'doc', refId: 'pdoc_t2', title: 'Contract — Deck (revised)', docRef: v2.ref, docName: v2.name }, PM);
  const sv2 = await signView(), it2 = (sv2.items || []).find(x => x.id === oldReq);
  ok(it2 && it2.status === 'replaced' && it2.replaced.to && it2.replaced.to.id === q2.data.id, 'with a request on v2, the old link points to that request', it2 && it2.replaced);
  const sgn = await W.handlerCall('portal-sign', SIGN(q2.data.id), L());
  ok(sgn.data.ok, 'the new version signs normally', sgn.data);

  /* B2 signed → kept + v2 (new): v2 above is now signed by the customer; post v3 */
  const v3 = cdoc('pdoc_t3', 'Contract — Deck v3.pdf', '2026-12-02T17:30:00.000Z');
  setDocs([v1, v2, v3]);
  v = await view();
  const t2 = titles(v);
  ok(t2.some(t => /^Contract — Deck \(revised\) — Signed Dec 2, 2026\.pdf$/.test(t)) && t2.some(t => /^Contract — Deck v3 — v3 \(new\)\.pdf$/.test(t)) && !t2.includes('Contract — Deck.pdf'), 'signed v2 stays ("Signed <date>") and v3 is added beside it ("v3 (new)")', t2);
  const res2 = V.resolve(W.get('projectDocs').filter(d => d.pid === S.pid && d.portalShare === true), { reqs: W.get('gc_sign_requests') });
  ok(V.postNote(res2, 'pdoc_t3') === 'Contract v2 is signed — this is added as v3', 'staff note: "Contract v2 is signed — this is added as v3"', V.postNote(res2, 'pdoc_t3'));

  /* B3 partly signed (customer signed, GrayCo countersign pending) → kept */
  const p1 = cdoc('pdoc_t4', 'Change order #4 — Railings.pdf', NOV, { customerSignedAt: '2026-11-21T15:00:00Z', needsCountersign: true }), p2 = cdoc('pdoc_t5', 'Change order #4 — Railings (updated).pdf', DEC);
  setDocs([v1, v2, v3, p1, p2]);
  v = await view();
  ok(titles(v).some(t => /^Change order #4 — Railings — Signed Nov 21, 2026\.pdf$/.test(t)) && titles(v).some(t => /^Change order #4 — Railings \(updated\) — v2 \(new\)\.pdf$/.test(t)), 'partly signed CO #4 stays; the new one is v2 (new)', titles(v));

  /* B4 no match → added */
  const n1 = cdoc('pdoc_t6', 'Welcome packet.pdf', DEC);
  setDocs([v1, v2, v3, p1, p2, n1]);
  v = await view();
  ok(titles(v).includes('Welcome packet.pdf'), 'no match: added as new, title unchanged', titles(v));
  ok(titles(v).includes('Warranty certificate — Roof — 5 years.pdf') && titles(v).some(t => /^Signed contract — Roof replacement/.test(t)), 'the job\'s other papers are unchanged');

  /* B5 a draft waiting for approval replaces nothing yet */
  const g1 = cdoc('pdoc_t7', 'Change order #6.pdf', NOV), g2 = Object.assign(cdoc('dX_t8', 'Change order #6 (revised).pdf', DEC), { id: 'dX_t8', source: 'upload', portalLive: false, portalLiveAt: '' });
  setDocs([v1, v2, v3, p1, p2, n1, g1, g2]);
  v = await view();
  ok(titles(v).includes('Change order #6.pdf') && !titles(v).some(t => /#6 \(revised\)/.test(t)), 'a new version still waiting on ✅ Approvals replaces nothing (the old one stays until it is posted)', titles(v));

  /* B6 sign-request chains (no CRM document): contract request v1 pending → a new one replaces it; signed → kept + new */
  const a = await W.handlerCall('portal-sign', { action: 'request', projectId: S.pid, kind: 'contract', refId: 'PATIO1', title: 'Contract — Patio' }, PM);
  W.setAt('2026-12-02T19:00:00Z');
  const b = await W.handlerCall('portal-sign', { action: 'request', projectId: S.pid, kind: 'contract', refId: 'PATIO2', title: 'Contract — Patio (revised)' }, PM);
  let s3 = await signView();
  const ia = s3.items.find(x => x.id === a.data.id), ib = s3.items.find(x => x.id === b.data.id);
  ok(ia.status === 'replaced' && ia.replaced.to.id === b.data.id && ib.status === 'pending', 'a newer contract request replaces the unsigned one; the old one points to it', [ia, ib]);
  ok((await W.handlerCall('portal-sign', SIGN(a.data.id), L())).status === 409, 'the replaced contract request cannot be signed');
  ok((await W.handlerCall('portal-sign', SIGN(b.data.id), L())).data.ok, 'the new one signs');
  W.setAt('2026-12-02T20:00:00Z');
  const c = await W.handlerCall('portal-sign', { action: 'request', projectId: S.pid, kind: 'contract', refId: 'PATIO3', title: 'Contract — Patio v3' }, PM);
  s3 = await signView();
  const ib2 = s3.items.find(x => x.id === b.data.id), ic = s3.items.find(x => x.id === c.data.id);
  ok(ib2.status === 'signed' && ic.status === 'pending' && /— v3 \(new\)$/.test(ic.title), 'signed request stays signed; the new one is "v3 (new)"', [ib2.title, ic.title]);
  W.setAt('2026-12-02T18:00:00Z');
  /* B7 notices: nothing was e-mailed to the customer by the rule (the request e-mails wait on ✅ Approvals as before) */
  ok(!W.RESEND.some(m => /replaced/i.test(JSON.stringify(m))), 'the rule e-mails nobody about a replaced paper');
}

console.log('C. SUB portals');
const PA = require(path.join(build, 'netlify/functions/portal-access.js'))._docver;
{
  const P = { id: S.pid };
  const sd = (id, name, at, extra) => Object.assign({ id, pid: S.pid, name, cat: 'Plans', ref: 'sb:crm-files/' + W.sha(id) + '.pdf', type: 'application/pdf', uploadedAt: at, shareSubs: true }, extra || {});
  const names = docs => PA.subDocPick({ projectDocs: docs }, P).map(d => d.name);
  ok(JSON.stringify(names([sd('s1', 'Framing plans.pdf', NOV), sd('s2', 'Framing plans rev B.pdf', DEC)])) === JSON.stringify(['Framing plans rev B — v2.pdf']), 'sub portal: unsigned plans v1 replaced by v2 (v1 archived, off the portal)', names([sd('s1', 'Framing plans.pdf', NOV), sd('s2', 'Framing plans rev B.pdf', DEC)]));
  const kept = names([sd('s1', 'Framing plans.pdf', NOV, { subSignedAt: '2026-11-22T12:00:00Z' }), sd('s2', 'Framing plans rev B.pdf', DEC)]);
  ok(kept.includes('Framing plans — Signed Nov 22, 2026.pdf') && kept.includes('Framing plans rev B — v2 (new).pdf'), 'sub portal: signed v1 kept + v2 (new)', kept);
  const part = names([sd('s1', 'Framing plans.pdf', NOV, { subSignedAt: '2026-11-22T12:00:00Z', countersignPending: true }), sd('s2', 'Framing plans rev B.pdf', DEC)]);
  ok(part.length === 2, 'sub portal: partly signed (sub signed, GrayCo countersign pending) kept', part);
  ok(JSON.stringify(names([sd('s1', 'Framing plans.pdf', NOV), sd('s3', 'Site survey.pdf', DEC)])) === JSON.stringify(['Framing plans.pdf', 'Site survey.pdf']), 'sub portal: no match → added, names unchanged');

  /* the bid site: My Work → Subcontract agreements */
  const SP = require(path.join(build, 'netlify/functions/subportal.js'))._docver;
  const jobs = W.get('projects'), j = jobs.find(x => x.id === S.pid);
  const ag = (id, sub, at, extra) => Object.assign({ id, type: 'sub_agreement', sub, scope: 'Framing scope ' + id, amount: 5000, createdAt: at }, extra || {});
  const setAg = l => { j.subAgreements = l; W.put('projects', jobs); };
  let tick = 0; const bump = () => W.setAt(new Date(Date.parse('2026-12-02T21:00:00Z') + (++tick) * 60e3).toISOString());   /* past the bid site's 30 s data cache */
  const mw = async () => { bump(); return (await SP.myWork({ id: 'prof1', crmSubId: 'SUB1' })).agreements || []; };
  setAg([ag('sa1', S.sub, NOV), ag('sa2', S.sub, DEC), ag('sa_other', 'Other Sub LLC', DEC)]);
  let A1 = await mw();
  ok(A1.length === 1 && A1[0].id === 'sa2' && A1[0].version === 2, 'bid site: unsigned agreement v1 replaced by v2 (only v2 shown)', A1);
  setAg([ag('sa1', S.sub, NOV, { status: 'Signed', signedAt: '2026-11-23T12:00:00Z' }), ag('sa2', S.sub, DEC), ag('sa_other', 'Other Sub LLC', DEC)]);
  A1 = await mw();
  ok(A1.length === 2 && A1.find(a => a.id === 'sa1').signed === '2026-11-23' && A1.find(a => a.id === 'sa2').isNew === true, 'bid site: signed agreement kept ("Signed"), new one "v2 (new)"', A1);
  setAg([ag('sa1', S.sub, NOV, { subSignedAt: '2026-11-23T12:00:00Z', needsCountersign: true }), ag('sa2', S.sub, DEC)]);
  A1 = await mw();
  ok(A1.length === 2, 'bid site: partly signed agreement (sub signed, GrayCo countersign pending) kept', A1);
  setAg([ag('sa9', S.sub, DEC)]);
  A1 = await mw();
  ok(A1.length === 1 && !A1[0].version, 'bid site: no match → added as before', A1);
  ok(!JSON.stringify(await mw()).includes('Other Sub'), 'bid site: never another sub\'s agreement');
  setAg([]);

  /* lien waivers (PORTALDOCS2: the sub signs in the portal; old /lien?t=… links redirect there) */
  const LN = require(path.join(build, 'netlify/functions/_lib/lien.js'));
  const LH = require(path.join(build, 'netlify/functions/lien.js'));
  const SSG = require(path.join(build, 'netlify/functions/_lib/subsign.js'));
  const LD = () => ({ projects: W.get('projects'), subs: W.get('subs'), vendors: [], users: W.get('users') });
  const SG = (id, nm) => SSG.sign({ sub: { id: 'SUB1' }, ip: '1.2.3.4', ua: 'test', cleanStrokes: x => x }, { id, name: nm || 'Rory Lane', title: 'Owner', agree: true, esignConsent: { agree: true, version: 'v1' } });
  const sent = id => { const l = W.get(LN.KEY); const w = l.find(x => x.id === id); if (w && w.status !== 'signed') w.status = 'sent'; W.put(LN.KEY, l); };   /* its e-mail went out */
  const r1 = await LN.request({ kind: 'final', pid: S.pid, sub: S.sub, subId: 'SUB1', amount: 8765.43, viaApproval: true, by: 'test' }, LD());
  ok(r1.ok, 'a final waiver is requested (waits on ✅ Approvals)', r1);
  const wid = r1.waiver.id; sent(wid);
  const tok = 'OLDLINK_' + 'y'.repeat(24); { const l = W.get(LN.KEY); l.find(x => x.id === wid).tokenHash = LN.hash(tok); W.put(LN.KEY, l); }
  const r2 = await LN.request({ kind: 'final', pid: S.pid, sub: S.sub, subId: 'SUB1', amount: 8765.43, viaApproval: true, by: 'test', again: true }, LD());
  const wl = W.get(LN.KEY) || [];
  const arch = wl.find(w => w.id === wid + '_v1'), cur = wl.find(w => w.id === wid);
  ok(r2.ok && arch && arch.status === 'replaced' && arch.replacedBy === cur.id && cur.version === 2, 'request again: the unsigned waiver is archived as replaced (never deleted), the new one is v2', [arch && arch.status, cur && cur.version]);
  const s1 = await SG('lw:' + wid + '_v1');
  ok(s1.ok === false && s1.replaced === true && s1.to === 'lw:' + wid && /replaced — sign the new one/.test(s1.error), 'the replaced waiver cannot be signed; it points to the new one', s1);
  const page = await LH.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { t: tok }, body: '' });
  ok(page.statusCode === 302 && page.headers.Location.indexOf('sign=' + encodeURIComponent('lw:' + wid)) > -1, 'the old link opens the NEW version in the portal', page.headers);
  sent(wid);
  const s2 = await SG('lw:' + wid);
  ok(s2.ok, 'the new waiver signs (in the portal)', s2);
  await LN.request({ kind: 'final', pid: S.pid, sub: S.sub, subId: 'SUB1', amount: 8765.43, viaApproval: true, by: 'test', again: true }, LD());
  const wl2 = W.get(LN.KEY) || [];
  const keptW = wl2.find(w => w.id === wid + '_v2'), cur3 = wl2.find(w => w.id === wid);
  ok(keptW && keptW.status === 'signed' && keptW.keptSigned === true && cur3.version === 3 && cur3.status !== 'signed', 'a SIGNED waiver is kept as it was; the new request is v3 beside it', [keptW && keptW.status, cur3 && cur3.version]);
  const fsx = await SSG.forSub({ id: 'SUB1' });
  ok(fsx.some(x => x.id === 'lw:' + wid + '_v2' && x.status === 'signed'), 'the signed one stays in the portal as signed');
}

console.log('D. no cross-visibility');
{
  const v = await view(), vj = JSON.stringify(v);
  ok(!vj.includes(S.sub) && !/Subcontract agreement|Framing plans/.test(vj), 'customer view: no sub name, no sub agreement, no sub plans');
  const sv = JSON.stringify(await signView());
  ok(!sv.includes(S.sub), 'customer sign view: no sub');
  const P = { id: S.pid };
  const all = W.get('projectDocs').concat([{ id: 'sx', pid: S.pid, name: 'Framing plans.pdf', cat: 'Plans', ref: 'sb:crm-files/' + W.sha('sx') + '.pdf', uploadedAt: DEC }]);
  const sub = PA.subDocPick({ projectDocs: all }, P).map(d => d.name).join('|');
  ok(!/Contract|Change order|Welcome|Warranty|Estimate|Lien/i.test(sub) && /Framing plans/.test(sub), 'sub portal: never a customer paper (contracts, change orders, estimates …)', sub);
  const lienPage = (await LH2()).body;
  async function LH2(){ return { body: fs.readFileSync(path.join(build, 'netlify/functions/lien.js'), 'utf8') }; }
  ok(!/clientEmail|customerEmail/.test(lienPage.slice(lienPage.indexOf('function page('), lienPage.indexOf('function page(') + 3000)), 'the lien page shows nothing of the customer');
  const SV = require(path.join(build, 'netlify/functions/_lib/subvis.js'));
  ok(SV.visible({ name: 'Plans', url: 'https://example.com/planroom/job' }, 'link') === false && SV.visible({ name: 'Plans', url: 'https://drive.google.com/file/d/x' }, 'link') === true, '"Open plans" is unchanged: Drive / Dropbox / PDF links only');
}

console.log('E. index.html + the pages');
{
  const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  ok(html.split('id="gc-patch-portaldocs"').length === 2 && html.split('<script src="docver-core.js"></script>').length === 2, 'index.html loads docver-core.js and the PORTALDOCS block once');
  ok(/window\._gcDocVer\.notesFor\(await jobDocs\(pid\), dvBefore, autoShown\)/.test(html) && /gcq-dv-keep/.test(html) && /_gcDocVer\.decorate\(body, docs\)/.test(html) && /_gcDocVer\.agrNote\(job, rec\)/.test(html), 'the post note, Keep as a separate paper, the documents list chains, the sub agreement note are wired');
  const blk = html.slice(html.indexOf('id="gc-patch-portaldocs"'), html.indexOf('</script>', html.indexOf('id="gc-patch-portaldocs"')));
  ok(!/\b(alert|confirm|prompt)\(/.test(blk) && !/fetch\(|send|resend|sms/i.test(blk.replace(/role="status"|sendText/g, '')), 'the CRM block contacts nobody and never blocks (no alert / confirm / prompt, no network)');
  let chromium = null; try { chromium = require(W.PW).chromium; } catch (e) {}
  if (!chromium) { ok(false, 'Playwright is available'); }
  else {
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const core = fs.readFileSync(path.join(build, 'docver-core.js'), 'utf8');
    const block = blk.replace(/^id="gc-patch-portaldocs">/, '');
    await page.setContent('<!doctype html><html><body><div id="host"></div></body></html>');
    await page.evaluate(() => { window.idbGet = async () => []; });
    await page.addScriptTag({ content: core }); await page.addScriptTag({ content: block });
    const out = await page.evaluate(([NOV, DEC]) => {
      const D = window._gcDocVer, docs = [{ id: 'a', name: 'Contract.pdf', portalShare: true, uploadedAt: NOV }, { id: 'b', name: 'Contract (revised).pdf', portalShare: true, uploadedAt: DEC },
        { id: 'c', name: 'Change order #1.pdf', portalShare: true, uploadedAt: NOV, signedAt: NOV }, { id: 'd', name: 'Change order #1 rev.pdf', portalShare: true, uploadedAt: DEC }];
      const host = document.getElementById('host');
      host.innerHTML = D.block(docs, { keep: true, agreements: [{ id: 'sa1', sub: 'X', createdAt: NOV }, { id: 'sa2', sub: 'X', createdAt: DEC }] }) + docs.map(d => '<button data-id="' + d.id + '"><span>' + d.name + '</span></button>').join('');
      D.decorate(host, docs); D.flash(D.notesFor(docs, { a: 1, c: 1 }));
      return { text: host.innerText, keep: host.querySelectorAll('.gcq-dv-keep').length, lines: [...host.querySelectorAll('[data-gc-dv-line]')].map(x => x.getAttribute('data-gc-dv-line') + ':' + x.textContent), note: (document.querySelector('[data-gc-docver-note]') || {}).textContent || '', sw: document.documentElement.scrollWidth };
    }, [NOV, DEC]);
    ok(/Contract v1 · Replaced by v2 on Dec 2, 2026/.test(out.text) && /Change order #1 v1 · Signed Nov 20, 2026 · kept/.test(out.text) && /Sub agreement v1 · Replaced by v2/.test(out.text), 'CRM: the version chains (replaced / signed kept / sub agreement)', out.text);
    ok(out.keep === 2 && out.lines.length === 4 && out.lines.some(l => /^replaced:/.test(l)), 'CRM: "Keep as a separate paper" on the newer customer versions; a chain line under each file', out);
    ok(/Replaces the unsigned Contract v1/.test(out.note) && /Change order #1 v1 is signed — this is added as v2/.test(out.note), 'CRM: the non-blocking post note', out.note);
    ok(out.sw <= 390, 'no sideways scroll at phone width', out.sw);
    await browser.close();
  }
  const ph = fs.readFileSync(path.join(build, 'portal.html'), 'utf8');
  ok(/x\.status === 'replaced'/.test(ph) && /This document was replaced/.test(ph) && /data-gc-open-new/.test(ph), 'portal.html: a replaced paper shows "This document was replaced — open the new one" with a button, never a Sign button');
}
console.log('PORTALDOCS: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
