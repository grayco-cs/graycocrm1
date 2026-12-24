// test_GCINVITE_fn.mjs [worktree] — owner 12/23: "I want GC invites to bid in admin text yes and we can then send that directly to a PM or
// estimator, qualify the lead priority that it is, and from that text I want to be able to open up the lead … don't send 2 links in the text."
// A GC's invitation becomes a lead → every Admin gets ONE text with ONE link (the lead in the CRM); the answer ("9 Pat", "8", "pass") sets the
// priority, gives the lead away (the usual new-lead text, once) or marks it not bidding; priority 8–10 → the plans are read right away.
// Offline: in-memory cloud; texts / e-mails recorded, never sent. Made-up people and companies only.
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-w',
  TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'CUST_QUIET_OFF', 'PORTAL_BASE_URL', 'LOGO_BASE_URL', 'PORTAL_MAIL_OFF', 'TWILIO_LOCAL_NUMBERS', 'DEPLOY_PRIME_URL', 'SMS_ALERTS_OFF', 'BID_ALERTS_OFF', 'LEAD_ALERT_EMAILS', 'APPT_WELCOME_OFF', 'BID_SEND_FROM'].forEach(k => { delete process.env[k]; });
let pass = 0, fail = 0;
const redact = v => JSON.stringify(v === undefined ? null : v).replace(/\+?1?\d{10}/g, '<phone>').replace(/[A-Za-z0-9._%+-]+@(?!grayco-cs\.com)[A-Za-z0-9.-]+\.[a-z]{2,}/gi, '<email>').slice(0, 1200);
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + redact(i) : '')); } }

