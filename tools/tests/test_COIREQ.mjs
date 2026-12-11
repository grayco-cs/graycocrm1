// test_COIREQ.mjs [index.html] — patch COIREQ without a browser or the cloud (made-up companies, people and mail only):
//  A. the page: the block once, every hook in place, the patch is idempotent; the block's own draft / missing / "asked for a COI" rules
//  B. _lib/coireq.js with in-memory stores: the agent setting (default, admin save, a GrayCo address refused), send (the holder's name /
//     address required; To = the setting whatever the page says; Cc / Reply-To office@; the [COI-…] tag kept or put back), the agent's
//     reply (tag, thread, holder + project; the same e-mail once; not the agent → nothing; a public mail domain is not "the agent's
//     company"; no sure match → the "pick the job" list + one Office To-Do, never a guess), pick, mark
//  C. coi-request.js: roles (a crew member is refused; only an admin changes the agent; the office may place an e-mail)
//  D. bid-inbox.js hands every inbound e-mail to the COI reader; the W-9 dated copy's 2024 spot (x 410, y 196)
//   node tools/tests/test_COIREQ.mjs [index.html]
import fs from 'fs'; import path from 'path'; import os from 'os'; import vm from 'vm'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '..', '..');
const require = createRequire(import.meta.url);
const html = process.argv[2] || path.join(root, 'index.html');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m + (i !== undefined ? ' ' + JSON.stringify(i).slice(0, 400) : '')); } };

/* ── A. the page ── */
const src = fs.readFileSync(html, 'utf8');
ok((src.match(/<script id="gc-patch-coireq">/g) || []).length === 1, 'the block is in the page once');
['W._gcCoiReq.leadButton(l, c)', 'W._gcCoiReq.gcBtn(l, g.name)', 'W._gcCoiReq.custButton(c, x)', 'W._gcCoiReq.jobTop(row, pid)', 'W._gcCoiReq.bidBtn(j)', "id: 'insurance', ic: '🛡'"].forEach(h => ok(src.split(h).length === 2, 'hook once: ' + h));
{ const tmp = path.join(os.tmpdir(), 'coireq_idem_' + process.pid + '.html'); fs.writeFileSync(tmp, src);
  const out = execFileSync('python3', [path.join(root, 'tools', 'patch_COIREQ.py'), tmp]).toString(); ok(/already patched/.test(out) && fs.readFileSync(tmp, 'utf8') === src, 'patch is idempotent'); fs.unlinkSync(tmp); }
