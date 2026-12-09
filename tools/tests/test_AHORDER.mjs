// test_AHORDER.mjs — patch AHORDER (offline): the owner-approved after-hours emergency order. A caller who presses 1 after
// hours, and the 🚨 unanswered-emergency escalation calls after hours (_lib/emergcall.js), ring
//   1 Mitigation manager → 2 the person on call this week → 3 the insurance lead manager (Senior PM, kind 'senior' →
//   gc_kv "gc_senior_pm") → 4 Owner 1 → 5 Owner 2
// by role, never by name. A saved order that is still the OLD default follows the new one; a custom order is kept as saved
// (an on-call slot it lacks goes right after the Mitigation manager). Each person rung who missed it is recorded on the lead.
// Mocks: Supabase REST (in-memory gc_kv; gc_lead_inbox_kv missing → gc_kv), Twilio REST (calls / texts recorded, nothing
// placed), Resend. Webhooks signed with a fake TWILIO_AUTH_TOKEN. Nothing live is read or written.
// Usage: node tools/tests/test_AHORDER.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
const TOKEN = 'fake-twilio-token-ah';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', OWNER_EMAILS: 'owner@grayco-cs.com', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: TOKEN, TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com' });
['TWILIO_RING_TO', 'TWILIO_RING_SECONDS', 'TWILIO_WEBHOOK_BASE', 'TWILIO_CALL_CHAIN', 'X10_OFF', 'URL', 'DEPLOY_PRIME_URL', 'GC_PAUSE'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } }

/* ── the world ── */
const KV = new Map(), CALLS = [], SMS = [], MAIL = [];
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => (KV.get(k) || {}).value;
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') return J(200, [{ email: 'owner@grayco-cs.com', role: 'admin', active: true }]);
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
  if (u.host === 'api.twilio.com') {
    const b = Object.fromEntries(new URLSearchParams(init.body));
    if (/Calls\.json$/.test(u.pathname)) { CALLS.push(b); return J(201, { sid: 'CAout' + CALLS.length }); }
    SMS.push(b); return J(201, { sid: 'SM' + SMS.length });
  }
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
const MC = require(path.join(SRC, 'missed-call.js'));
const CO = require(path.join(SRC, '_lib/callorder.js'));
const PEOPLE = require(path.join(SRC, '_lib/people.js'));
const DAYT = Date.parse('2026-10-28T15:00:00Z'), NIGHTT = Date.parse('2026-10-28T02:00:00Z');   /* Wed 10 AM / Tue 9 PM Central */
let T0 = NIGHTT, T = T0; MC._now = () => T;
const min = n => { T = T0 + n * 60000; };

/* test people (roles only matter; the names are test data) */
const MIT = '9015554444', ONCALL = '9015559999', SENIOR = '9015551003', OWN1 = '9015551002', OWN2 = '9015551001', OFFICE = '9015850944', CALLER = '9015557777';
const USERS = [
  { id: 'u1', name: 'Test Ownertwo', email: 'o2@grayco-cs.com', role: 'Admin', title: 'Owner 2', phone: OWN2, active: true },
  { id: 'u2', name: 'Test Ownerone', email: 'o1@grayco-cs.com', role: 'Admin', title: 'Owner 1', phone: OWN1, active: true },
  { id: 'u3', name: 'Test Senior', email: 'senior@grayco-cs.com', role: 'Project Manager', phone: SENIOR, active: true },
  { id: 'u5', name: 'Test Mitmgr', email: 'mit@grayco-cs.com', role: 'Mitigation Manager', phone: MIT, active: true },
  { id: 'u6', name: 'Test Oncall', email: 'tech@grayco-cs.com', role: 'Field Tech', phone: ONCALL, active: true }];
