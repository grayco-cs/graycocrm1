// test_BIDCOPY_fn.mjs [worktree] — patch BIDCOPY (owner 12/23: "we got an email from BuildingConnected for a job … did I get that lead in the
// CRM?"). A bid board's invite that went only to a person's own GrayCo inbox reaches the CRM as a Google routing copy: it was read for invoices
// and thrown away. Now it is a lead. Made-up people and jobs; every outside call is caught here.
//   1. the invoice copy (invoicecopy@) and the e-mail-history copy of an invite → one lead in the Lead Inbox, the same invite to both owners → still one
//   2. an ordinary e-mail to the same inbox, a look-alike sender, and the board's marketing mail → never a lead
//   3. a sub-bid invite texts nobody and writes to no one outside (the owner's 11/19 rule)
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url), HERE = path.dirname(new URL(import.meta.url).pathname), ROOT = path.resolve(process.argv[2] || path.join(HERE, '..', '..'));
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', OWNER_EMAILS: 'owner1@grayco-cs.com,owner2@grayco-cs.com', INVMAIL_BOXES: 'owner1@grayco-cs.com,owner2@grayco-cs.com' }); delete process.env.ANTHROPIC_API_KEY;
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const KV = { gc_automation_pause: { on: true } }, OUT = [], MAILS = {}; let tick = 0;
global.fetch = async (u, o = {}) => {
  u = String(u && u.url || u); const m = String(o.method || 'GET').toUpperCase(), J = (b, st) => new Response(JSON.stringify(b), { status: st || 200, headers: { 'Content-Type': 'application/json' } });
  if (/sb\.test\/rest\/v1\/gc_(lead_inbox_)?kv/.test(u)) {
    const q = new URL(u), kp = q.searchParams.get('key') || '';
    if (m === 'GET') { const ks = /^in\./.test(kp) ? kp.slice(4, -1).split(',').map(x => x.replace(/"/g, '')) : [kp.replace(/^eq\./, '')]; return J(ks.filter(k => KV[k] !== undefined).map(k => ({ key: k, value: KV[k], updated_at: KV['@' + k] || '2026-12-01T00:00:00Z' }))); }
    const rows = [].concat(JSON.parse(o.body || '{}')).map(b => { const k = b.key || kp.replace(/^eq\./, ''); KV[k] = b.value; KV['@' + k] = new Date(Date.parse('2026-12-01T00:00:00Z') + ++tick * 1000).toISOString(); return { key: k, value: KV[k], updated_at: KV['@' + k] }; }); return J(rows, m === 'PATCH' ? 200 : 201);
  }
  if (/sb\.test/.test(u)) return J([]);
  const em = /resend\.com\/emails\/receiving\/([^/?]+)(\/attachments)?/.exec(u); if (em) return J(em[2] ? { data: [] } : MAILS[em[1]] || {});
  if (m !== 'GET') OUT.push({ u, m, b: String(o.body || '') }); return J({ id: 'x' });
};
const B = require(path.join(ROOT, 'netlify/functions/bid-inbox.js'))._test;
const body = 'BuildingConnected\n\nJordan Sample from Sample Builders Inc. has invited you to bid on Demo Clinic - Mt. Juliet, TN: Drywall\n\nView this RFP ( https://app.buildingconnected.com/goto/0123456789abcdef01234567 )\n\nProject Details\n---------------\n\nLocation:\n100 Demo Pkwy, Mt. Juliet, TN 37122\n\nBid Due:\nJanuary 15, 2027\n\nClient Details\n\nLead:\nJordan Sample\n\nSample Builders Inc.';
let n = 0; const send = (to, env, x) => { const id = 'em' + ++n; MAILS[id] = Object.assign({ id, from: 'Jordan Sample (Sample Builders Inc.) <team@buildingconnected.com>', to: [to], subject: 'Bid Invite: Demo Clinic - Mt. Juliet, TN Project', text: body, message_id: '<bc' + n + '@buildingconnected.com>', created_at: '2026-12-23T15:00:00Z',
  headers: { 'x-gm-original-to': to, 'authentication-results': 'mx; spf=pass smtp.mailfrom=buildingconnected.com; dkim=pass header.d=buildingconnected.com; dmarc=pass header.from=buildingconnected.com' } }, x || {}); return B.processEvent({ type: 'email.received', data: { email_id: id, from: MAILS[id].from, to: [env], subject: MAILS[id].subject } }, {}); };
const leads = () => { let v = KV.gc_lead_inbox; for (let i = 0; i < 3 && typeof v === 'string'; i++) v = JSON.parse(v); v = v || {}; const l = Array.isArray(v) ? v : v.items || v.list || v.leads || Object.values(v).filter(x => x && x.id); return (Array.isArray(l) ? l : Object.values(l)).filter(x => x && !x.deleted); };
if (process.env.DBG) process.on('exit', () => console.log(Object.keys(KV).filter(k => k[0] !== '@').join(), JSON.stringify(KV.gc_lead_inbox || '').slice(0, 300), OUT.map(x => x.u + x.b.slice(0, 200))));

console.log('1. an invite that went only to an owner\'s own inbox');
let r = await send('owner1@grayco-cs.com', 'invoicecopy@in.grayco-cs.com');
ok(r.status === 200 && leads().length === 1 && /Demo Clinic/.test(JSON.stringify(leads()[0])), 'it is in the Lead Inbox', { r, l: leads().length });
const L = JSON.stringify(leads()[0] || {}); ok(/Juliet/.test(L) && /2027-01-15/.test(L) && /BuildingConnected/.test(L), 'with the place, the bid due date and where it came from', L.slice(0, 600));
r = await send('owner2@grayco-cs.com', 'invoicecopy@in.grayco-cs.com'); ok(leads().length === 1, 'the same invite to the other owner: still one lead', leads().length);
r = await send('owner1@grayco-cs.com', 'mail@in.grayco-cs.com', { subject: 'Bid Invite: Sample School Reroof - Lebanon, TN Project', text: body.replace(/Demo Clinic - Mt\. Juliet, TN/g, 'Sample School Reroof - Lebanon, TN').replace('100 Demo Pkwy, Mt. Juliet, TN 37122', '7 Sample Ave, Lebanon, TN 37087') });
ok(leads().length === 2, 'the e-mail-history copy works too', { r, l: leads().length });

console.log('2. what must stay out');
await send('owner1@grayco-cs.com', 'invoicecopy@in.grayco-cs.com', { from: 'Pat Example <pat@example.com>', subject: 'You are invited to bid', text: 'We invited you to bid on our church. Lunch Friday?' });
await send('owner1@grayco-cs.com', 'invoicecopy@in.grayco-cs.com', { from: 'X <team@buildingconnected.com.example.net>', subject: 'Bid Invite: Fake Project' });
await send('owner1@grayco-cs.com', 'invoicecopy@in.grayco-cs.com', { subject: 'See what is new this winter', text: 'Read our latest product news and watch the webinar.' });
ok(leads().length === 2, 'a personal e-mail, a look-alike sender and board news make no lead', leads().map(x => x.title));
console.log('2b. Google hands a group\'s mail on as "Name via Bids" <bids@…> (patch VIAGROUP)');
const wipe = () => Object.keys(KV).forEach(k => { if (/lead_inbox$/.test(k)) delete KV[k]; }), dkim = { 'authentication-results': 'mx; dkim=pass header.d=grayco-cs.com; spf=pass smtp.mailfrom=grayco-cs.com; dmarc=pass header.from=grayco-cs.com' };
const via = (own, h, x) => send(own + '@grayco-cs.com', own + '@in.grayco-cs.com', Object.assign({ from: "'Jordan Sample (Sample Builders Inc.)' via " + own + ' <' + own + '@grayco-cs.com>', headers: Object.assign({ 'list-id': '<' + own + '.grayco-cs.com>', precedence: 'list' }, dkim, h) }, x || {}));
for (const own of ['bids', 'leads']) { wipe(); r = await via(own, { 'x-original-from': 'Jordan Sample (Sample Builders Inc.) <team@buildingconnected.com>', 'x-original-sender': 'team@buildingconnected.com' }); ok(leads().length === 1 && /BuildingConnected/.test(JSON.stringify(leads()[0])), 'an invite through ' + own + '@ whose sender Google rewrote: a lead', r); }
wipe(); r = await via('leads', { 'reply-to': 'Jordan Sample <reply-1@reply.buildingconnected.com>' }); ok(leads().length === 1, 'only Reply-To names the sender: still a lead', r);
wipe(); r = await send('estimator@grayco-cs.com', 'mail@in.grayco-cs.com', { from: "'Jordan Sample' via Bids <bids@grayco-cs.com>", headers: Object.assign({ 'x-original-from': 'team@buildingconnected.com' }, dkim) }); ok(leads().length === 1, 'the copy from the estimator\'s own inbox (bids@ → the estimator): a lead', r);
wipe(); r = await via('leads', { 'x-original-from': 'Pat Homeowner <pat.homeowner@yahoo.com>' }, { from: "'Pat Homeowner' via Leads <leads@grayco-cs.com>", subject: 'Roof leak', text: 'Hi, my roof is leaking in the kitchen at 12 Sample St, Memphis TN 38103. Can someone come look? Pat, 901-555-0142' }); ok(!/sent by the CRM/.test(JSON.stringify(r)) && r.body.inbox === 'leads', 'a homeowner on Yahoo writing to leads@ is not thrown away', r);
wipe(); r = await via('leads', {}, { from: 'GrayCo CRM <leads@grayco-cs.com>' }); ok(leads().length === 0 && /sent by the CRM/.test(JSON.stringify(r)), 'the CRM\'s own mail is still not a lead', r);
r = await via('bids', { 'x-original-from': 'Team Member <pm@grayco-cs.com>' }, { from: "'Team Member' via Bids <bids@grayco-cs.com>" }); ok(leads().length === 0, 'our own staff through the group: not a lead', r);
console.log('3. quiet');
ok(!OUT.some(x => /twilio/.test(x.u)), 'nobody is texted about a sub-bid invite', OUT.map(x => x.u));
ok(!OUT.some(x => /buildingconnected/.test(x.u) || /buildingconnected\.com"/.test((/"to":\s*\[?[^\]]*/.exec(x.b) || [''])[0])), 'nothing is sent to the board or the GC');
console.log('BIDCOPY ' + pass + ' pass, ' + fail + ' fail'); process.exit(fail ? 1 : 0);
