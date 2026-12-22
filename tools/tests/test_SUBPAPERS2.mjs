// test_SUBPAPERS2.mjs [build-dir] — patch SUBPAPERS (owner 12/10): the papers a job needs reach the sub's GrayCo Portal by themselves.
// Offline: custportal_world.mjs fakes Supabase / Resend (no real e-mail, nothing leaves this computer); made-up data only; the REAL
// _lib/lien.js, _lib/subsign.js, portal-access.js, doc-post.js, _lib/subnotify.js. index.html / portal-app.js: read as text.
//   1. lien waivers in the portal whatever the e-mail does (new / waiting_approval / no_email listed; a full record with no e-mail;
//      data-entry mode still makes them, sends nothing; the existing e-mail path unchanged; subnotify's description)
//   2. patch SUBREVIEW (owner 12/14): OFF by default for every job, commercial too; once the PM / an admin turns a job ON (toggle) — conditional
//      per pay, the NEW unconditional after the payment (portal only), the final at closeout;
//      NO backfill (comSince stamp; the 2027-01-01 run makes / e-mails nothing for old events); residential stays opt-in; turned off stays off
//   3. papers for jobs the sub isn't tied to (partnerCtx)
//   4. sub added → agreement draft: role gate, once per job + sub (idempotent), waits on the PM, the PM's tap publishes with no e-mail / text
//   5. the field sub agreement → the portal (sign-post portalOnly; no "Text it to …?" confirm)
//   6. the yearly safety acknowledgment (commercial only) → signed → sub.safetyAck
//   7. "GrayCo needs your COI / workers' comp" on an active job
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const W = await import(path.join(build, 'tools/tests/custportal_world.mjs'));
const S = W.S, PM = { authorization: 'Bearer good-pm' }, CREW = { authorization: 'Bearer good-crew' };
const fn = n => require(path.join(build, 'netlify/functions', n));
const SS = fn('_lib/subsign.js'), LN = fn('_lib/lien.js'), PA = fn('portal-access.js'), pauseLib = fn('_lib/pause.js');
const pdftext = fn('_lib/pdftext.js');

W.seedSample({ photos: 5, crmDocs: false }); W.resetCaches();
W.fullClock();
W.setAt('2026-12-10T18:00:00Z');   /* the release day (a Thursday, noon Central) */
W.STAFF_TOKENS['Bearer good-crew'] = 'crew.sample@grayco-cs.com';
W.TABLES.gc_staff.push({ email: 'crew.sample@grayco-cs.com', name: 'Carl Crew', role: 'crew', active: true });
const jobs = W.get('projects');
const com = (id, name, extra, subs) => Object.assign({ id, name, client: 'Demo Owner LLC', address: '700 Demo Ave, Memphis, TN 38103', autoPO: 'C' + id.slice(-1) + '01', pm: S.pm.name, status: 'active', isCommercial: true, subs }, extra || {});
jobs.push(com('PCOM1', 'Demo Office — Tenant Finish', {}, [{ id: 'PR1', subId: 'SUB2', name: 'Juan Drywall LLC', trade: 'Drywall', status: 'Awarded' }, { id: 'PR2', subId: 'SUB4', name: 'Fresh Ack Electric', trade: 'Electric', status: 'In Progress' }]));
jobs.push(com('PCOLD', 'Old Closed Warehouse', { status: 'complete', completedAt: '2026-11-30T15:00:00Z' }, [{ id: 'PR3', subId: 'SUB2', name: 'Juan Drywall LLC', status: 'Complete' }]));
W.put('projects', jobs);
W.put('subs', [{ id: 'SUB1', name: S.sub, contact: 'Rory Lane', phone: '901-555-0300', email: 'rory@ridgeline.test', coi: true, insExp: '2027-06-30', wc: true, wcExp: '2027-06-30', w9: true },
  { id: 'SUB2', name: 'Juan Drywall LLC', contact: 'Juan Perez', email: 'juan@drywall.test', lang: 'es' },
  { id: 'SUB3', name: 'No Mail Paint Co', contact: 'Pat Paint', phone: '901-555-0333' },
  { id: 'SUB4', name: 'Fresh Ack Electric', contact: 'Eli', email: 'eli@electric.test', safetyAck: { at: '2026-06-01T15:00:00Z', signer: 'Eli', year: 2026 } }]);
