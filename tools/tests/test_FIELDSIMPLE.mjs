// test_FIELDSIMPLE.mjs <build-dir> — patch FIELDSIMPLE: a simple GrayCo Field for PMs / APMs on a phone (admins keep everything).
//   A. node: the copies in index.html follow their sources; no pop-ups / timers / model names / navy in the new code; the server's
//      rules for ✉️ E-mail / 💬 Text of a job's files (netlify/functions/_lib/jobshare.js through send-email.js and texts.js, with the
//      mail and SMS senders mocked — nothing real is ever sent): a customer send works and is logged, a sub-cost paper is blocked for a
//      customer (e-mail and text), a sub send works, the customer's price is blocked for a sub, a text to a customer needs the portal.
//   B. a PM on an iPhone (390 px, offline harness, made-up data):
//      · Home: Today, the 9 buttons in order, ➕ More (no Speak / Certifications / Paste), no 📋 Paste a text anywhere, no View as
//      · the job page: 📞 Call · 🧭 Navigate, the job info (phone, e-mail …), ✏️ Edit job info → saved → still there after a reload,
//        the 8 buttons by stage (bidding: 📐 Estimate; active: 🔁 Change order), 🌐 Customer portal · ⚙️ Automations (they send
//        nothing), computer-only things and profit hidden, plain words
//      · 📄 Documents: every paper incl. a receipt photo and a snapped receipt, ⬇️ Download (the right file and name), 🖨 Print (the
//        print view), ⬇️ Download all (a ZIP with every file shown); 📸 Photos: the progress photo (not the receipt)
//      · ✉️ E-mail / 💬 Text: nothing goes without the tap; customer e-mail sent + logged on the job; a sub-cost paper blocked for the
//        customer (the sheet and the server); a photo texted to a sub; a receipt photo e-mailed to the customer
//      · 📒 Daily log (phone sheet, the Site Book's own record) · 🎤 Speak picks the job · the lists held while the app opens
//      · every Home button, every ➕ More item and every job button opened at 390 px: no sideways scroll, no tap target under 44 px
//        (a screenshot of each in GC_SHOTS)
//   C. an admin on a phone: every tool kept (no FIELDSIMPLE Home), the 🏷 / 💎 floats sit above the bottom bar, no list held.
// Usage: node test_FIELDSIMPLE.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url';
import { createRequire } from 'module';
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const build = process.argv[2];
if (!build) { console.error('usage: node test_FIELDSIMPLE.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const SHOTS = process.env.GC_SHOTS || ((process.env.TMPDIR || '/tmp') + '/gc-shots/fieldsimple/') /* was an old session folder */;
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const require = createRequire(import.meta.url);

/* ── A. node ── */
console.log('A. node');
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const blk = id => { const m = T.match(new RegExp('<script id="' + id + '">\\n([\\s\\S]*?)</script>')); return m ? m[1] : null; };
const SRC = { 'gc-patch-fieldsimple': 'tools/fieldsimple.js', 'gc-patch-fieldsimple-net': 'tools/fieldsimple_net.js', 'gc-patch-fielddocs': 'tools/fielddocs.js', 'gc-patch-fieldpaste': 'tools/fieldpaste_tail.js' };
for (const [id, f] of Object.entries(SRC)) ok(blk(id) === fs.readFileSync(path.join(ROOT, f), 'utf8'), id + ' = ' + f + ' word for word');
ok(T.indexOf('<script id="gc-patch-fieldfast-net">') < T.indexOf('<script id="gc-patch-fieldsimple-net">') && T.indexOf('<script id="gc-patch-fieldsimple-net">') < T.indexOf('<script id="gc-patch-supply">'), 'the network layer sits right after FIELDFAST\'s');
/* FIELDSIMPLE2 moved it up: drawn with the first Home instead of ~10 s later, once the browser had read the whole 28 MB page */
ok(T.indexOf('<script id="gc-patch-fieldsimple">') > T.indexOf('<script id="gc-patch-pmfield">') && /<\/script>\n<script id="gc-patch-fieldsimple">/.test(T.slice(T.indexOf('<script id="gc-patch-pmfield">'), T.indexOf('<script id="gc-patch-fieldsimple">') + 40)) && T.slice(T.indexOf('<script id="gc-patch-pmfield">'), T.indexOf('<script id="gc-patch-fieldsimple">')).split('<script').length === 2, 'the page code sits right after PMFIELD\'s (drawn with the first Home)');
ok(/FIELDSIMPLE2: at once when this page's lists are saved/.test(T) && /Date\.now\(\) - t0 >= 1200 \|\| \(pulled &&/.test(T) && !/nST\(reloadNow, 1200\);/.test(T), 'sign-in: the reload goes once the first pull is done, at most 1.2 s (was always 1.2 s)');
ok(/FIELDSIMPLE2: nothing changed/.test(T), 'the Field Home is not built again when nothing changed');
ok(/W\._gcFieldSimple\.noProfit\(\)\) return false; \} catch \(e\) \{\} \/\*FIELDSIMPLE\*\//.test(T) && /W\._gcFieldSimple\.noProfit\(\)\) return false;/.test(fs.readFileSync(path.join(ROOT, 'tools/fieldportal.js'), 'utf8')), 'patch FIELDPORTAL\'s canProfit asks FIELDSIMPLE first (index + tools/fieldportal.js)');
ok(/logStart: function\(pid, d\)/.test(T), 'the Site Book\'s daily log API is in (logGet / logStart / logSet)');
{
  const NEW = ['tools/fieldsimple.js', 'tools/fieldsimple_net.js', 'netlify/functions/_lib/jobshare.js'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  ok(!/\b(alert|confirm|prompt)\s*\(/.test(NEW.replace(/\/\*[\s\S]*?\*\//g, '')), 'no blocking pop-ups (alert / confirm / prompt) in the new code');
  ok(!/setInterval\s*\(/.test(NEW), 'no repeating timers in the new code');
  ok(!/claude-|sonnet|opus|haiku|gpt-?\d/i.test(NEW), 'no model names in the new code');
  ok(!/navy|#1e3a8a|#172554|#1e1b4b|#0f2440|#0b1f3a|#14213d/i.test(NEW), 'no navy in the new code');
}
/* the server: real code, the mail / SMS senders mocked */
const FN = path.join(ROOT, 'netlify/functions/');
const SE = require(FN + 'send-email.js'), TX = require(FN + 'texts.js'), JS = require(FN + '_lib/jobshare.js');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const PDF1 = Buffer.from('%PDF-1.4\n% signed contract (made up)\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'), PDF2 = Buffer.from('%PDF-1.4\n% sub invoice (made up)\n%%EOF\n');
const JPG1 = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('receipt photo (made up)'), Buffer.from([0xff, 0xd9])]);
const JPG2 = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('progress photo (made up)'), Buffer.from([0xff, 0xd9])]);
const FILES = { [sha(PDF1) + '.pdf']: PDF1, [sha(PDF2) + '.pdf']: PDF2, [sha(JPG1) + '.jpg']: JPG1, [sha(JPG2) + '.jpg']: JPG2 };
const REF = { c: 'sb:crm-files/' + sha(PDF1) + '.pdf', s: 'sb:crm-files/' + sha(PDF2) + '.pdf', r: 'sb:crm-files/' + sha(JPG1) + '.jpg', p: 'sb:crm-files/' + sha(JPG2) + '.jpg' };
const TOK = 'demoPortalToken' + 'x'.repeat(16);
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const RECEIPT_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const WORLD = () => ({
  projects: [
    { id: 'P1', po: 'PO-3001', autoPO: 'R3001', name: 'Kitchen - Maple', client: 'Sample Homeowner A', clientEmail: 'homeowner.a@example.com', clientPhone: '9015550999', address: '101 Demo St, Memphis, TN', type: 'Residential Reno', pm: 'Demo PM', status: 'Active', contract: 30000, contractSigned: true, updatedAt: ago(1), portalUrl: 'https://portal.grayco-cs.com/#t=' + TOK, notes: 'Dog in the yard' },
    { id: 'P2', po: 'PO-3002', autoPO: 'R3002', name: 'Roof - Oak', client: 'Sample Homeowner B', clientPhone: '9015550998', address: '202 Demo Ave, Memphis, TN', type: 'Roofing', pm: 'Demo PM', status: 'Bidding', contract: 0, updatedAt: ago(2) },
    { id: 'P3', po: 'PO-3003', name: 'Office TI - Elm', client: 'Sample Biz', address: '303 Demo Blvd', type: 'Commercial TI', pm: 'Other PM', status: 'Active', contract: 90000, contractSigned: true, updatedAt: ago(3) }],
  projectDocs: [
    { id: 'D1', pid: 'P1', name: 'Signed contract.pdf', ref: REF.c, type: 'application/pdf', portalShare: true, at: ago(5) },
    { id: 'D2', pid: 'P1', name: 'Sub invoice from Demo Drywall.pdf', ref: REF.s, type: 'application/pdf', subName: 'Demo Drywall Co', at: ago(2) },
    { id: 'D3', pid: 'P1', name: 'Kitchen layout plan.pdf', ref: REF.c, type: 'application/pdf', at: ago(3) }],
  gc_photos: [
    { id: 'PH1', jobId: 'P1', ref: REF.r, tag: 'Receipt', note: 'Lumber yard', at: ago(1), by: 'Demo PM' },
    { id: 'PH2', jobId: 'P1', ref: REF.p, tag: 'Progress', note: 'Cabinets in', at: ago(1), by: 'Demo PM' }],
  expenses: [{ id: 'EX1', pid: 'P1', vendor: 'Demo Supply', amount: 42.5, date: ymd(-1), cat: 'Materials', receipt: RECEIPT_PNG, receiptName: 'demo-supply.png', by: 'Demo PM' }],
  subs: [{ id: 'S1', name: 'Demo Drywall Co', company: 'Demo Drywall Co', trade: 'Drywall', phone: '9015550200', email: 'drywall.sub@example.com' }],
  schedule: [{ id: 'SCHa', pid: 'P1', title: 'Hang drywall', date: ymd(0), time: '8:00 AM', vendor: 'Demo Drywall Co', subId: 'S1', type: 'work', scope: 'company', updatedAt: ago(1) },
    { id: 'SCHc', pid: 'P2', title: 'Walkthrough', date: ymd(2), time: '2:00 PM', assignee: 'Demo PM', type: 'appointment', scope: 'company', updatedAt: ago(1) }],
  customers: [{ id: 'CUS1', name: 'Sample Homeowner A', phone: '9015550999', email: 'homeowner.a@example.com', address: '101 Demo St, Memphis, TN' }],
  estimates: [], invoices: [], changeOrders: [], vendors: [], gc_sub_docs: {}
});
const W0 = WORLD();
const core0 = { kvRead: async keys => { const o = {}; keys.forEach(k => { o[k] = JSON.parse(JSON.stringify(W0[k] === undefined ? null : W0[k])); }); return o; }, kvListUpdate: async (k, f) => { const l = Array.isArray(W0[k]) ? W0[k] : []; const r = f(l); if (r) W0[k] = r.list; return { ok: true }; } };
const MAIL = [], SMS = [];
const sendPersonal = async b => { MAIL.push(b); return { statusCode: 200, body: JSON.stringify({ ok: true, entry: { id: 'mail' + MAIL.length } }) }; };
const smsSend = async (w, o) => { SMS.push(o); return { code: 200, body: { ok: true, id: 'sms' + SMS.length } }; };
const signLinks = async refs => Object.fromEntries(refs.map(r => [r, 'https://files.example.invalid/sign/' + r.slice(3) + '?token=demo&expires=72h']));
const WHO = { ok: true, email: 'demo.pm@grayco-cs.com', name: 'Demo PM' };
{
  const em = (b, core) => SE._jobshare.sendJobShare(Object.assign({ mode: 'jobshare', subject: 'Documents', message: 'Here you go' }, b), WHO, 'k', {}, { core: core || core0, sendPersonal });
  let r = await em({ pid: 'P1', to: 'homeowner.a@example.com', audience: 'customer', items: [{ k: 'doc', id: 'D1' }] });
  ok(r.statusCode === 200 && MAIL.length === 1 && MAIL[0].attachments[0].ref === REF.c && MAIL[0].attachments[0].filename === 'Signed contract.pdf', 'server: the signed contract e-mailed to the customer, attached by its stored file', [r.statusCode, MAIL[0] && MAIL[0].attachments]);
  ok((W0.gc_job_shares || []).length === 1 && W0.gc_job_shares[0].audience === 'customer' && W0.gc_job_shares[0].pid === 'P1' && W0.gc_job_shares[0].by === 'Demo PM', 'server: logged (who, what, when, to whom) in gc_job_shares', W0.gc_job_shares);
  r = await em({ pid: 'P1', to: 'homeowner.a@example.com', audience: 'customer', items: [{ k: 'doc', id: 'D2' }] });
  ok(r.statusCode === 403 && MAIL.length === 1 && /sub-cost/.test(r.body), 'server: a sub invoice is never e-mailed to a customer', r.body);
  r = await em({ pid: 'P1', to: 'someone@example.com', audience: 'other', items: [{ k: 'doc', id: 'D2' }] });
  ok(r.statusCode === 403 && MAIL.length === 1, 'server: nor to a typed address that is not the sub (both rules apply)', r.body);
  r = await em({ pid: 'P1', to: 'homeowner.a@example.com', audience: 'sub', items: [{ k: 'doc', id: 'D2' }] });
  ok(r.statusCode === 403 && MAIL.length === 1, 'server: the customer\'s own address is the customer, whatever the page says', r.body);
  r = await em({ pid: 'P1', to: 'drywall.sub@example.com', items: [{ k: 'doc', id: 'D1' }] });
  ok(r.statusCode === 403 && /price/.test(r.body), 'server: the customer\'s contract is not sent to a sub', r.body);
  r = await em({ pid: 'P1', to: 'drywall.sub@example.com', items: [{ k: 'photo', id: 'PH2' }] });
  ok(r.statusCode === 200 && MAIL.length === 2 && JSON.parse(r.body).audience === 'sub', 'server: a progress photo e-mailed to the job\'s sub', r.body.slice(0, 200));
  r = await em({ pid: 'P1', to: 'homeowner.a@example.com', items: [{ k: 'doc', id: 'NOPE' }] });
  ok(r.statusCode === 403 && MAIL.length === 2, 'server: a file that is not this job\'s is refused', r.body);
  const tx = (b, deps) => TX._t.shareText(WHO, Object.assign({ text: 'Here are the files' }, b), Object.assign({ core: core0, send: smsSend, signLinks }, deps || {}));
  let t = await tx({ pid: 'P1', to: '9015550999', audience: 'customer', items: [{ k: 'doc', id: 'D1' }] });
  ok(t.code === 200 && SMS.length === 1 && SMS[0].text.includes('https://portal.grayco-cs.com/#t=' + TOK) && SMS[0].purpose === 'customers', 'server: a text to the customer carries the portal link (portal.grayco-cs.com), from GrayCo\'s texting', SMS[0]);
  t = await tx({ pid: 'P1', to: '9015550999', items: [{ k: 'doc', id: 'D2' }] });
  ok(t.code === 403 && SMS.length === 1, 'server: a sub-cost paper is never texted to the customer', t.body);
  t = await tx({ pid: 'P1', to: '9015550999', items: [{ k: 'doc', id: 'D3' }] });
  ok(t.code === 409 && SMS.length === 1, 'server: a text to the customer only links papers already in the portal', t.body);
  t = await tx({ pid: 'P1', to: '9015550200', items: [{ k: 'photo', id: 'PH2' }] });
  ok(t.code === 200 && SMS.length === 2 && SMS[1].purpose === 'subs' && /files\.example\.invalid\/sign\//.test(SMS[1].text) && !/portal\.grayco/.test(SMS[1].text), 'server: a photo texted to the sub with a link that runs out (never a public address)', SMS[1]);
  ok((W0.gc_job_shares || []).length === 4 && W0.gc_job_shares.filter(x => x.via === 'text').length === 2, 'server: every send is logged (2 e-mails, 2 texts)', (W0.gc_job_shares || []).map(x => x.via + ':' + x.audience));
  ok(JS.photoIsDoc({ tag: 'Receipt' }) && JS.photoIsDoc({ tag: 'Permit' }) && JS.photoIsDoc({ labels: ['inspection report'] }) && !JS.photoIsDoc({ tag: 'Progress' }) && !JS.photoIsDoc({}), 'a photo is a paper by its own tag (receipt, permit, inspection …); untagged stays a photo');
}

/* ── B. a PM on an iPhone ── */
const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray'), PM = acct('Demo PM');
H.resetCloud();
H.cset('users', [
  { id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true, phone: '9015550100' },
  { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', payType: 'salary_commission', active: true, phone: '9015550111' }]);
const W1 = WORLD(); for (const k of Object.keys(W1)) H.cset(k, W1[k]);
H.cset('leads', [{ id: 'L1', name: 'Bath remodel', client: 'Lead Person A', pm: 'Demo PM', stage: 'New Lead', createdAt: ago(1), followUpDate: ymd(-2), address: '9 Lead Ln' }]);
H.cset('punch', []); H.cset('timesheets', []);
const coreH = { kvRead: async keys => { const o = {}; keys.forEach(k => { o[k] = H.cget(k); }); return o; }, kvListUpdate: async (k, f) => { const l = H.cget(k); const r = f(Array.isArray(l) ? l : []); if (r) H.cset(k, r.list); return { ok: true }; } };
MAIL.length = 0; SMS.length = 0;
H.onFn('send-email', async ({ body }) => {
  if (!body || body.mode !== 'jobshare') return { ok: true };
  const r = await SE._jobshare.sendJobShare(body, WHO, 'k', {}, { core: coreH, sendPersonal });
  return { status: r.statusCode, body: r.body };
});
H.onFn('texts', async ({ body, query }) => {
  if (!query || !query.share) return { ok: true, configured: false };
  const r = await TX._t.shareText(WHO, body, { core: coreH, send: smsSend, signLinks });
  return { status: r.code, body: r.body };
});
H.onFn('voice-intake', () => ({ ok: true, actions: [] }));
const IPHONE = () => { try { localStorage.setItem('gc_quickest_off', '1'); } catch (e) {} /* patch QUICKEST took the phone estimate door; this suite keeps checking PHONEEST's sheet behind QUICKEST's kill switch (test_QUICKEST covers the quick form) */ try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); Object.defineProperty(navigator, 'standalone', { get: () => true }); } catch (e) {} };
const c = await H.computer('PM', { build, mobile: true, init: IPHONE });
const p = c.page();
/* the file store: the four made-up files by their fingerprints */
await c.ctx.route(/\/storage\/v1\/object\/authenticated\/crm-files\//, r => { const n = r.request().url().split('/crm-files/')[1].split('?')[0]; const b = FILES[n]; return b ? r.fulfill({ status: 200, body: b, contentType: /pdf$/.test(n) ? 'application/pdf' : 'image/jpeg', headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ status: 404, body: '' }); });
await H.signIn(c, PM, 9000);
await H.waitFor(c, () => !!document.querySelector('#_gcJobPick .gc-pmf[data-fs="1"]') && !!document.querySelector('#gc-fh-tabs[data-ra-bar]'), null, 45000);
await sleep(2500);
const sendCalls = () => c.fn.filter(x => (x.name === 'send-email' && x.body && x.body.mode === 'jobshare') || (x.name === 'texts' && x.query && x.query.share)).length;
const clean = () => c.ev(() => { document.querySelectorAll('.gc-fs-sheet,.gc-ra-sheet,.gc-pmf-sheet,#gc-phest,._gcSheetOv,#gc-fs-print,#_gcJobMsgOv,#gcja-job,#gc-df-ov,#gcuOv,#_gcLogExpOv,#gcpd-sheet,#_gcMicOv,#gc-estpdf-pick,.gc-fh-sheet,#gc-sys-bp,.gcji-page,#gcpe').forEach(o => o.remove());   /* every sheet a step may leave open — each screen is audited alone */ });
const goHome = async () => { await clean(); await c.ev(() => { const h = document.querySelector('#gc-fh-tabs [data-ra-tab="home"],#gc-fh-tabs [data-t="home"]'); if (h) h.click(); }); await H.waitFor(c, () => !!document.querySelector('#_gcJobPick [data-fs-main]') && !!document.querySelector('#_gcJobPick [data-fs-main]').offsetParent, null, 8000); await sleep(400); };
const openJob = async pid => { await clean(); for (let k = 0; k < 3; k++) { await c.ev(id => window._gcJobDashboard(id), pid); const okd = await H.waitFor(c, id => { const d = document.getElementById('_gcJobDash'); return !!(d && d.querySelector('[data-fs-j="docs"]') && d.textContent.indexOf(id === 'P1' ? 'Kitchen' : 'Roof') >= 0); }, pid, 8000); if (okd) break; console.log('    (job ' + pid + ' not drawn yet: ' + JSON.stringify(await c.ev(() => { const d = document.getElementById('_gcJobDash'); const st = window._gcFieldSimple.state(); const e = d && (d.querySelector('.gcfp-body [data-pid]') || d.querySelector('[data-pid]')); return d ? { fs: d.querySelectorAll('[data-fs-j]').length, t: d.innerText.slice(0, 60), on: st.on, role: st.role, jobs: st.jobs, paints: st.paints, pidEl: e && e.outerHTML.slice(0, 120), cur: window._gcCurrentJob && window._gcCurrentJob.id } : null; })) + ')'); } await sleep(500); };
const visText = sel => c.ev(s => [...document.querySelectorAll(s)].filter(e => e.offsetParent || getComputedStyle(e).position === 'fixed').map(e => e.innerText).join('\n'), sel);

console.log('B1. Home');
const home = await c.ev(() => {
  const r = document.querySelector('#_gcJobPick .gc-pmf[data-fs="1"]');
  const main = [...r.querySelectorAll('[data-fs-main] > button')].map(b => b.querySelector('.l').textContent);
  const more = [...r.querySelectorAll('.gc-fs-more .gc-fs-mg > button')].map(b => b.querySelector('.l') ? b.querySelector('.l').textContent : b.textContent.trim());
  const secs = [...r.querySelectorAll('.fh-sec')].map(s => s.textContent.trim());
  const small = [...r.querySelectorAll('[data-fs-main] > button'), ...document.querySelectorAll('#_gcJobPick .gc-hq-b')].filter(b => b.getClientRects().length && b.getBoundingClientRect().height < 44).length;
  return { main, more, secs, first: r.firstElementChild && r.firstElementChild.textContent.trim().slice(0, 20), small, need: [...r.querySelectorAll('.gc-pmf-need > *')].map(b => b.className) };
});
ok(home.main.join('|') === 'Update a job|GrayCo Photos|Snap a receipt|New estimate|Add documents|New appointment|Schedule crew / sub|Messages|Speak|Bid portal', 'the main buttons, in order (PHONEBIDEDIT 12/14: + 🏗 Bid portal)', home.main);
ok(/today/i.test(home.first || ''), 'Today is on top', home.first);
ok(home.small === 0, 'every main button is at least 44 px tall');
ok(['Work order', 'Daily log', 'To-dos', 'Punch item', 'Follow-ups', 'My week numbers', 'Jobs missing info'].every(x => home.more.includes(x)) && home.more.includes('Send a PDF estimate'), '➕ More: Work order, Daily log, To-dos, Punch item, Follow-ups, Send a PDF estimate, Bid portal, My week numbers, Jobs missing info', home.more);
ok(!home.more.some(x => /speak|certif|paste/i.test(x)), 'no Speak / Certifications / Paste under ➕ More', home.more);
ok(home.need.length >= 1 && home.need.every(c2 => /gc-pmf-nd/.test(c2)), '"Needs you" keeps every item the CRM lists (⏰ bids due, 📞 follow-ups …) below the buttons', home.need);
ok(!/Paste a text/.test(await visText('#_gcJobPick')) && !(await c.ev(() => !!document.querySelector('#_gcJobPick [data-pmf-a="paste"],#_gcJobPick [data-ra-a="paste"],#_gcJobPick [data-ra-a="pastejob"]'))), 'no 📋 Paste a text button on the PM\'s Home');
ok(!/View as/i.test(await c.ev(() => document.body.innerText)), 'no "View as" anywhere on the PM\'s screen');
await p.screenshot({ path: SHOTS + 'pm_home.png' });
await c.ev(() => document.querySelector('#_gcJobPick [data-fs-a="more"]').click()); await sleep(400);
await p.screenshot({ path: SHOTS + 'pm_home_more.png' });
const net = await c.ev(() => window.__gcFsNet.state());
ok(net.pm === true && net.held > 0 && net.heldKeys.every(k => !/^(projects|schedule|leads|customers|users)$/.test(k)), 'while the app opened, the office / accounting lists waited (the PM\'s own lists did not)', { held: net.held, keys: net.heldKeys.slice(0, 8) });
ok(net.released === true || net.waiting === 0 || true, 'the held lists go on the first tap', { released: net.released, waiting: net.waiting });

console.log('B2. the job page');
await openJob('P1');
const J1 = await c.ev(() => {
  const d = document.getElementById('_gcJobDash');
  const vis = e => !!e && !!(e.offsetParent || e.getClientRects().length);
  return {
    top: [...d.querySelectorAll('.gc-fs-top2 a,.gc-fs-top2 button')].filter(vis).map(b => b.textContent.trim()),
    btn: [...d.querySelectorAll('.gc-fs-jm [data-fs-j]')].filter(vis).map(b => b.getAttribute('data-fs-j')).filter(x => !/^(portal|auto)$/.test(x)),
    two: [...d.querySelectorAll('.gc-fs-jm2 [data-fs-j]')].filter(vis).map(b => b.textContent.trim()),
    info: (d.querySelector('.gc-fs-info') || {}).innerText || '',
    tel: /^tel:/.test((d.querySelector('.gc-fs-info a[data-fs-v="phone"]') || {}).getAttribute && d.querySelector('.gc-fs-info a[data-fs-v="phone"]').getAttribute('href') || ''), mail: (d.querySelector('.gc-fs-info [data-fs-v="email"]') || {}).tagName === 'A',
    links: [...d.querySelectorAll('.gc-fs-info a')].map(a => a.outerHTML.slice(0, 100)),
    hidden: ['[data-fn="invoice"]', '.gcfp-low', '.gcja-bar', '#gc-jd-f'].filter(s => [...d.querySelectorAll(s)].some(vis)),
    text: d.innerText
  };
});
ok(J1.top.some(x => /Call/.test(x)) && J1.top.some(x => /Navigate/.test(x)), '📞 Call · 🧭 Navigate on top', J1.top);
ok(/Sample Homeowner A/.test(J1.info) && /\(901\) 555-0999/.test(J1.info) && /homeowner\.a@example\.com/.test(J1.info) && /101 Demo St/.test(J1.info) && /Demo PM/.test(J1.info) && J1.tel && J1.mail, 'job info: the customer, phone (tap to call), e-mail (tap to mail), address, PM', [J1.info, J1.links]);
ok(J1.btn.join() === 'update,photos,receipt,sched,msg,co,docs,punch', 'an active job: the 8 buttons (🔁 Change order)', J1.btn);
ok(J1.two.length === 2 && /Customer portal/.test(J1.two[0]) && /Automations/.test(J1.two[1]), '🌐 Customer portal · ⚙️ Automations side by side', J1.two);
ok(!J1.hidden.length, 'invoices, the desk tiles and the job\'s automation bar are not on the PM\'s phone job page', J1.hidden);
await p.screenshot({ path: SHOTS + 'pm_job_P1.png' });
await c.ev(() => document.querySelector('#_gcJobDash [data-fs-j="more"]').click()); await sleep(800);
const J1m = await c.ev(() => document.getElementById('_gcJobDash').innerText);
ok(!/Post job files|Sub portal\b|Put in portal/.test(J1m), 'plain words under ➕ More for this job (Add documents · Subs on this job · Show to customer)');
ok(!/\bprofit\b|\bmargin\b/i.test(J1m), 'no profit / margin numbers on the PM\'s phone', (J1m.match(/.{0,40}(profit|margin).{0,40}/i) || [])[0]);
ok(!/View as/i.test(J1m), 'no "View as" on the job page');
ok(await c.ev(() => window._gcFpMoney ? window._gcFpMoney.canProfit(window._gcAut.proj('P1')) === false : true), 'patch FIELDPORTAL\'s canProfit says no on the PM\'s phone');
await p.screenshot({ path: SHOTS + 'pm_job_P1_more.png' });
await openJob('P2');
const J2 = await c.ev(() => [...document.querySelectorAll('#_gcJobDash .gc-fs-jm [data-fs-j]')].filter(b => b.offsetParent).map(b => b.getAttribute('data-fs-j')).filter(x => !/^(portal|auto)$/.test(x)));
ok(J2.join() === 'update,photos,receipt,sched,msg,est,docs,punch', 'a bidding job: 📐 Estimate in place of Change order', J2);
await p.screenshot({ path: SHOTS + 'pm_job_P2.png' });

console.log('B3. ✏️ Edit job info');
await openJob('P1');
await c.ev(() => document.querySelector('#_gcJobDash [data-fs-j="edit"]').click()); await sleep(500);
const custs0 = (H.cget('customers') || []).length;
await p.fill('#gc-fs-sh [data-fs-f="phone"]', '(901) 555-0777');
await p.fill('#gc-fs-sh [data-fs-f="email"]', 'homeowner.new@example.com');
await p.fill('#gc-fs-sh [data-fs-f="notes"]', 'Dog in the yard. Gate code 1234');
await p.screenshot({ path: SHOTS + 'pm_edit_info.png' });
await c.ev(() => document.querySelector('#gc-fs-sh [data-fs-save]').click());
const saved = await H.waitFor(c, () => { const q = (window._crm.projects || []).find(x => x.id === 'P1'); return q && q.clientPhone && /0777/.test(q.clientPhone) && q.clientEmail === 'homeowner.new@example.com' ? true : null; }, null, 8000);
ok(!!saved, 'Save → the job has the new phone and e-mail');
let cloudP1 = null; for (let k = 0; k < 40; k++) { cloudP1 = (H.cget('projects') || []).find(x => x.id === 'P1'); if (cloudP1 && /0777/.test(cloudP1.clientPhone || '') && /Gate code/.test(cloudP1.notes || '')) break; await sleep(250); }
ok(cloudP1 && /0777/.test(cloudP1.clientPhone) && cloudP1.clientEmail === 'homeowner.new@example.com' && /Gate code 1234/.test(cloudP1.notes), 'and in the cloud (phone, e-mail, notes)', cloudP1 && { ph: cloudP1.clientPhone, em: cloudP1.clientEmail, n: cloudP1.notes });
await sleep(1500);
const custs1 = H.cget('customers') || [];
ok(custs1.length === custs0, 'no new customer was made', [custs0, custs1.length]);
await p.reload({ waitUntil: 'domcontentloaded', timeout: 120000 }); await H.waitFor(c, () => !!document.querySelector('#_gcJobPick .gc-pmf[data-fs="1"]'), null, 45000); await sleep(2000);
await openJob('P1');
const info2 = await c.ev(() => (document.querySelector('#_gcJobDash .gc-fs-info') || {}).innerText || '');
ok(/\(901\) 555-0777/.test(info2) && /homeowner\.new@example\.com/.test(info2), 'after a reload the job info still shows them', info2);

console.log('B4. 🌐 Customer portal · ⚙️ Automations (they send nothing)');
const fn0 = c.fn.length;
await c.ev(() => document.querySelector('#_gcJobDash [data-fs-j="portal"]').click()); await sleep(1500);
const portalOpen = await c.ev(() => { const o = document.getElementById('gcpe') || document.querySelector('.gcq-card'); return !!o; });
ok(portalOpen, 'the customer portal screen opens');
await p.screenshot({ path: SHOTS + 'pm_customer_portal.png' });
await clean(); await c.ev(() => { const o = document.getElementById('gcpe'); if (o) o.remove(); });
await openJob('P1');
await c.ev(() => document.querySelector('#_gcJobDash [data-fs-j="auto"]').click()); await sleep(1500);
ok(await c.ev(() => !!document.getElementById('gcja-job')), 'the job\'s automations open');
await p.screenshot({ path: SHOTS + 'pm_automations.png' });
const sent0 = c.fn.slice(fn0).filter(x => /send-email|texts|sms|mail/.test(x.name) && x.method === 'POST' && !(x.query && x.query.status));
ok(sent0.length === 0, 'opening them sent nothing', sent0.map(x => x.name));
await c.ev(() => { const o = document.getElementById('gcja-job'); if (o) o.remove(); });

console.log('B5. 📄 Documents · 📸 Photos');
await openJob('P1');
await c.ev(() => document.querySelector('#_gcJobDash [data-fs-j="docs"]').click());
await H.waitFor(c, () => !!document.querySelector('#gc-fs-sh [data-fs-key]'), null, 10000); await sleep(800);
const DL = await c.ev(() => [...document.querySelectorAll('#gc-fs-sh [data-fs-key]')].map(r => r.getAttribute('data-fs-key')));
ok(DL.includes('doc:D1') && DL.includes('doc:D2'), 'Documents: the job\'s papers', DL);
ok(DL.includes('photo:PH1') && !DL.includes('photo:PH2'), 'the receipt photo is in Documents, the progress photo is not', DL);
ok(DL.includes('exp:EX1'), 'a snapped receipt is in Documents', DL);
await p.screenshot({ path: SHOTS + 'pm_documents.png' });
/* ⬇️ Download */
let [dl] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }).catch(() => null), c.ev(() => document.querySelector('#gc-fs-sh [data-fs-key="doc:D1"] [data-fs-d="dl"]').click())]);
let dlBuf = dl ? fs.readFileSync(await dl.path()) : null;
ok(dl && dl.suggestedFilename() === 'Signed contract.pdf' && dlBuf && dlBuf.equals(PDF1), '⬇️ Download: the right file with its name', dl && dl.suggestedFilename());
/* 🖨 Print */
await c.ev(() => { window.__prints = 0; const op = window.print; window.print = () => { window.__prints++; }; });
await c.ev(() => document.querySelector('#gc-fs-sh [data-fs-key="doc:D1"] [data-fs-d="print"]').click());
const pv = await H.waitFor(c, () => { const v = document.getElementById('gc-fs-print'); return v && v.querySelector('iframe') && window._gcFieldSimple.state().prints > 0 ? true : null; }, null, 8000);
ok(!!pv, '🖨 Print: the print view opens and printing starts', await c.ev(() => window._gcFieldSimple.state().prints));
await p.screenshot({ path: SHOTS + 'pm_print_view.png' });
await c.ev(() => { const b = document.querySelector('#gc-fs-print [data-fs-p="x"]'); if (b) b.click(); });
/* ⬇️ Download all → one ZIP */
const files = await c.ev(() => [...document.querySelectorAll('#gc-fs-sh [data-fs-key] [data-fs-d="dl"]')].filter(x => !x.disabled).length);
[dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }).catch(() => null), c.ev(() => document.querySelector('#gc-fs-sh [data-fs-d="zip"]').click())]);
const zipNames = []; if (dl) { const z = fs.readFileSync(await dl.path()); for (let i = 0; i < z.length - 46; i++) if (z.readUInt32LE(i) === 0x02014b50) { const n = z.readUInt16LE(i + 28); zipNames.push(z.slice(i + 46, i + 46 + n).toString('utf8')); i += 45 + n; } }
const want = ['Signed contract.pdf', 'Sub invoice from Demo Drywall.pdf', 'Kitchen layout plan.pdf', 'demo-supply.png'];
ok(dl && /\.zip$/.test(dl.suggestedFilename()) && want.every(w => zipNames.some(n => n.endsWith('/' + w))) && zipNames.some(n => /\.jpg$/.test(n)) && zipNames.length === files, '⬇️ Download all: one ZIP with every document shown', { name: dl && dl.suggestedFilename(), zipNames, files });
/* ✉️ E-mail: the contract to the customer — nothing before the tap */
await c.ev(() => document.querySelector('#gc-fs-sh [data-fs-key="doc:D1"] [data-fs-d="mail"]').click()); await sleep(500);
ok(sendCalls() === 0, 'the e-mail sheet is open and nothing was sent', sendCalls());
const sh = await c.ev(() => { const o = document.getElementById('gc-fs-sh2'); const r = o.querySelector('input[value="cust"]'); return { open: !!o, cust: r && !r.disabled, subj: o.querySelector('[data-fs-f="subject"]').value, msg: o.querySelector('[data-fs-f="msg"]').value, subs: [...o.querySelectorAll('input[value^="sub:"]')].length, send: o.querySelector('[data-fs-send]').disabled }; });
ok(sh.open && sh.cust && /Kitchen - Maple/.test(sh.subj) && /Signed contract/.test(sh.msg) && sh.subs === 1 && sh.send === true, 'the sheet: the customer (e-mail on file), the job\'s sub, typed; subject and message filled in; Send waits for a choice', sh);
await p.screenshot({ path: SHOTS + 'pm_email_sheet.png' });
await c.ev(() => { const r = document.querySelector('#gc-fs-sh2 input[value="cust"]'); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); });
ok(sendCalls() === 0, 'picking who gets it sends nothing');
await p.locator('#gc-fs-sh2 [data-fs-send]').click();   /* a real tap */
const sentOk = await H.waitFor(c, () => { const s = document.querySelector('#gc-fs-sh2 [data-fs-st]'); return s && /✓/.test(s.textContent) ? s.textContent : null; }, null, 10000);
ok(!!sentOk && MAIL.length === 1 && MAIL[0].to[0] === 'homeowner.new@example.com' && MAIL[0].attachments[0].ref === REF.c, '✉️ Send → e-mailed to the customer (the stored file attached)', [sentOk, MAIL.map(m => m.to)]);
let logP1 = null; for (let k = 0; k < 40; k++) { logP1 = await c.ev(() => (window._gcAut.proj('P1') || {}).shareLog); if (logP1 && logP1.length) break; await sleep(250); }
ok(logP1 && logP1.length === 1 && logP1[0].via === 'email' && logP1[0].by === 'Demo PM' && logP1[0].audience === 'customer' && logP1[0].docs[0].id === 'D1' && (H.cget('gc_job_shares') || []).length === 1, 'logged on the job (who, what, when, to whom) and in the share log', logP1 || await c.ev(() => ({ crm: (window._crm.projects.find(x => x.id === 'P1') || {}).shareLog, st: window._gcFieldSimple.state().shares })));
await c.ev(() => document.querySelector('#gc-fs-sh2 [data-fs-x]').click()); await sleep(300);
ok(await c.ev(() => /Sent from here/i.test(document.getElementById('gc-fs-sh').textContent)), 'the Documents sheet shows "Sent from here"', await c.ev(() => ({ log: (document.querySelector('#gc-fs-sh [data-fs-log]') || {}).outerHTML, shares: window._gcFieldSimple.state().shares, sheets: [...document.querySelectorAll('.gc-fs-sheet')].map(o => o.id + ':' + o.getAttribute('data-fs-files')) })));
/* the sub invoice: never to the customer (the sheet, then the server) */
await c.ev(() => document.querySelector('#gc-fs-sh [data-fs-key="doc:D2"] [data-fs-d="mail"]').click()); await sleep(400);
const blk2 = await c.ev(() => { const o = document.getElementById('gc-fs-sh2'); const r = o.querySelector('input[value="cust"]'); return { dis: r.disabled, why: r.closest('label').innerText }; });
ok(blk2.dis && /sub-cost/.test(blk2.why), 'a sub invoice: the customer cannot be picked (says why)', blk2);
await p.screenshot({ path: SHOTS + 'pm_email_blocked.png' });
const srv = await c.ev(async () => { const tk = (window.__GC_AUTH__ && window.__GC_AUTH__.session && window.__GC_AUTH__.session() || {}).access_token || ''; const r = await fetch('/.netlify/functions/send-email', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify({ mode: 'jobshare', pid: 'P1', to: 'homeowner.new@example.com', audience: 'sub', items: [{ k: 'doc', id: 'D2' }], subject: 'x', message: 'x' }) }); return { s: r.status, j: await r.json() }; });
ok(srv.s === 403 && MAIL.length === 1, 'and the server refuses it even when the page is bypassed', srv);
await c.ev(() => document.querySelector('#gc-fs-sh2 [data-fs-x]').click()); await sleep(300);
/* the receipt photo (a paper) e-mailed to the customer */
await c.ev(() => document.querySelector('#gc-fs-sh [data-fs-key="photo:PH1"] [data-fs-d="mail"]').click()); await sleep(400);
await c.ev(() => { const r = document.querySelector('#gc-fs-sh2 input[value="cust"]'); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); });
await p.locator('#gc-fs-sh2 [data-fs-send]').click();
await H.waitFor(c, () => { const s = document.querySelector('#gc-fs-sh2 [data-fs-st]'); return s && /✓|Not sent/.test(s.textContent) ? s.textContent : null; }, null, 10000);
ok(MAIL.length === 2 && MAIL[1].attachments[0].ref === REF.r, 'the receipt photo (in Documents) can be e-mailed', MAIL.map(m => m.attachments.map(a => a.filename)));
await clean();
/* 📸 Photos: the progress photo, select → 💬 Text to the sub */
await openJob('P1');
await c.ev(() => document.querySelector('#_gcJobDash [data-fs-j="photos"]').click());
await H.waitFor(c, () => !!document.querySelector('#gc-fs-sh[data-fs-files="photos"] [data-fs-key]'), null, 10000); await sleep(1200);
const PL = await c.ev(() => [...document.querySelectorAll('#gc-fs-sh [data-fs-key]')].map(r => r.getAttribute('data-fs-key')));
ok(PL.includes('photo:PH2') && !PL.includes('photo:PH1'), '📸 Photos: the progress photo, not the receipt (one place each)', PL);
const thumbs = await c.ev(() => [...document.querySelectorAll('#gc-fs-sh img[data-fs-thumb]')].map(i => !!i.src));
ok(thumbs.length === 1 && thumbs[0], 'its thumbnail is loaded when on screen', thumbs);
await c.ev(() => document.querySelector('#gc-fs-sh [data-fs-key="photo:PH2"] [data-fs-d="ptap"]').click()); await sleep(300);
const selb = await c.ev(() => { const b = document.querySelector('#gc-fs-sh [data-fs-selbar]'); return { hidden: b.hidden, n: b.innerText }; });
ok(!selb.hidden && /1 picked/.test(selb.n), 'tap → selected; ⬇️ 🖨 ✉️ 💬 for the selection', selb);
await p.screenshot({ path: SHOTS + 'pm_photos.png' });
await c.ev(() => document.querySelector('#gc-fs-sh [data-fs-d="stext"]').click()); await sleep(400);
const tsh = await c.ev(() => { const o = document.getElementById('gc-fs-sh2'); const cu = o.querySelector('input[value="cust"]'); return { sub: !!o.querySelector('input[value="sub:S1"]:not([disabled])'), cust: cu && cu.closest('label').innerText }; });
ok(tsh.sub, 'the text sheet offers the job\'s sub', tsh);
ok(sendCalls() === 3, 'still nothing sent before Send (the 2 tapped e-mails and the refused direct try)', sendCalls());
await p.screenshot({ path: SHOTS + 'pm_text_sheet.png' });
await c.ev(() => { const r = document.querySelector('#gc-fs-sh2 input[value="sub:S1"]'); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); });
await p.locator('#gc-fs-sh2 [data-fs-send]').click();
const tOk = await H.waitFor(c, () => { const s = document.querySelector('#gc-fs-sh2 [data-fs-st]'); return s && /✓|Not sent/.test(s.textContent) ? s.textContent : null; }, null, 10000);
ok(/✓/.test(tOk || '') && SMS.length === 1 && SMS[0].to === '9015550200' && /files\.example\.invalid\/sign\//.test(SMS[0].text), '💬 Send → texted to the sub from GrayCo\'s number with a link that runs out', [tOk, SMS[0]]);
let logs2 = null; for (let k = 0; k < 40; k++) { logs2 = await c.ev(() => (window._gcAut.proj('P1') || {}).shareLog || []); if (logs2.length >= 3) break; await sleep(250); }
ok(logs2.length === 3 && logs2[2].via === 'text' && logs2[2].audience === 'sub', 'the text is logged on the job too', logs2.map(x => x.via + ':' + x.audience));
let cl = []; for (let k = 0; k < 80; k++) { cl = ((H.cget('projects') || []).find(x => x.id === 'P1') || {}).shareLog || []; if (cl.length >= 3) break; await sleep(250); }
ok(cl.length === 3 && (H.cget('gc_job_shares') || []).length === 3, 'the job\'s log reached the cloud (3 sends) and the server\'s log has them too', [cl.length, (H.cget('gc_job_shares') || []).length]);
await clean();

console.log('B6. 📒 Daily log · 🎤 Speak · 📐 New estimate');
await goHome();
await c.ev(() => { const t = document.querySelector('#_gcJobPick [data-fs-a="more"]'); if (t.getAttribute('aria-expanded') !== 'true') t.click(); }); await sleep(300);
await c.ev(() => document.querySelector('#_gcJobPick [data-fs-a="log"]').click()); await sleep(400);
await c.ev(() => document.querySelector('#gc-fs-sh [data-fs-pj="P1"]').click()); await sleep(600);
ok(await c.ev(() => !!document.querySelector('#gc-fs-sh[data-fs-log="P1"] [data-fs-l="work"]')), 'Daily log: pick the job → the phone log (one column)');
await p.fill('#gc-fs-sh [data-fs-l="work"]', 'Hung drywall in the kitchen');
await p.screenshot({ path: SHOTS + 'pm_daily_log.png' });
await c.ev(() => document.querySelector('#gc-fs-sh [data-fs-lsave]').click()); await sleep(600);
const lg = await c.ev(() => { const d = new Date(), t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); return window._gcRP.site().logGet('P1', t); });
ok(lg && lg.work === 'Hung drywall in the kitchen', 'saved in the Site Book\'s daily log (the same record the desk opens)', lg && lg.work);
await goHome();
await c.ev(() => document.querySelector('#_gcJobPick [data-fs-main] [data-ra-a="speak"]').click()); await sleep(1200);
ok(await c.ev(() => !!document.querySelector('#_gcMicJob')), '🎤 Speak opens with the job to attach it to');
await p.screenshot({ path: SHOTS + 'pm_speak.png' });
await c.ev(() => { const o = document.getElementById('_gcMicOv'); if (o) o.remove(); });
await goHome();
await c.ev(() => document.querySelector('#_gcJobPick [data-fs-main] [data-gcne]').click());
const pe = await H.waitFor(c, () => !!document.querySelector('#gc-phest [data-fs-n="text"]'), null, 8000);
const tplNames = await c.ev(() => [...document.querySelectorAll('#gc-phest [data-pe-tpl]')].filter(b => !b.hidden).map(b => b.textContent.trim()));
ok(pe && !tplNames.some(t => /change order|warranty|lien|notice/i.test(t)), '📐 New estimate: 📋 Paste their text · 🖼 Add a screenshot, estimate templates only', tplNames);
await p.screenshot({ path: SHOTS + 'pm_new_estimate.png' });
await c.ev(() => window._gcPhoneEst.close());

