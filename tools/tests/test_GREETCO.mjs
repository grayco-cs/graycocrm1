/* patch GREETCO — who a customer message / button / greeting is addressed to: node tools/tests/test_GREETCO.mjs [<build dir>] [--no-browser]
   Owner 12/3: "It's Head Start, that's not a first and last name. Commercial jobs are named by companies." + "If the customer signs
   in as their name, it's their name. If they sign in as their company, then it's 'Hi <company> team'."
   1. the helper (/greetname.js, the same file the CRM page and the server use): Head Start, ABC Roofing LLC, First Baptist Church,
      John Smith, a company with a contact (Maria Lopez), empty; the job / customer record input; Spanish;
   2. the customer portal's greeting from the SERVER for WHO signed in (custportal_world.mjs: fake Supabase, the real functions):
      the link / the company's own login → "Head Start team"; a person login (a team member, a customer contact with their own
      e-mail) → their first name; two contacts of one company each signing in → each their own name; a homeowner → first name;
      the PM's welcome note and the invoice e-mail → "Hi Head Start team";
   3. the CRM page (index.html, the offline harness when <build dir> is given): the job header's "✉️ E-mail Head Start" button;
      the portal page (#hi) in a browser.
   Made-up people and companies only; nothing leaves this computer. */
import fs from 'fs';
import path from 'path';
import assert from 'assert';
import crypto from 'crypto';
import { createRequire } from 'module';
import { pathToFileURL } from 'url';
import * as W from './custportal_world.mjs';
const require = createRequire(import.meta.url);
let passed = 0, failed = 0;
async function t(name, fn){ try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); } }
const G = require(path.join(W.ROOT, 'greetname.js'));
const call = W.handlerCall;