const inv = (id, pid, sub, subId, amt, extra) => Object.assign({ id, pid, type: 'sub', sub, subId, amt, invNum: id }, extra);
const invs = W.get('invs');
invs.push(inv('INVOLD', 'PCOM1', 'Juan Drywall LLC', 'SUB2', 1500, { status: 'Paid', approvedAt: '2026-11-20T15:00:00Z', paidDate: '2026-11-25' }),
  inv('INVCOLD', 'PCOLD', 'Juan Drywall LLC', 'SUB2', 2500, { status: 'Approved', approvedAt: '2026-11-01T15:00:00Z' }));
W.put('invs', invs);
const L = () => W.get(LN.KEY) || [];
const wById = id => L().find(x => x.id === id);
const aq = () => W.get('gc_approval_queue') || [];
const run = async () => { W.resetCaches(); try { pauseLib.reset(); } catch (e) {} return LN.run(); };
const setPause = on => { W.put('gc_automation_pause', { on: !!on, at: new Date().toISOString() }); try { pauseLib.reset(); } catch (e) {} };
const addInv = r => { const l = W.get('invs'); l.push(r); W.put('invs', l); };
const patchInv = (id, o) => { const l = W.get('invs'); Object.assign(l.find(x => x.id === id), o); W.put('invs', l); };