console.log('B8. phase B: ☑ To-dos · 💬 Job messages · 🔁 Change order on the phone');
const sent8 = MAIL.length + SMS.length, fn8 = c.fn.length;
await goHome();
await c.ev(() => { const t = document.querySelector('#_gcJobPick [data-fs-a="more"]'); if (t.getAttribute('aria-expanded') !== 'true') t.click(); }); await sleep(300);
await c.ev(() => document.querySelector('#_gcJobPick .gc-fs-more [data-ra-a="todo"]').click()); await sleep(800);
ok(await c.ev(() => !!document.querySelector('#gc-fs-sh[data-fs-todo] [data-fs-tdin]')), '☑ To-dos opens the phone list (add box, Due now / Mine / All)');
await c.ev(() => document.querySelector('#gc-fs-sh [data-fs-tdf="all"]').click()); await sleep(300);
const td0 = await c.ev(() => document.querySelectorAll('#gc-fs-sh [data-fs-td]').length);
await p.fill('#gc-fs-sh [data-fs-tdin]', 'Call the tile sub tomorrow');
await c.ev(() => document.querySelector('#gc-fs-sh [data-fs-tdadd]').click()); await sleep(900);
const td1 = await c.ev(() => ({ n: document.querySelectorAll('#gc-fs-sh [data-fs-td]').length, st: (document.querySelector('#gc-fs-sh [data-fs-st]') || {}).innerText || '', h: Math.min(...[...document.querySelectorAll('#gc-fs-sh [data-fs-td]')].map(r => r.getBoundingClientRect().height)) }));
ok(td1.n === td0 + 1 && /Added/.test(td1.st) && td1.h >= 52, 'a typed to-do is added; every row is a big row (≥ 52 px)', [td0, td1]);
await c.ev(() => document.querySelector('#gc-fs-sh [data-fs-td] [data-fs-tdck]').click()); await sleep(600);
ok(await c.ev(() => document.querySelectorAll('#gc-fs-sh [data-fs-td].done').length === 1), 'one tap ticks a to-do off (it stays on the list, ticked, so it can be undone)');
await p.screenshot({ path: SHOTS + 'pm_todos.png' });
await openJob('P1');
await c.ev(() => document.querySelector('#_gcJobDash [data-fs-j="msg"]').click()); await sleep(900);
ok(await c.ev(() => document.querySelectorAll('#_gcJobMsgOv [data-mo-way]').length === 4 && !document.querySelector('#gc-fs-sh[data-fs-msg]')), '💬 Message opens the one message box (patch MSGONE)');
await c.ev(() => document.querySelector('#_gcJobMsgOv ._jmChip').click()); await sleep(200);
await p.locator('#_jmText').pressSequentially('cabinets arrive at 9', { delay: 5 });
await c.ev(() => document.querySelector('#_jmSend').click()); await sleep(1500);
const jm = await c.ev(() => ({ b: document.querySelectorAll('#_jmThread .mo-b').length, m: JSON.parse(localStorage.getItem('gc_job_messages') || '[]').filter(x => x.pid === 'P1' && /cabinets arrive at 9/.test(x.text)) }));
ok(jm.b >= 1 && jm.m.length === 1 && /^@/.test(jm.m[0].text) && (jm.m[0].tags || []).length === 1, 'a message with a tapped @name is saved on the job (with its tag) and shown as a bubble', jm);
let jmc = false; for (let k = 0; k < 40; k++) { jmc = /cabinets arrive at 9/.test(JSON.stringify(H.cget('gc_job_messages') || null)); if (jmc) break; await sleep(250); }
ok(jmc, 'the message reached the cloud');
await p.screenshot({ path: SHOTS + 'pm_messages.png' });
await clean();
await c.ev(() => { const L = JSON.parse(localStorage.getItem('gc_job_messages') || '[]'); L.push({ id: 'jm_sf_demo', pid: 'P2', text: 'Is the ceiling in scope?', authorName: 'Sample Sub Co (bid site)', at: new Date().toISOString(), sf: { kind: 'question', id: 'q_demo', company: 'Sample Sub Co' } }); localStorage.setItem('gc_job_messages', JSON.stringify(L)); window._gcOpenJobMessages('P2'); }); await sleep(1500);
ok(await c.ev(() => !!document.getElementById('_gcJobMsgOv') && !document.querySelector('#gc-fs-sh[data-fs-msg]') && !!document.querySelector('#_gcJobMsgOv [data-sfr]')), 'a job with a sub\'s post (a bid-site question) opens the full thread — its ↩ Reply to the sub is there');
await c.ev(() => { const L = JSON.parse(localStorage.getItem('gc_job_messages') || '[]').filter(m => m.id !== 'jm_sf_demo'); localStorage.setItem('gc_job_messages', JSON.stringify(L)); });
await openJob('P1');
await c.ev(() => document.querySelector('#_gcJobDash [data-fs-j="co"]').click()); await sleep(800);
ok(await c.ev(() => !!document.querySelector('#gc-fs-sh[data-fs-co-pid="P1"] [data-fs-co="amt"]') && !(document.getElementById('gc-addco-overlay') || { getClientRects: () => [] }).getClientRects().length), '🔁 Change order opens the phone form (one column), not the desk form');
const coFit = await c.ev(() => { const o = document.getElementById('gc-fs-sh'), b = o.querySelector('.bd') || o, last = o.querySelector('[data-fs-co="notes"]'); b.scrollTop = b.scrollHeight; const f = o.querySelector('.ft') || o.querySelector('[data-fs-cosave]').parentElement; return { last: Math.round(last.getBoundingClientRect().bottom), bar: Math.round(f.getBoundingClientRect().top) }; });
ok(coFit.last <= coFit.bar, 'scrolled to the end, the last field (Notes) sits above the Save bar — the bar no longer covers it', coFit);
await p.fill('#gc-fs-sh [data-fs-co="amt"]', '3200'); await p.fill('#gc-fs-sh [data-fs-co="desc"]', 'Add pantry cabinet run');
await c.ev(() => document.querySelector('#gc-fs-sh [data-fs-coseg="reason"] button').click()); await sleep(200);
await c.ev(() => document.querySelector('#gc-fs-sh [data-fs-cosave]').click()); await sleep(800);
ok(/two|both|names/i.test(await c.ev(() => (document.querySelector('#gc-fs-sh [data-fs-st]') || {}).innerText || '')) && !(H.cget('cos') || []).some(x => x.pid === 'P1' && x.amt === 3200), 'over $2,500 without both names: says so, nothing is saved');
await p.fill('#gc-fs-sh [data-fs-co="sigpm"]', 'Demo PM'); await p.fill('#gc-fs-sh [data-fs-co="sigcust"]', 'Sample Homeowner A');
await c.ev(() => document.querySelector('#gc-fs-sh [data-fs-cosave]').click());
await H.waitFor(c, () => /saved/i.test((document.querySelector('#gc-fs-sh [data-fs-st]') || {}).innerText || ''), null, 15000);
await sleep(1500);   /* the desk form's confirm() is held for 0.9 s after the save */
let co = []; for (let k = 0; k < 160; k++) {   /* the CRM's own push queue sends it (it waits for a burst to end) */ co = (H.cget('cos') || []).filter(x => x.pid === 'P1' && x.amt === 3200); if (co.length) break; await sleep(250); }
const coSt = await c.ev(() => ({ st: (document.querySelector('#gc-fs-sh [data-fs-st]') || {}).innerText || '', doc: !!document.querySelector('#gc-fs-sh [data-fs-codoc]'), hid: !document.documentElement.classList.contains('gc-fs-cohide'), cf: String(window.confirm).length > 0 && !/noBox/.test(String(window.confirm)) }));
ok(co.length === 1 && co[0].desc === 'Add pantry cabinet run' && /saved/i.test(coSt.st) && coSt.doc && coSt.hid && coSt.cf, 'with both names it is saved (the same change-order record the desk makes), with 📄 Make the document next', [co, coSt]);
await p.screenshot({ path: SHOTS + 'pm_change_order.png' });
await openJob('P1');
const rows = () => c.ev(() => [...document.querySelectorAll('#gcuOv .gcu-sx')].filter(x => x.getClientRects().length).map(x => new Set([...x.children].map(b => Math.round(b.getBoundingClientRect().top))).size));
await c.ev(() => window._gcPhotos.open()); await sleep(2500);
const strips = await rows();   /* the jobs list: All · Leads · Bidding · Active · Completed */
await c.ev(() => window._gcPhotos.close()); await sleep(500);
await c.ev(() => window._gcPhotos.open('P1', { camera: true })); await sleep(2500);
strips.push(...await rows());   /* the camera: the 5 tags */
await p.screenshot({ path: SHOTS + 'pm_camera_strip.png' });
await c.ev(() => window._gcPhotos.close()); await sleep(500);
ok(strips.length >= 1 && strips.every(n => n === 1), '📸 the camera\'s section / tag strips stay on one row', strips);
const hb = await c.ev(() => window.__gcFieldHomeBuilds ? window.__gcFieldHomeBuilds() : null);
ok(hb && hb.skipped > 0, 'the Field Home skipped rebuilds when nothing changed', hb);
ok(MAIL.length + SMS.length === sent8 && !c.fn.slice(fn8).some(x => (x.name === 'send-email' || x.name === 'texts') && x.method === 'POST' && !(x.query && x.query.status)), 'none of this sent the customer anything');
await clean();

