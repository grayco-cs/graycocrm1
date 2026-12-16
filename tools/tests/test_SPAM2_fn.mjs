// test_SPAM2_fn.mjs — patch SPAM2 (offline). Owner 12/8: a website "Free estimate" that was a $49.99-a-month website offer became a
// Lead Inbox item and a staff member was texted "new lead sent to you" — "We shouldn't see these leads ever, you should be screening
// these leads so we don't see them."
//   · the pitch is screened BEFORE any Lead Inbox item and BEFORE any staff text / e-mail (every source: website form, leads@ e-mail,
//     texts, a lead filed by any other source — Google LSA, CallRail, marketing forms —, the new-lead alert as the last net);
//   · real customer messages (roof leak, water, mold, remodel, bid invite, insurance claim, a short "need estimate", Spanish …) pass;
//   · the uncertain middle band asks the AI helper (mocked here: the Anthropic Messages API answer); no key → the rules alone;
//   · "Actually a lead" files it and alerts it as usual; the one-time backfill moves old open pitches (kept, never deleted).
// All names, e-mails and phone numbers are synthetic. Mocks: Supabase REST (in-memory gc_kv), Twilio, Resend, the Anthropic API.
// Usage: node tools/tests/test_SPAM2_fn.mjs [repoDir | functionsDir]
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
let SRC = path.resolve(process.argv[2] || path.join(HERE, '../..'));
if (fs.existsSync(path.join(SRC, 'netlify/functions'))) SRC = path.join(SRC, 'netlify/functions');
const TOKEN = 'fake-twilio-token-spam2';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', OWNER_EMAILS: 'owner@grayco-cs.com', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: TOKEN, TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', WEBSITE_ZAPIER_KEY: 'zap-test' });
['ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'LEAD_INTAKE_ALERTS', 'SALESBLOCK_SECRET', 'TWILIO_FROM_ALERTS', 'PORTAL_AUTO_EMAIL', 'WEBSITE_AUTO_REPLY',
  'SPAM2_AI_OFF', 'SPAM2_FILE_OFF', 'SPAM2_SWEEP_OFF', 'AUT_AI_TIMEOUT_MS'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } }

const KV = new Map(), SMS = [], MAIL = [], AI = [];
let AI_ANSWER = null, AI_DELAY = 0;   /* { kind, confidence, reason } — what the mocked AI helper says */
const USERS_BY_TOKEN = { 'tok-owner': 'owner@grayco-cs.com', 'tok-office': 'office1@grayco-cs.com', 'tok-pm': 'pm@grayco-cs.com' };
const STAFF = { 'owner@grayco-cs.com': 'admin', 'office1@grayco-cs.com': 'admin', 'pm@grayco-cs.com': 'Project Manager' };
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => (KV.get(k) || {}).value;
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/auth/v1/user') { const t = String((init.headers || {}).Authorization || '').replace(/^Bearer\s+/, ''); const e = USERS_BY_TOKEN[t]; return e ? J(200, { email: e }) : J(401, {}); }
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') { const e = (u.searchParams.get('email') || '').replace(/^eq\./, ''); return J(200, e ? (STAFF[e] ? [{ email: e, role: STAFF[e], active: true }] : []) : Object.keys(STAFF).map(x => ({ email: x, role: STAFF[x], active: true }))); }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: body.updated_at }); return J(200, [{ key }]); }
      if (m === 'POST') { KV.set(body.key, { value: body.value, updated_at: body.updated_at || new Date().toISOString() }); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.anthropic.com') {
    const b = JSON.parse(init.body || '{}'); AI.push(b);
    if (AI_DELAY) await new Promise(res => setTimeout(res, AI_DELAY));
    if (!AI_ANSWER) return J(500, { error: { message: 'down' } });
    return J(200, { stop_reason: 'tool_use', content: [{ type: 'tool_use', name: (b.tools && b.tools[0] && b.tools[0].name) || 'lead_screen', input: AI_ANSWER }] });
  }
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
const SG = require(path.join(SRC, '_lib/salesguard.js'));
{ const AUTO = require(path.join(SRC, '_lib/automations.js')); const on = AUTO.before(); AUTO._t.setStore({ get: async k => k === AUTO.KEY ? on : null, put: async () => true }); }
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const MC = require(path.join(SRC, 'missed-call.js'));
const WEB = require(path.join(SRC, 'website-intake.js'));
const BI = require(path.join(SRC, 'bid-inbox.js'));
const SB = require(path.join(SRC, 'salesblock.js'));
const DAY = Date.parse('2026-12-08T17:05:00Z');
let T = DAY; const clock = () => T;
SG._now = clock; MC._now = clock; BI._now = clock; SA._D.now = clock;