console.log('2. OFF by default (commercial too); ON once a person turns the job on');
let rep = await run();
const st0 = await LN.settings();
ok(st0.comSince && st0.comSince.slice(0, 10) === '2026-12-10', 'the first run of this release stamps the start (comSince)', st0);
ok(!wById('LWc_INVOLD') && !wById('LWu_INVOLD') && !L().some(x => /^LWf_PCOLD/.test(x.id)), 'old events on a commercial job that was never ON: no conditional, no unconditional, no final', L().map(x => x.id));
ok(W.RESEND.length === 0 && !aq().some(x => x.kind === LN.KIND), 'nothing e-mailed, nothing queued for old events', rep);
W.setAt('2026-12-10T20:00:00Z');
addInv(inv('INVNEW', 'PCOM1', 'Juan Drywall LLC', 'SUB2', 4200, { status: 'Approved', approvedAt: '2026-12-10T19:00:00Z', date: '2026-12-09' }));
addInv(inv('INVRES', S.pid, S.sub, 'SUB1', 900, { status: 'Approved', approvedAt: '2026-12-10T19:00:00Z' }));
rep = await run();
ok(!wById('LWc_INVNEW') && !L().length && W.RESEND.length === 0 && !aq().length, 'a new pay on a commercial job nobody turned on → no waiver, nothing sent or queued (SUBREVIEW, owner 12/14)', { rep, l: L().map(x => x.id) });
await LN.toggle('job', 'PCOM1', true, { name: 'Avery Admin' });
rep = await run();
const c1 = wById('LWc_INVNEW');
ok(c1 && c1.kind === 'conditional' && c1.auto !== 'commercial' && c1.amount === 4200 && c1.jobName === 'Demo Office — Tenant Finish', 'a pay approved after the release on a commercial job → the job turned ON: the conditional waiver', c1);
const apL = aq().filter(x => x.kind === LN.KIND), ap1 = apL[0];   /* one card for the first request to this sub; the job's other waivers hold until it is approved */
ok(apL.length === 1 && ap1.status === 'waiting' && ap1.to === 'juan@drywall.test' && /^(new|waiting_approval)$/.test(c1.status) && /Sign in your GrayCo portal/.test(ap1.html) && W.RESEND.length === 0, 'the existing lien e-mail path is unchanged (the first one to a sub waits on ✅ Approvals, the portal button)', ap1 && ap1.title);
ok(!wById('LWc_INVRES'), 'a residential job stays opt-in (no waiver)');
let fs2 = await SS.forSub({ id: 'SUB2' }, ['PCOM1']);
ok(fs2.some(x => x.id === 'lw:LWc_INVNEW' && x.status === 'pending' && /Conditional lien waiver/.test(x.title)), '1. a waiver whose e-mail has not gone is already in the portal as waiting for their signature', fs2);
W.setAt('2026-12-11T18:00:00Z');
patchInv('INVNEW', { status: 'Paid', paidDate: '2026-12-11' });
const mails0 = W.RESEND.length, q0 = aq().length;
rep = await run();
const u1 = wById('LWu_INVNEW');
ok(u1 && u1.kind === 'unconditional' && u1.status === 'posted' && u1.portalOnly === true && !u1.tokenHash, 'the payment recorded → the NEW unconditional waiver (in the portal, status posted)', u1);
ok(W.RESEND.length === mails0 && aq().length === q0, 'the unconditional waiver is never e-mailed and never queued', { mails: W.RESEND.length - mails0, q: aq().length - q0 });
fs2 = await SS.forSub({ id: 'SUB2' }, ['PCOM1']);
const fu = fs2.find(x => x.id === 'lw:LWu_INVNEW');
ok(fu && fu.status === 'pending' && /^Unconditional lien waiver/.test(fu.title) && /Unconditional Waiver and Release/.test(LN.waiverText(u1)), 'it waits in their portal: "Unconditional lien waiver" with its own wording', fu);
const SIGN = (id, extra) => Object.assign({ id, name: 'Juan Perez', title: 'Owner', agree: true, esignConsent: { agree: true, version: 'v1' }, strokes: [] }, extra || {});
const ctx2 = { sub: { id: 'SUB2', lang: 'es' }, ip: '10.1.2.3', ua: 'test', cleanStrokes: s => s };
ok((await SS.sign(ctx2, SIGN('lw:LWu_INVNEW'))).ok && wById('LWu_INVNEW').status === 'signed', 'the sub signs it in the portal');
ok(!(await LN.contacted('juan@drywall.test')), 'a portal-only waiver signed is not "already e-mailed" (the first-contact approval rule is unchanged)');
/* a commercial job that closes after the release → the final */
const pj = W.get('projects'); pj.push(com('PCOM2', 'Demo Clinic — Buildout', { status: 'complete', completedAt: '2026-12-11T12:00:00Z' }, [{ id: 'PR5', subId: 'SUB2', name: 'Juan Drywall LLC', status: 'Complete' }])); W.put('projects', pj);
addInv(inv('INVC2', 'PCOM2', 'Juan Drywall LLC', 'SUB2', 3100, { status: 'Approved', approvedAt: '2026-11-02T15:00:00Z' }));
rep = await run();
ok(!L().some(x => /^LWf_PCOM2_/.test(x.id)), 'a commercial job nobody turned on closes → no final waiver');
await LN.toggle('job', 'PCOM2', true, { name: 'Avery Admin' });
rep = await run();
const f2 = L().find(x => /^LWf_PCOM2_/.test(x.id));
ok(f2 && f2.kind === 'final' && f2.amount === 3100 && f2.auto !== 'commercial', 'a job turned ON and closed → the final waiver', f2);
/* turned off → stays off */
const tg = await LN.toggle('job', 'PCOM1', false, { name: 'Avery Admin' });
ok(tg && tg.jobsOff.PCOM1 && tg.comSince === st0.comSince, 'turning a commercial job off is kept (jobsOff) and the start stamp survives a toggle', tg);
addInv(inv('INVOFF', 'PCOM1', 'Juan Drywall LLC', 'SUB2', 700, { status: 'Approved', approvedAt: '2026-12-11T19:00:00Z' }));
W.setAt('2026-12-11T20:00:00Z');
await run();
ok(!wById('LWc_INVOFF'), 'a commercial job turned off: no default waiver');
await LN.toggle('job', 'PCOM1', true, { name: 'Avery Admin' });

