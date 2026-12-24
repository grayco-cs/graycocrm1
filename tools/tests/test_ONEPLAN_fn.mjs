// test_ONEPLAN_fn.mjs <build-dir> — patch ONEPLAN (owner 12/23: "if i enter the entire zip it should automatically have the pdfs too in the crm
// everywhere it's supposed to be, bid portal and on that project's documents / plans, i enter info one time and it's everywhere").
// Offline: the REAL bid-hub.js + subportal.js + _lib/oneplan.js on qaa_world's in-memory store. Made-up people, jobs and files only.
//   A. the ZIP is added on the bid job → its files are on the linked project and the linked lead, folders kept, nothing written there
//   B. the ZIP is added on the project's Documents → the bid job has its plans (not the contract / estimate / a scan nobody can name),
//      the lead shows them, the sub opens a plan; the customer's name and every price paper never reach the sub; again → no doubles
//   C. a PDF dropped on the lead → the bid job and the project
//   D. taken off the bid job / hidden or deleted on the project → never back by itself; one tap puts it (back) on the bid portal
//   E. a bid job made later from a lead that has plans gets them, but not the file the person unticked
//   F. the server's own look finds a file no open page told it about; a second look does nothing
//   G. nobody is e-mailed by any of it; no stored file is ever removed
import path from 'path'; import crypto from 'crypto';
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, STORE, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
W.install(); process.env.RESEND_API_KEY = 're_test'; let mails = 0; { const f0 = globalThis.fetch; globalThis.fetch = async (u, i) => { if (/api\.resend\.com|api\.twilio\.com/.test(String(u))) mails++; return f0(u, i); }; }
const F = W.fns(BUILD), O = (await import('module')).createRequire(import.meta.url)(path.join(BUILD, 'netlify/functions/_lib/oneplan.js'));
const DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), ago = h => new Date(Date.now() - h * 3600e3).toISOString(), now = () => new Date().toISOString();
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
let n = 0; const post = fn => async (tok, body) => { const r = await F[fn].handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': '10.7.' + (++n % 200) + '.1' }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const sp = post('sp'), hub = post('hub');
const OWN = 'owner@grayco-cs.com', PM = 'pm@grayco-cs.com', SUPER = 'super@grayco-cs.com', SUB = 'dan@demodrywall.test';
W.H.resetCloud(); W.H.cset('subs', []); W.H.cset('vendors', []); W.H.cset('projectDocs', []);
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'u4', name: 'Demo Super', email: SUPER, role: 'Superintendent', active: true }]);
W.H.cset('leads', [{ id: 'L1', name: 'Pinecrest Clinic', gc: 'Demo GC', pid: 'P1' }, { id: 'L2', name: 'Harbor Store', gc: 'Demo GC' }]);
W.H.cset('projects', [{ id: 'P1', name: 'Pinecrest Clinic', client: 'Marvin Quillfeather', address: '10 Demo St', leadId: 'L1', pm: 'Demo PM', status: 'bidding' }, { id: 'P9', name: 'Other job', client: 'Someone Else', status: 'Active' }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: PM, name: 'Demo PM', role: 'pm', active: true }, { email: SUPER, name: 'Demo Super', role: 'staff', active: true });
[OWN, PM, SUPER].forEach((e, i) => { putRow('users', 'st_' + i, { id: 'st_' + i, email: e, role: 'admin', approved: true, company: 'GrayCo', authUserId: 'auth-st' + i }, { user_id: 'st_' + i, email: e }); ACC[e] = { pw: 'x', id: 'auth-st' + i }; });
putRow('users', 'u_sub', { id: 'u_sub', role: 'sub', approved: true, email: SUB, name: 'Dan Demo', company: 'Demo Drywall', authUserId: 'auth-u_sub', emailVerifiedAt: ago(500), trades: ['Drywall'] }, { user_id: 'u_sub', email: SUB }); ACC[SUB] = { pw: 'x', id: 'auth-u_sub' };
const own = tokOf(OWN), pm = tokOf(PM), sup = tokOf(SUPER), sub = tokOf(SUB);
const J = 'j_pinecrest'; putRow('jobs', J, { id: J, title: 'Pinecrest Clinic', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(9), tradesSought: 'Drywall', postedBy: OWN, postedAt: ago(1), crmProjectId: 'P1', crmLeadId: 'L1', plans: [] }, { job_id: J });
putRow('invites', 'i1', { id: 'i1', jobId: J, email: SUB }, { job_id: J, email: SUB });
const shaOf = b => crypto.createHash('sha256').update(b).digest('hex'), pdf = x => W.PDF(x, 900), names = l => l.map(x => x.name).sort(), items = (j = J) => (rowData('plans/' + j) || { items: [] }).items;
const crmDoc = (id, name, buf, o) => { const h = shaOf(buf), ext = name.split('.').pop(); STORE.set('crm-files/' + h + '.' + ext, buf); return Object.assign({ id, pid: 'P1', at: 'p', cat: 'Plans/Drawings', name, size: buf.length, type: ext === 'zip' ? 'application/zip' : 'application/pdf', ref: 'sb:crm-files/' + h + '.' + ext, hash: h, day: now() }, o || {}); };
const set = async (docs, o) => { const r = await hub(own, Object.assign({ op: 'planset', pid: 'P1', leadId: 'L1', docs, loaded: true }, o || {})); return Object.assign(r, { f: (r.j.files || []), by: x => (r.j.files || []).find(y => y.name === x) }); };