const blk = src.slice(src.indexOf('<script id="gc-patch-coireq">') + '<script id="gc-patch-coireq">'.length); const code = blk.slice(0, blk.indexOf('</script>'));
ok(!/\balert\(|\bconfirm\(|\bprompt\(/.test(code.replace(/\/\*[\s\S]*?\*\//g, '')), 'no alert / confirm / prompt in the block');
ok(!/setInterval|SI\(/.test(code), 'no repeating timer in the block');
ok(!/#0f2440|#1e3a8a|#172554|navy/i.test(code.replace(/\/\*[\s\S]*?\*\//g, '')), 'no navy');
const sent = [];
const win = { console: { log(){}, warn(){} }, crypto: { getRandomValues(a){ for (let i = 0; i < a.length; i++) a[i] = (i * 37 + 11) % 256; return a; } }, setTimeout(){ return 0; }, URL, Blob: function(){}, atob: s => Buffer.from(s, 'base64').toString('latin1'),
  _crm: { users: [{ name: 'Pat Example', email: 'pat@example.test', role: 'Estimator' }], projects: [{ id: 'P1', name: 'Sample Clinic', address: '100 Test St, Memphis, TN' }], customers: [{ id: 'C1', company: 'Sample Builders, Inc.', name: 'Sam Sample', address: '200 Demo Ave', city: 'Memphis', state: 'TN', zip: '38103', email: 'sam@sample.test' }], projectDocs: [] },
  __GC_AUTH__: { email: () => 'pat@example.test', isAdmin: () => false, fresh: () => Promise.resolve({ access_token: 't' }) },
  fetch(u, o){ sent.push(JSON.parse(o.body)); return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify({ ok: true, cfg: { agentEmail: 'agent@insure.test', agentName: 'Ann Agent' }, requests: [], unmatched: [], level: 'pm' })) }); } };
const doc = { getElementById(){ return null; }, querySelectorAll(){ return []; }, addEventListener(){}, createElement(){ return { setAttribute(){}, style: {}, appendChild(){} }; }, head: { appendChild(){} }, body: { appendChild(){} } };
win.window = win; win.document = doc;
vm.runInNewContext(code, Object.assign(win, { window: win, document: doc }));
const Q = win._gcCoiReq;
ok(!!Q && typeof Q.open === 'function', 'the block runs and exposes _gcCoiReq');
const jc = Q.jobCtx('P1');
ok(jc.project.name === 'Sample Clinic' && jc.rec.kind === 'job' && jc.rec.pid === 'P1', 'a job fills the project from the record', jc);
const cc = Q.custCtx(win._crm.customers[0], { jobs: [win._crm.projects[0]] });
ok(cc.holder.name === 'Sample Builders, Inc.' && /200 Demo Ave, Memphis, TN 38103/.test(cc.holder.address) && cc.holder.email === 'sam@sample.test' && cc.project.name === 'Sample Clinic', 'a customer / GC fills holder legal name, address, e-mail and its job', cc);
const lc = Q.leadCtx({ id: 'L1', title: 'Warehouse Retrofit', address: '5 Mock Rd', city: 'Memphis', dueToCompany: 'Sample Builders, Inc.', notes: 'They need a certificate of insurance naming them additional insured before the walk.' }, { email: 'pm@sample.test' });
ok(lc.holder.name === 'Sample Builders, Inc.' && /200 Demo Ave/.test(lc.holder.address) && /certificate of insurance/i.test(lc.asks), 'a lead: the GC as holder (address from the customer list) and the "asked for a COI" note found', lc);
ok(!Q.textAsks(['Please send your COI/W-9 before the first payment.']), 'our own "send your COI" ask to a sub is not "they asked for a COI"');
ok(/rq|bid requirements/.test(Q.bidCtx({ id: 'B1', title: 'Gym', ownerGc: 'Mock GC LLC', requirements: { coi: true, coiGl: '$1M/$2M' } }).asks) && /General liability \$1M\/\$2M/.test(Q.bidCtx({ id: 'B1', requirements: { coiGl: '$1M/$2M' } }).text), 'a bid job: COI requirement → the card, the limits → the wording');
const q = { id: 'COI-ABC234', holder: { name: 'Sample Builders, Inc.', address: '200 Demo Ave, Memphis, TN 38103', email: 'sam@sample.test', copyHolder: true }, project: { name: 'Sample Clinic', address: '100 Test St', jobNo: '2041' }, wording: { ai: true, waiver: true, pnc: false, text: 'GL $1M/$2M' }, neededBy: '2026-12-15', sendTo: 'office@grayco-cs.com', byName: 'Pat Example', agentName: 'Ann Agent' };
const dt = Q.draftText(q);
ok(/^Hi Ann,/.test(dt) && /Certificate holder: Sample Builders, Inc\./.test(dt) && /Holder address: 200 Demo Ave/.test(dt) && /Project: Sample Clinic — Job #2041/.test(dt) && /Additional insured: Sample Builders/.test(dt) && /Waiver of subrogation/.test(dt) && !/Primary and non/.test(dt) && /• GL \$1M\/\$2M/.test(dt) && /Needed by: 12\/15\/2026/.test(dt) && /office@grayco-cs\.com and sam@sample\.test/.test(dt), 'the drafted e-mail carries everything', dt);
ok(Q.missing({ holder: { name: '', address: '' } }).join() === 'holder name,holder address' && !Q.missing(q).length, 'missing: the holder name and address only');

/* ── B. the server rules ── */
const fnDir = path.join(root, 'netlify', 'functions');
const CQ = require(path.join(fnDir, '_lib', 'coireq.js'));
const KV = {}, mails = [], todos = [], stored = [];
Object.assign(CQ._D, { now: () => Date.parse('2026-12-11T16:00:00Z'), kvGet: async k => KV[k] === undefined ? null : JSON.parse(JSON.stringify(KV[k])), kvPut: async (k, v) => { KV[k] = JSON.parse(JSON.stringify(v)); return true; },
  kvCas: async (k, f) => { const n = f(KV[k] === undefined ? null : JSON.parse(JSON.stringify(KV[k]))); if (n !== undefined) KV[k] = n; return { ok: true }; },
  storeFile: async (buf, t, n) => { stored.push(n); return { ref: 'sb:crm-files/' + require('crypto').createHash('sha256').update(buf).digest('hex') + '.pdf' }; },
  officeTodo: async (id, label) => { todos.push({ id, label }); return true; }, send: async p => { mails.push(p); return { ok: true, id: 're_' + mails.length }; }, shell: async h => h });
ok((await CQ.cfg()).agentEmail === 'adavis@clayandland.com' && (await CQ.cfg()).agentName === '', 'the agent setting reads the default before anyone saved one');
ok(!(await CQ.cfgSet({ agentEmail: 'someone@grayco-cs.com' }, { email: 'boss@grayco-cs.com' })).ok, 'a GrayCo address is refused as the agent');
ok((await CQ.cfgSet({ agentEmail: 'Agent@Insure.test', agentName: 'Ann Agent' }, { email: 'boss@grayco-cs.com' })).agentEmail === 'agent@insure.test', 'an admin saves the agent e-mail + name');
const who = { email: 'pat@grayco-cs.com', name: 'Pat Example' };
const r0 = await CQ.send({ holder: { name: 'Sample Builders, Inc.', address: '' }, text: 'x' }, who);
ok(!r0.ok && /address/.test(r0.error) && !mails.length, 'no address → not sent, says what is missing', r0);
const body = { id: 'COI-ABC234', sentKey: 'COI-ABC234', to: 'evil@other.test', rec: { kind: 'job', id: 'P1', pid: 'P1', name: 'Sample Clinic' }, holder: q.holder, project: q.project, wording: q.wording, neededBy: q.neededBy, sendTo: q.sendTo, subject: 'COI for Sample Builders — edited by me', text: 'Hi Ann,\n\nEdited body.' };
const r1 = await CQ.send(body, who);
const m1 = mails[0] || {};
ok(r1.ok && m1.to.join() === 'agent@insure.test' && m1.cc.join() === 'office@grayco-cs.com' && m1.reply_to.join() === 'pat@grayco-cs.com,office@grayco-cs.com' && /^Pat Example <pat@grayco-cs\.com>$/.test(m1.from), 'sent: To = the setting (not what the page said), Cc + Reply-To office@, from the person', m1);
ok(m1.subject === 'COI for Sample Builders — edited by me [COI-ABC234]' && /Edited body\./.test(m1.html) && m1.headers['X-GrayCo-Item'] === 'coi:COI-ABC234', 'the edited subject keeps the tag (put back), the edited body is what goes', m1.subject);
ok((await CQ.list()).length === 1 && (await CQ.list())[0].status === 'open' && (await CQ.list())[0].holder.name === 'Sample Builders, Inc.', 'the request is kept, open');
ok((await CQ.send(body, who)).already === true && mails.length === 1, 'the same approval twice sends once');
await CQ.send(Object.assign({}, body, { id: 'COI-XYZ789', sentKey: 'COI-XYZ789', holder: { name: 'Mock GC LLC', address: '9 Fake Way' }, project: { name: 'Riverside Gym' }, subject: '' }), who);
const PDF = Buffer.from('%PDF-1.4\n% coi\n'), PDF2 = Buffer.from('%PDF-1.4\n% coi two\n');
const mail = (o) => Object.assign({ from: { email: 'agent@insure.test', name: 'Ann' }, subject: '', text: '', headers: {}, messageId: '<m' + Math.random() + '@x>', files: [{ name: 'cert.pdf', type: 'application/pdf', buf: PDF }] }, o);
const i1 = await CQ.onInbound(mail({ subject: 'RE: COI for Sample Builders — edited by me [COI-ABC234]', messageId: '<a1@x>' }));
let L1 = (await CQ.list()).find(x => x.id === 'COI-ABC234');
ok(i1.matched && i1.by === 'tag' && L1.status === 'received' && L1.files.length === 1 && /^sb:crm-files\//.test(L1.files[0].ref), 'the agent’s reply with the tag → received, the PDF kept', i1);
ok((await CQ.onInbound(mail({ subject: 'RE: x [COI-ABC234]', messageId: '<a1@x>' }))).already === true && (await CQ.list()).find(x => x.id === 'COI-ABC234').files.length === 1, 'the same e-mail twice (another copy) is kept once');
ok(!(await CQ.onInbound(mail({ from: { email: 'someone@else.test' }, subject: '[COI-XYZ789]' }))).hit, 'not from the agent → nothing');
ok(!(await CQ.onInbound(mail({ subject: '[COI-XYZ789]', files: [] }))).hit, 'no PDF → nothing');
ok(CQ.fromAgent('assistant@insure.test', 'agent@insure.test') && !CQ.fromAgent('stranger@gmail.com', 'agent@gmail.com') && !CQ.fromAgent('x@grayco-cs.com', 'x@grayco-cs.com'), 'the agent’s company domain counts; a public mail domain or ours never does');
const i2 = await CQ.onInbound(mail({ subject: 'Certificate attached', text: 'Here is the certificate for Mock GC LLC, project Riverside Gym.', messageId: '<b1@x>', files: [{ name: 'gym.pdf', type: 'application/pdf', buf: PDF2 }] }));
ok(i2.matched && i2.by === 'holder+project' && i2.id === 'COI-XYZ789', 'no tag: holder + project name pick the one open request', i2);
await CQ.send(Object.assign({}, body, { id: 'COI-QQQ222', sentKey: 'COI-QQQ222', holder: { name: 'Another Owner LLC', address: '1 Demo Rd' }, project: { name: 'Clinic B' }, subject: 'COI request — Another Owner LLC — Clinic B' }), who);
const i3 = await CQ.onInbound(mail({ subject: 'Re: COI request — Another Owner LLC — Clinic B', messageId: '<c1@x>' }));
ok(i3.matched && i3.by === 'thread' && i3.id === 'COI-QQQ222', 'the thread (Re: our subject) matches when the tag was cut', i3);
const i4 = await CQ.onInbound(mail({ subject: 'Your certificates', text: 'See attached.', messageId: '<d1@x>' }));
const U = await CQ.unmatched();
ok(i4.hit && i4.matched === false && U.length === 1 && todos.length === 1 && /pick the job/.test(todos[0].label), 'not sure → "COI from our agent — pick the job" + one Office To-Do, never a guess', { i4, todos });
await CQ.onInbound(mail({ subject: 'Your certificates', text: 'See attached.', messageId: '<d1@x>' }));
ok((await CQ.unmatched()).length === 1 && todos.length === 1, 'the same unplaced e-mail twice is one item');
const pk = await CQ.pick({ mid: U[0].mid, pid: 'P1', jobName: 'Sample Clinic', holder: 'Sample Builders, Inc.' }, { name: 'Office Demo' });
ok(pk.ok && pk.request.status === 'received' && pk.request.rec.pid === 'P1' && pk.request.files.length === 1 && (await CQ.unmatched())[0].done === true, 'the office places it on a job', pk);
const mk = await CQ.mark({ id: 'COI-ABC234', what: 'filed', ref: L1.files[0].ref }, who);
ok(mk.ok && mk.request.filed[L1.files[0].ref], 'the page’s "filed in Files & Docs" is kept (filed once)');
const ar = await CQ.mark({ id: 'COI-QQQ222', what: 'archive' }, who);
ok(ar.ok && ar.request.archived === true && (await CQ.list()).length === 4, 'archive hides, never deletes');

/* ── C. the function's roles ── */
const FN = require(path.join(fnDir, 'coi-request.js'));
const call = async (lvl, b) => { FN._A.auth = async () => ({ ok: true, email: 'x@grayco-cs.com', name: 'X' }); FN._A.level = async () => lvl; const r = await FN.handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify(b) }); return { code: r.statusCode, j: JSON.parse(r.body) }; };
ok((await call('staff', { op: 'state' })).code === 403, 'a crew member (no admin / office / estimator / PM role) is refused');
ok((await call('pm', { op: 'state' })).j.cfg.agentEmail === 'agent@insure.test', 'an estimator / PM reads the state');
ok((await call('office', { op: 'cfg', agentEmail: 'new@insure.test' })).code === 403 && (await CQ.cfg()).agentEmail === 'agent@insure.test', 'only an admin changes the agent e-mail');
ok((await call('pm', { op: 'pick', mid: 'x', pid: 'P1' })).code === 403, 'an estimator / PM does not place agent e-mail (admin / office)');
ok((await call('pm', { op: 'state' })).j.unmatched.length === 0 && (await call('office', { op: 'state' })).j.canPick === true, 'the "pick the job" list is for admin / office');

/* ── D. the inbound hook, the W-9 spot ── */
const bi = fs.readFileSync(path.join(fnDir, 'bid-inbox.js'), 'utf8');
ok(/const mc = opts\._w9mail;/.test(bi) && /require\('\.\/_lib\/coireq\.js'\)\.onInbound\(mc\)/.test(bi), 'bid-inbox.js hands every inbound e-mail to the COI reader');
ok(/x: 410, y: 196, how: '2024'/.test(code) && /size: 11/.test(code) && /Couldn’t find the date line — date it by hand/.test(code), 'the stored W-9 copy: the 2024 Date line (x 410, y 196, Helvetica 11) or "date it by hand"');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