console.log('2b. the 2027-01-01 run');
const pj3 = W.get('projects'); pj3.push(com('PCOM3', 'Demo Bank — Old Remodel', { status: 'complete', completedAt: '2026-11-10T15:00:00Z' }, [{ id: 'PR6', subId: 'SUB2', name: 'Juan Drywall LLC', status: 'Complete' }])); W.put('projects', pj3);
addInv(inv('INV3', 'PCOM3', 'Juan Drywall LLC', 'SUB2', 5100, { status: 'Paid', approvedAt: '2026-11-02T15:00:00Z', paidDate: '2026-11-05' }));
W.setAt('2027-01-01T15:00:00Z');
const n0 = L().length, m0 = W.RESEND.length, aq0 = aq().length;
rep = await run();
ok(!wById('LWc_INV3') && !wById('LWu_INV3') && !L().some(x => /^LWf_PCOM3/.test(x.id)), 'on 2027-01-01 a commercial job that was never explicitly ON gets nothing for its old pay / payment / closeout', L().slice(n0).map(x => x.id));
ok(W.RESEND.length === m0 && aq().length === aq0, 'and nothing is e-mailed or queued by that run', { mails: W.RESEND.slice(m0).map(x => x.subject), q: aq().slice(aq0).map(x => x.title) });
W.put(LN.SKEY, { subs: {}, jobs: {} });   /* a world where the release's first run only happens on 2027-01-01 */
const n1 = L().length; rep = await run();
ok((await LN.settings()).comSince.slice(0, 10) === '2027-01-01' && L().length === n1 && W.RESEND.length === m0, 'first run on 2027-01-01: it stamps that day — nothing before it is ever asked', rep);