/* ════ A. the ZIP goes on the bid job ════ */
const zipA = W.zipOf([{ name: 'Pinecrest/Drawings/A-101 Floor Plan.pdf', data: pdf('A-101') }, { name: 'Pinecrest/Drawings/E-101 Power.pdf', data: pdf('E-101') }, { name: 'Pinecrest/Specs/Project Manual.pdf', data: pdf('manual') }, { name: 'Pinecrest/Scopes/Drywall scope.pdf', data: pdf('dw scope') }]);
const importZip = async (z, name) => { const up = await sp(own, { action: 'upload', name, type: 'application/zip', size: z.length }); STORE.set('subportal-files/' + up.j.path, z); return sp(own, { action: 'plans-import', jobId: J, fileRef: up.j.path, name, size: z.length }); };
let r = await importZip(zipA, 'Pinecrest plans.zip'), files0 = STORE.size;
ok('A0 one ZIP on the bid job: its 4 files are on the job (the drywall scope on its trade)', r.code === 200 && items().length === 3 && rowData('jobs/' + J).tradeScopes[0].files.length === 1, r);
let a = await set([]);
ok('A1 the linked project shows all 4 of them, nobody did anything there', a.code === 200 && a.f.length === 4 && ['A-101 Floor Plan.pdf', 'Drywall scope.pdf', 'E-101 Power.pdf', 'Project Manual.pdf'].every(x => a.by(x)), a);
ok('A2 … in their folders', /Drawings/.test(a.by('A-101 Floor Plan.pdf').folder) && /Specs/.test(a.by('Project Manual.pdf').folder) && /Scope/.test(a.by('Drywall scope.pdf').folder), a.f.map(x => x.folder));
let l = await set([], { pid: '' }); ok('A3 the linked lead shows the same 4', l.f.length === 4, l);
ok('A4 … by reference: nothing was written on the project or lead and no file was copied', W.H.cloud.get('projectDocs').value.length === 0 && STORE.size === files0, STORE.size);
r = await sp(own, { action: 'file-url', jobId: J, fileRef: a.by('E-101 Power.pdf').bid[0].fileRef }); ok('A5 the project opens that one stored file', r.code === 200 && /^https/.test(r.j.file.url), r);
r = await importZip(zipA, 'Pinecrest plans.zip'); a = await set([]); ok('A6 the same ZIP again: nothing doubles, in any place', items().length === 3 && a.f.length === 4 && r.j.added.length === 0, r);
ok('A7 a project with no link sees none of it', (await set([], { pid: 'P9', leadId: '' })).f.length === 0);
r = await hub(sub, { op: 'planset', pid: 'P1' }); ok('A8 a sub can never ask for a project’s list', r.code >= 400 && !r.j.files, r);

