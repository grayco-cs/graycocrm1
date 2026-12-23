// test_CUSTWELCOME.mjs [worktree] — patch CUSTWELCOME (owner 12/9): the customer welcome (text + e-mail) is worded for the KIND of
// customer — homeowner · insurance / mitigation / restoration · property manager · GC / commercial — and unknown keeps the generic one.
// Checks: custKind() detection and that it only refines custType() ('home' / 'biz' / ''); all 5 variants render (text + e-mail: the
// portal.grayco-cs.com link, the PM block, the address from brand.js, no amounts, no crm. link); and the sends themselves are unchanged —
// the same people, once each, at the same moments (quiet hours, weekend), and the repeat-customer rule (CUSTTEXT3, owner 12/17: one
// welcome per customer ever, on a real event — first photos, signing, an appointment — never because a job was entered at a stage). Node only; everything mocked (same harness as test_WELCOME_fn). Made-up people.
// Usage: node tools/tests/test_CUSTWELCOME.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-w',
  TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'CUST_QUIET_OFF', 'PORTAL_BASE_URL', 'LOGO_BASE_URL', 'PORTAL_MAIL_OFF', 'TWILIO_LOCAL_NUMBERS', 'URL', 'DEPLOY_PRIME_URL'].forEach(k => { delete process.env[k]; });
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1600) : '')); } }

const KV = new Map(), SMS = [], MAIL = [], PORTAL = [], ALLS = [], ALLM = [];
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: k => /content-type/i.test(k) ? 'application/json' : null }, json: async () => body, text: async () => JSON.stringify(body), clone(){ return this; } });
let TICK = 0; const stampNow = () => new Date(Date.parse('2026-01-01T00:00:00Z') + (++TICK) * 1000).toISOString();
const setKv = (k, v) => KV.set(k, { value: v, updated_at: stampNow() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(typeof url === 'object' && url.url ? url.url : url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') return J(200, []);
    if (u.pathname === '/rest/v1/gc_portal') {
      const pidq = (u.searchParams.get('project_id') || '').replace(/^eq\./, ''), tq = (u.searchParams.get('token') || '').replace(/^eq\./, '');
      if (m === 'GET') return J(200, PORTAL.filter(r => (!pidq || r.project_id === pidq) && (!tq || r.token === tq) && !r.revoked));
      if (m === 'POST') { PORTAL.push(JSON.parse(init.body)); return J(201, null); }
      return J(200, []);
    }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: stampNow() }); return J(200, [{ key }]); }
      if (m === 'POST') {
        const list = Array.isArray(body) ? body : [body], prefer = String((init.headers || {}).Prefer || '');
        if (/ignore-duplicates/.test(prefer) && list.every(b => KV.has(b.key))) return J(201, []);
        list.forEach(b => KV.set(b.key, { value: b.value, updated_at: stampNow() })); return J(201, /representation/.test(prefer) ? list : null);
      }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); ALLS.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body)); ALLM.push(JSON.parse(init.body)); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
require(path.join(SRC, '_lib/pause.js')).install();
const W = require(path.join(SRC, '_lib/welcome.js'));
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const CQ = require(path.join(SRC, '_lib/custquiet.js'));
const P = require(path.join(SRC, '_lib/pause.js'));
let T = 0; const clock = () => T;
W._D.now = clock; SA._D.now = clock; CQ._t.setNow(clock);
const CT = ms => { /* a Central wall-clock moment: 'YYYY-MM-DD HH:MM' (winter: UTC-6) */ const [d, hm] = ms.split(' '); return Date.parse(d + 'T' + hm + ':00Z') + 6 * 3600e3; };
W._D.portalUp = async () => ({ up: true });   /* WELCOMEAUTO (owner 12/21): the welcome goes only while the customer portal answers (test_WELCOMEAUTO.mjs has the "not answering" side) */
let OFF = { text: {}, email: {} };   /* 🔕 the per-person switches (claude/ownerdec contactpref) — stubbed here, as on a build that has them */
W._D.contactOff = async (ph, em) => ({ text: !!OFF.text[ph], email: !!OFF.email[em] });