console.log('HELPER');
await t('Head Start (no contact) → "Head Start team" / button "Head Start" — never "Head"', async () => {
  assert.strictEqual(G({ client: 'Head Start' }), 'Head Start team');
  assert.strictEqual(G.label({ client: 'Head Start' }), 'Head Start');
  assert.ok(G.isCompany({ client: 'Head Start' }));
});
await t('ABC Roofing LLC / First Baptist Church / City of Memphis / Shelby County Schools → the whole name + " team"', async () => {
  for (const n of ['ABC Roofing LLC', 'First Baptist Church', 'City of Memphis', 'Shelby County Schools', 'Oak Ridge HOA', 'Acme Co.', 'Delta Properties', 'Mid-South Housing Authority'])
    { assert.strictEqual(G({ client: n }), n + ' team', n); assert.strictEqual(G.label({ client: n }), n, n); }
});
await t('John Smith (residential) → "John"; "Mrs. Jane Doe" → "Jane"; empty → "there" / button ""', async () => {
  assert.strictEqual(G({ client: 'John Smith' }), 'John'); assert.strictEqual(G.label({ client: 'John Smith' }), 'John');
  assert.strictEqual(G({ client: 'Mrs. Jane Doe' }), 'Jane');
  assert.strictEqual(G({}), 'there'); assert.strictEqual(G.label({}), ''); assert.strictEqual(G({ client: '  ' }), 'there');
  assert.strictEqual(G({}, { fallback: '' }), '');
});
await t('a company with a named contact (Maria Lopez) → "Maria" (greeting and button)', async () => {
  assert.strictEqual(G({ client: 'Head Start', contactName: 'Maria Lopez' }), 'Maria');
  assert.strictEqual(G.label({ client: 'Head Start', contactName: 'Maria Lopez' }), 'Maria');
  assert.strictEqual(G({ client: 'Head Start', contactFirst: 'Maria' }), 'Maria');
  assert.strictEqual(G({ client: 'Maria Lopez', company: 'Head Start' }), 'Maria', 'the client is a person at the company');
  assert.strictEqual(G({ client: 'Head Start', contactName: 'Head Start' }), 'Head Start team', 'a contact that is the company itself is not a person');
});
await t('commercial by flag / type: job type Commercial, customer type business, the CRM\'s isCommercial — the name is never split', async () => {
  assert.strictEqual(G({ client: 'Demo Daycare', jobType: 'Commercial Reno' }), 'Demo Daycare', 'a Commercial job: the whole name (no entity word → no "team")');
  assert.strictEqual(G({ client: 'Bluff City Kids', customerType: 'business' }), 'Bluff City Kids team');
  assert.strictEqual(G({ client: 'Sunrise Learning', commercial: true }), 'Sunrise Learning');
  assert.strictEqual(G({ client: 'Sunrise Learning', commercial: true, contactName: 'Ana Ruiz' }), 'Ana');
  assert.strictEqual(G({ client: 'Pat Home', jobType: 'Residential Reno' }), 'Pat');
});
await t('from CRM records: G.input(job, customers) finds the customer by id or name (type, contact, contacts[], isCommercial)', async () => {
  const custs = [{ id: 'C1', name: 'Head Start', type: 'business' }, { id: 'C2', name: 'Lakeview Church', contacts: [{ name: 'Rev. Paul Green' }] },
    { id: 'C3', name: 'Sam Rivera', firstName: 'Sam' }, { id: 'C4', name: 'Delta Kids', contactName: 'Maria Lopez' }];
  assert.strictEqual(G.hi({ id: 'P1', client: 'Head Start', customerId: 'C1' }, custs), 'Head Start team');
  assert.strictEqual(G.who({ id: 'P1', client: 'Head Start', customerId: 'C1' }, custs), 'Head Start');
  assert.strictEqual(G.hi({ id: 'P2', client: 'Lakeview Church' }, custs), 'Paul');
  assert.strictEqual(G.hi({ id: 'P3', client: 'Sam Rivera' }, custs), 'Sam');
  assert.strictEqual(G.hi({ id: 'P4', client: 'Delta Kids', type: 'Commercial TI' }, custs), 'Maria');
  assert.strictEqual(G.hi({ id: 'P5', client: 'Unknown Buyer', isCommercial: true }, custs), 'Unknown Buyer');
  assert.strictEqual(G.hi('Head Start'), 'Head Start team', 'a plain name');
  assert.strictEqual(G.who('John Smith'), 'John');
});
await t('Spanish: "equipo de Head Start"; a person stays their first name', async () => {
  assert.strictEqual(G({ client: 'Head Start' }, { lang: 'es' }), 'equipo de Head Start');
  assert.strictEqual(G({ client: 'John Smith' }, { lang: 'es' }), 'John');
  assert.strictEqual(G({}, { lang: 'es' }), '');
});
await t('forLogin: a person\'s own e-mail → their first name; the company\'s own login / a link → "Head Start team"', async () => {
  const p = { id: 'P1', client: 'Head Start', clientEmail: 'office@headstart.example' };
  const custs = [{ id: 'C1', name: 'Head Start', email: 'office@headstart.example', contacts: [{ name: 'Maria Lopez', email: 'maria@headstart.example' }, { name: 'Joe Park', phone: '901-555-0177' }] }];
  const me = k => key => key === k;
  assert.strictEqual(G.forLogin(p, custs, me('e:office@headstart.example')).greet, 'Head Start team');
  assert.strictEqual(G.forLogin(p, custs, null).greet, 'Head Start team');
  assert.strictEqual(G.forLogin(p, custs, me('e:maria@headstart.example')).greet, 'Maria');
  assert.strictEqual(G.forLogin(p, custs, me('p:9015550177')).greet, 'Joe');
  assert.strictEqual(G.forLogin(p, custs, me('e:someone@else.example')).greet, 'Head Start team', 'nobody matched → the account');
});
await t('the server door (_lib/greetname.js) and the CRM page load the SAME file', async () => {
  const L = require(path.join(W.FNDIR, '_lib/greetname.js'));
  assert.strictEqual(L.G, G); assert.strictEqual(L.greet({ customers: [] }, { client: 'Head Start' }), 'Head Start team');
  const crm = fs.readFileSync(path.join(W.ROOT, 'index.html'), 'utf8');
  assert.ok(crm.indexOf('<script src="greetname.js"></script>') > 0 && crm.indexOf('<script src="greetname.js"></script>') < crm.indexOf('</head>'));
  const out = require('child_process').execFileSync('python3', [path.join(W.ROOT, 'tools/patch_GREETCO.py'), path.join(W.ROOT, 'index.html')]).toString();
  assert.ok(/already patched/.test(out));
  assert.ok(!/✉️ E-mail ' \+ \(job\.client \? String\(job\.client\)\.split/.test(crm), 'the old header button split');
});

console.log('SERVER (portal view, welcome note, invoice e-mail)');
const hmac = v => crypto.createHmac('sha256', process.env.SUPABASE_SERVICE_KEY || 'gc').update(String(v)).digest('hex');
const HS = { email: 'office@headstart.example', maria: 'maria@headstart.example', joe: 'joe@headstart.example', ana: 'ana@headstart.example' };
function seedHeadStart(opts){
  opts = opts || {};
  W.setDay(); W.seedSample({ crmDocs: false }); W.resetCaches();
  const projects = W.get('projects'), custs = W.get('customers');
  const p = projects[0]; p.client = 'Head Start'; p.clientEmail = HS.email; p.email = ''; p.clientPhone = ''; p.phone = ''; p.customerId = 'CUHS'; p.type = 'Commercial Reno'; p.jobType = 'Commercial';
  custs.push(Object.assign({ id: 'CUHS', name: 'Head Start', email: HS.email, type: 'business' }, opts.cust || {}));
  W.put('projects', projects); W.put('customers', custs); W.resetCaches();
  return p;
}
function session(ident){ const tok = W.tok(); (W.TABLES.gc_portal_session = W.TABLES.gc_portal_session || []).push({ id: W.sha(tok), kind: 'customer', ident: ident, sub_id: null, links: [W.S.link], created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 864e5).toISOString(), revoked: false }); return { 'x-portal-session': tok }; }
function member(name, email, phone){
  const m = { id: 'tm_' + crypto.randomBytes(4).toString('hex'), company: 'cu:e:' + HS.email, kind: 'customer', companyName: 'Head Start', name: name, email: email || '', phone: phone || '', status: 'active', via: 'team', addedAt: new Date().toISOString() };
  (W.TABLES.sp_rows = W.TABLES.sp_rows || []).push({ key: 'team/' + m.id, collection: 'team', id: m.id, user_id: m.company, email: email || null, data: m });
}
const view = async hd => (await call('portal', { action: 'view', projectId: W.S.pid }, hd)).data;
await t('the link (no sign-in) on Head Start → "Head Start team"; Spanish "equipo de Head Start"', async () => {
  seedHeadStart();
  const v = await view({ 'x-portal-token': W.S.link });
  assert.ok(v.ok !== false, JSON.stringify(v).slice(0, 300));
  assert.strictEqual(v.customer.greet, 'Head Start team'); assert.strictEqual(v.customer.greetEs, 'equipo de Head Start');
  assert.strictEqual(v.customer.firstName, 'Head Start team', 'the e-mails\' greeting word');
  assert.ok(!/\bHi Head\b(?! Start)/.test(JSON.stringify(v)));
});
await t('a company login (the customer record\'s own e-mail, no person attached) → "Head Start team"', async () => {
  seedHeadStart();
  const v = await view(session(hmac('e:' + HS.email)));
  assert.strictEqual(v.customer.greet, 'Head Start team');
});
await t('a person login (a team member signing in with their own e-mail) → "Maria"', async () => {
  seedHeadStart(); member('Maria Lopez', HS.maria);
  const v = await view(session(hmac('e:' + HS.maria)));
  assert.strictEqual(v.customer.greet, 'Maria'); assert.strictEqual(v.customer.greetEs, 'Maria');
});
await t('a company with two contacts, each signing in → each their own first name; the company\'s login stays "Head Start team"', async () => {
  seedHeadStart({ cust: { contacts: [{ name: 'Ana Ruiz', email: HS.ana }] } }); member('Maria Lopez', HS.maria); member('Joe Park', '', '901-555-0177');
  assert.strictEqual((await view(session(hmac('e:' + HS.maria)))).customer.greet, 'Maria');
  assert.strictEqual((await view(session(hmac('p:9015550177')))).customer.greet, 'Joe');
  assert.strictEqual((await view(session(hmac('e:' + HS.ana)))).customer.greet, 'Ana', 'a contact on the customer record with their own e-mail');
  assert.strictEqual((await view(session(hmac('e:' + HS.email)))).customer.greet, 'Head Start team');
});
await t('a removed team member is not a person login any more (→ the account greeting)', async () => {
  seedHeadStart(); member('Maria Lopez', HS.maria); W.TABLES.sp_rows[0].data.status = 'removed';
  assert.strictEqual((await view(session(hmac('e:' + HS.maria)))).customer.greet, 'Head Start team');
});
await t('a company with a named contact on its record → the link greets the contact ("Maria")', async () => {
  seedHeadStart({ cust: { contactName: 'Maria Lopez' } });
  assert.strictEqual((await view({ 'x-portal-token': W.S.link })).customer.greet, 'Maria');
});
await t('the homeowner sample job is unchanged → "Sample"', async () => {
  W.setDay(); W.seedSample({ crmDocs: false }); W.resetCaches();
  const v = await view({ 'x-portal-token': W.S.link });
  assert.strictEqual(v.customer.greet, 'Sample'); assert.strictEqual(v.customer.firstName, 'Sample');
});
await t('the PM\'s welcome note (s-login welcome) → "Hi Head Start team, this is GrayCo." — the starter password rule is unchanged', async () => {
  seedHeadStart();
  const r = await call('portal-access', { action: 's-login', projectId: W.S.pid, op: 'welcome', via: 'pm-phone' }, { authorization: 'Bearer good-pm' });
  assert.ok(r.data && r.data.message, JSON.stringify(r.data).slice(0, 300));
  assert.ok(/^Hi Head Start team, this is GrayCo\./.test(r.data.message), r.data.message.slice(0, 80));
  W.setDay(); W.seedSample({ crmDocs: false }); W.resetCaches();
  const r2 = await call('portal-access', { action: 's-login', projectId: W.S.pid, op: 'welcome', via: 'pm-phone' }, { authorization: 'Bearer good-pm' });
  assert.ok(/^Hi Sample, this is GrayCo\./.test(r2.data.message), r2.data.message.slice(0, 80));
});
await t('the invoice / receipt e-mail document carries the greeting ("Head Start team"), the sign e-mails use the helper', async () => {
  const C = require(path.join(W.FNDIR, 'portal.js'))._core;
  seedHeadStart();
  const src = fs.readFileSync(path.join(W.FNDIR, 'portal.js'), 'utf8');
  assert.ok(!/esc\(firstName\(doc\.client\)/.test(src) && (src.match(/esc\(doc\.greet \|\| 'there'\)/g) || []).length === 2);
  const ps = fs.readFileSync(path.join(W.FNDIR, 'portal-sign.js'), 'utf8');
  assert.ok(!/firstName\(p\.client\)/.test(ps) && !/firstName\(customer\)/.test(ps));
  if (typeof C.invoiceDoc === 'function') { const data = { customers: W.get('customers'), projects: W.get('projects') }; const d = C.invoiceDoc(data, data.projects[0], { id: 'I1', amount: 10 }); assert.strictEqual(d.greet, 'Head Start team'); }
});

/* ── the browser: the portal page's #hi, and the CRM's job header button ── */
const build = process.argv.slice(2).find(a => !a.startsWith('--'));
const noBrowser = process.argv.includes('--no-browser');
let havePw = false; try { require.resolve(W.PW); havePw = true; } catch (e) {}
if (!noBrowser && havePw) {
  console.log('BROWSER (portal)');
  const srv = await W.startServer(), browser = await W.launch(), ERRS = [];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  await t('phone: the Head Start portal link says "Hi Head Start team — your project"; the homeowner "Hi Sample — your project"', async () => {
    seedHeadStart();
    const ctx = await W.context(browser, 'phone'), pg = await ctx.newPage(); pg.on('pageerror', e => ERRS.push(e.message));
    await pg.goto(srv.ORIGIN + '/#t=' + W.S.link); await pg.waitForSelector('#hi', { timeout: 30000 });
    await pg.waitForFunction(() => /your project/.test(document.getElementById('hi').textContent), null, { timeout: 30000 });
    assert.strictEqual((await pg.textContent('#hi')).trim(), 'Hi Head Start team — your project');
    await ctx.close();
    W.setDay(); W.seedSample({ crmDocs: false }); W.resetCaches();
    const c2 = await W.context(browser, 'phone'), p2 = await c2.newPage(); p2.on('pageerror', e => ERRS.push(e.message));
    await p2.goto(srv.ORIGIN + '/#t=' + W.S.link); await p2.waitForFunction(() => /your project/.test((document.getElementById('hi') || {}).textContent || ''), null, { timeout: 30000 });
    assert.strictEqual((await p2.textContent('#hi')).trim(), 'Hi Sample — your project');
    await c2.close();
  });
  await t('no page errors (portal)', async () => { assert.deepStrictEqual(ERRS, []); });
  await browser.close(); await srv.close();
}
if (!noBrowser && build) {
  console.log('BROWSER (CRM job header)');
  const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
  if (!fs.existsSync(HARNESS)) console.log('  (no CRM harness at ' + HARNESS + ' — skipped)');
  else {
    const H = await import(pathToFileURL(HARNESS).href), sleep = H.sleep;
    const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
    const ago = d => new Date(Date.now() - d * 864e5).toISOString();
    const JOBS = [
      { id: 'PRJgreet01', autoPO: 'G101', name: 'Demo Head Start - Classroom 4', client: 'Head Start', clientEmail: 'office@headstart.example', type: 'Commercial Reno', status: 'active', address: '1 Demo Way, Memphis, TN', pm: 'Wesley Johnson', contract: 1000, createdAt: ago(9), updatedAt: ago(1) },
      { id: 'PRJgreet02', autoPO: 'G102', name: 'Demo Bath - Smith', client: 'John Smith', clientEmail: 'john.smith@example.com', type: 'Residential Reno', status: 'active', address: '2 Demo St, Memphis, TN', pm: 'Wesley Johnson', contract: 1000, createdAt: ago(9), updatedAt: ago(1) },
      { id: 'PRJgreet03', autoPO: 'G103', name: 'Demo Office - Delta Kids', client: 'Delta Kids', customerId: 'CUDK', clientEmail: 'office@deltakids.example', type: 'Commercial TI', status: 'active', address: '3 Demo Ave, Memphis, TN', pm: 'Wesley Johnson', contract: 1000, createdAt: ago(9), updatedAt: ago(1) }];
    H.resetCloud();
    H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true }]);
    H.cset('customers', [{ id: 'CUDK', name: 'Delta Kids', contactName: 'Maria Lopez', type: 'business' }]);
    H.cset('projects', JOBS); H.cset('leads', []);
    const A = await H.computer('desk', { build, viewport: { width: 1440, height: 900 } });
    await t('signed in (admin)', async () => { assert.ok(await H.signIn(A, mail('u-wesley'), 25000)); });
    await sleep(6000);
    const btnFor = async pid => {
      await A.ev(pid => { window._setView('projects'); window._navToJob(pid); }, pid);
      const ok = await H.waitFor(A, pid => { const b = document.querySelector('._gcJobMailBtn'); return !!(b && b.getAttribute('data-pid') === pid && b.offsetParent); }, pid, 20000);
      return ok ? A.ev(() => document.querySelector('._gcJobMailBtn').textContent.trim()) : '';
    };
    await t('the job header button: "✉️ E-mail Head Start" (never "E-mail Head")', async () => { assert.strictEqual(await btnFor('PRJgreet01'), '✉️ E-mail Head Start'); });
    await t('a residential job: "✉️ E-mail John"', async () => { assert.strictEqual(await btnFor('PRJgreet02'), '✉️ E-mail John'); });
    await t('a company with a named contact: "✉️ E-mail Maria"', async () => { assert.strictEqual(await btnFor('PRJgreet03'), '✉️ E-mail Maria'); });
    await t('the CRM page has window.gcGreetName and its thank-you / portal invite texts use it', async () => {
      const r = await A.ev(() => { const p = (window._crm.projects || []).find(x => x.id === 'PRJgreet01'); return { ty: window._gcThankYouDefault(p).split('\n')[0], cel: window._gcCelebrateLink(p) }; });
      assert.strictEqual(r.ty, 'Hi Head Start team,'); assert.ok(/name=Head%20Start&/.test(r.cel), r.cel);
    });
    await t('no page errors (CRM)', async () => { assert.deepStrictEqual(A.errs.slice(0, 5), []); });
    try { await A.close(); } catch (e) {}
  }
}
console.log((failed ? 'FAILED ' : 'OK ') + passed + '/' + (passed + failed));
process.exit(failed ? 1 : 0);