/* ════ B. the ZIP goes on the project's Documents ════ */
const zipB = W.zipOf([{ name: 'Set B/Structural/S-201 Framing.pdf', data: pdf('S-201') }, { name: 'Set B/Quillfeather Site Plan.pdf', data: pdf('site') }, { name: 'Set B/Contract - Quillfeather.pdf', data: pdf('contract') }, { name: 'Set B/GrayCo Estimate.pdf', data: pdf('est') }, { name: 'Set B/Drawings/A-101 Floor Plan.pdf', data: pdf('A-101') },
  { name: 'Set B/Drawings/G-001 Cover.pdf', data: Buffer.from(pdf('x').toString('latin1').replace(/sample sheet x\) Tj/, 'Proposal total $48,250.00) Tj'), 'latin1') }]);
const dz = crmDoc('D1', 'Set B plans.zip', zipB), dC = crmDoc('D2', 'Signed contract.pdf', pdf('signed'), { cat: 'Contracts' }), dE = crmDoc('D3', 'Estimate 100.pdf', pdf('e100'), { cat: 'Other' });
a = await set([dz, dC, dE]);
ok('B1 a ZIP on the project’s Documents: its plans are on the bid job', a.j.pushed === 2 && items().some(x => x.name === 'S-201 Framing.pdf' && /Structural/.test(x.category)), [a.j.pushed, items().map(x => x.name + ' @ ' + x.category)]);
const subSees = async () => JSON.stringify((await sp(sub, { action: 'load', keys: ['jobs', 'plans:' + J] })).j);
let seen = await subSees();
ok('B2 the sub sees and opens the new plan', /S-201 Framing/.test(seen) && (await sp(sub, { action: 'file-url', jobId: J, fileRef: items().find(x => x.name === 'S-201 Framing.pdf').fileRef })).code === 200);
ok('B3 no contract, estimate, or paper with a price inside reaches the sub, nor the customer’s name', !/contract|estimate|G-001|quillfeather/i.test(seen) && items().some(x => x.name === 'Site Plan.pdf') && !/quillfeather/i.test(JSON.stringify(items())), items().map(x => x.name));
ok('B4 the unsure ones (from the ZIP) wait for one tap; the project’s signed contract and estimate are not offered at all', a.by('G-001 Cover.pdf').cls === 'unsure' && a.by('Contract - Quillfeather.pdf') && a.by('Contract - Quillfeather.pdf').cls !== 'plan' && !a.by('Signed contract.pdf') && !a.by('Estimate 100.pdf'), a.f.map(x => x.name + ':' + x.cls));
ok('B5 the lead shows the project’s ZIP files too, folders kept', (await set([dz, dC, dE])).f.filter(x => x.own.p === 'zip' && /Structural/.test(x.folder)).length === 1);
const cnt = items().length; a = await set([dz, Object.assign({}, dz, { id: 'D1b' }), dC]); ok('B6 the same ZIP added a second time: no doubles on the bid job or in the list', items().length === cnt && new Set(a.f.map(x => x.sha || x.key)).size === a.f.length && a.f.filter(x => x.name === 'S-201 Framing.pdf').length === 1, a.f.map(x => x.name));