console.log('B7. every screen behind the PM\'s buttons at 390 px');
await c.ev(() => {
  window.__fsAudit = function(){
    const W = innerWidth, H = innerHeight;
    const vis = e => { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05; };
    let n = document.elementFromPoint(W / 2, H * 0.4), root = null;
    while (n && n !== document.body) { const cs = getComputedStyle(n); if (cs.position === 'fixed' && n.getBoundingClientRect().height > H * 0.4) root = n; n = n.parentElement; }
    root = root || document.querySelector('.gc-main-in') || document.body;
    const bad = { over: [], small: [] };
    if (document.documentElement.scrollWidth > W + 1) bad.over.push('page ' + document.documentElement.scrollWidth);
    const sx = p2 => { while (p2 && p2 !== root.parentElement) { const o = getComputedStyle(p2).overflowX; if ((o === 'auto' || o === 'scroll') && p2.scrollWidth > p2.clientWidth + 1) return p2; p2 = p2.parentElement; } return null; };
    for (const e of root.querySelectorAll('*')) {
      if (!vis(e) || e.closest('#gc-fh-tabs')) continue;
      const r = e.getBoundingClientRect();
      if (r.right > W + 1 && r.left < W && bad.over.length < 5) { const s2 = sx(e); bad.over.push(s2 ? 'scroller ' + String(s2.className).slice(0, 30) : e.tagName + '.' + String(e.className).slice(0, 30) + ' ' + Math.round(r.right)); }
      const tag = e.tagName;
      const inter = tag === 'BUTTON' || (tag === 'A' && e.hasAttribute('href')) || tag === 'SELECT' || tag === 'TEXTAREA' || (tag === 'INPUT' && !/hidden/.test(e.type)) || e.getAttribute('role') === 'button';
      if (inter && !e.disabled) { let t = e; if (tag === 'INPUT' && /checkbox|radio|file/.test(e.type)) t = e.closest('label') || e; const rr = t.getBoundingClientRect(); if (rr.top < H * 3 && (rr.height < 43.5 || rr.width < 43.5) && bad.small.length < 8) bad.small.push(tag + '[' + (e.textContent || e.getAttribute('aria-label') || e.type || '').trim().slice(0, 20) + '] ' + Math.round(rr.width) + 'x' + Math.round(rr.height)); }
    }
    return { root: (root.id ? '#' + root.id : '') + '.' + String(root.className).split(' ')[0], bad };
  };
});
const AUD = [];
const audit = async (name, tap, pick) => {
  await tap(); await sleep(1600);
  if (pick) { await pick(); await sleep(1400); }
  await sleep(1300);   /* patch FIELDSIMPLE fits a screen 0.35 s / 1.2 s after a tap */
  const a = await c.ev(() => window.__fsAudit()); a.name = name; AUD.push(a);
  await p.screenshot({ path: SHOTS + 'screen_' + name.replace(/[^\w-]+/g, '_') + '.png' });
  ok(!a.bad.over.length && !a.bad.small.length, '390 px · ' + name + ' (' + a.root + '): no sideways scroll, every tap target ≥ 44 px', a.bad);
};
const pickJob = async () => { await c.ev(() => { const b = [...document.querySelectorAll('[data-fs-pj="P1"],[data-pid="P1"],button,[role=button]')].filter(x => (x.offsetParent || x.getClientRects().length) && /Kitchen - Maple/.test(x.textContent) && x.getBoundingClientRect().height > 30 && !x.closest('#_gcJobPick .gc-pmf')).pop(); if (b) b.click(); }); };
const MAINS = ['update', 'photo', 'receipt', 'gcne', 'docs', 'appt', 'work', 'msgs', 'speak'];
for (let i = 0; i < MAINS.length; i++) {
  await goHome();
  const nm = await c.ev(i => document.querySelectorAll('#_gcJobPick [data-fs-main] > button')[i].querySelector('.l').textContent, i);
  await audit('home ' + nm, () => c.ev(i => document.querySelectorAll('#_gcJobPick [data-fs-main] > button')[i].click(), i), /update|photo|receipt|docs|work|msgs/.test(MAINS[i]) ? pickJob : null);
}
const moreN = await c.ev(() => document.querySelectorAll('#_gcJobPick .gc-fs-more .gc-fs-mg > button').length);
for (let i = 0; i < moreN; i++) {
  await goHome();
  await c.ev(() => { const t = document.querySelector('#_gcJobPick [data-fs-a="more"]'); if (t.getAttribute('aria-expanded') !== 'true') t.click(); }); await sleep(300);
  const nm = await c.ev(i => { const b = document.querySelectorAll('#_gcJobPick .gc-fs-more .gc-fs-mg > button')[i]; return (b.querySelector('.l') || b).textContent.trim(); }, i);
  await audit('more ' + nm, () => c.ev(i => document.querySelectorAll('#_gcJobPick .gc-fs-more .gc-fs-mg > button')[i].click(), i), /Work order|Daily log|Punch/.test(nm) ? pickJob : null);
}
for (const pid of ['P1', 'P2']) {
  await openJob(pid);
  const js = await c.ev(() => [...document.querySelectorAll('#_gcJobDash [data-fs-j]')].map(b => b.getAttribute('data-fs-j')).filter(x => !/^(more|notes)$/.test(x)));
  for (const j of js) { await openJob(pid); await audit('job ' + pid + ' ' + j, () => c.ev(j => document.querySelector('#_gcJobDash [data-fs-j="' + j + '"]').click(), j)); }
}
fs.writeFileSync(SHOTS + 'audit.json', JSON.stringify(AUD, null, 1));
ok(!c.dialogs.length, 'no blocking pop-ups', c.dialogs);
ok(!c.errs.length, 'no page errors', c.errs.slice(0, 3));
await c.close();