const ADM1 = '9015551001', ADM2 = '9015551002';
function world(){
  KV.clear(); SMS.length = 0; MAIL.length = 0; AI.length = 0; AI_ANSWER = null; SG._aiMemo.clear();
  setKv('users', [
    { id: 'u1', name: 'Admin One', email: 'admin1@grayco-cs.com', role: 'Admin', phone: '(901) 555-1001', active: true },
    { id: 'u2', name: 'Admin Two', email: 'admin2@grayco-cs.com', role: 'Admin', cell: '901-555-1002', active: true }]);
  setKv('projects', []); setKv('customers', []); setKv('leads', []); setKv('gc_job_messages', []); setKv('gc_office_tasks', []);
  try { WEB._test.reset(); } catch (e) {}
  SG._reset();
}
const inbox = () => (getKv('gc_lead_inbox') || []).filter(x => x && !x.stub);
const openInbox = () => inbox().filter(x => x.status !== 'dismissed');
const spam = () => SG.cleanStore(getKv(SG.SKEY));
const held = () => spam().list.filter(x => x.status === 'held');
const staffSms = () => SMS.filter(x => [ADM1, ADM2].some(d => String(x.To).endsWith(d)));
let ipN = 0;
const web = b => WEB.handler({ httpMethod: 'POST', headers: { 'x-api-key': 'zap-test', 'x-nf-client-connection-ip': '10.2.0.' + (++ipN) }, queryStringParameters: {}, body: JSON.stringify(b) });
const sms = (from, body) => MC._test.inboundSms({ From: '+1' + from, To: '+19015550000', Body: body, MessageSid: 'SM' + crypto.randomBytes(6).toString('hex') });
const api = (tok, method, qs, body) => SB.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + tok, origin: 'https://crm.grayco-cs.com' }, queryStringParameters: qs, body: body ? JSON.stringify(body) : '' }).then(r => Object.assign(JSON.parse(r.body), { __code: r.statusCode }));
const withKey = on => { if (on) process.env.ANTHROPIC_API_KEY = 'sk-test-not-real'; else delete process.env.ANTHROPIC_API_KEY; };