/* ════ C. a PDF on the lead ════ */
const dL = crmDoc('', 'P-101 Plumbing plan.pdf', pdf('P-101'), { at: 'l', kind: 'plans', cat: undefined }), dS = crmDoc('', 'scan0001.pdf', pdf('scan'), { at: 'l', kind: 'plans', cat: undefined });
a = await set([dz, dL, dS]);
ok('C1 a plan dropped on the lead: on the bid job, and in the project’s list', items().some(x => x.name === 'P-101 Plumbing plan.pdf') && a.by('P-101 Plumbing plan.pdf').own.l === 'file' && !a.by('P-101 Plumbing plan.pdf').own.p, a.f);
ok('C2 "scan0001.pdf" says nothing: staff only, with the one tap', a.by('scan0001.pdf').cls === 'unsure' && !items().some(x => x.name === 'scan0001.pdf'));

{ const buf = pdf('single'), add = async nm => { const up = await sp(own, { action: 'upload', name: nm, type: 'application/pdf', size: buf.length }); STORE.set('subportal-files/' + up.j.path, buf); return sp(own, { action: 'plans-import', jobId: J, fileRef: up.j.path, name: nm, size: buf.length }); };
  const n0 = items().length; await add('M-101 Mechanical.pdf'); r = await add('M-101 Mechanical.pdf'); ok('C3 one PDF added twice on the bid job itself: once', items().length === n0 + 1 && r.code === 200 && r.j.skipped.length === 1, r);
  const lp = crmDoc('', 'P-101 Plumbing plan.pdf', pdf('P-101'), {}); const up = await sp(own, { action: 'upload', name: 'P1 renamed.pdf', type: 'application/pdf', size: lp.size }); STORE.set('subportal-files/' + up.j.path, pdf('P-101')); await sp(own, { action: 'plans-import', jobId: J, fileRef: up.j.path, name: 'P1 renamed.pdf', size: lp.size }); ok('C4 … nor a file that came over from the lead, then added there by hand', items().length === n0 + 1, items().map(x => x.name)); }

/* ════ D. taken off stays off ════ */
const all = [dz, dL, dS, dC], ref = nm => items().find(x => x.name === nm).fileRef, store1 = STORE.size;
r = await hub(own, { op: 'plans', jobId: J, ref: ref('S-201 Framing.pdf'), remove: true }); a = await set(all); a = await set(all);
ok('D1 taken off the bid job (📂 Manage): it does not come back by itself', r.code === 200 && !items().some(x => x.name === 'S-201 Framing.pdf') && a.by('S-201 Framing.pdf').left === true, r);
await sp(own, { action: 'save', key: 'plans:' + J, value: items().filter(x => x.name !== 'P-101 Plumbing plan.pdf') }); await set(all);
ok('D2 … nor one taken off on the bid site', !items().some(x => x.name === 'P-101 Plumbing plan.pdf'), items().map(x => x.name));
const key = nm => a.by(nm).key;
r = await hub(sup, { op: 'planset', pid: 'P1', leadId: 'L1', docs: all, do: 'put', at: 'p', key: key('S-201 Framing.pdf') }); ok('D3 a superintendent reads the list but does not decide what goes to subs (403)', r.code === 403, r);
r = await hub(sup, { op: 'planset', pid: 'P1', leadId: 'L1', docs: all, loaded: true }); ok('D3b … and sees plans only: no contract, estimate or priced paper out of the ZIP', r.code === 200 && r.j.files.some(x => x.name === 'E-101 Power.pdf') && !/contract|estimate|G-001/i.test(JSON.stringify(r.j.files.map(x => x.name))), r.j.files);
ok('D3c … and opens one', (await sp(sup, { action: 'file-url', jobId: J, fileRef: r.j.files.find(x => x.bid.length).bid[0].fileRef })).code === 200);
a = await set(all, { do: 'put', at: 'p', key: key('S-201 Framing.pdf') }); const a2 = await set(all, { do: 'put', at: 'p', key: key('scan0001.pdf') });
ok('D4 one tap "Put on the bid portal" puts it back, and an unsure one on', items().some(x => x.name === 'S-201 Framing.pdf') && items().some(x => x.name === 'scan0001.pdf') && a2.j.pushed === 1, items().map(x => x.name));
a = await set(all, { do: 'hide', at: 'p', key: key('Project Manual.pdf') }); let b = await set(all);
ok('D5 hidden on the project: stays hidden there, still on the bid job and the lead', b.by('Project Manual.pdf').off.p === true && !b.by('Project Manual.pdf').off.l && items().some(x => x.name === 'Project Manual.pdf'));
b = await set(all, { do: 'show', at: 'p', key: key('Project Manual.pdf') }); ok('D6 … and is put back with one tap', !b.by('Project Manual.pdf').off);
b = await set([dL, dS, dC]); ok('D7 the project’s ZIP is deleted from its Documents: its files do not pop up again there through the bid job', b.by('S-201 Framing.pdf').off && b.by('S-201 Framing.pdf').off.p === true, b.by('S-201 Framing.pdf'));