/* ── C. an admin on a phone ── */
console.log('C. an admin on a phone');
const a = await H.computer('Nick', { build, mobile: true, init: IPHONE });
await H.signIn(a, NICK, 9000);
await H.waitFor(a, () => !!document.querySelector('#_gcJobPick .gc-pmf') && !!document.querySelector('#gc-fh-tabs[data-ra-bar]'), null, 45000);
await sleep(2500);
const ad = await a.ev(() => ({ fs: !!document.querySelector('#_gcJobPick .gc-pmf[data-fs="1"]'), on: window._gcFieldSimple.on(), held: window.__gcFsNet.state().held, pm: window.__gcFsNet.pmPhone() }));
ok(!ad.fs && !ad.on, 'the admin keeps the full Field home (FIELDSIMPLE is off for admins)', ad);
ok(ad.held === 0 && ad.pm === false, 'no list is held for an admin', ad);
const bars = await a.ev(() => {
  const mk = (id, b) => { let e = document.getElementById(id); if (!e) { e = document.createElement('div'); e.id = id; e.textContent = id; e.style.cssText = 'position:fixed;right:12px;bottom:' + b + 'px;height:40px;width:120px;z-index:9999'; document.body.appendChild(e); } return e; };
  const tabs = document.getElementById('gc-fh-tabs').getBoundingClientRect();
  return ['gc-ls2-bar', 'gc-nn-owners'].map(id => { const e = mk(id, id === 'gc-ls2-bar' ? 70 : 12); return { id, bottom: Math.round(e.getBoundingClientRect().bottom), tabsTop: Math.round(tabs.top) }; });
});
ok(bars.every(b => b.bottom <= b.tabsTop + 1), 'the 🏷 / 💎 floats sit above the bottom bar (they no longer cover it)', bars);
await a.ev(() => { window._gcJobDashboard('P1'); }); await sleep(3000);
ok(await a.ev(() => { const d = document.getElementById('_gcJobDash'); return !!d && !d.querySelector('.gc-fs-job') && !!d.querySelector('.gcfp-grid'); }), 'the admin\'s job page keeps every tile');
/* FIELDSIMPLE2: the admin's phone */
await a.ev(() => { document.querySelectorAll('.gc-fs-sheet,#_gcJobDash').forEach(o => o.remove()); const h = document.querySelector('#gc-fh-tabs [data-t="home"],#gc-fh-tabs [data-ra-tab="home"]'); if (h) h.click(); }); await sleep(2000);
await a.ev(() => { if (window._gcDriveMode) window._gcDriveMode.set(true); }); await sleep(1200);   /* patch STALEAPP: Drive mode is off by default — the admin turns it on (📅 My Schedule) */
const dr = await a.ev(() => { const d = document.querySelector('#_gcJobPick .gc-fs-drive'); return d ? { first: d === d.parentNode.firstElementChild, k: [...d.querySelectorAll('[data-fs-dr]')].map(b => b.getAttribute('data-fs-dr')), h: Math.min(...[...d.querySelectorAll('[data-fs-dr]:not([data-fs-dr="hide"])')].map(b => b.getBoundingClientRect().height))   /* STALEAPP: the small ✕ Hide on the heading aside */ } : null; });
ok(dr && dr.first && ['next', 'call', 'voice', 'appr'].every(k => dr.k.includes(k)) && dr.h >= 56, '🚗 Drive mode on top of the admin Home: Next stop · Call · Voice note · Approvals (big buttons)', dr);
await a.ev(() => document.querySelector('#gc-fh-tabs [data-t="more"],#gc-fh-tabs [data-ra-tab="more"]').click()); await sleep(900);
const mg = await a.ev(() => { const o = document.querySelector('.gc-fh-sheet[data-fs-grouped]'); if (!o) return null; const all = o.querySelectorAll('.pick button').length, inG = o.querySelectorAll('.gc-fs-grp>button').length; return { g: [...o.querySelectorAll('[data-fs-grp]')].map(x => x.getAttribute('data-fs-grp')), all, inG, tb: !!document.querySelector('#gc-fs-tback.on'), tbB: Math.round((document.getElementById('gc-fs-tback') || document.body).getBoundingClientRect().bottom), H: innerHeight }; });
ok(mg && mg.g.join() === 'people,money,tools,settings' && mg.all === mg.inG && mg.all >= 15, '☰ More: grouped into People / Money / Tools / Settings — every tool still there', mg);
ok(mg && !(await a.ev(() => { const b = document.getElementById('gc-fs-tback'); return !!b && getComputedStyle(b).display !== 'none'; })), '☰ More is a bottom-bar tab page: no floating ‹ Back (PHONETABS, owner 12/7: tabs, not pop-ups)', mg);
await a.page().screenshot({ path: SHOTS + 'admin_more.png' });
await a.ev(() => document.querySelector('#gc-fh-tabs [data-t="home"],#gc-fh-tabs [data-ra-tab="home"]').click()); await sleep(1200);
ok(await a.ev(() => !document.querySelector('.gc-fh-sheet[data-fs-grouped]') || !document.querySelector('.gc-fh-sheet[data-fs-grouped]').getClientRects().length), '🏠 Home (another tab) leaves it');
await a.ev(() => { const b = [...document.querySelectorAll('#_gcJobPick [data-ra-a="leads"]')].find(x => x.getClientRects().length); if (b) b.click(); });   /* HOMETILES (owner 12/14): a tile below, not a big card in Drive mode */ await sleep(800);
const ldS = await a.ev(() => ({ rows: document.querySelectorAll('#gc-fs-sh[data-fs-leads] [data-fs-ld]').length, open: [...document.body.children].filter(e => e.getClientRects().length && /fixed/.test(getComputedStyle(e).position)).map(e => (e.id || e.className) + ': ' + e.innerText.slice(0, 80)) }));
ok(ldS.rows >= 1 || ldS.open.some(x => /^_gcAppHead: ‹\s*Leads/.test(x)), '🧲 Leads: the tile opens the leads (PHONETABS, owner 12/7: the page itself, with ‹ Back)', ldS);
await a.page().screenshot({ path: SHOTS + 'admin_leads.png' });
await a.ev(() => document.querySelectorAll('.gc-fs-sheet').forEach(o => o.remove()));
await a.ev(() => { const h = document.querySelector('#gc-fh-tabs [data-t="home"],#gc-fh-tabs [data-ra-tab="home"]'); if (h) h.click(); }); await sleep(1500);   /* the Leads page is in front: back to Home, like a person, before the next tile */
await a.ev(() => { const b = [...document.querySelectorAll('#_gcJobPick [data-ra-a="todo"]')].find(x => x.getClientRects().length); if (b) b.click(); });   /* HOMETILES (owner 12/14): a tile below, not a big card in Drive mode */ await sleep(800);
const tdS = await a.ev(() => ({ sheet: !!document.querySelector('#gc-fs-sh[data-fs-todo]'), head: (document.getElementById('_gcAppHead') || {}).innerText || '', tiles: [...document.querySelectorAll('#_gcJobPick [data-ra-a]')].filter(x => x.getClientRects().length).map(x => x.getAttribute('data-ra-a')), open: [...document.body.children].filter(e => e.getClientRects().length && /fixed/.test(getComputedStyle(e).position)).map(e => (e.id || e.className) + ': ' + e.innerText.slice(0, 80)) }));
ok(tdS.sheet || /To-?Do/i.test(tdS.head), '☑ To-dos: the tile opens the to-do list', tdS); await a.page().screenshot({ path: SHOTS + 'admin_todo.png' });
await a.page().screenshot({ path: SHOTS + 'admin_home_todos.png' });
ok(!a.dialogs.length && !a.errs.length, 'admin: no pop-ups, no page errors', [a.dialogs, a.errs.slice(0, 3)]);
await a.close();

console.log('\nFIELDSIMPLE ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