const EM = { pat: 'pat@grayco-cs.com', est: 'eddie@grayco-cs.com', off: 'olive@grayco-cs.com', adm: 'ann@grayco-cs.com', fld: 'fred@grayco-cs.com' };
const USERS = [
  { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', title: 'Project Manager', phone: '9015552003', cell: '9015559993', active: true },
  { id: 'u-est', name: 'Eddie Est', email: EM.est, role: 'Estimator', title: 'Senior Estimator', phone: '9015552005', active: true },
  { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', title: 'Office Manager', phone: '9015552004', active: true },
  { id: 'u-adm', name: 'Ann Owner', email: EM.adm, role: 'Admin', phone: '9015552001', active: true },
  { id: 'u-fld', name: 'Fred Field', email: EM.fld, role: 'Field', phone: '9015552006', active: true }];
const OLD = '2026-06-01T15:00:00Z';
let projects = [], customers = [], leads = [], schedule = [];
function save(){ setKv('projects', projects); setKv('customers', customers); setKv('leads', leads); setKv('schedule', schedule); }
function world(){
  KV.clear(); SMS.length = 0; MAIL.length = 0; PORTAL.length = 0; OFF = { text: {}, email: {} };
  setKv('users', USERS); setKv('gc_automation_pause', { on: true }); setKv('gc_sms_state', { optout: {} }); setKv('gc_job_messages', []);
  customers = [
    { id: 'C-old', name: 'Ellen Oldham', type: 'homeowner', phone: '9015557100', email: 'ellen@example.com', created: '2026-05-01' },
    { id: 'C-oldgc', name: 'Stone Builders LLC', type: 'gc', phone: '9015557101', email: 'pm@stonebuilders.example', created: '2026-05-01' }];
  projects = [
    { id: 'P-old', name: 'Oldham Roof', client: 'Ellen Oldham', customerId: 'C-old', clientPhone: '9015557100', status: 'active', pm: 'Pat Miller', createdAt: OLD },
    { id: 'P-oldgc', name: 'Stone TI', client: 'Stone Builders LLC', customerId: 'C-oldgc', status: 'active', createdAt: OLD }];
  leads = []; schedule = []; save();
}
const iso = ms => new Date(ms).toISOString();
const smsTo = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const mailTo = e => MAIL.filter(x => (x.to || []).indexOf(e) >= 0);
const store = () => getKv('gc_welcome') || {};
const jobMsgs = () => getKv('gc_job_messages') || [];
function addCust(id, name, phone, email, type, extra){ customers.push(Object.assign({ id, name, phone, email, type, created: new Date(T).toISOString().slice(0, 10), createdAt: iso(T) }, extra || {})); }
function addJob(id, name, custId, status, extra){ const c = customers.find(x => x.id === custId) || {}; projects.push(Object.assign({ id, name, client: c.name, customerId: custId, clientPhone: c.phone, clientEmail: c.email, address: '1 ' + name + ' St', status, createdAt: iso(T) }, extra || {})); }
function addAppt(id, o){ schedule.push(Object.assign({ id, title: '🏠 Site visit', type: 'site visit', apptKind: 'site visit', scope: 'job', source: 'sendpm', addedAt: iso(T) }, o)); }
const run = async () => { save(); P.reset(); return W.tick({}); };

const fs = require('fs');
const BR = require(path.join(SRC, '_lib/brand.js'));
const KIND2TYPE = { homeowner: 'home', insurance: 'home', pm: 'biz', gc: 'biz', '': '' };
const PMC = { name: 'Sample PM', title: 'Project Manager', phone: '(901) 555-2003', email: 'sample.pm@grayco-cs.com' };
const LINK = W.linkOf('SampleToken_abcdefghijklmnop');
const KINDS = ['homeowner', 'insurance', 'pm', 'gc', ''];
const SAYS = { homeowner: /sign your estimate and change orders, and pay invoices/, insurance: /drying reports and claim documents.*We work with your insurance adjuster\./,
  pm: /for each property, all in one login/, gc: /pay apps and invoices, lien waivers/, '': /updates, photos, documents to sign and invoices there/ };

(async () => {
  console.log('1. custKind(): the four kinds, and it only refines custType()');
  const C = (type, name) => ({ name: name || 'Sample', cust: type == null ? null : { type } });
  const cases = [
    [C('homeowner'), null, 'homeowner'], [C('Residential'), null, 'homeowner'], [C('individual'), null, 'homeowner'],
    [C('insurance'), null, 'insurance'], [C('Water mitigation'), null, 'insurance'], [C('homeowner'), { isInsurance: true }, 'insurance'],
    [C('homeowner'), { jobType: 'fire restoration' }, 'insurance'], [C('homeowner'), { claimNumber: 'CL-1' }, 'insurance'], [C(null), { jobType: 'water damage' }, 'insurance'], [C('homeowner'), { jobType: 'storm roof' }, 'homeowner'],   /* PORTALKIND: claimhelp's rule — never a word guess */
    [C('property_manager'), null, 'pm'], [C('propmgr'), null, 'pm'], [C('Landlord'), null, 'pm'], [C('HOA'), null, 'pm'], [C('investor'), null, 'pm'],
    [C('Property Manager'), { isInsurance: true }, 'pm'], [C('commercial', 'Oak Apartments LLC'), null, 'pm'],
    [C('gc'), null, 'gc'], [C('General Contractor'), null, 'gc'], [C('commercial'), null, 'gc'], [C('business'), null, 'gc'], [C('church'), null, 'gc'],
    [C('gc', 'Property Builders Inc'), null, 'gc'], [C('commercial', 'Acme Construction Management'), null, 'gc'],
    [C(null), { portalStyle: 'gc' }, 'gc'], [C(null), { hiredBy: 'gc' }, 'gc'], [C(null), { jobType: 'commercial' }, 'gc'], [C(null), { portalStyle: 'home' }, 'homeowner'],
    [C(null), null, ''], [C(''), { jobType: 'misc' }, ''], [null, null, '']];
  let bad = [];
  for (const [c, job, want] of cases) {
    const k = W.custKind(c, job, null), t = W.custType(c, job, null);
    if (k !== want) bad.push({ type: c && c.cust && c.cust.type, job, want, got: k });
    if (KIND2TYPE[k] !== t) bad.push({ type: c && c.cust && c.cust.type, job, custType: t, custKind: k, why: 'not a refinement' });
  }
  ok(!bad.length, cases.length + ' cases: the right kind, and homeowner/insurance = home, pm/gc = biz, unknown = unknown', bad);
  ok(W.custKind({ cust: { type: 'insurance' } }, null, { leadKind: 'storm' }) === 'insurance' && W.custKind(null, null, { jobType: 'water damage' }) === 'insurance', 'a lead alone is read too');

  console.log('2. the 5 variants render: text + e-mail');
  const addr = BR.companyAddress();
  ok(addr && /Bartlett/.test(addr), 'brand.js companyAddress() gives the address of the day', addr);
  const wsrc = fs.readFileSync(path.join(SRC, '_lib/welcome.js'), 'utf8');
  ok(!/\b(4007|4014|5792|5796)\b/.test(wsrc) && !/Broadway Rd|Ferguson R/.test(wsrc), 'welcome.js never hardcodes the office address');
  const subjects = new Set();
  for (const k of KINDS) {
    const o = { pm: PMC, link: LINK, first: 'Mrs. Smith'.split(' ')[0], jobName: 'Smith Kitchen', kind: k };
    const t = W.compose('welcome', o), h = W.mailHtml('welcome', o), sj = W.subjectOf('welcome', o), name = k || 'unknown';
    subjects.add(sj);
    /* CUSTTEXT3 (owner 12/17): the PM's number right after the name — "Sample PM (901-555-2003)" (no title in the text) */
    ok(/^Welcome to GrayCo! Your /.test(t) && t.indexOf(LINK) > 0 && SAYS[k].test(t) && /Your project manager is Sample PM \(901-555-2003\), sample\.pm@grayco-cs\.com\. Reply STOP to opt out\.$/.test(t), name + ': the text — link, what the portal does, the PM, STOP', t);
    ok(t.length <= 400, name + ': the text stays one short message (' + t.length + ' chars)', t.length);
    ok(/^Welcome to GrayCo/.test(sj) && /Smith Kitchen/.test(sj), name + ': subject "' + sj + '"');
    ok(/#0F1D2F/.test(h) && /portal-logo\.png/.test(h) && h.indexOf('href="' + LINK + '"') > 0 && /Open my GrayCo portal/.test(h) && /What your portal does for you/.test(h), name + ': the e-mail — GrayCo header, the button to the link, the "what your portal does" list');
    ok(/Your project manager: <b>Sample PM<\/b> \(Project Manager\) · \(901\) 555-2003 · <a href="mailto:sample\.pm@grayco-cs\.com">/.test(h), name + ': the PM block (name, title, phone, e-mail)');
    ok(h.indexOf(addr.replace(/&/g, '&amp;')) > 0, name + ': the footer address comes from brand.js');
    ok(!/crm\.grayco-cs\.com/.test(t + h) && !/\$\s?\d|\d+\s?%|\bUSD\b/.test(t + h.replace(/<[^>]*>/g, ' ')), name + ': no crm. link, no amounts');
    ok(!/claude|anthropic|opus|sonnet|haiku|gpt/i.test(t + h + sj), name + ': no model names');
    const W2 = W.WORDS[k];
    ok(W2.list.every(x => h.indexOf(x[1].replace(/&/g, '&amp;')) > 0), name + ': all ' + W2.list.length + ' portal features listed');
  }
  const ins = W.mailHtml('welcome', { pm: PMC, link: LINK, first: 'Mrs.', kind: 'insurance' });
  ok(/Working with your insurance company/.test(ins) && /adjuster/.test(ins) && /deductible/.test(ins) && /Certificate of completion/.test(ins) && /Drying and mitigation reports/.test(ins), 'insurance: adjuster, deductible / who pays (general words), drying reports, certificate of completion');
  ok(!/deductible/.test(W.mailHtml('welcome', { pm: PMC, link: LINK, kind: 'homeowner' })), 'the insurance box is only on the insurance e-mail');
  ok(/All your properties, one login/.test(W.mailHtml('welcome', { pm: PMC, link: LINK, kind: 'pm' })) && /W-9/.test(W.mailHtml('welcome', { pm: PMC, link: LINK, kind: 'pm' })), 'property manager: properties in one login, W-9 / COI');
  ok(/Lien waivers and COIs/.test(W.mailHtml('welcome', { pm: PMC, link: LINK, kind: 'gc' })) && /Pay applications and invoices/.test(W.mailHtml('welcome', { pm: PMC, link: LINK, kind: 'gc' })) && /Submittals/.test(W.mailHtml('welcome', { pm: PMC, link: LINK, kind: 'gc' })), 'GC: pay apps, submittals, lien waivers / COIs');
  const ap = W.compose('welcome', { pm: PMC, link: LINK, kind: 'gc', appt: { date: '2027-01-07', time: '14:30', address: '9 Oak St', who: PMC } });
  ok(/^Welcome to GrayCo! Your appointment: Thu 1\/7 at 2:30 PM at 9 Oak St with Sample PM/.test(ap) && /see your appointment, schedule/.test(ap), 'with an appointment: the appointment first, then the portal line', ap);
  const nl = W.compose('welcome', { pm: PMC, link: '', kind: 'pm' });
  ok(/Your GrayCo portal link comes as soon as your project is set up\./.test(nl), 'no link yet → "your portal link comes as soon as…" (any kind)', nl);
  ok(W.compose('appt', { pm: PMC, link: LINK, kind: 'gc', appt: { date: '2027-01-07', time: '14:30', address: '9 Oak St', who: PMC } }) === W.compose('appt', { pm: PMC, link: LINK, appt: { date: '2027-01-07', time: '14:30', address: '9 Oak St', who: PMC } }), 'the other notices (appointment etc.) are word-for-word the same for every kind');

  console.log('3. the sends: the same people, once each, same timing');
  world(); T = CT('2027-01-04 09:00'); setKv('gc_automation_pause', { on: false });
  let r = await run(); ok(r.armed, 'armed');
  T = CT('2027-01-05 10:00');
  addCust('C-h', 'Hanna Home', '9015558101', 'hanna@example.com', 'homeowner'); addJob('P-h', 'Home Kitchen', 'C-h', 'estimating', { pm: 'Pat Miller' });
  addCust('C-i', 'Ira Insured', '9015558102', 'ira@example.com', 'homeowner'); addJob('P-i', 'Ira Water Loss', 'C-i', 'estimating', { pm: 'Pat Miller', isInsurance: true });
  addCust('C-p', 'Parkline Property Management', '9015558103', 'office@parkline.example', 'property_manager'); addJob('P-p', 'Parkline Unit 2', 'C-p', 'estimating', { pm: 'Pat Miller' });
  addCust('C-g', 'Granite General Contractors', '9015558104', 'pm@granitegc.example', 'gc'); addJob('P-g', 'Granite TI', 'C-g', 'bidding', { pm: 'Pat Miller' });
  addAppt('S-g', { pid: 'P-g', date: '2027-01-07', time: '09:00', address: '4 Granite Way', assignee: 'Pat Miller', assigneeEmail: EM.pat });
  addCust('C-u', 'Uma Unknown', '9015558105', 'uma@example.com', ''); addJob('P-u', 'Uma Porch', 'C-u', 'estimating', { pm: 'Pat Miller' });
  r = await run();
  ok(!SMS.length && !MAIL.length, 'jobs entered as Estimating: nothing goes (CUSTTEXT3, owner 12/17: automatic only when something happens)', SMS.map(x => x.To));
  const sign = id => { projects.find(p => p.id === id).contractSignedAt = iso(T); };
  T += 10 * 60e3; ['P-h', 'P-i', 'P-p', 'P-u'].forEach(sign); r = await run();   /* … they sign → the ONE welcome */
  ok(SMS.length === 1 && MAIL.length === 1, 'four at the same moment: ONE goes now, the others spread out (owner 12/23: never a mass text)', { to: SMS.map(x => x.To) });
  for (let i = 0; i < 4; i++) { T += 5 * 60e3; r = await run(); }
  /* patch GCNOTEXT (owner 12/10): a GC / commercial customer is never texted and gets no separate welcome e-mail (the link goes with our bid) */
  const who = [['9015558101', 'hanna@example.com', 'homeowner'], ['9015558102', 'ira@example.com', 'insurance'], ['9015558103', 'office@parkline.example', 'pm'], ['9015558105', 'uma@example.com', '']];
  ok(SMS.length === 4 && MAIL.length === 4 && who.every(([p, e]) => smsTo(p).length === 1 && mailTo(e).length === 1), '4 new customers → exactly one text + one e-mail each, to their own number / address, nobody else', { to: SMS.map(x => x.To), mail: MAIL.map(x => x.to) });
  const miss = who.filter(([p, e, k]) => !(SAYS[k].test(smsTo(p)[0].Body) && String(mailTo(e)[0].text).startsWith(smsTo(p)[0].Body)));
  ok(!miss.length, 'each one worded for its kind (the e-mail\'s plain text starts with the text)', miss.map(([p, e, k]) => [k, smsTo(p)[0].Body, mailTo(e)[0].text]));
  ok(!smsTo('9015558104').length && !mailTo('pm@granitegc.example').length && ((store().cust || {})['C-g'] || {}).welcome.status === 'skipped', 'the new GC (with an appointment): no text, no separate e-mail — held (GCNOTEXT)', ((store().cust || {})['C-g'] || {}).welcome);
  ok(MAIL.every(m => m.from === 'GrayCo Construction Services <portal@grayco-cs.com>' && m.reply_to === EM.pat), 'same sender, replies to the PM');
  T += 10 * 60e3; r = await run();
  ok(SMS.length === 4 && MAIL.length === 4, 'the next run: nothing again');

  console.log('4. repeat customers: one welcome ever (CUSTTEXT3, owner 12/17)');
  SMS.length = 0; MAIL.length = 0; T += 3600e3;
  addJob('P-h2', 'Home Deck', 'C-h', 'estimating'); addJob('P-i2', 'Ira Roof Claim', 'C-i', 'estimating'); addJob('P-p2', 'Parkline Unit 7', 'C-p', 'estimating'); addJob('P-g2', 'Granite Warehouse', 'C-g', 'estimating'); addJob('P-u2', 'Uma Shed', 'C-u', 'estimating');
  ['P-h2', 'P-i2', 'P-p2', 'P-g2', 'P-u2'].forEach(sign);
  r = await run();
  ok(!SMS.length && !MAIL.length, 'a second job signed → no second welcome and no new-project text to anyone', { to: SMS.map(x => x.To), mail: MAIL.map(x => x.to) });
  addAppt('S-h2', { pid: 'P-h3', date: '2027-01-07', time: '10:00', address: '8 Home St', assignee: 'Pat Miller', assigneeEmail: EM.pat }); addJob('P-h3', 'Home Porch', 'C-h', 'estimating', { pm: 'Pat Miller' });
  addAppt('S-g3', { pid: 'P-g3', date: '2027-01-07', time: '11:00', address: '6 Granite Way', assignee: 'Pat Miller', assigneeEmail: EM.pat }); addJob('P-g3', 'Granite Annex', 'C-g', 'estimating', { pm: 'Pat Miller' });
  r = await run();
  ok(!SMS.length, 'she had her welcome today: one automatic message a day (owner 12/23)', SMS.map(x => x.To));
  T = CT('2027-01-06 09:05'); r = await run(); T += 5 * 60e3; r = await run();
  ok(smsTo('9015558101').length === 1 && /^GrayCo: your appointment is set for /.test(smsTo('9015558101')[0].Body) && /Your new project Home Porch is in your portal: https:\/\/portal\.grayco-cs\.com\/#t=/.test(smsTo('9015558101')[0].Body), 'a homeowner\'s next job with an appointment → the appointment notice, with that job\'s portal link', SMS);
  ok(!smsTo('9015558104').length && !mailTo('pm@granitegc.example').length && SMS.length === 1, 'a GC\'s next job with an appointment → still no text (GCNOTEXT)', { to: SMS.map(x => x.To), mail: MAIL.map(x => x.to) });

  console.log('5. quiet hours and weekends: unchanged');
  SMS.length = 0; MAIL.length = 0; T = CT('2027-01-06 21:00');
  addCust('C-n', 'Nora Night Insured', '9015558201', 'nora@example.com', 'insurance'); addJob('P-n', 'Nora Fire', 'C-n', 'estimating', { pm: 'Pat Miller', contractSignedAt: iso(T) });
  r = await run();
  ok(!SMS.length && !MAIL.length && (store().items || []).some(i => i.custId === 'C-n' && i.status === 'held' && i.releaseAt === iso(CT('2027-01-07 09:00'))), '9 PM: held for 9:00 AM (owner 12/23: customers 9 to 5)', (store().items || []).filter(i => i.custId === 'C-n'));
  T = CT('2027-01-07 07:05'); r = await run(); ok(!SMS.length, '7:05 AM: nothing yet', SMS.map(x => x.Body));
  T = CT('2027-01-07 09:05'); r = await run();
  ok(smsTo('9015558201').length === 1 && SAYS.insurance.test(smsTo('9015558201')[0].Body) && mailTo('nora@example.com').length === 1, '9:05 AM: the insurance welcome goes, once', SMS.map(x => x.Body));
  SMS.length = 0; MAIL.length = 0; T = CT('2027-01-09 11:00');
  addCust('C-w', 'Westgate Builders', '9015558301', 'pm@westgate.example', 'General Contractor'); addJob('P-w', 'Westgate Clinic', 'C-w', 'estimating', { pm: 'Pat Miller', contractSignedAt: iso(T) });
  r = await run(); ok(!SMS.length && !MAIL.length, 'Saturday: the GC welcome waits');
  T = CT('2027-01-11 08:05'); r = await run();
  ok(!smsTo('9015558301').length && !mailTo('pm@westgate.example').length, 'Monday 8:05: a GC still gets no text and no separate e-mail (GCNOTEXT)', { n: SMS.length, m: MAIL.length });

  console.log('6. no crm. link anywhere');
  const all = ALLS.map(x => x.Body).join('\n') + ALLM.map(x => x.html + x.text).join('\n');
  ok(ALLS.length >= 6 && !/crm\.grayco-cs\.com/.test(all), 'no crm.grayco-cs.com in any of the ' + ALLS.length + ' texts / ' + ALLM.length + ' e-mails');
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