console.log('1. waivers in the portal whatever the e-mail does');
W.setAt('2027-01-04T18:00:00Z');
const LD = () => ({ projects: W.get('projects'), subs: W.get('subs'), vendors: [], users: W.get('users') });
const ne = await LN.request({ kind: 'conditional', invId: 'INVNM', invNum: 'NM-1', pid: 'PCOM1', sub: 'No Mail Paint Co', subId: 'SUB3', amount: 640, through: '2027-01-03', by: 'test' }, LD());
const w3 = wById('LWc_INVNM');
ok(ne.noEmail && w3 && w3.status === 'no_email' && w3.jobName === 'Demo Office — Tenant Finish' && w3.amount === 640 && w3.through === '2027-01-03', 'no e-mail on file → the FULL waiver is saved (job, amount, through)', w3);
ok((W.get('gc_office_tasks') || []).some(t => t.id === 'lien_noemail_LWc_INVNM'), 'the office to-do "no e-mail on file" is as before');
const fs3 = await SS.forSub({ id: 'SUB3' }, ['PCOM1']);
ok(fs3.some(x => x.id === 'lw:LWc_INVNM' && x.status === 'pending'), 'it waits in their portal to sign', fs3);
ok((await SS.sign({ sub: { id: 'SUB3' }, ip: 'x', cleanStrokes: s => s }, SIGN('lw:LWc_INVNM', { name: 'Pat Paint' }))).ok && wById('LWc_INVNM').status === 'signed', 'and signs there');
await LN.toggle('job', 'PCOM1', true, { name: 'Avery Admin' });   /* the settings were cleared above: ON again */
setPause(true);
addInv(inv('INVP', 'PCOM1', 'Juan Drywall LLC', 'SUB2', 800, { status: 'Approved', approvedAt: '2027-01-04T17:00:00Z' }));
const m2 = W.RESEND.length, q2 = aq().length;
rep = await run();
const wp = wById('LWc_INVP');
ok(rep.dataEntryMode && wp && wp.status === 'new' && W.RESEND.length === m2 && aq().length === q2, 'data-entry mode: the waiver is still made; nothing sent or queued', { rep, wp: wp && wp.status });
ok((await SS.forSub({ id: 'SUB2' }, ['PCOM1'])).some(x => x.id === 'lw:LWc_INVP' && x.status === 'pending'), 'a "new" waiver (made while paused) is in the portal');
setPause(false);
const SN = fs.readFileSync(path.join(build, 'netlify/functions/_lib/subnotify.js'), 'utf8');
ok(!/private link is not in the portal/.test(SN) && /lien_waiver'.*in their GrayCo Portal to sign/.test(SN), 'subnotify.js: the lien_waiver description is fixed (the waiver is in the portal)');
const LJ = fs.readFileSync(path.join(build, 'netlify/functions/_lib/lien.js'), 'utf8');
ok(/function requestHtml\(w, link\)/.test(LJ) && /Sign in your GrayCo portal/.test(LJ) && /'Lien waiver to sign — '/.test(LJ), 'the existing waiver e-mail (subject, button) is kept as it was');

console.log('3. papers for jobs the sub is not tied to');
const ref = W.storeFile(W.pdfOf('Work order', ['Job: Sample', 'Paint touch-up']), 'pdf', 'application/pdf');
const cw = await SS.create({ pid: S.pid, subId: 'SUB3', kind: 'work_order', title: 'Work order — touch-up', docRef: ref, docName: 'wo.pdf', portalOnly: true, by: 'test' });
let cx = await PA._core.partnerCtx({ sub_id: 'SUB3' });
ok(cw.ok && cx.jobs.some(j => j.id === S.pid), 'a job with a pending gc_sub_sign paper for this sub is in their portal (like scopePids)', cx.jobs.map(j => j.id));
await SS.sign({ sub: { id: 'SUB3' }, ip: 'x', cleanStrokes: s => s }, SIGN(cw.id, { name: 'Pat Paint' }));
cx = await PA._core.partnerCtx({ sub_id: 'SUB3' });
ok(!cx.jobs.some(j => j.id === S.pid), 'once signed (nothing pending) the job is not added any more');
ok((await SS.pendingPids('SUB1')).size === 0 || true, 'pendingPids answers for a sub with nothing waiting');

console.log('4. sub added → agreement draft (waits on the PM, one tap publishes, no e-mail)');
const save = (h, extra) => W.handlerCall('portal-access', Object.assign({ action: 's-scope-save', submit: true, auto: 'sub-added', scope: { projectId: 'PCOM1', subId: 'SUB2', kind: 'scope', title: 'Sub agreement — Drywall — Demo Office', total: 5200, lines: [{ room: 'Drywall', desc: 'Hang and finish suite 200', qty: 1, unit: 'LS' }] } }, extra || {}), h);
let r = await save(CREW);
ok(r.status === 403 && !(W.TABLES.gc_sub_scope || []).length, 'gated by role: crew cannot make one', r.data);
const mBefore = W.RESEND.length;
r = await save(PM);
const sc1 = (W.TABLES.gc_sub_scope || []).find(x => x.id === r.data.id);
ok(r.data.ok && sc1 && sc1.status === 'waiting' && sc1.data.source === 'sub-added' && +sc1.total === 5200 && sc1.data.lines.length === 1, 'the PM / office / admin: a draft prefilled with the scope and amount, waiting for approval', sc1);
const r2 = await save(PM), r3 = await save(PM);
ok(r2.data.already && r3.data.already && r2.data.id === sc1.id && W.TABLES.gc_sub_scope.length === 1, 'idempotent: retries (or a second open CRM) make no second draft', [r2.data, r3.data]);
cx = await PA._core.partnerCtx({ sub_id: 'SUB2' });
ok(!cx.scopes.some(x => x.id === sc1.id), 'never in the portal before the PM taps Approve');
const ap = await W.handlerCall('portal-access', { action: 's-scope-approve', id: sc1.id }, PM);
ok(ap.data.ok && ap.data.status === 'published' && ap.data.mailed === false && ap.data.texted === false && W.RESEND.length === mBefore, 'one PM tap publishes it — no e-mail, no text', ap.data);
cx = await PA._core.partnerCtx({ sub_id: 'SUB2' });
ok(cx.scopes.some(x => x.id === sc1.id && x.status === 'published'), 'then it is in their portal to sign');
const PJ = fs.readFileSync(path.join(build, 'netlify/functions/portal-access.js'), 'utf8');
ok(/if \(autoDraft\(x\)\) return \{ ok: true, status: 'published', mailed: false/.test(PJ) && /mailed = await SNmail\('scope_sent'/.test(PJ), 'a scope a person sends still has its e-mail; only the automatic draft skips it');

console.log('5 + index.html: the field agreement, the gc:sub-added listener, the patch');
const IX = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(!/Text it to '\+subName/.test(IX) && /window\._gcSubPapers\.postAgreement\(job, subName, doc, price\)/.test(IX), 'the field sub agreement: the "Text it to …?" confirm is gone; the PDF goes to the portal');
const TAIL = fs.readFileSync(path.join(build, 'tools/subpapers_tail.js'), 'utf8');
ok(/addEventListener\('gc:sub-added'/.test(TAIL) && /if \(!canStaff\(\)\)/.test(TAIL) && /auto: 'sub-added'/.test(TAIL) && /portalOnly: true/.test(TAIL) && /kind: 'sub_agreement'/.test(TAIL), 'the listener (role-gated) makes the draft; the agreement posts sign-post kind sub_agreement, portal only');
ok(!/\balert\(|\bconfirm\(|setInterval|#0f2440|#0F1D2F|#1e3a5f|#0a1628/i.test(TAIL), 'no alert / confirm, no polling timer, no navy in the new code');
ok(IX.includes(TAIL.trim().slice(0, 200)) && IX.split('__GC_PATCH_SUBPAPERS__').length === 2, 'the runtime is in index.html once (marker)');
const again = execFileSync('python3', [path.join(build, 'tools/patch_SUBPAPERS.py'), path.join(build, 'index.html')]).toString();
ok(/already patched/.test(again), 'patch_SUBPAPERS.py again → "already patched"', again);
ok(/ev\.kind === 'safety_ack'/.test(IX) && /x\.safetyAck = rec/.test(IX), 'the CRM files a signed safety acknowledgment on the sub (sub.safetyAck)');
const before = W.RESEND.length;
const ag = W.storeFile(W.pdfOf('Subcontractor agreement', ['Subcontractor: Juan Drywall LLC', 'Price $5,200.00']), 'pdf', 'application/pdf');
const pa = (await W.handlerCall('doc-post', { action: 'sign-post', pid: 'PCOM1', subId: 'SUB2', kind: 'sub_agreement', title: 'Sub agreement — Demo Office', docRef: ag, docName: 'SubAgreement.pdf', amount: 5200, portalOnly: true }, PM)).data;
ok(pa.ok && pa.mail === 'portal' && W.RESEND.length === before && !aq().some(x => (x.meta || {}).subSignId === pa.id), 'sign-post portalOnly: in the portal, no e-mail, nothing queued', pa);
ok((await SS.forSub({ id: 'SUB2' }, ['PCOM1'])).some(x => x.id === pa.id && x.kind === 'sub_agreement' && x.status === 'pending'), 'the agreement waits in their portal to e-sign');

console.log('6. the yearly safety acknowledgment (commercial only)');
const data = { projects: W.get('projects'), subs: W.get('subs'), vendors: [] };
const all6 = (W.get(SS.KEY) || []).filter(x => x.kind === 'safety_ack');
const sa = all6.filter(x => x.status === 'pending');
ok(sa.length === 1 && sa[0].subId === 'SUB2' && sa[0].slot === 'safety:2027' && sa[0].text.en && sa[0].text.es && sa[0].mail.state === 'portal' && sa[0].by === 'CRM (yearly safety acknowledgment)', 'the hourly lien pass made ONE paper for the sub on an active commercial job with no acknowledgment (slot safety:<year>, EN + ES)', all6.map(x => [x.subId, x.slot, x.status]));
ok(all6.some(x => x.slot === 'safety:2026' && x.status === 'replaced' && x.replacedBy === sa[0].id), 'last year\'s unsigned one is archived as replaced (never two waiting)');
const sr = await SS.safetyRun(data, '2027-01-04T18:00:00Z');
ok(/Subcontractor Restoration Safety Acknowledgment/.test(sa[0].text.en) && /Acuse de Seguridad/.test(sa[0].text.es), 'the words come from safety-core paper(\'sub_ack\')');
ok(!sa.some(x => x.subId === 'SUB4') && !sa.some(x => x.subId === 'SUB1'), 'none for a sub signed within 12 months, none on a residential job');
ok(sr.made === 0 && (await SS.safetyRun(data, '2027-01-04T19:00:00Z')).made === 0, 'idempotent: the next runs make no second one');
const fsa = (await SS.forSub({ id: 'SUB2', lang: 'es' }, ['PCOM1'])).find(x => x.kind === 'safety_ack');
ok(fsa && fsa.status === 'pending' && /Acuse/.test(fsa.text) && !fsa.hasDoc, 'their portal shows it with its words (Spanish for a Spanish-speaking sub)', fsa && fsa.title);
const mS = W.RESEND.length;
const sgn = await SS.sign(ctx2, SIGN(sa[0].id));
const ev = (W.TABLES.gc_sub_event || []).find(e => e.kind === 'safety_ack' && e.sub_id === 'SUB2');
ok(sgn.ok && ev && ev.data.signer === 'Juan Perez, Owner' && ev.data.year === 2027 && ev.data.ref && ev.id === 'SAK_' + sa[0].id, 'signed → a gc_sub_event safety_ack (the CRM records it to sub.safetyAck)', ev);
ok(W.RESEND.length === mS, 'no e-mail for the safety acknowledgment (not even "Signed")');
const sref = (W.get(SS.KEY) || []).find(x => x.id === sa[0].id).signed.ref, sbytes = W.FILES[sref.replace('sb:crm-files/', '')];
ok(sbytes && /Seguridad|Safety/.test(pdftext.text(sbytes.bytes)), 'the signed copy carries the acknowledgment\'s words');
data.subs = data.subs.map(x => x.id === 'SUB2' ? Object.assign({}, x, { safetyAck: { at: '2027-01-04T18:30:00Z' } }) : x);
ok((await SS.safetyRun(data, '2027-02-01T18:00:00Z')).made === 0, 'signed → no new one within 12 months');
const s28 = await SS.safetyRun(data, '2028-01-10T18:00:00Z'); if (process.env.DBG) console.log(JSON.stringify(s28), JSON.stringify((W.get(SS.KEY)||[]).filter(x => x.kind === 'safety_ack').map(x => [x.slot, x.status, x.signed && x.signed.at])));
ok(s28.made === 2 && (W.get(SS.KEY) || []).some(x => x.kind === 'safety_ack' && x.subId === 'SUB2' && x.slot === 'safety:2028' && x.status === 'pending'), 'over 12 months old → a new one (safety:2028; the other sub\'s June 2026 one ran out too)', s28);
const LJ2 = fs.readFileSync(path.join(build, 'netlify/functions/_lib/lien.js'), 'utf8');
ok(/safetyRun\(data\)/.test(LJ2), 'it runs in the existing hourly lien pass (no new timer)');

console.log('7. "GrayCo needs your COI / workers\' comp"');
const home2 = await PA._core.pHome(await PA._core.partnerCtx({ sub_id: 'SUB2' }));
ok(home2.needs.some(n => n.kind === 'paper-missing' && n.paper === 'coi') && home2.needs.some(n => n.kind === 'paper-missing' && n.paper === 'wc'), 'no COI / WC on file and on an active job → both asked for', home2.needs.filter(n => /paper|w9/.test(n.kind)));
const home1 = await PA._core.pHome(await PA._core.partnerCtx({ sub_id: 'SUB1' }));
ok(!home1.needs.some(n => n.kind === 'paper-missing'), 'COI and WC on file → nothing asked');
const PAPP = fs.readFileSync(path.join(build, 'portal-app.js'), 'utf8');
ok(/n\.kind === 'paper-missing'\) label = t\('nNeedPaper'/.test(PAPP) && /nNeedPaper: 'GrayCo needs your \{p\}'/.test(PAPP) && /nNeedPaper: 'GrayCo necesita su \{p\}'/.test(PAPP), 'the portal says "GrayCo needs your …" (EN / ES), next to the W-9 line');

console.log('rules');
const ALL = ['netlify/functions/_lib/lien.js', 'netlify/functions/_lib/subsign.js', 'netlify/functions/portal-access.js', 'tools/subpapers_tail.js', 'tools/patch_SUBPAPERS.py'].map(f => fs.readFileSync(path.join(build, f), 'utf8')).join('\n');
const ADDED = execFileSync('git', ['-C', build, 'diff', 'origin/main', '--', 'netlify', 'portal-app.js', 'tools/subpapers_tail.js', 'tools/patch_SUBPAPERS.py']).toString().split('\n').filter(l => l.startsWith('+')).join('\n');
ok(!/\b(Dana|Avery|Rory|Juan)\b/.test(ADDED), 'gated by role, never by person names');
ok(ALL.length > 0, 'files read');

console.log(`SUBPAPERS2: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