/* the 12/7 lead (synthetic vendor name / e-mail / phone) */
const PITCH0 = "Hi GrayCo Construction Services, most website companies will pitch you $299 a month. Sitenova Web is just $49.99 a month for a custom site, hosting and updates. Reply 'Yes' to hello@sitenova-web.example or call 555-010-1234 and tell us to build it. No obligation. — The Sitenova Web team";
const pitchForm = o => Object.assign({ type: 'estimate', name: 'Vendor Rep', email: 'vendor.rep@mailbox.example', phone: '(555) 010-1234', service: 'A project (general contractor)', property: 'Residential', message: PITCH0, page: 'https://grayco-cs.com/contact' }, o || {});
const REAL = [
  'My roof is leaking into the upstairs bedroom after last night storm. Can someone come look today?',
  'We had water damage from a burst pipe under the kitchen sink, floors are soaked. Need help ASAP.',
  'There is black mold in our basement and behind the drywall in the bathroom. Can you test and remove it?',
  'Looking to remodel our kitchen - new cabinets, countertops and flooring. About 200 sq ft. Can we get an estimate?',
  'We are inviting GrayCo to bid on the reroof of a 40,000 sq ft warehouse. Plans and specs attached, bids due Friday.',
  'Insurance claim filed with State Farm for hail damage, claim number 12-3456. Adjuster comes Tuesday, can you meet him?',
  'need estimate call me',
  'Necesito un presupuesto para reparar el techo de mi casa, tiene goteras. Llámeme por favor.',
  'Hola, tengo daños por agua en la cocina. ¿Pueden venir a ver?',
  'Hi, can you give me a quote to replace the siding on my house? 1,800 sq ft ranch.',
  'Tree fell on our garage during the storm. Need a tarp and repair estimate.',
  'I manage a 24-unit apartment complex and need gutters replaced on two buildings. Please send a proposal.',
  'Asbestos tiles in the basement need abatement before we renovate. How much?',
  'Our church roof needs inspection, some shingles are missing. Who can come out?',
  'Hi GrayCo Construction Services, I saw your trucks in my neighborhood. Do you do bathroom remodels?',
  'Fire in our kitchen last week, smoke damage throughout the house. Insurance is Allstate.',
  'We need a general contractor for a 3,000 sq ft office build-out in Bartlett. Can we schedule a walkthrough?',
  'How much per month would financing cost for a new roof? Do you offer payment plans?',
  'I found your company on Google. Ceiling has a water stain that keeps growing. Please call.',
  'Can I get a free estimate for a deck addition? Thanks',
  'Flooded basement after heavy rain, about 3 inches of water. Need water extraction.',
  'My landlord said to contact you about the hole in the roof above unit 4.',
  'Commercial property manager here - parking garage concrete repairs, need a bid by end of month.',
  'Please call me back about a kitchen remodel, best time after 5 pm.',
  'Is this the owner? I want to talk about building an addition onto my house.',
  'hail damage on roof and gutters, need someone to look',
  'quote for new windows (12) and 2 exterior doors please',
  'Can you send someone to check for lead paint before we sand the porch? Built in 1950.'
];
const PITCHES = [
  PITCH0,
  'We can get your website on the first page of Google with our SEO services. Interested?',
  'Your business is pre-approved for up to $250,000 in working capital. Reply STOP to opt out.',
  'Never miss a call again! Our AI receptionist answers 24/7 for contractors. Book a demo today.',
  'We generate exclusive roofing leads for your business. Pay per lead, no contract.',
  'We can lower your credit card processing fees by 40%. Can I send you a free savings analysis?',
  "Our virtual assistants handle scheduling and calls for $8/hour. Let's book a call.",
  'I came across your website and noticed a few issues hurting your conversions. Can I share my findings?',
  'Are you the owner? I have a quick question about your Google Business Profile listing - it may be suspended.',
  'We offer guest posts and high DA backlinks for your construction blog. Prices start at $50.',
  'FINAL NOTICE: your domain registration for grayco-cs.com expires soon. Renew now to avoid losing your listing.',
  'Hi, we would love to partner with you. We run Facebook ads for contractors and guarantee 20 appointments a month.',
  'Our CRM built for contractors helps you track jobs and invoices. Free trial, cancel anytime.',
  'Equipment financing available for your business - approved for up to $100,000 in 24 hours.',
  'Get more 5-star reviews automatically with our reputation management software, only $99/mo.',
  'We provide offshore team members for estimating and takeoffs at a fraction of the cost.',
  'Hello, I build mobile-friendly websites for roofers. I will build you a new website for $399, no upfront fees.',
  'Your Google listing shows wrong hours. Reply YES and we will fix it today for $29 a month.',
  'Business directory listing renewal: your annual subscription for GrayCo Construction is due.',
  'Hi! I help construction companies grow with done-for-you social media marketing. Want me to send examples?',
  'Merchant services: switch your card processing and save. No setup fees. Interested?',
  'We sell verified homeowner leads in Memphis - storm damage roofing appointments, $45 per lead.',
  'AI voice agent for your phones - answers calls, books estimates. Just $199 a month. Reply YES for a demo.',
  'Hi, I noticed you are not ranking on Google for roofing Memphis. We can get you to rank #1.',
  "Fractional CFO and bookkeeping services for contractors. Let's set up a 15 minute call.",
  'Staffing agency here - we supply temp labor for your projects, no obligation quote.'
];
const UNSURE = 'Hi GrayCo Construction Services, wanted to see if you would be open to a conversation about your business this week.';