process.env.URL = 'https://crm.grayco-cs.com';
const KV = new Map(), SMS = [], MAIL = [], PORTAL = [], STAFF = [], KICK = [];
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: k => /content-type/i.test(k) ? 'application/json' : null }, json: async () => body, text: async () => JSON.stringify(body), clone(){ return this; } });
let TICK = 0; const stampNow = () => new Date(Date.parse('2026-01-01T00:00:00Z') + (++TICK) * 1000).toISOString();
const setKv = (k, v) => KV.set(k, { value: v, updated_at: stampNow() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(typeof url === 'object' && url.url ? url.url : url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') { const e = (u.searchParams.get('email') || '').replace(/^eq\./, ''); return J(200, STAFF.filter(r => !e || r.email === e)); }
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
  /* every send is stubbed here: recorded, never sent */
  if (u.host === 'api.twilio.com') { if (globalThis.SMSFAIL > 0) { globalThis.SMSFAIL--; return J(500, { message: 'down' }); } const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (/autotakeoff-background$/.test(u.pathname)) { KICK.push(1); return J(202, {}); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body)); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
require(path.join(SRC, '_lib/pause.js')).install();
const BI = require(path.join(SRC, 'bid-inbox.js')), L = BI._lib;
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const CQ = require(path.join(SRC, '_lib/custquiet.js'));
const SQ = require(path.join(SRC, '_lib/staffquiet.js'));
const P = require(path.join(SRC, '_lib/pause.js'));
const AT = require(path.join(SRC, '_lib/autotakeoff.js'));
const AC = require(path.join(WT, 'autotakeoff-core.js'));
let GI = null; try { GI = require(path.join(SRC, '_lib/gcinvite.js')); } catch (e) { GI = { sweep: async () => ({}), KEY: 'gc_gcinvite' }; console.log('  (no _lib/gcinvite.js here yet)'); }
let T = 0; const clock = () => T;
SA._D.now = clock; CQ._t.setNow(clock); P._clock.now = clock; SQ.D.now = clock; BI._now = clock;
const CT = x => { const [d, hm] = x.split(' '); return Date.parse(d + 'T' + hm + ':00Z') + 6 * 3600e3; };   /* Central, winter */
const MIN = 60e3, EM = { own: 'owner@grayco-cs.com', adm: 'ada@grayco-cs.com', pat: 'pat@grayco-cs.com', est: 'eddie@grayco-cs.com', sam1: 'samr@grayco-cs.com', sam2: 'samk@grayco-cs.com', off: 'olive@grayco-cs.com', sup: 'sid@grayco-cs.com', mk: 'mia@grayco-cs.com', gone: 'gil@grayco-cs.com' };
const PH = { own: '9015552001', adm: '9015552002', pat: '9015552003', off: '9015552004', est: '9015552005', sam1: '9015552006', sam2: '9015552007', sup: '9015552008', mk: '9015552009', gone: '9015552010' };
const U = (k, name, role, o) => Object.assign({ id: 'u-' + k, name, email: EM[k], role, title: role, phone: PH[k], active: true }, o || {});
const USERS = [U('own', 'Owen Admin', 'Admin'), U('adm', 'Ada Admin', 'Admin'), U('pat', 'Pat Miller', 'Project Manager'), U('est', 'Eddie Stone', 'Estimator'), U('sam1', 'Sam Reed', 'Project Manager'), U('sam2', 'Sam Knox', 'Estimator'),
  U('off', 'Olive Office', 'Office'), U('sup', 'Sid Field', 'Superintendent'), U('mk', 'Mia Market', 'Marketing Manager'), U('gone', 'Gil Past', 'Project Manager', { active: false })];
USERS.forEach(u => STAFF.push({ email: u.email, name: u.name, role: u.role === 'Admin' ? 'admin' : u.role === 'Office' ? 'office' : 'staff', profile: '', active: u.active }));
const ADM = [PH.own, PH.adm], GCP = '9015558800', GCM = 'bids@samplebuilders.example';
let n = 0;
const PLAN = { ref: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf', name: 'Plan set.pdf', kind: 'plans', size: 5e6, type: 'application/pdf' };
/* a record in the shape bid-inbox.js recordsFrom() makes from the e-mail */
const inv = o => { n++; const id = 'LI-T' + ('000' + n).slice(-3); return Object.assign({ id, title: 'Sample Clinic Buildout ' + n, source: 'BuildingConnected', sourceKind: 'invitation', sourceRef: 'Invitation to bid', type: 'commercial', owner: '', gc: 'Sample Builders', address: '100 Test Loop', city: 'Bartlett', state: 'TN', zip: '',
  bidDue: '2027-02-11T14:00', scope: 'Tenant finish', bidNumber: '', contact: { name: 'Gina Contact', email: GCM, phone: '(901) 555-8800' }, dueToCompany: 'Sample Builders', plansLinks: [{ url: 'https://app.buildingconnected.com/opportunities/x' + n + '/info', label: 'BuildingConnected', board: 'BuildingConnected' }],
  files: [], notes: [], emails: [{ id: 'm' + n, from: 'team@buildingconnected.com', fromName: 'BuildingConnected', subject: 'Invitation to bid', date: new Date(T - 2 * MIN).toISOString() }], emailIds: ['m' + n], needsReview: false, dueUnknown: false, origin: 'email' }, o || {}); };
/* the e-mail (or the import) is filed: the same store + afterStore steps bid-inbox.js runs */
async function file(recs, opt){ recs = [].concat(recs); const results = []; let stored = []; await L.kvCas(L.KV, v => { let l = Array.isArray(v) ? v : []; results.length = 0; recs.forEach(r => { const o = L.upsert(l, r); l = o.items; results.push({ action: o.action, id: o.id, title: r.title }); }); stored = l; return l; }); await L.afterStore(results, stored, Object.assign({ group: true }, opt || {})); return results; }
const tick = async mins => { T += (mins == null ? 5 : mins) * MIN; return GI.sweep(); };
const to = ph => SMS.filter(x => String(x.To).replace(/\D/g, '').slice(-10) === ph);
const clear = () => { SMS.length = 0; MAIL.length = 0; KICK.length = 0; };
let sid = 0; const text = (k, b) => SA.staffInbound(PH[k] || k, b, 'SMIN' + (++sid));
const links = b => (String(b).match(/(?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?/gi) || []);
const item = id => (getKv('gc_lead_inbox') || []).find(x => x.id === id);
const prio = id => { const r = (getKv('gc_lead_keep') || { recs: [] }).recs.find(x => x.k.indexOf('ib:' + id) >= 0); return r && r.f.prio ? r.f.prio.v : 0; };
const queue = () => ((getKv(AC.QUEUE_KEY) || {}).list || []);
const outside = () => SMS.filter(x => !Object.values(PH).includes(String(x.To).replace(/\D/g, '').slice(-10)));
const GK = GI.KEY;
function world(t){ KV.clear(); clear(); T = CT(t); SQ._reset && SQ._reset(); setKv('users', USERS); setKv('leads', []); setKv('projects', []); setKv('gc_lead_inbox', []); P._reset && P._reset(); SQ._reset && SQ._reset(); }

const only = (process.env.ONLY || '').split(',').filter(Boolean), sec = async (k, name, f) => { if (only.length && !only.includes(k)) return; console.log('\n' + k + '. ' + name); try { await f(); } catch (e) { ok(false, k + ' threw: ' + (e && e.stack || e)); } };

await sec('1', 'a GC invites us → every Admin gets one text, one link', async () => {
  world('2027-01-05 10:00'); setKv('gc_data_entry_mode', { on: true });
  const r = inv(); await file(r); ok(!SMS.length, 'nothing in the first moments (more may be coming)'); await tick();
  ok(to(PH.own).length === 1 && to(PH.adm).length === 1, 'each Admin gets one text', SMS.map(x => x.Body)); ok(SMS.length === 2, 'nobody else: not a PM, estimator, office, field, marketing, the GC', SMS.map(x => x.To));
  const b = (to(PH.own)[0] || {}).Body || ''; console.log('   ' + b);
  ok(/Sample Clinic Buildout/.test(b) && /Sample Builders/.test(b) && /Bartlett/.test(b) && /Feb 11/.test(b), 'job, GC, city, due date', b);
  ok(links(b).length === 1 && b.indexOf('/#leads&lead=LEADIN-' + r.id.slice(3)) > 0, 'exactly one link: this lead in the CRM', links(b)); ok(!/buildingconnected\.com|maps/i.test(b), 'no bid-site or map link'); ok(!/901.?555.?8800|@/.test(b), 'no contact details of the GC');
  await tick(); await tick(60); ok(SMS.length === 2, 'never again for the same job', SMS.length);
  clear(); await file(inv({ title: r.title, sourceKind: 'reminder_or_update', sourceRef: 'Reminder: bid due', bidDue: r.bidDue })); await file(inv({ title: r.title, sourceKind: 'addendum', addendum: 1 })); await tick(); await tick();
  ok(!to(PH.own).length && !to(PH.adm).length, 'a reminder and an addendum for that job: no text', SMS.map(x => x.Body)); ok(!MAIL.some(m => JSON.stringify(m.to).includes('samplebuilders')), 'the GC gets no e-mail');
});
await sec('2', 'only what is known; other senders; what never texts', async () => {
  world('2027-01-05 10:00'); await file(inv({ title: 'Plain Job', gc: '', dueToCompany: '', city: '', state: '', bidDue: '' })); await tick();
  let b = (to(PH.own)[0] || {}).Body || ''; console.log('   ' + b); ok(/Plain Job/.test(b) && /no due date/i.test(b) && !/undefined|null|Unknown/.test(b), 'nothing guessed; it says no due date was in the invite', b);
  clear(); await file(inv({ title: 'Direct Ask http://evil.example/x', source: 'GC direct', sourceKind: 'gc_direct', plansLinks: [], emails: [{ id: 'gd1', from: GCM, subject: 'Can you bid this', date: new Date(T).toISOString() }] })); await tick();
  b = (to(PH.own)[0] || {}).Body || ''; ok(/Direct Ask/.test(b) && links(b).length === 1, 'a GC\'s own e-mail too; a link in the job name is left out', b);
  clear(); await file(inv({ title: 'Old Mail Job', emails: [{ id: 'o1', from: 'team@buildingconnected.com', subject: 'x', date: new Date(T - 5 * 864e5).toISOString() }] })); await tick(); ok(!SMS.length, 'old mail read now: no text', SMS.map(x => x.Body));
  await file(inv({ title: 'Past Due Job', bidDue: '2026-12-20' })); await tick(); ok(!SMS.length, 'a bid that is already past due: no text');
  await file([1, 2, 3, 4, 5].map(i => inv({ title: 'Imported ' + i + ' Street', origin: 'watch', source: 'Government', sourceKind: 'public_bid', emails: [] }))); await tick(); ok(!SMS.some(x => /BID INVITE/i.test(x.Body)), 'the public bid watcher / an import: no invite text', SMS.map(x => x.Body));
  clear(); await file(inv({ title: 'Quiet Job' }), { quiet: true }); await tick(); ok(!SMS.length, 'a letter filed by hand from crm@: no text');
  await file(inv({ title: 'Plan Room List Job', source: 'PlanHub', sourceKind: 'planroom_notice' })); await tick(); ok(!SMS.length, 'a plan room\'s "new projects" list is not an invitation: no text');
  await file(inv({ title: 'Kitchen for a homeowner', type: 'residential', source: 'Website', sourceKind: '', origin: 'website', gc: '', dueToCompany: '', websiteLead: true })); await tick(); ok(!SMS.some(x => /BID INVITE/i.test(x.Body)), 'a homeowner is not a bid invite');
  clear(); await file(inv({ title: 'Held Sender Warehouse', address: '77 Other St', gc: 'Demo Contractors', emails: [{ id: 'h1', from: GCM, subject: 'x', date: new Date(T - 6 * 864e5).toISOString() }] }), { released: true }); await tick(); ok(to(PH.own).length === 1 && /Held Sender/.test(to(PH.own)[0].Body), 'an invite an admin let through from "held senders" does text, however old the mail');
});
await sec('3', 'several at once, and at night', async () => {
  world('2027-01-05 10:00'); await file(inv({ title: 'Alpha Bank' })); T += MIN; await file(inv({ title: 'Bravo Gym' })); T += MIN; await file([inv({ title: 'Charlie Dental' }), inv({ title: 'Delta Office' }), inv({ title: 'Echo Store' })]); await tick();
  ok(to(PH.own).length === 1 && to(PH.adm).length === 1, 'five within a few minutes → one text each', to(PH.own).map(x => x.Body)); const b = to(PH.own)[0].Body; console.log('   ' + b); ok(/\b5\b/.test(b) && links(b).length === 1 && /\/#leads(\s|$|\.)/.test(b), 'how many, and the list link', b); await tick(); ok(SMS.length === 2, 'and nothing more');
  world('2027-01-05 10:00'); await file(inv({ title: 'Alpha Bank' })); await file(inv({ title: 'Bravo Gym' })); await tick(); ok(to(PH.own).length === 2, 'two → a text each', to(PH.own).map(x => x.Body));
  world('2027-01-05 20:30'); await file(inv({ title: 'Evening Job' })); await tick(); ok(to(PH.own).length === 1, '8:35 PM: owners still get it (until 9 PM)', SMS.map(x => x.Body));
  world('2027-01-05 21:30'); await file(inv({ title: 'Harbor Bank Branch', address: '12 Harbor Ln' })); await tick(); T = CT('2027-01-06 02:00'); await file(inv({ title: 'Millside Gym', address: '9 Mill Rd', gc: 'Demo Contractors' })); await tick(); T = CT('2027-01-06 06:50'); await GI.sweep(); ok(!SMS.length, 'after 9 PM: nothing until 7 AM', SMS.map(x => x.Body));
  T = CT('2027-01-06 07:01'); await GI.sweep(); ok(to(PH.own).length === 1 && to(PH.adm).length === 1, '7 AM: both as one text', to(PH.own).map(x => x.Body)); ok(/Harbor Bank/.test(to(PH.own)[0].Body) && /Millside Gym/.test(to(PH.own)[0].Body) && links(to(PH.own)[0].Body).length === 1, 'with both jobs named, one link', to(PH.own)[0].Body); console.log('   ' + to(PH.own)[0].Body); await tick(); ok(SMS.length === 2, 'once');
  world('2027-01-05 22:00'); const one = inv({ title: 'Lone Night Job' }); await file(one); T = CT('2027-01-06 07:02'); await GI.sweep(); ok(to(PH.own).length === 1 && to(PH.own)[0].Body.includes('lead=LEADIN-' + one.id.slice(3)), 'only one overnight → its own text with its own link');
});
const asked = async (o, t) => { world(t || '2027-01-05 10:00'); const r = inv(o); await file(r); await tick(); clear(); return r; };
await sec('3b', 'the daily limit of automatic texts to one person still counts', async () => {
  world('2027-01-05 08:00'); const T0 = ['Harbor Bank', 'Millside Gym', 'Cedar Dental', 'Orchard School', 'Union Depot', 'Pine Library', 'Lakeview Church', 'Metro Garage', 'Summit Bakery'], R = [];
  for (let i = 0; i < T0.length; i++) { const r = inv({ title: T0[i], address: (10 + i) + ' Way ' + i, gc: 'Builder ' + 'ABCDEFGHI'[i] }); R.push(r); await file(r); await tick(); T += 30 * MIN; }
  ok(to(PH.own).length === 6 && to(PH.adm).length === 6, 'nine over the day → six texts, not nine', [to(PH.own).length, to(PH.adm).length]);
  const bells = JSON.stringify([...KV.entries()].filter(([k]) => /bell|notif/i.test(k)).map(([, v]) => v)); ok(/Metro Garage/.test(bells) && /Summit Bakery/.test(bells), 'the rest are in the bell, not lost', [...KV.keys()]);
  clear(); await text('own', '9 Pat'); ok(prio(R[5].id) === 9 && !prio(R[8].id), 'an answer goes to the last one he was TEXTED about, not one that only rang the bell', R.map(r => prio(r.id)));
  clear(); await text('own', SA._lsaCode(R[8].id) + ' 7'); ok(prio(R[8].id) === 7, 'the code from the bell answers that one');
});
await sec('3c', 'the text service is down; data-entry mode', async () => {
  world('2027-01-05 10:00'); setKv('gc_data_entry_mode', { on: true }); globalThis.SMSFAIL = 2; const r = inv({ title: 'Harbor Bank' }); await file(r); await tick(); ok(!SMS.length, 'both sends failed'); globalThis.SMSFAIL = 0; await tick(); await tick(); ok(to(PH.own).length === 1 && to(PH.adm).length === 1, 'sent on the next run, once each', SMS.map(x => x.To));
  clear(); await text('own', '9 Pat'); ok(prio(r.id) === 9 && to(PH.own).length === 1 && to(PH.pat).length === 1, 'data-entry mode on: the answer works, he hears back and Pat is told', SMS.map(x => x.Body));
  world('2027-01-05 10:00'); globalThis.SMSFAIL = 99; await file(inv({ title: 'Millside Gym' })); await tick(); await tick(); await tick(); await tick(); globalThis.SMSFAIL = 0; await tick(); ok(!SMS.length && /Millside Gym/.test(JSON.stringify([...KV.entries()].filter(([k]) => /bell|notif/i.test(k)))), 'three failures → the bell, no endless tries');
});
await sec('4', 'the answer: a priority and / or a person, in any order', async () => {
  for (const [say, want, who, ph] of [['9 Pat', 9, 'Pat Miller', PH.pat], ['Pat 9', 9, 'Pat Miller', PH.pat], ['Give it to Eddie, priority 8', 8, 'Eddie Stone', PH.est], ['pat miller - 10', 10, 'Pat Miller', PH.pat], ['9/10 to Pat please', 9, 'Pat Miller', PH.pat]]) {
    const r = await asked({ title: 'Answer Job ' + want + say.length }); await text('own', say); const x = item(r.id) || {};
    ok(prio(r.id) === want && x.estimator === who, '"' + say + '" → priority ' + want + ', ' + who, [prio(r.id), x.estimator, x.pm, SMS.map(m => m.Body)]); ok(to(ph).length === 1 && /assigned you a lead/i.test(to(ph)[0].Body), '… who gets the usual new-lead text, once', to(ph).map(m => m.Body));
    ok(to(PH.own).length === 1 && to(PH.own)[0].Body.includes('Answer Job') && new RegExp('\\b' + want + '\\b').test(to(PH.own)[0].Body) && to(PH.own)[0].Body.includes(who.split(' ')[0]), '… and the answer back names the lead, the priority and the person', to(PH.own).map(m => m.Body)); ok(SMS.length === 2 && !outside().length && !MAIL.some(m => /samplebuilders/.test(JSON.stringify(m))), '… nobody else, never the GC');
    if (say === '9 Pat') { console.log('   ' + to(PH.own)[0].Body); console.log('   ' + to(PH.pat)[0].Body); const d = (getKv('gc_lsa_decisions') || []).find(y => y.id === r.id); ok(d && d.field === 'estimator' && d.pm === 'Pat Miller', 'the CRM page is told the same way as the Assign button by text'); await text('own', '9 Pat'); ok(to(PH.pat).length === 1, 'the same answer again: not a second text to Pat'); }
  }
  let r = await asked(); await text('own', '8'); ok(prio(r.id) === 8 && !item(r.id).estimator, '"8" → only the priority'); clear(); await text('own', 'give it to Eddie'); ok(prio(r.id) === 8 && item(r.id).estimator === 'Eddie Stone' && to(PH.est).length === 1, 'then "give it to Eddie" → the person, the priority stays');
  clear(); await text('own', 'no make it 7'); ok(prio(r.id) === 7 && item(r.id).estimator === 'Eddie Stone' && !to(PH.est).length, '"no make it 7" → 7, Eddie not told again'); clear(); await text('own', 'Pat instead'); ok(item(r.id).estimator === 'Pat Miller' && to(PH.pat).length === 1 && !to(PH.est).length, '"Pat instead" → Pat\'s now');
  r = await asked(); await text('own', '9 no wait 7'); ok(prio(r.id) === 7, '"9 no wait 7" → the last one wins', prio(r.id)); r = await asked(); await text('own', 'pass no wait 9 pat'); ok(prio(r.id) === 9 && item(r.id).status !== 'dismissed' && item(r.id).estimator === 'Pat Miller', '"pass no wait 9 pat" → 9, Pat'); r = await asked(); await text('own', '10 Eddie sorry I mean Pat'); ok(item(r.id).estimator === 'Pat Miller' && !to(PH.est).length, '"10 Eddie sorry I mean Pat" → Pat only');
});
await sec('5', 'a name we do not know, two people, someone who does not bid', async () => {
  let r = await asked(); await text('own', '9 Bob'); let b = (to(PH.own)[0] || {}).Body || ''; console.log('   ' + b); ok(to(PH.own).length === 1 && /Bob/.test(b) && /Pat/.test(b) && /Eddie/.test(b) && !/Olive|Sid|Mia|Gil/.test(b), 'unknown name → one short text with who can be picked', b); ok(!item(r.id).estimator && SMS.length === 1, 'nobody is given the lead'); ok(prio(r.id) === 9, 'the priority is kept');
  clear(); await text('own', 'Pat'); ok(item(r.id).estimator === 'Pat Miller' && prio(r.id) === 9, 'then "Pat" is enough');
  r = await asked(); await text('own', '9 Sam'); b = (to(PH.own)[0] || {}).Body || ''; ok(/Sam Reed/.test(b) && /Sam Knox/.test(b) && !/Eddie/.test(b) && !item(r.id).estimator, 'two Sams → which one?', b); clear(); await text('own', 'sam k'); ok(item(r.id).estimator === 'Sam Knox' && to(PH.sam2).length === 1 && !to(PH.sam1).length, '"sam k" → Sam Knox');
  r = await asked(); await text('own', '8 Olive'); ok(!item(r.id).estimator && !item(r.id).pm && to(PH.own).length === 1 && !to(PH.off).length, 'the office cannot be picked'); r = await asked(); await text('own', '8 Gil'); ok(!item(r.id).estimator && !to(PH.gone).length, 'someone who left cannot be picked'); r = await asked(); await text('own', '8 Ada'); ok(item(r.id).estimator === 'Ada Admin', 'an admin can be picked');
  r = await asked(); await text('own', '12 Pat'); ok(!prio(r.id) && /1.{1,4}10/.test((to(PH.own)[0] || {}).Body || ''), '12 is not a priority → asked', SMS.map(m => m.Body));
});
await sec('6', 'pass / no bid', async () => {
  for (const say of ['pass', 'No bid', 'not bidding this one', "we'll pass"]) { const r = await asked(); await text('own', say); const x = item(r.id); ok(x && x.status === 'dismissed' && /not bidding/i.test(x.reason) && x.title === r.title, '"' + say + '" → not bidding, still there', x && [x.status, x.reason]); ok(to(PH.own).length === 1 && to(PH.own)[0].Body.includes(r.title) && SMS.length === 1 && !MAIL.length, '… the answer names it; the GC is not told', SMS.map(m => m.Body)); const d = (getKv('gc_lsa_decisions') || []).find(y => y.id === r.id); ok(d && d.noBid === true && d.isLsa === false, '… and the CRM lead is marked the same'); }
  const r = await asked(); await text('own', 'pass'); await text('own', '9 Pat'); ok(item(r.id).status !== 'dismissed' && prio(r.id) === 9 && item(r.id).estimator === 'Pat Miller' && !(getKv('gc_lsa_decisions') || []).some(d => d.id === r.id && d.noBid), 'changed his mind → it is back', item(r.id).status);
});
await sec('7', 'which lead, whose phone, and ordinary texts', async () => {
  world('2027-01-05 10:00'); const a = inv({ title: 'Alpha Bank' }), b = inv({ title: 'Bravo Gym' }); await file(a); await tick(); await file(b); await tick(); const codeA = (/INVITE ([A-Z0-9]{4})/.exec(to(PH.own)[0].Body) || [])[1]; clear();
  await text('own', '9 Pat'); ok(prio(b.id) === 9 && !prio(a.id) && /Bravo Gym/.test(to(PH.own)[0].Body), 'two open → the one he was last texted about, named in the answer', to(PH.own).map(m => m.Body)); ok(/Alpha Bank/.test(to(PH.own)[0].Body) && to(PH.own)[0].Body.includes(codeA), 'and it says the other one is still open, with its code'); console.log('   ' + to(PH.own)[0].Body);
  clear(); await text('own', codeA.toLowerCase() + ' 6 Eddie'); ok(prio(a.id) === 6 && item(a.id).estimator === 'Eddie Stone' && prio(b.id) === 9, 'its code picks the other one');
  const r = await asked(); const x = await text('pat', '9 Eddie'); ok(!prio(r.id) && !item(r.id).estimator, 'a PM\'s phone cannot answer', x); await text(GCP, '9 Pat'); await text('off', '9 Pat'); ok(!prio(r.id) && !item(r.id).estimator, 'nor the office, nor any other number');
  clear(); for (const t of ['Running late', 'Call Pat about the roof', '9 am works', 'GOOD Pat', '9 Oak St roof leak', 'Z3797 9 sheets of drywall', 'ok thanks', 'yes']) await text('own', t); ok(!prio(r.id) && !item(r.id).estimator && item(r.id).status !== 'dismissed', 'ordinary texts are not an answer', [prio(r.id), item(r.id).estimator]);
  world('2027-01-05 10:00'); await file([1, 2, 3, 4].map(i => inv({ title: ['Alpha Bank', 'Bravo Gym', 'Charlie Dental', 'Delta Office'][i - 1] }))); await tick(); clear(); await text('own', '9 Pat'); ok(!SMS.some(m => String(m.To).endsWith(PH.pat)) && /which/i.test((to(PH.own)[0] || {}).Body || ''), 'after the "4 invites" text a plain answer → "which one?", nothing guessed', SMS.map(m => m.Body)); console.log('   ' + (to(PH.own)[0] || {}).Body);
  world('2027-01-05 10:00'); const r2 = inv(); await file(r2); await tick(); await tick(4 * 1440); await text('own', '9 Pat'); ok(!prio(r2.id), 'four days later a stray "9 Pat" does nothing');
});
await sec('8', 'priority 8–10 → the plans are read right away, on the server', async () => {
  let r = await asked({ files: [PLAN] }); ok(!queue().length, 'no priority → not read'); await text('own', '9 Pat'); ok(queue().length === 1 && queue()[0].jobId === 'LEADIN-' + r.id.slice(3) && KICK.length === 1, '"9 Pat" → the plans are in the queue and the reader is started', [queue(), KICK.length]); ok(/reading the plans/i.test(to(PH.own)[0].Body), 'and he is told', to(PH.own)[0].Body);
  await text('own', '10'); await text('own', '8'); ok(queue().length === 1, 'once per plan set'); r = await asked({ files: [PLAN] }); await text('own', '7'); ok(!queue().length && !KICK.length, 'priority 7 does not start it');
  r = await asked({ files: [] }); await text('own', '9'); ok(!queue().length && /no plans/i.test(to(PH.own)[0].Body), 'no plans yet → it says so', to(PH.own)[0].Body); await file(inv({ title: r.title, sourceKind: 'addendum', files: [PLAN] })); ok(queue().length === 1 && KICK.length === 1, 'they come by e-mail → started then', queue());
  /* the CRM's own way: a person sets it on the lead page → the page saves, then asks the server to start */
  world('2027-01-05 10:00'); setKv('leads', [{ id: 'L9', name: 'Demo Lead', stage: 'New Lead', priority: 8, prioritySetAt: new Date(T).toISOString(), bidDue: '2027-02-11', files: [PLAN] }, { id: 'L5', name: 'Demo Low', stage: 'New Lead', priority: 5, bidDue: '2027-02-11', files: [PLAN] }, { id: 'LX', name: 'Demo Lost', stage: 'Lost', priority: 9, bidDue: '2027-02-11', files: [PLAN] }]);
  const act = (who, jobId, o) => AT.act(AT.realDeps(), who, Object.assign({ action: 'lead-start', jobId }, o || {})), OWN = { ok: true, email: EM.own, role: 'Admin', admin: true, staff: true };
  let x = await act(OWN, 'L9'); ok(x.ok && x.queued === 1 && KICK.length === 1, 'priority 8 on the lead page → started at once', x); x = await act(OWN, 'L9'); ok(x.ok && !x.queued && queue().length === 1, 'asked twice → once'); x = await act(OWN, 'L5'); ok(!x.queued && queue().length === 1, 'priority 5 → no'); x = await act(OWN, 'LX'); ok(!x.queued, 'a lost lead → no'); x = await act({ ok: true, email: EM.mk, role: 'Marketing Manager', staff: true }, 'L9'); ok(!x.ok, 'not for someone without estimate work', x);
  x = await act({ ok: true, email: EM.est, role: 'Estimator', staff: true }, 'L5', { priority: 8 }); ok(x.queued === 1, 'the click counts even while the page\'s save is still on its way', x);
  /* nobody has the CRM open: the Lead Inbox item is not a CRM lead yet; the 10-minute run still finds it */
  r = await asked({ files: [PLAN] }); await text('own', '8'); KV.delete(AC.QUEUE_KEY); const sw = await AT.sweepLeads(null, { leads: [], items: getKv('gc_lead_inbox') }); ok(sw.queued === 1, 'the 10-minute run sees it too, even before a CRM page collected the lead', sw);
});
await sec('9', 'the whole way in: the e-mail itself', async () => {
  world('2027-01-05 10:00'); const mail = (id, subject, text0) => ({ id, messageId: '<' + id + '@bc.example>', from: { email: 'team@buildingconnected.com', name: 'BuildingConnected' }, to: ['bids@grayco-cs.com'], cc: [], tos: [], subject, text: text0, html: '', date: new Date(T).toISOString(), files: [], skipped: [] });
  const go = m => BI._test.bidPath(m, { inline: true }); const a = await go(mail('e1', 'Invitation to bid: Sample Library Refresh', 'Sample Builders has invited you to bid on Sample Library Refresh in Bartlett, TN. Bids due 2/11/2027 2:00 PM. https://app.buildingconnected.com/opportunities/abc/info'));
  await tick(); ok(a.status === 200 && to(PH.own).length === 1 && links(to(PH.own)[0].Body).length === 1, 'the invite mail → one text, one link', [a, SMS.map(m => m.Body)]); console.log('   ' + (to(PH.own)[0] || {}).Body);
});
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