function world(o = {}){
  KV.clear(); CALLS.length = 0; SMS.length = 0; MAIL.length = 0; T0 = o.day ? DAYT : NIGHTT; T = T0;
  try { require(path.join(SRC, '_lib/pause.js')).reset(); } catch (e) {}
  try { require(path.join(SRC, '_lib/automations.js'))._t.reset(); } catch (e) {}
  setKv('users', JSON.parse(JSON.stringify(USERS)));
  setKv('gc_senior_pm', { email: 'senior@grayco-cs.com', id: 'u3' });
  setKv('gc_x10_oncall', { on: true, weekends: true, startDate: '2026-01-05', rotation: [{ email: 'tech@grayco-cs.com', name: 'Test Oncall', phone: ONCALL }] });
  setKv('gc_lead_inbox', o.inbox || []);
  setKv('projects', []); setKv('customers', []); setKv('leads', []); setKv('gc_job_messages', []);
  if (o.order !== undefined) setKv(CO.KEY, o.order);
}
const SITE = 'https://crm.grayco-cs.com/.netlify/functions/missed-call';
function sign(url, p){ return crypto.createHmac('sha1', TOKEN).update(Buffer.from(url + Object.keys(p).sort().map(k => k + p[k]).join(''), 'utf8')).digest('base64'); }
function post(url, p){
  const u = new URL(url), qs = Object.fromEntries(u.searchParams);
  return MC.handler({ httpMethod: 'POST', headers: { 'X-Twilio-Signature': sign(url, p) }, queryStringParameters: qs, rawUrl: url, body: new URLSearchParams(p).toString() });
}
const VOICE = SITE + '?event=voice';
const base = () => ({ CallSid: 'CA' + crypto.randomBytes(5).toString('hex'), From: '+1' + CALLER, To: '+19015550000', CallStatus: 'in-progress' });
const unesc = x => x.replace(/&amp;/g, '&');
const dials = b => [...String(b).matchAll(/<Number[^>]*>\+1(\d{10})<\/Number>/g)].map(x => x[1]);
const attr = (b, tag, a) => { const m = new RegExp('<' + tag + '[^>]*\\s' + a + '="([^"]+)"').exec(String(b)); return m ? unesc(m[1]) : ''; };
const leads = () => (getKv('gc_lead_inbox') || []).filter(x => x && !x.stub);
/* a whole live call: 1, what happened, then every ring unanswered */
async function ring(said){
  const p = base(), rung = [];
  let r = await post(VOICE, p);
  r = await post(attr(r.body, 'Gather', 'action'), Object.assign({}, p, { Digits: '1' }));
  if (/<Gather[^>]*input="speech"/.test(r.body)) r = await post(attr(r.body, 'Gather', 'action'), Object.assign({}, p, { SpeechResult: said || 'water pouring through the ceiling' }));
  for (let i = 0; i < 30; i++) {
    const n = dials(r.body); if (!n.length) break; rung.push(n[0]);
    r = await post(attr(r.body, 'Dial', 'action'), Object.assign({}, p, { DialCallStatus: 'no-answer', DialCallSid: 'CAchild' + i, CallStatus: 'in-progress' }));
  }
  return { p, rung, last: r };
}