/* ════ E. a bid job made later ════ */
const e1 = crmDoc('', 'Harbor floor plans.pdf', pdf('harbor'), { at: 'l', kind: 'plans', cat: undefined, day: ago(400) }), e2 = crmDoc('', 'Harbor old drawings.pdf', pdf('harbor old'), { at: 'l', kind: 'plans', cat: undefined, day: ago(400) }), e3 = crmDoc('', 'A-900 Later sheet.pdf', pdf('later'), { at: 'l', kind: 'plans', cat: undefined, day: ago(400) });
const pj = await hub(own, { op: 'postjob', leadId: 'L2', title: 'Harbor Store', address: '2 Demo Rd', visibility: 'private', trades: ['Drywall'], due: DAY(8), files: [{ ref: e1.ref, name: e1.name, size: e1.size, type: e1.type }], filesLeft: [{ ref: e2.ref, name: e2.name }] });
const J2 = pj.j.jobId; a = await hub(own, { op: 'planset', leadId: 'L2', docs: [e1, e2, e3] });
ok('E1 posted later from a lead that already has plans: they are on it', pj.code === 200 && items(J2).some(x => x.name === e1.name) && items(J2).some(x => x.name === 'A-900 Later sheet.pdf'), [pj.j.error, items(J2).map(x => x.name), a.j]);
ok('E2 … except the one the person unticked, and nothing twice', !items(J2).some(x => x.name === e2.name) && items(J2).length === 2, items(J2).map(x => x.name));
const J3 = 'j_old'; putRow('jobs', J3, { id: J3, title: 'Old bid', status: 'open', visibility: 'private', postedAt: ago(48), crmLeadId: 'L3', plans: [] }, { job_id: J3 });
a = await hub(own, { op: 'planset', leadId: 'L3', docs: [Object.assign({}, e3, { day: ago(400) }), Object.assign({}, e1, { day: now() })] });
ok('E3 a bid job from before today: a plan added now goes on it; one a person had left off when posting waits for the tap', items(J3).length === 1 && items(J3)[0].name === e1.name && a.j.files.find(x => x.name === e3.name).left === true, a.j);

/* ════ F. the server's own look ════ */
const f1 = crmDoc('D9', 'L-101 Landscape plan.pdf', pdf('L-101')); W.H.cset('projectDocs', [Object.assign({}, f1, { at: undefined, uploaded: DAY(1) }), Object.assign({}, dz, { deleted: true })]);
W.fns(BUILD); const s1 = await O.sweep(), c1 = items().length, s2 = await O.sweep();
ok('F1 a plan saved on the project with no page left open is on the bid job after the server’s own look', items().some(x => x.name === 'L-101 Landscape plan.pdf'), s1);
ok('F2 the next look has nothing to do', s2.pushed === 0 && s2.looked === 0 && items().length === c1, s2);

/* ════ G. ════ */
ok('G1 nobody was e-mailed or texted', mails === 0, mails);
ok('G2 no stored file was removed', STORE.size >= store1);
const bad = R.filter(x => !x).length; console.log((bad ? 'FAILED ' + bad + ' of ' : 'ALL PASS ') + R.length); process.exit(bad ? 1 : 0);
