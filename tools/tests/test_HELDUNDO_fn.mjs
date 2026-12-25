// test_HELDUNDO_fn.mjs — "↩ Undo" on an invoice whose e-mail waits on the ✋ "same e-mail to many people" card (12/25). Made-up jobs, the real portal functions, offline.
//   taken back → an approved ✋ card never sends it; taken back and sent again → the customer has it once; one already gone cannot be taken back;
//   handed over by hand while it waited → no e-mail; the last one taken back closes the ✋ card, and the next flood gets a new one
process.env.TWILIO_ACCOUNT_SID='ACx';process.env.TWILIO_AUTH_TOKEN='x';process.env.TWILIO_FROM='+19015550100';process.env.TWILIO_FROM_NUMBER='+19015550100';process.env.TWILIO_PHONE_NUMBER='+19015550100';
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url);
const W = await import('./custportal_world.mjs');
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 700))); };
W.setAt('2027-01-12T17:00:00Z'); W.fullClock(); W.seedSample({ photos: 0, crmDocs: false });
const S = W.S, C = require(path.join(W.FNDIR, 'portal.js'))._core, PM = S.pm.email;
const APM = 'apm.sample@grayco-cs.com', SUP = 'super.sample@grayco-cs.com', OFF = 'office.sample@grayco-cs.com';
Object.assign(W.STAFF_TOKENS, { 'Bearer good-apm': APM, 'Bearer good-super': SUP, 'Bearer good-office': OFF });
for (const [email, name] of [[APM, 'Avery Apm'], [SUP, 'Sam Super'], [OFF, 'Olive Office']]) W.TABLES.gc_staff.push({ email, name, role: 'staff', active: true });
const TOK = { pm: 'Bearer good-pm', admin: 'Bearer good-admin', apm: 'Bearer good-apm', super: 'Bearer good-super', office: 'Bearer good-office' };
const users0 = W.get('users').concat([{ id: 'UA', name: 'Avery Apm', email: APM, role: 'APM', active: true }, { id: 'US', name: 'Sam Super', email: SUP, role: 'Superintendent', active: true }, { id: 'UO', name: 'Olive Office', email: OFF, role: 'Office Manager', active: true }]);
const jobs0 = W.get('projects');
const inv = (id, o) => Object.assign({ id, pid: S.pid, invNum: id, type: 'client', amt: 900, status: 'sent', createdAt: new Date(Date.now() - 60000).toISOString(), date: new Date().toISOString().slice(0, 10), dueDate: '2027-03-15', client: 'Sample Customer' }, o);
const fresh = () => { C._reset(); if (W.resetCaches) W.resetCaches(); };
const setup = (iso, l, o) => { o = o || {}; W.setAt(iso); W.put('users', users0); W.put('projects', jobs0.map(p => p.id === S.pid ? Object.assign({}, p, o.job) : p)); W.put('invs', l()); W.put('invoices', []); W.put('changeOrders', o.cos || []); W.put('gc_approval_queue', o.cards || []); W.put('gc_office_tasks', []); W.put('gc_appr_trust', o.trust || {}); W.put('gc_cust_quiet', {}); W.RESEND.length = 0; fresh(); };
const call = async (who, b) => { fresh(); const r = await W.handlerCall('portal', Object.assign({ action: 'approval' }, b), { authorization: TOK[who] }); return Object.assign({ http: r.status || r.statusCode }, r.data); };
const press = (who, id, x) => call(who, Object.assign({ op: 'invsend', invoiceId: id }, x));
const cards = () => W.get('gc_approval_queue') || [], card = id => cards().find(x => x.meta && x.meta.invoiceId === id) || null;
const mails = () => W.RESEND.filter(x => !/@grayco-cs\.com/.test(JSON.stringify(x.to || (x.body && x.body.to) || ''))).length;
const seen = async id => { fresh(); const r = await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': S.link }); return r.data.money.invoices.some(x => x.id === id); };
const D1 = '2027-01-12T17:00:00Z';
const wipe=()=>{W.TABLES.gc_lead_inbox_kv=(W.TABLES.gc_lead_inbox_kv||[]).filter(x=>!/^gc_(cust_quiet|send_mass)/.test(x.key));W.put('gc_inv_sent',[]);};
const CQ=require(path.join(W.FNDIR,'_lib/custquiet.js')),REL=require(path.join(W.FNDIR,'cust-release.js'))._t;
const own=W.get('users').find(u=>/admin|owner/i.test(u.role))||{};
const J0=jobs0.find(p=>p.id===S.pid), em=n=>n===13?'sample.customer@example.com':'held'+n+'@example.test', pid=n=>n===13?S.pid:'PJ'+n, iid=n=>'HX'+n;
let clock; const go=ms=>{clock+=ms;W.setAt(new Date(clock).toISOString());};
const world=(iso)=>{clock=Date.parse(iso);W.setAt(iso);wipe();W.put('users',users0);W.put('projects',jobs0.concat([...Array(13)].map((_,n)=>Object.assign({pm:J0.pm,pmEmail:J0.pmEmail,status:'active',type:J0.type,address:(n+1)+'4 Oak St, Memphis, TN',autoPO:'S20'+n,contract:60000,createdAt:'2027-01-12T10:00:00Z',portal:J0.portal},{id:pid(n),name:'Held job '+n,client:'Person '+n,clientEmail:em(n),email:em(n),customerEmail:em(n)}))));
 W.put('invs',[...Array(14)].map((_,n)=>inv(iid(n),{pid:pid(n),status:'draft',amt:1000+n*37,desc:'Deposit '+n,createdAt:iso,updatedAt:iso})));W.put('invoices',[]);W.put('gc_approval_queue',[]);W.put('changeOrders',[]);W.put('gc_office_tasks',[]);W.put('gc_appr_trust',{});W.put('gc_sub_blocks',{});W.RESEND.length=0;CQ._t.massMemReset();fresh();};
const sent=n=>W.RESEND.filter(x=>JSON.stringify(x.to||(x.body&&x.body.to)||'').includes(em(n))).length;
const P=(who,n)=>{const c=(W.get('invs')||[]).find(x=>x.id===iid(n)),at=new Date().toISOString();return call(who,{op:'invsend',invoiceId:iid(n),was:c.updatedAt,inv:Object.assign({},c,{status:'sent',sentDate:at.slice(0,10),updatedAt:at,sendPress:{at,email:PM}})});};
const mass=()=>cards().filter(x=>x.kind==='mass_hold');const C1=n=>card(iid(n))||{};
const clockRun=async k=>{for(let i=0;i<k;i++){go(5*60000);fresh();await REL.runRelease({});}};
const items=async()=>(await CQ.list()).map(x=>[x.to,x.status,x.error||'']);
world(D1); for (let n = 0; n < 14; n++) await P('pm', n);
const H = [...Array(14)].map((_, n) => n).filter(n => Array.isArray(C1(n).massHeld)), [A, B, K, G] = [H[2], H[3], H[4], H[5]], undo = (w, n) => call(w, { op: 'trust_undo', id: C1(n).id }), num = () => (/to (\d+) more/.exec((mass().find(x => x.status === 'waiting') || {}).title || '') || [])[1];
ok(H.length === 9 && num() === '9', '9 of 14 wait on one card', [H.length, num()]);
const x1 = [await undo('super', A), await undo('apm', A)]; ok(x1.every(x => x.http === 403), 'no Undo for an APM or a superintendent', x1.map(x => x.http));
let u = [await undo('pm', A), await undo('pm', B)]; ok(u.every(x => x.ok) && C1(A).status === 'waiting' && !C1(A).massHeld, 'the PM takes two back', u.map(x => x.error)); ok(num() === '7', 'the ✋ card says 7', num());
go(65 * 60000); let z = await P('pm', B); ok(z.ok && sent(B) === 1, 'one of them sent again an hour later: it goes', [z, sent(B)]);
W.put('invs', W.get('invs').map(x => x.id === iid(K) ? Object.assign({}, x, { status: 'sent', handedAt: new Date().toISOString(), sentHow: 'already had it', sendPress: null }) : x));
/* its own card decided another way without the list knowing: the check before each message stops it */
W.put('gc_approval_queue', cards().map(x => x.id === C1(G).id ? Object.assign({}, x, { status: 'waiting' }) : x));
const ap = await call('admin', { op: 'approve', id: mass()[0].id }); ok(ap.ok, 'an admin approves the ✋ card', ap.error); await clockRun(24);
ok(sent(A) === 0, 'taken back: the customer gets nothing', sent(A)); ok(sent(B) === 1, 'taken back and sent again: once, not twice', sent(B)); ok(sent(K) === 0, 'handed over by hand meanwhile: no e-mail', sent(K)); ok(sent(G) === 0, 'its own card is not waiting for it any more: no e-mail', sent(G));
const rest = H.filter(n => ![A, B, K, G].includes(n)); ok(rest.every(n => sent(n) === 1 && C1(n).status === 'sent'), 'the others: once each, their card says sent', rest.map(n => [sent(n), C1(n).status]));
z = await undo('pm', rest[0]); ok(!z.ok && /already went out/.test(z.error || ''), 'one that went cannot be taken back', z);
/* approved, on its way: Undo is refused only when it really left */
world('2027-01-14T17:00:00Z'); for (let n = 0; n < 7; n++) await P('pm', n); const h2 = [...Array(7)].map((_, n) => n).filter(n => Array.isArray(C1(n).massHeld)); await call('admin', { op: 'approve', id: mass()[0].id });
z = await undo('pm', h2[1]); await clockRun(6); ok(z.ok && sent(h2[1]) === 0 && sent(h2[0]) === 1, 'approved but not yet its turn: Undo still stops it, the other goes', [z.error, sent(h2[1]), sent(h2[0])]);
/* all of them taken back */
world('2027-01-19T17:00:00Z'); for (let n = 0; n < 7; n++) await P('pm', n); const h3 = [...Array(7)].map((_, n) => n).filter(n => Array.isArray(C1(n).massHeld)); for (const n of h3) await undo('pm', n);
ok(h3.length === 2 && !mass().some(x => x.status === 'waiting'), 'the last one taken back: the ✋ card is closed', mass().map(x => [x.status, x.title]));
z = await P('pm', 8); ok(z.waits && mass().filter(x => x.status === 'waiting').length === 1 && num() === undefined ? /1 more person/.test(mass().find(x => x.status === 'waiting').title) : z.waits, 'the next one over the limit gets a card again', [z, mass().map(x => [x.status, x.title])]);
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