(async () => {
  /* ── 1. the detector ── */
  console.log('— 1. the rules');
  withKey(false);
  ok(SG.isSales(PITCH0) && /monthly price offer/.test(SG.why(PITCH0)) && /reply YES/.test(SG.why(PITCH0)), 'the 12/7 pitch is a sales pitch by the rules', SG.why(PITCH0));
  ok(REAL.length >= 25 && PITCHES.length >= 25, REAL.length + ' customer messages, ' + PITCHES.length + ' pitches');
  for (const t of REAL) { const c = await SG.judge(t, {}); ok(!c.kind && !SG.score(t, {}).unsure, 'customer passes: ' + t.slice(0, 60), c); }
  for (const t of PITCHES) ok(SG.classify(t, {}).kind === 'sales', 'pitch screened: ' + t.slice(0, 60), SG.score(t, {}));
  ok(SG.classify('Are you hiring? I have 5 years of roofing experience and my own tools.', {}).kind === 'job', 'a job seeker → kind job');
  ok(SG.classify('Buscando trabajo en construcción, tengo experiencia.', {}).kind === 'job', 'a job seeker in Spanish → kind job');
  ok(SG.classify('I am looking for a job estimate on my roof', {}).kind === '', '"job estimate on my roof" is a customer');
  ok(SG.classify('We are a drywall subcontractor, if you have any jobs coming up we would be glad to bid.', {}).kind === 'sub', 'a sub / supplier keeps its own route (kind sub)');
  ok(SG.score(UNSURE, {}).unsure && !SG.isSales(UNSURE), 'a vague opener is the uncertain middle band', SG.score(UNSURE, {}));
  ok(!SG.isSales('this is State Farm adjuster about claim 55-1234', { email: 'adjuster@statefarm.example' }), 'an adjuster is never a pitch');

  /* ── 2. the 12/7 website form: screened BEFORE any Lead Inbox item and BEFORE any staff text ── */
  console.log('— 2. the website form (the 12/7 lead)');
  world();
  let r = await web(pitchForm()), b = JSON.parse(r.body);
  ok(r.statusCode === 200 && b.ok && b.received, 'the visitor sees the normal "received" answer', b);
  ok(inbox().length === 0, 'no Lead Inbox item was ever written', inbox().map(x => x.title));
  ok(SMS.length === 0 && staffSms().length === 0, 'no text to anyone ("new lead sent to you" never goes out)', SMS);
  ok(MAIL.length === 0, 'no e-mail to anyone (no auto-reply to the vendor either)', MAIL.map(x => x.subject));
  let h = held();
  ok(h.length === 1 && h[0].hidden === true && h[0].kind === 'sales' && /monthly price offer/.test(h[0].why) && h[0].via === 'website' && h[0].refile && h[0].refile.f, 'kept in 🧹 Sales & spam (hidden, with the reason, re-fileable)', h);
  ok(AI.length === 0, 'a clear pitch never asks the AI helper');
  let a = await api('tok-office', 'GET', { count: '1' });
  ok(a.ok && a.held === 0 && a.screened === 1, 'the Leads chip has nothing to review; the count says 1 screened', a);
  a = await api('tok-office', 'GET', { list: '1', screened: '1' });
  ok(a.ok && a.screenedN === 1 && a.screened.length === 1 && a.screened[0].canLead && !a.screened[0].refile && !a.held.length, 'the 🧹 list: a count + the screened item (no internals)', a);
  /* a real customer through the same form: filed */
  r = await web({ type: 'estimate', name: 'Test Customer A', email: 'cust.a@mailbox.example', phone: '(901) 555-0142', address: '100 Test Lane', city: 'Memphis', zip: '38117', message: REAL[0] });
  ok(openInbox().length === 1 && held().length === 1, 'a real roof leak through the form → a Lead Inbox item (nothing else held)', inbox().map(x => x.title));

  /* ── 3. "Actually a lead" files it and runs the normal new-lead flow ── */
  console.log('— 3. Actually a lead');
  const id0 = held()[0].id; MAIL.length = 0; SMS.length = 0;
  a = await api('tok-owner', 'POST', { act: 'notspam' }, { id: id0 });
  let made = openInbox().find(x => x.id === a.leadId);
  ok(a.ok && made && made.leadExtra.notSpam === true && a.alerted, '"Actually a lead" files it in the Lead Inbox and alerts it as usual', a);
  const KA = getKv('gc_lead_inbox_alerts') || {};
  ok((KA.sent || []).some(x => x && x.id === a.leadId), '… the new-lead alert claimed it (the normal flow ran)', (KA.sent || []).slice(-3));
  ok(spam().list.find(x => x.id === id0).status === 'lead', '… and the Sales & spam item is marked made-a-lead (kept)');
  ok(SG.cleanBlock(getKv(SG.BKEY)).allowEmails.indexOf('vendor.rep@mailbox.example') >= 0, '… the sender is never screened again');

  /* ── 4. the other sources ── */
  console.log('— 4. every other source');
  world();
  /* a text */
  r = await sms('5550101111', PITCHES[17]);
  ok(r.salesblock && inbox().length === 0 && staffSms().length === 0 && !SMS.some(x => String(x.To).endsWith('5550101111')), 'a text pitch → held: no lead, no staff text, no reply', { r, SMS });
  /* leads@ e-mail */
  r = await WEB.fromEmail({ from: { email: 'growth@leadsy-agency.example', name: 'Growth Team' }, subject: 'Quick question', text: PITCHES[11] + '\n\nName: Growth Team\nPhone: 555-010-2222', id: 'em-1' });
  ok(/salesblock/.test(r.ignored || '') && inbox().length === 0, 'a leads@ e-mail pitch → held, no lead', r);
  /* any source that files a lead (Google LSA message, CallRail, the marketing forms …): screened inside fileLead */
  const f = { type: 'estimate', name: 'LSA Messager', email: '', phone: '555-010-3333', address: '', city: '', state: '', zip: '', message: PITCHES[22], company: '', service: '' };
  r = await WEB._lib.fileLead(f, { sid: 'lsaapi|t1', source: 'Google LSA', how: 'from Google Local Services (Google Ads API)', leadExtra: { leadSource: 'Google LSA' } });
  ok(r.action === 'screened' && !r.id && inbox().length === 0, 'a Google LSA message pitch → screened before the Lead Inbox', r);
  r = await WEB._lib.fileLead(Object.assign({}, f, { name: 'Test Caller B', phone: '901-555-0177', message: REAL[1] }), { sid: 'lsaapi|t2', source: 'Google LSA' });
  ok(r.action === 'added' && inbox().length === 1, 'a real Google LSA message → filed', r.action);
  r = await WEB._lib.fileLead(Object.assign({}, f, { name: 'Ref Friend', phone: '901-555-0178', message: 'Referred by a member. ' + PITCHES[1] }), { sid: 'ref|t3', source: 'Referral — Member', leadExtra: { referralProgram: true } });
  ok(r.action === 'added', 'a referral-program lead is never screened in fileLead (a member sent it)', r.action);
  /* the new-lead alert: the last net for a lead written by anything else (partner API …) */
  setKv('gc_lead_inbox', inbox().concat([{ id: 'LI-partner-x', status: 'new', title: 'Partner lead', contact: { name: 'P X', phone: '555-010-4444' }, scope: PITCHES[3] }]));
  r = await BI._lib.alertsApi().notifyNew([{ id: 'LI-partner-x', title: 'Partner lead', source: 'Partner API', type: 'residential', contact: { name: 'P X', phone: '555-010-4444' }, scope: PITCHES[3] }]);
  ok(r.salesblock && inbox().find(x => x.id === 'LI-partner-x').status === 'dismissed' && staffSms().length === 0, 'a pitch from any other source → off the Lead Inbox (kept), no alert', r);
  /* a job seeker */
  r = await web({ type: 'estimate', name: 'Job Asker', email: 'job.asker@mailbox.example', phone: '(901) 555-0190', message: 'Are you hiring? I have 5 years of roofing experience and my own tools.' });
  h = held().find(x => x.email === 'job.asker@mailbox.example');
  ok(h && h.kind === 'job' && h.hidden && /^job seeker/.test(h.why) && !inbox().some(x => (x.contact || {}).email === 'job.asker@mailbox.example'), 'a job seeker → 🧹 Sales & spam with the reason "job seeker"', h);
  /* a sub / supplier: the existing 🤝 Subs & suppliers route */
  r = await web({ type: 'estimate', name: 'Sub Owner', email: 'sub@drywall-co.example', phone: '(901) 555-0191', message: 'We are a drywall subcontractor, if you have any jobs coming up we would be glad to bid.' });
  h = spam().list.find(x => x.email === 'sub@drywall-co.example');
  ok(h && h.status === 'sub' && !h.hidden, 'a sub / supplier → 🤝 Subs & suppliers (status sub), not spam', h);

  /* ── 5. the uncertain middle band: the AI helper decides; no key → the rules ── */
  console.log('— 5. uncertain → the AI helper');
  world(); withKey(true);
  AI_ANSWER = { kind: 'selling', confidence: 'high', reason: 'Offers a business conversation, no work at a property.' };
  r = await web({ type: 'estimate', name: 'Vague Opener', email: 'opener@mailbox.example', phone: '(555) 010-5555', message: UNSURE });
  h = held().find(x => x.email === 'opener@mailbox.example');
  ok(AI.length === 1 && h && h.kind === 'sales' && /AI check: selling to us/.test(h.why) && inbox().length === 0 && staffSms().length === 0, 'AI says selling (high) → screened before the Lead Inbox, with its reason', { ai: AI.length, h, inbox: inbox().length });
  ok(AI[0] && AI[0].tools && AI[0].tools[0].name === 'lead_screen' && JSON.stringify(AI[0].messages).indexOf('open to a conversation') >= 0 && !/sk-test/.test(JSON.stringify(AI[0])), 'the AI helper got the message and the lead_screen tool (no key in the body)');
  r = await web({ type: 'estimate', name: 'Vague Opener', email: 'opener@mailbox.example', phone: '(555) 010-5555', message: UNSURE });
  ok(AI.length === 1, 'the same text again → the remembered answer (no second call)', AI.length);
  world(); withKey(true);
  AI_ANSWER = { kind: 'selling', confidence: 'medium', reason: 'Maybe selling.' };
  r = await web({ type: 'estimate', name: 'Vague Two', email: 'opener2@mailbox.example', phone: '(901) 555-0156', message: UNSURE });
  ok(AI.length === 1 && openInbox().length === 1 && !held().length, 'AI not sure (medium) → a normal lead (never drop a customer)', { inbox: inbox().length, held: held() });
  world(); withKey(true);
  AI_ANSWER = { kind: 'customer', confidence: 'high', reason: 'Wants to talk about work.' };
  r = await web({ type: 'estimate', name: 'Vague Three', email: 'opener3@mailbox.example', phone: '(901) 555-0157', message: UNSURE });
  ok(openInbox().length === 1 && !held().length, 'AI says customer → a normal lead');
  world(); withKey(true);
  AI_ANSWER = { kind: 'job_seeker', confidence: 'high', reason: 'Asks for work at the company.' };
  let c = await SG.judge('Hello, quick question for the owner about your business. Is this a good number to reach you?', {});
  ok(c.kind === 'job' && /job seeker/.test(c.why), 'AI says job seeker (high) → kind job', c);
  world(); withKey(true); AI_ANSWER = null;   /* the API is down */
  r = await web({ type: 'estimate', name: 'Vague Four', email: 'opener4@mailbox.example', phone: '(901) 555-0158', message: UNSURE });
  ok(AI.length >= 1 && openInbox().length === 1 && !held().length, 'the AI helper failing → a normal lead');
  world(); withKey(true); AI_ANSWER = { kind: 'selling', confidence: 'high', reason: 'late' }; AI_DELAY = 900; process.env.SPAM2_AI_MS = '300';
  r = await web({ type: 'estimate', name: 'Vague Six', email: 'opener6@mailbox.example', phone: '(901) 555-0162', message: UNSURE });
  ok(AI.length === 1 && openInbox().length === 1 && !held().length, 'the AI helper too slow (past its own limit) → a normal lead, the form answers in time', { ai: AI.length, inbox: inbox().length, held: held() });
  AI_DELAY = 0; delete process.env.SPAM2_AI_MS;
  world(); withKey(true); AI_ANSWER = { kind: 'selling', confidence: 'high', reason: 'x' };
  for (const t of REAL.slice(0, 10)) await SG.def().judge(t, {});
  ok(AI.length === 0, 'clear customer messages never ask the AI helper');
  world(); withKey(false); AI_ANSWER = { kind: 'selling', confidence: 'high', reason: 'x' };
  r = await web({ type: 'estimate', name: 'Vague Five', email: 'opener5@mailbox.example', phone: '(901) 555-0159', message: UNSURE });
  ok(AI.length === 0 && openInbox().length === 1 && !held().length, 'no ANTHROPIC_API_KEY → the rules alone (a vague opener stays a lead)');
  r = await web(pitchForm({ email: 'vendor2@mailbox.example', phone: '(555) 010-6666' }));
  ok(inbox().length === 1 && held().length === 1, 'no key: the clear pitch is still screened by the rules');
  process.env.SPAM2_AI_OFF = '1'; withKey(true);
  c = await SG.judge(UNSURE, {}); ok(!c.kind && AI.length === 0, 'SPAM2_AI_OFF=1 → the rules alone'); delete process.env.SPAM2_AI_OFF; withKey(false);

  /* ── 6. the one-time backfill (12/8) ── */
  console.log('— 6. backfill');
  world();
  const ago = d => new Date(T - d * 86400000).toISOString();
  setKv('gc_lead_inbox', [
    { id: 'LI-old-pitch', status: 'imported', title: 'Free estimate — Vendor Rep', source: 'Website (grayco-cs.com)', type: 'residential', contact: { name: 'Vendor Rep', email: 'v@mailbox.example', phone: '555-010-7777' }, scope: PITCH0, leadExtra: { said: { message: PITCH0 }, receivedAt: ago(1) } },
    { id: 'LI-old-real', status: 'new', title: 'Roof leak — Test Customer C', contact: { name: 'Test Customer C', phone: '901-555-0160' }, scope: REAL[0], leadExtra: { receivedAt: ago(3) } },
    { id: 'LI-old-bid', status: 'new', title: 'ITB — warehouse', source: 'bids@ (BuildingConnected)', gc: 'Some GC', bidDue: '2026-12-20', scope: 'Book a call with our team. Unsubscribe.' },
    { id: 'LI-old-ok', status: 'new', title: 'Allowed', contact: { name: 'Allowed Sender', phone: '555-010-8888' }, scope: PITCHES[1], leadExtra: { notSpam: true } },
    { id: 'LI-old-done', status: 'dismissed', title: 'Done', scope: PITCHES[2] }
  ]);
  const before = inbox().length;
  const leads = [
    { id: 'L-crm-pitch', name: 'Pitch in the CRM', createdAt: ago(10), contact: { email: 'p@mailbox.example', phone: '555-010-9999' }, scope: PITCHES[5], stage: 'New' },
    { id: 'L-crm-old', name: 'Old pitch', createdAt: ago(90), contact: { phone: '555-010-9998' }, scope: PITCHES[6], stage: 'New' },
    { id: 'L-crm-real', name: 'Real one', createdAt: ago(5), contact: { phone: '901-555-0161' }, scope: REAL[2], stage: 'New' }
  ];
  const AA = BI._lib.alertsApi();
  r = await AA.salesMove({ leads, items: inbox(), tombs: {} });
  const moved = (r.list || []).map(x => x.key).sort();
  ok(r.moved === 2 && moved.join() === 'L-crm-pitch,LEADIN-old-pitch' && r.done, 'the backfill moves the open pitch and the 10-day-old CRM pitch (not the 90-day one, the real lead, the bid invite or a "not spam")', r);
  ok(inbox().length === before && inbox().find(x => x.id === 'LI-old-pitch').status === 'dismissed' && /screened later \(12\/8\)/.test(inbox().find(x => x.id === 'LI-old-pitch').dismissReason) && inbox().find(x => x.id === 'LI-old-real').status === 'new', 'its Lead Inbox item is dismissed with the reason — never deleted', inbox().map(x => [x.id, x.status]));
  h = held().filter(x => /^screened later \(12\/8\)/.test(x.why));
  ok(h.length === 2 && h.every(x => x.hidden && x.later === '12/8') && h.some(x => x.leadId === 'LI-old-pitch'), 'both kept in 🧹 Sales & spam with "screened later (12/8)"', h.map(x => [x.leadId, x.why.slice(0, 60)]));
  ok(spam().log.filter(x => /screened later/.test(x.why || '')).length === 2, '… and logged');
  ok(SMS.length === 0 && MAIL.length === 0, 'nobody is told');
  r = await AA.salesMove({ leads, items: inbox(), tombs: {} });
  ok(r.moved === 0 && r.done, 'it runs once (the done flag)', r);
  const sp = AA.speedCandidates(leads, inbox(), {}, (getKv('gc_lead_inbox_alerts') || {}).spam2Moved).map(x => x.key);
  ok(sp.indexOf('L-crm-pitch') < 0, 'the speed-to-lead clock skips a moved lead', sp);
  /* "Actually a lead" brings a backfilled one back */
  SMS.length = 0;
  a = await api('tok-owner', 'POST', { act: 'notspam' }, { id: h.find(x => x.leadId === 'LI-old-pitch').id });
  ok(a.ok && a.restored && inbox().find(x => x.id === 'LI-old-pitch').status === 'new', '"Actually a lead" puts a backfilled item back in the Lead Inbox', a);
  /* the AI budget: an uncertain one waits for the next run when the budget is spent; then the pass finishes */
  world(); withKey(true); AI_ANSWER = { kind: 'selling', confidence: 'high', reason: 'Selling.' };
  const many = []; for (let i = 0; i < 14; i++) many.push({ id: 'LI-u' + i, status: 'new', title: 'u' + i, contact: { phone: '555-011-00' + String(10 + i) }, scope: UNSURE + ' #' + i, leadExtra: { receivedAt: ago(1) } });
  setKv('gc_lead_inbox', many);
  r = await AA.salesMove({ leads: [], items: inbox(), tombs: {} });
  ok(r.moved === 12 && r.waiting === 2 && !r.done && AI.length === 12, 'the AI helper is asked at most 12 times a run; the rest waits', r);
  r = await AA.salesMove({ leads: [], items: inbox(), tombs: {} });
  ok(r.moved === 2 && r.done, '… and the next run finishes the pass', r);
  withKey(false);

  /* ── 7. the page's rules are the server's, word for word ── */
  console.log('— 7. index.html');
  const idx = path.join(SRC, '../../index.html');
  if (fs.existsSync(idx)) {
    const page = fs.readFileSync(idx, 'utf8'), lib = fs.readFileSync(path.join(SRC, '_lib/salesguard.js'), 'utf8');
    const rules = t => t.slice(t.indexOf('/* RULES-BEGIN'), t.indexOf('/* RULES-END */'));
    ok(rules(page) === rules(lib) && rules(lib).indexOf('patch SPAM2') > 0, 'the CRM page carries the SPAM2 rules verbatim');
    ok(page.indexOf("j('?list=1&screened=1')") > 0 && page.indexOf('🚫 Spam / solicitations: <b>') > 0 /* renamed from "🔒 Screened out" */ && page.indexOf("'>✅ Actually a lead<'") > 0, 'the 🧹 list shows the screened count + "Actually a lead"');
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