console.log('AHORDER — the defaults (by role) and the Senior PM slot');
{
  const d = CO.defaults(), ns = d.night.slots;
  ok(ns.map(x => x.kind).join() === 'mitigation,oncall,senior,person,person' && ns[3].person === '@owner1' && ns[4].person === '@owner2',
    'default after-hours order: Mitigation manager → On call → Senior PM → Owner 1 → Owner 2', ns.map(x => x.kind + ':' + (x.person || x.label)));
  ok(ns.every(x => x.kind !== 'person' || /^@owner[12]$/.test(x.person)) && ns.every(x => !x.phone), 'every default person is a role (@owner1 / @owner2), no typed number — never a name');
  ok(/insurance lead manager/i.test(ns[2].label) && /senior pm/i.test(ns[2].label), 'slot 3 is labelled the insurance lead manager (Senior PM)', ns[2].label);
  ok(PEOPLE.SENIOR_KEY === 'gc_senior_pm', "kind 'senior' reads gc_kv \"gc_senior_pm\" (people.js SENIOR_KEY)");
  const r = CO.slotNumber(ns[2], { users: USERS, gc_senior_pm: { email: 'senior@grayco-cs.com' } });
  ok(r.number === SENIOR && r.name === 'Test Senior', "kind 'senior' resolves to whoever is the Senior PM in gc_senior_pm (people.js seniorPm)", r);
  const r2 = CO.slotNumber(ns[2], { users: USERS, gc_senior_pm: { email: 'o1@grayco-cs.com' } });
  ok(r2.number === OWN1, 'a new Senior PM needs no change in the order (resolved at call time)', r2);
  ok(/no Senior PM/.test(CO.slotNumber(ns[2], { users: USERS }).why || ''), 'no Senior PM set → that slot is skipped');
  ok(d.slots.map(x => x.id).join() === 'office,owner2,owner1,gm,leadpm', 'the daytime order is unchanged', d.slots.map(x => x.id));
}
console.log('AHORDER — a saved order: the OLD default migrates, a custom one is kept');
{
  const old = JSON.parse(JSON.stringify(CO.NIGHT_OLD));
  ok(CO.clean({ night: { slots: old } }).night.slots.map(x => x.id).join() === 'n_mit,n_oncall,n_senior,n_owner1,n_owner2', 'saved = the old default (On call → Mitigation → Owner 2 → Owner 1) → the new order');
  ok(CO.clean(CO.clean({ night: { slots: old } })).night.slots.map(x => x.id).join() === 'n_mit,n_oncall,n_senior,n_owner1,n_owner2', 'stable when cleaned again');
  const c1 = JSON.parse(JSON.stringify(old)); c1[2].label = 'Owner Two';
  ok(CO.clean({ night: { slots: c1 } }).night.slots.map(x => x.id + ':' + x.label).join() === 'n_oncall:On call (this week),n_mit:Mitigation manager,n_owner2:Owner Two,n_owner1:Owner 1', 'a relabelled order is custom → kept exactly');
  const c2 = JSON.parse(JSON.stringify(old)); c2[1].on = false;
  ok(CO.clean({ night: { slots: c2 } }).night.slots[1].on === false && CO.clean({ night: { slots: c2 } }).night.slots[0].kind === 'oncall', 'a slot switched off → custom → kept');
  const c3 = [old[1], old[0], old[3], old[2]];
  ok(CO.clean({ night: { slots: c3 } }).night.slots.map(x => x.id).join() === 'n_mit,n_oncall,n_owner1,n_owner2', 'a reordered order → kept as saved');
  const c4 = old.concat([{ id: 'x_pm', label: 'PM 2', on: true, kind: 'phone', phone: '9015552000', person: '' }]);
  ok(CO.clean({ night: { slots: c4 } }).night.slots.length === 5 && CO.clean({ night: { slots: c4 } }).night.slots[0].kind === 'oncall', 'the old order plus an added person → custom → kept');
  ok(CO.clean({ night: { slots: [] } }).night.slots.length === 0, 'an emptied list stays empty (an admin choice)');
  ok(CO.clean({}).night.slots.map(x => x.id).join() === 'n_mit,n_oncall,n_senior,n_owner1,n_owner2', 'nothing saved → the new defaults');
}
console.log('AHORDER — withOncall: the on-call person goes after the Mitigation manager, not first');
{
  const w = CO.withOncall([{ id: 'a', kind: 'mitigation' }, { id: 'b', kind: 'person', person: '@owner2' }]);
  ok(w.map(x => x.kind).join() === 'mitigation,oncall,person', 'missing → inserted right after the mitigation slot', w.map(x => x.kind));
  const w2 = CO.withOncall([{ id: 'b', kind: 'person' }, { id: 'a', kind: 'mitigation' }, { id: 'c', kind: 'senior' }]);
  ok(w2.map(x => x.kind).join() === 'person,mitigation,oncall,senior', 'wherever the mitigation slot is', w2.map(x => x.kind));
  ok(CO.withOncall([{ id: 'b', kind: 'person' }]).map(x => x.kind).join() === 'oncall,person', 'no mitigation slot → first');
  const has = [{ id: 'o', kind: 'oncall' }, { id: 'a', kind: 'mitigation' }];
  ok(CO.withOncall(has).map(x => x.id).join() === 'o,a', 'already there → left where the admin put it');
  const src = fs.readFileSync(path.join(SRC, 'missed-call.js'), 'utf8');
  ok(/c\.slots = CO\(\)\.withOncall\(c\.slots\)/.test(src) && !/\[\{ id: 'n_oncall'[^\]]*\]\.concat\(c\.slots\)/.test(src), 'missed-call.js orderList uses withOncall (no longer prepends on call)');
}
console.log('AHORDER — live: after hours, 1 rings the new order; each person who missed it is on the lead');
{
  world();
  const w = await ring();
  ok(w.rung.join() === [MIT, ONCALL, SENIOR, OWN1, OWN2].join(), '9 PM, 1: Mitigation manager → On call → Senior PM → Owner 1 → Owner 2', w.rung);
  const l = leads().find(x => x && x.leadExtra && x.leadExtra.missedCall);
  const mb = l && l.leadExtra.missedBy || [];
  ok(!!l && l.emergency === true, 'nobody took it → an EMERGENCY lead', l && { t: l.title, e: l.emergency });
  ok(mb.map(x => x.label).join('|') === 'Mitigation manager|On call (this week)|Insurance lead manager (Senior PM)|Owner 1|Owner 2', 'the lead records each person who was rung and missed it, in order', mb);
  ok(mb[0].name === 'Test Mitmgr' && mb[1].name === 'Test Oncall' && mb[2].name === 'Test Senior' && /^Owner 1 \(/.test(mb[3].name) && mb.every(x => x.at && x.via === 'call order'), '…with who they were and when', mb);
  ok(l && (l.notes || []).some(n => /^Rang, no answer: Mitigation manager \(Test Mitmgr\), On call \(this week\) \(Test Oncall\), Insurance lead manager \(Senior PM\) \(Test Senior\), Owner 1 \(Test Ownerone\), Owner 2 \(Test Ownertwo\)\.$/.test(n)), 'and a note on the lead says so', l && l.notes);
}
{
  world({ order: { night: { slots: JSON.parse(JSON.stringify(CO.NIGHT_OLD)) } } });
  const w = await ring();
  ok(w.rung.join() === [MIT, ONCALL, SENIOR, OWN1, OWN2].join(), 'a saved gc_call_order still on the OLD default → rings the new order', w.rung);
}
{
  const custom = { night: { slots: [{ id: 'n_mit', label: 'Mitigation manager', on: true, kind: 'mitigation' }, { id: 'n_owner2', label: 'Owner 2', on: true, kind: 'person', person: '@owner2' }] } };
  world({ order: custom });
  const w = await ring();
  ok(w.rung.join() === [MIT, ONCALL, OWN2].join(), 'a custom order without an on-call slot: kept, on call goes in right after the Mitigation manager', w.rung);
  const saved = getKv(CO.KEY);
  ok(JSON.stringify(saved) === JSON.stringify(custom), 'the saved order itself is never rewritten by a call', saved);
}
{
  world();
  setKv('users', USERS.filter(u => u.role !== 'Mitigation Manager'));
  const w = await ring();
  ok(w.rung.join() === [ONCALL, SENIOR, OWN1, OWN2].join(), 'no mitigation manager yet → skipped; on call rings first then', w.rung);
  world(); setKv('gc_x10_oncall', { on: false, rotation: [] });
  const w2 = await ring();
  ok(w2.rung.join() === [MIT, SENIOR, OWN1, OWN2].join(), 'nobody on call → skipped', w2.rung);
  world({ day: true });
  const w3 = await ring('roof leak');
  ok(w3.rung[0] === OFFICE && w3.rung.indexOf(MIT) < 0, 'during business hours the daytime order rings as before', w3.rung);
}
console.log('AHORDER — the 🚨 escalation calls (15-minute rule) after hours: same order, misses on the lead');
const EC = () => MC._test.EC();
const rec = () => (getKv('gc_emerg_calls') || { list: [] }).list[0] || null;
const lead = { id: 'LI-1', key: 'LEADIN-1', title: 'Water pouring through the ceiling', city: 'Bartlett', contact: { name: 'Test Customer', phone: '(901) 555-3333' }, detail: 'Pipe burst' };
const ended = (c) => post(c.StatusCallback, { CallSid: 'CAout', To: c.To, From: c.From, CallStatus: 'no-answer' });
const walkEc = async () => { let m = 0; for (let i = 0; i < 300; i++) { const c = CALLS[CALLS.length - 1], n = CALLS.length; if (!c) break; await ended(c); if (CALLS.length > n) continue; const r = rec(); if (r.state === 'redial') { m += 2; min(m); await EC().tick(); if (CALLS.length === n) break; continue; } break; } return m; };
const people = () => CALLS.map(c => c.To.slice(2)).filter((x, i, a) => i === 0 || a[i - 1] !== x);
{
  world({ inbox: [{ id: 'LI-1', title: 'Water pouring through the ceiling', status: 'new', createdAt: new Date(NIGHTT).toISOString(), notes: ['first note'], leadExtra: { websiteLead: true } }] });
  await EC().register(lead); min(0); await EC().tick(); await walkEc();
  ok(people().join() === [MIT, ONCALL, SENIOR, OWN1, OWN2].join(), '9 PM: Mitigation manager → On call → Senior PM → Owner 1 → Owner 2 (on call not first)', people());
  const r = rec();
  ok(r && r.chain.map(x => x.label).join('|') === 'Mitigation manager|On call (this week)|Insurance lead manager (Senior PM)|Owner 1|Owner 2', 'the escalation chain labels', r && r.chain);
  const ms = (r && r.missed || []).filter(x => x.round === 1);
  ok(ms.map(x => x.label).join('|') === 'Mitigation manager|On call (this week)|Insurance lead manager (Senior PM)|Owner 1|Owner 2', 'each person whose 10 minutes ran out is recorded once on the escalation', r && r.missed);
  const it = (getKv('gc_lead_inbox') || []).find(x => x && x.id === 'LI-1');
  const mb = (it && it.leadExtra && it.leadExtra.missedBy || []).filter(x => x.round === 1);
  ok(mb.map(x => x.label).join('|') === 'Mitigation manager|On call (this week)|Insurance lead manager (Senior PM)|Owner 1|Owner 2' && mb.every(x => x.via === 'emergency call' && x.at), 'and on the lead (leadExtra.missedBy), in order', it && it.leadExtra);
  ok(it && it.leadExtra.websiteLead === true && it.notes[0] === 'first note' && it.notes.some(n => /Emergency call .* — Rang, no answer: Mitigation manager \(Test Mitmgr\)\.$/.test(n)), 'the lead keeps what it had; a note per miss', it && it.notes);
  await EC().tick(); min(400); await EC().tick();
  const n0 = (rec().missed || []).length; await EC().advance(rec().id, rec().step);
  ok((rec().missed || []).length === n0, 'a repeated status callback does not record a miss twice');
}
{
  world({ inbox: [{ id: 'LI-1', title: 'x', status: 'new', createdAt: new Date(NIGHTT).toISOString() }], order: { night: { slots: JSON.parse(JSON.stringify(CO.NIGHT_OLD)) } } });
  await EC().register(lead); min(0); await EC().tick(); await walkEc();
  ok(people().join() === [MIT, ONCALL, SENIOR, OWN1, OWN2].join(), 'a saved order still on the OLD default → the escalation follows the new order', people());
}
{
  world({ day: true, inbox: [{ id: 'LI-1', title: 'x', status: 'new', createdAt: new Date(DAYT).toISOString() }] });
  await EC().register(lead); min(0); await EC().tick(); await walkEc();
  ok(people().slice(0, 2).join() === [ONCALL, OFFICE].join(), 'business hours: unchanged — on call first, then the daytime 📞 Call order', people());
}
console.log('AHORDER — index.html (Admin → 📞 Call order) and the patch');
{
  const html = fs.readFileSync(path.join(WT, 'index.html'), 'utf8');
  ok(html.split('__GC_PATCH_AHORDER__').length === 2, 'the AHORDER marker is in index.html once');
  ok(!/after-hours emergency order \(Mitigation manager → Owner 2 → Owner 1\)/.test(html) && /after-hours emergency order \(Mitigation manager → On call → Senior PM → Owner 1 → Owner 2\)/.test(html), 'the card describes the new after-hours order');
  ok(/after hours the 🌙 after-hours order above instead \(Mitigation manager → On call → Senior PM → Owner 1 → Owner 2\)/.test(html), 'the 🚨 escalation description says after hours follows that order');
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'ahorder-')), f = path.join(tmp, 'index.html');
  fs.copyFileSync(path.join(WT, 'index.html'), f);
  const outp = execFileSync('python3', [path.join(WT, 'tools/patch_AHORDER.py'), f], { encoding: 'utf8' });
  ok(/already patched/.test(outp) && fs.readFileSync(f, 'utf8') === html, 'tools/patch_AHORDER.py is idempotent ("already patched", file unchanged)', outp);
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
