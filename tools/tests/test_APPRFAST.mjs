// test_APPRFAST.mjs <build-dir> — APPRFAST2 + LEADSPAM (owner 12/11): "✅ Approvals is slow and lags", "a sales pitch reached Approvals
// as a new lead", "sent back by Nick … "", fixed and resubmitted", "block someone … I've seen this lead a lot", "the same spam card keeps
// coming back", two search boxes on top of each other.
// Made-up people, leads and addresses only; nothing leaves this computer: the REAL portal / salesblock / website-intake functions run in
// node on the harness's in-memory cloud (Resend / Twilio recorded, never sent); the browser is the offline harness (Chromium).
//  node:
//   1. patches idempotent; the new page code has no pop-ups, no timers, no navy, no model names; the page's spam rules = the server's
//   2. spam rules: pitches (SEO, web design, "I reviewed your website", rank on Google, app development, funding, "N more leads a month",
//      "business owner") are 🚫 sales; real leads (roof leak, drywall bid, a GC's invite, hail claim, kitchen, siding, deck) are not
//   3. a pitch's first-e-mail card is never queued (kept in 🚫 Spam / solicitations with the lead id); op spam: Admin / Office only,
//      nothing sent, the Lead Inbox item archived, "Not spam" puts it back; the sender's later cards never come back
//   4. send-back: a reason is required; resubmit without a real edit → 409; with an edit → waiting; a blocked sender / a deleted lead
//      never goes back; the live "keeps coming back" loop (a done "Fix and resend" To-Do + a fresh "Don't approve") → stays rejected
//   5. ⛔ Block sender: a free-mail domain refused; a staff / customer phone refused (warned); a domain block archives the open leads and
//      cards (Undo restores them); a blocked sender's next form → no lead, no card, logged "blocked"
//   6. repeats: the same e-mail / phone / business domain within 30 days with an open lead → "Sent again (×N)", no new lead
//  browser:
//   7. perf budget (4x CPU throttle, 120 cards, 500 jobs): before (origin/main) vs after — open, idle long tasks, a sync, 📝 Note tap, typing
//   8. lead cards: 🚫 Spam — archive and ⛔ Block sender (Admin / Office), e-mail / phone / domain choices (no domain for gmail), the
//      toast "Blocked … — N leads archived" + ↩ Undo; tap → box time (lead-card lag); a PM does not get the buttons
//   9. ✕ Deny with no reason does not send back; with a reason it does; ↩ Sent back → ✏️ Fix & resend puts it back with the edit
//  10. one search at a time: the job picker's search closes when the global search opens / is typed in; one global search only
//  11. ⛔ Blocked senders in ⚙ Lead settings; no pop-ups, no page errors; screenshots
import path from 'path'; import fs from 'fs'; import os from 'os'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const RealDate = Date; let CLOCK_OFFSET = RealDate.parse('2026-12-07T16:00:00Z') - RealDate.now();
class FakeDate extends RealDate { constructor(...a){ if (a.length) super(...a); else super(RealDate.now() + CLOCK_OFFSET); } static now(){ return RealDate.now() + CLOCK_OFFSET; } }
FakeDate.parse = RealDate.parse; FakeDate.UTC = RealDate.UTC;
globalThis.Date = FakeDate;
const BUILD = path.resolve(process.argv[2] || '.');
const SP0 = (process.env.TMPDIR || '/tmp') /* MISSING FILE: old scratch dir gone; output goes to the temp dir */;
const H = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
const { cset, cget, cloud, resetCloud, sleep } = H;
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots_apprfast';
fs.mkdirSync(SHOTS, { recursive: true });

/* ── node side: every fetch answered from the harness cloud ── */
const MAILS = [], SMS = []; let tick = 0;
const res = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => 'application/json' }, arrayBuffer: async () => new ArrayBuffer(0) });
const dv = v => decodeURIComponent(String(v || ''));
globalThis.fetch = async (url, o) => {
  url = String(url); o = o || {}; const m = (o.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  if (/api\.resend\.com/.test(url)) { try { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => MAILS.push(x)); } catch (e) {} return res(200, { id: 'em_' + MAILS.length }); }
  if (/api\.twilio\.com/.test(url)) { SMS.push(Object.fromEntries(new URLSearchParams(o.body || ''))); return res(201, { sid: 'SM' + SMS.length }); }
  if (/anthropic\.com/.test(url)) return res(500, { error: 'offline' });
  const u = new URL(url);
  if (u.pathname === '/rest/v1/gc_kv') {
    const k = u.searchParams.get('key') || '';
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => cloud.set(x.key, { key: x.key, value: x.value, updated_at: new Date(Date.now() + (++tick)).toISOString() })); return res(201, {}); }
    if (m === 'PATCH') { const key = dv(k).replace(/^eq\./, ''), r = cloud.get(key), at = dv(u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return res(200, []); const b = JSON.parse(o.body || '{}'); const nr = { key, value: b.value !== undefined ? b.value : r.value, updated_at: new Date(Date.now() + (++tick)).toISOString() }; cloud.set(key, nr); return res(200, [nr]); }
    const keys = k.startsWith('in.') ? dv(k.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [dv(k).replace(/^eq\./, '')];
    return res(200, keys.filter(x => cloud.has(x)).map(x => cloud.get(x)));
  }
  if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return res(404, { code: 'PGRST205', message: 'schema cache' });
  return res(m === 'POST' ? 201 : 200, []);
};
Object.assign(process.env, { SUPABASE_URL: 'https://ieeonhpfahmwwecizdut.supabase.co', SUPABASE_SERVICE_KEY: 'sb_secret_test_only', RESEND_API_KEY: 're_test_only', CUST_QUIET_OFF: '1',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-apprfast', TWILIO_FROM: '+19015550000', TWILIO_FROM_ALERTS: '+19015550099', CRM_URL: 'https://crm.grayco-cs.com', SPAM_AI_OFF: '1' });
['PORTAL_MAIL_OFF', 'OWNER_EMAILS', 'SMS_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'APPR_PING_OFF', 'SPAM2_FILE_OFF'].forEach(k => delete process.env[k]);
const FN = path.join(BUILD, 'netlify/functions');
const portal = require(FN + '/portal.js'); const C = portal._core;
const SG = require(FN + '/_lib/salesguard.js');
const SB = require(FN + '/salesblock.js')._t;
const WI = require(FN + '/website-intake.js')._lib;
const PZ = require(FN + '/_lib/pause.js');
try { const AUTO = require(FN + '/_lib/automations.js'); const on = Object.assign(AUTO.defaults(), { staff_text_alerts: false, lead_good_text: false, lead_qualify_text: false }); AUTO._t.setStore({ get: async k => k === AUTO.KEY ? on : null, put: async () => true }); } catch (e) {}

const USERS = [
  { id: 'u-wesley', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u-nick', name: 'Nick Gray', email: 'ngray@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u-office', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office', active: true },
  { id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', cell: '9015550111', active: true },
  { id: 'u-sbiffle', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Estimator', cell: '9015550112', active: true }];
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const PITCH = 'Hi, I reviewed your website and I see serious potential. Our SEO and web design team can help you rank on Google and get more traffic, leads and conversions. As a business owner you know how important that is. Can I send you my findings?';
const REAL = 'Hello, we have a roof leak at my house after the storm, water is coming through the kitchen ceiling. Can someone come look this week? 12 Sample Cove.';
async function seed(){
  resetCloud(); MAILS.length = 0; SMS.length = 0;
  cset('users', USERS);
  cset('projects', [{ id: 'P1', name: 'Sample Ceiling Repair', client: 'Pat Sample', clientEmail: 'pat@sample-customer.test', clientPhone: '(901) 555-0177', address: '1 Sample Ln', pm: 'Demo PM', status: 'Active', autoPO: 'T101', createdAt: ago(900), updatedAt: ago(900) }]);
  cset('leads', [
    { id: 'LEADIN-e1', inboxId: 'LI-e1', name: 'Website lead — Eason Sample', contactName: 'Eason Sample', email: 'eason@lead-customer.test', phone: '(901) 555-0188', address: '4 Sample Cv', source: 'Website (grayco-cs.com)', websiteLead: true, stage: 'New Lead', createdAt: ago(5), updatedAt: ago(5) },
    { id: 'LEADIN-v1', inboxId: 'LI-v1', name: 'Website lead — Vend Sample', contactName: 'Vend Sample', email: 'rep@pitchvendor-sample.test', phone: '(901) 555-0166', source: 'Website (grayco-cs.com)', websiteLead: true, stage: 'New Lead', createdAt: ago(4), updatedAt: ago(4) },
    { id: 'LEADIN-g1', inboxId: 'LI-g1', name: 'Website lead — Gmail Sample', contactName: 'Gmail Sample', email: 'gsample.test@gmail.com', phone: '(901) 555-0155', source: 'Website (grayco-cs.com)', websiteLead: true, stage: 'New Lead', createdAt: ago(3), updatedAt: ago(3) }]);
  cset('customers', [{ id: 'C1', name: 'Pat Sample', phone: '(901) 555-0177', email: 'pat@sample-customer.test' }]);
  cset('gc_automation_pause', { on: false });
  cset('gc_approval_queue', '[]');
  try { PZ.reset(); } catch (e) {}
  try { await SG.def().blockList(true); } catch (e) {}   /* the block list cache follows the reset cloud */
}
const ADM = { email: 'wjohnson@grayco-cs.com', role: 'admin', name: 'Wesley Johnson', admin: true };
const OFF = { email: 'office@grayco-cs.com', role: 'office', name: 'Office Demo', office: true };
const PMW = { email: 'pm@grayco-cs.com', role: 'staff', name: 'Demo PM' };
const pj = v => typeof v === 'string' ? JSON.parse(v) : v;
const list = () => pj(cget('gc_approval_queue')) || [];
const item = id => list().find(x => x.id === id);
const inbox = () => { const v = pj(cget('gc_lead_inbox')); return Array.isArray(v) ? v : (v && v.items) || []; };
const act = (who, op, id, extra) => C.approvalAction(Object.assign({ op, id }, extra || {}), who).catch(e => ({ status: 'threw', out: { error: String(e && e.stack || e) } }));
const qLead = (id, leadId, to, name, msg, extra) => C.queueApproval(Object.assign({ id, kind: 'lead_first_contact', pid: leadId, jobName: 'Website lead — ' + name, pm: null, to, subject: 'GrayCo Construction — we received your request',
  html: '<p>Hi ' + name + ',</p><p>Thanks for reaching out to GrayCo Construction.</p>', text: 'Hi ' + name + ', thanks for reaching out.', attachments: [], meta: { leadId, name, email: to, message: msg || REAL, at: new Date().toISOString() } }, extra || {}));
const T0 = RealDate.now();

/* ═════ 1. static ═════ */
const py = f => { try { return execFileSync('python3', [path.join(BUILD, 'tools', f), path.join(BUILD, 'index.html')], { encoding: 'utf8' }).trim(); } catch (e) { return 'ERR ' + e.message; } };
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
ok('1a. patch_APPRFAST / patch_LEADSPAM: a rerun says "already patched"', /already patched/.test(py('patch_APPRFAST.py')) && /already patched/.test(py('patch_LEADSPAM.py')));
const blk = (html.match(/<script id="gc-patch-apprfast2">([\s\S]*?)<\/script>/) || [])[1] || '';
const added = blk + (html.match(/\/\* APPRFAST2[^\n]*\n[\s\S]{0,40}/g) || []).join('\n');
ok('1b. the new page code: no alert / confirm / prompt, no timers, no navy, no model names', blk.length > 2000 && !/\b(alert|confirm|prompt)\s*\(/.test(blk) && !/setInterval/.test(blk) && !/navy|#000080/i.test(added) && !/\b(claude|opus|sonnet|haiku|gpt-?\d)/i.test(added), { len: blk.length });
const g = fs.readFileSync(path.join(FN, '_lib/salesguard.js'), 'utf8'), rx = /\/\* RULES-BEGIN[\s\S]*?\/\* RULES-END \*\//;
ok('1c. the page runs the same Sales & spam rules as the server (RULES block identical, LEADSPAM rules in it)', (g.match(rx) || [])[0] === (html.match(rx) || [])[0] && /patch LEADSPAM/.test((html.match(rx) || [''])[0]));

/* ═════ 2. spam rules ═════ */
const pitches = [PITCH,
  'We can rank on Google page one for "contractor near me" in 30 days. Our SEO packages start at $299. Reply YES for a free audit of your website.',
  'Hello business owner! We build custom mobile app development solutions for construction companies. Let us schedule a quick call this week.',
  'Get approved for business funding up to $500,000 in 24 hours. No credit check loan offer for your company, reply to claim.',
  'I am a web designer. Your website looks outdated and is losing you customers. I can redesign it for a low price, can I send a free mockup?',
  'We help contractors get 20 more leads a month with our proven marketing funnel. Book a quick call to see the revenue we can add.'];
const reals = [REAL, 'Need a bid for drywall on a 3 bedroom remodel, about 40 sheets, ceilings and walls, at 55 Sample Rd Bartlett.',
  'Invitation to bid: Sample Builders GC is soliciting subcontractor bids for the Sample Clinic renovation. Plans attached, bids due Friday.',
  'Hail damage on my roof, the insurance adjuster came out and approved the claim. Need a contractor to replace it. 9 Sample Dr.',
  'Looking to remodel my kitchen, new cabinets and countertops. Please call me to set up an estimate.',
  'I saw your website and would like an estimate for new siding on my two story home at 3 Sample Ln.',
  'Can you build a 12x16 deck on the back of my house? Pressure treated is fine.'];
const kinds = (l, em) => l.map(t => (SG.classify(t, { email: em }) || {}).kind || '');
const pk = kinds(pitches, 'rep@pitchvendor-sample.test'), rk = kinds(reals, 'someone@gmail.com');
ok('2a. every pitch pattern is 🚫 sales (SEO, rank on Google, app development, funding, web design, "N more leads a month")', pk.every(k => k === 'sales'), pk);
ok('2b. real leads are not (roof leak at my house, drywall bid, a GC\'s invite, hail claim, kitchen, siding "saw your website", deck)', rk.every(k => k !== 'sales' && k !== 'job'), rk);

/* ═════ 3. queue / op spam ═════ */
await seed();
const fl0 = await WI.fileLead({ type: 'estimate', name: 'Eason Sample', email: 'eason@lead-customer.test', phone: '9015550188', address: '4 Sample Cv', message: REAL }, { customer: null });
const LI = fl0.id;
await qLead('Q1', 'LEADIN-' + LI.slice(3), 'eason@lead-customer.test', 'Eason Sample', REAL, { meta: { leadId: LI, name: 'Eason Sample', email: 'eason@lead-customer.test', message: REAL } });
await qLead('Q2', 'LEADIN-v1', 'rep@pitchvendor-sample.test', 'Vend Sample', PITCH);
const st0 = await SG.def().store();
ok('3a. a real lead\'s first e-mail waits on Approvals; a pitch\'s is never queued — kept in 🚫 Spam / solicitations with the lead id', fl0.action === 'added' && item('Q1') && item('Q1').status === 'waiting' && !item('Q2') && st0.list.some(x => x.kind === 'sales' && /LI-v1|LEADIN-v1/.test(x.leadId || '')), { fl: fl0.action, q: list().map(x => x.id), st: st0.list.map(x => [x.kind, x.leadId]) });
let r = await act(PMW, 'spam', 'Q1');
ok('3b. op spam: a PM → 403, unchanged', r.status === 403 && item('Q1').status === 'waiting', r);
r = await act(OFF, 'spam', 'Q1');
const q1 = item('Q1'), ib1 = inbox().find(x => x.id === LI);
ok('3c. op spam by the office: archived (rejected, spam, no resubmit), the Lead Inbox item dismissed by the Sales & spam filter, nothing sent', r.status === 200 && r.out.sent === false && q1.status === 'rejected' && q1.spam && q1.noResubmit && ib1 && ib1.status === 'dismissed' && ib1.dismissedBy === 'Sales & spam filter' && MAILS.length === 0 && SMS.length === 0, { r: r.out, q1, ib: ib1 && ib1.status });
r = await act(ADM, 'resubmit', 'Q1', { edit: { subject: 'Changed' } });
ok('3d. archived as spam never goes back (resubmit → 409)', r.status === 409 && item('Q1').status === 'rejected', r);
await qLead('Q1b', 'LEADIN-' + LI.slice(3), 'eason@lead-customer.test', 'Eason Sample', 'Following up on the roof leak at my house, can someone call me?');
ok('3e. the same sender\'s next first-e-mail card never comes back (its earlier one was archived as spam)', !item('Q1b'), list().map(x => x.id));
const held = (await SG.def().store()).list.find(x => x.leadId === LI && x.kind === 'sales');
r = held ? await SB.makeLead(held, OFF).catch(e => ({ body: { ok: false, error: String(e) } })) : null;
const ib1b = inbox().find(x => x.id === LI);
ok('3f. "Not spam" puts the lead back in one tap (Lead Inbox item new again, notSpam)', r && r.body && r.body.ok && ib1b && ib1b.status !== 'dismissed' && (ib1b.leadExtra || {}).notSpam === true, { r: r && r.body, st: ib1b && ib1b.status, held: !!held });

/* ═════ 4. send-back ═════ */
await seed();
await C.queueApproval({ id: 'S1', kind: 'portal_link', pid: 'P1', jobName: 'Sample Ceiling Repair', pm: null, to: 'pat@sample-customer.test', subject: 'Your portal', html: '<p>Hi</p>', text: 'Hi Pat', meta: {} });
r = await act(ADM, 'reject', 'S1', { reason: '', sendBack: true });
ok('4a. a send-back with no reason → 400 needsReason, still waiting', r.status === 400 && r.out.needsReason && item('S1').status === 'waiting', r);
r = await act(ADM, 'reject', 'S1', { reason: 'Wrong portal link — use the new one', sendBack: true });
ok('4b. with a reason → sent back (rejected, the reason kept)', r.status === 200 && item('S1').status === 'rejected' && /Wrong portal link/.test(item('S1').reason), r);
r = await act(ADM, 'resubmit', 'S1', {});
ok('4c. resubmit with no edit → 409 "Change what was sent back first", still rejected (the old "", fixed and resubmitted")', r.status === 409 && r.out.needsEdit && item('S1').status === 'rejected', r);
r = await act(ADM, 'resubmit', 'S1', { edit: { subject: 'Your portal' } });
ok('4d. an "edit" that changes nothing → 409', r.status === 409 && item('S1').status === 'rejected', r);
r = await act(ADM, 'resubmit', 'S1', { edit: { subject: 'Your new portal link' } });
ok('4e. resubmit with a real edit → waiting again, the edit on it, nothing sent', r.status === 200 && item('S1').status === 'waiting' && item('S1').subject === 'Your new portal link' && MAILS.length === 0, { r: r.out, it: item('S1') });
await qLead('S2', 'LEADIN-e1', 'eason@lead-customer.test', 'Eason Sample');
await act(ADM, 'reject', 'S2', { reason: 'Not now' });
cset('leads', pj(cget('leads')).filter(l => l.id !== 'LEADIN-e1'));
r = await act(ADM, 'resubmit', 'S2', { edit: { subject: 'Hello again' } });
ok('4f. a first e-mail whose lead was deleted never goes back (409 gone)', r.status === 409 && r.out.gone && item('S2').status === 'rejected', r);
await qLead('S3', 'LEADIN-e1', 'eason@lead-customer.test', 'Eason Sample');
ok('4g. after "Don\'t approve" on a sender\'s first e-mail, their next card is not queued', !item('S3'), list().map(x => x.id));

/* ═════ 5. block sender ═════ */
await seed();
const fv1 = await WI.fileLead({ type: 'commercial', name: 'Vend Sample', email: 'rep@pitchvendor-sample.test', phone: '9015550166', company: 'Sample Vendor', message: 'Commercial bid inquiry: please send pricing for a tenant finish-out at 7 Sample Plaza.' }, { customer: null, screened: true });
const fv2 = await WI.fileLead({ type: 'estimate', name: 'Other Vend', email: 'sales@pitchvendor-sample.test', phone: '9015550167', address: '8 Sample Plaza', message: 'Estimate for a storefront repair at 8 Sample Plaza please.' }, { customer: null, screened: true });
await qLead('B1', 'LEADIN-v1', 'rep@pitchvendor-sample.test', 'Vend Sample', 'Commercial bid inquiry for 7 Sample Plaza.', { meta: { leadId: fv1.id, name: 'Vend Sample', email: 'rep@pitchvendor-sample.test', message: 'Commercial bid inquiry for 7 Sample Plaza.' } });
await qLead('B2', 'LEADIN-e1', 'eason@lead-customer.test', 'Eason Sample');
r = await SB.blockSender({ domain: 'gmail.com' }, OFF);
ok('5a. a free-mail domain is refused (block the one address instead)', r.code === 400 && r.body.freeMail, r);
r = await SB.blockSender({ phone: '(901) 555-0111' }, OFF);
const r2 = await SB.blockSender({ phone: '901-555-0177' }, OFF);
ok('5b. a staff phone and a known customer\'s phone are refused with a warning, nothing blocked', r.code === 409 && r.body.known === 'staff' && /⚠ Not blocked/.test(r.body.error) && r2.code === 409 && r2.body.known === 'customer' && !(await SG.def().blocked({ phone: '9015550177' }, { log: false })), { r: r.body, r2: r2.body });
r = await SB.blockSender({ domain: 'pitchvendor-sample.test' }, OFF);
const iv = inbox().filter(x => x.id === fv1.id || x.id === fv2.id);
ok('5c. ⛔ whole domain: its open lead (the 2nd form from that domain was folded into it as "Sent again") archived, its waiting card closed (nothing sent), the other sender\'s card untouched', r.code === 200 && r.body.archived.leads === 1 && fv2.action === 'merged' && r.body.archived.cards === 1 && iv.every(x => x.status === 'dismissed' && x.blockArch) && item('B1').status === 'rejected' && item('B1').spam && item('B2').status === 'waiting' && MAILS.length === 0, { b: r.body, iv: iv.map(x => x.status), b1: item('B1').status });
const undoTok = r.body.undo;
const fv3 = await WI.fileLead({ type: 'estimate', name: 'Third Vend', email: 'boss@pitchvendor-sample.test', phone: '9015550168', address: '9 Sample Plaza', message: 'Estimate please for 9 Sample Plaza.' }, { customer: null });
await qLead('B3', 'LEADIN-x3', 'boss@pitchvendor-sample.test', 'Third Vend', 'Estimate please for 9 Sample Plaza.');
const logB = (await SG.def().store()).list.filter(x => x.blocked && /blocked/.test(x.why));
ok('5d. the blocked sender\'s next form: no lead, no card; kept quietly as "blocked" in 🚫 Spam / solicitations', fv3.action === 'screened' && !fv3.id && !item('B3') && logB.length >= 1, { fv3: fv3.action, logB: logB.length });
r = await SB.undoBlock({ undo: undoTok }, OFF);
ok('5e. ↩ Undo: unblocked, the lead and the card back as they were', r.code === 200 && r.body.restored.leads === 1 && r.body.restored.cards === 1 && item('B1').status === 'waiting' && inbox().filter(x => x.id === fv1.id || x.id === fv2.id).every(x => x.status !== 'dismissed'), r.body);
r = await act(ADM, 'reject', 'B1', { reason: 'spam vendor' }); await SB.blockSender({ email: 'rep@pitchvendor-sample.test' }, OFF);
r = await act(ADM, 'resubmit', 'B1', { edit: { subject: 'x' } });
ok('5f. a blocked sender\'s card never goes back on Approvals (resubmit → 409)', r.status === 409 && item('B1').status === 'rejected', r);

/* ═════ 6. repeats ═════ */
await seed();
const d1 = await WI.fileLead({ type: 'commercial', name: 'Rex Sample', email: 'rex@repeat-sample.test', phone: '9015550144', company: 'Rex Co', message: 'Commercial bid inquiry for a tenant finish-out at 2 Sample Way.' }, { customer: null, screened: true });
CLOCK_OFFSET += 2 * 864e5;
const d2 = await WI.fileLead({ type: 'estimate', name: 'Rex Sample', email: 'rex@repeat-sample.test', phone: '9015550144', address: '2 Sample Way', message: 'Following up on the finish-out at 2 Sample Way.' }, { customer: null, screened: true });
const rx1 = inbox().find(x => x.id === d1.id) || {};
const d3 = await WI.fileLead({ type: 'commercial', name: 'Rex Partner', email: 'partner@repeat-sample.test', phone: '9015550145', company: 'Rex Co', message: 'Same project, 2 Sample Way, any update?' }, { customer: null, screened: true });
const g1 = await WI.fileLead({ type: 'estimate', name: 'Gma Sample', email: 'gma.one@gmail.com', phone: '9015550133', address: '5 Sample Rd', message: 'Need a fence repaired.' }, { customer: null, screened: true });
const g2 = await WI.fileLead({ type: 'estimate', name: 'Gmb Sample', email: 'gmb.two@gmail.com', phone: '9015550134', address: '6 Sample Rd', message: 'Need gutters cleaned and repaired.' }, { customer: null, screened: true });
CLOCK_OFFSET -= 2 * 864e5;
ok('6a. the same e-mail two days later on another form → "Sent again (×2)" on the open lead, no new lead', d1.action === 'added' && d2.action === 'merged' && (rx1.leadExtra || {}).sentAgain === 2 && !inbox().some(x => x.id === d2.id && x.id !== d1.id), { d1: d1.action, d2: d2.action, sa: rx1.leadExtra && rx1.leadExtra.sentAgain });
ok('6b. the same business domain → ×3 on it; two different gmail people → two leads (a free-mail domain never matches)', d3.action === 'merged' && ((inbox().find(x => x.id === d1.id) || {}).leadExtra || {}).sentAgain === 3 && g1.action === 'added' && g2.action === 'added' && g1.id !== g2.id, { d3: d3.action, g1: g1.action, g2: g2.action });
const wsrc = fs.readFileSync(path.join(FN, 'website-intake.js'), 'utf8');
ok('6c. a merged repeat gets no alert and no auto-reply (every path gates on "added")', (wsrc.match(/action === 'added'/g) || []).length >= 3, (wsrc.match(/action === 'added'/g) || []).length);
console.log('node part done in ' + Math.round((RealDate.now() - T0) / 1000) + ' s');

/* ═════ 7. perf budget ═════ */
const KINDS = ['lead_first_contact', 'portal_link', 'invoice', 'thank_you', 'final_reminder', 'portal_docs', 'change_order', 'final_invoice'];
const PMS = ['Demo PM', 'Sample Person 0', 'Sample Person 3', 'Sample Person 6'];
function seedPerf(NQ){
  resetCloud();
  const U = USERS.slice(); for (let i = 0; i < 25; i++) U.push({ id: 'u-x' + i, name: 'Sample Person ' + i, email: 'person' + i + '@grayco-cs.com', role: i % 3 ? 'Field' : 'Project Manager', active: true });
  cset('users', U);
  const P = []; for (let i = 0; i < 500; i++) P.push({ id: 'P' + i, name: 'Sample Job ' + i, client: 'Sample Client ' + i, clientEmail: 'client' + i + '@sample-customer.test', address: (100 + i) + ' Sample St', pm: PMS[i % 4], status: i % 5 ? 'Active' : 'Complete', autoPO: 'T' + (1000 + i), contract: 10000 + i * 37, createdAt: ago(2000 - i), updatedAt: ago(100) });
  cset('projects', P);
  const L = []; for (let i = 0; i < 150; i++) L.push({ id: 'LEADIN-w' + i, inboxId: 'LI-w' + i, name: 'Website lead — Sample Lead ' + i, contactName: 'Sample Lead ' + i, email: 'lead' + i + '@lead-customer.test', phone: '(901) 555-0' + String(100 + i).slice(-3), address: i + ' Lead Ln', source: 'Website (grayco-cs.com)', websiteLead: true, stage: 'New Lead', createdAt: ago(i), updatedAt: ago(i) });
  cset('leads', L);
  const Q = [];
  for (let i = 0; i < NQ; i++) {
    const k = KINDS[i % KINDS.length], lead = k === 'lead_first_contact', pid = lead ? 'LEADIN-w' + i : 'P' + (i * 3 % 500);
    Q.push({ id: 'aq' + i, kind: k, status: 'waiting', step: i % 4 === 0 ? 'pm' : 'admin', steps: i % 4 === 0 ? ['pm', 'admin'] : ['admin'], pm: i % 4 === 0 ? PMS[i % 4] : null, pmEmail: i % 4 === 0 ? 'pm@grayco-cs.com' : '',
      jobId: pid, jobName: lead ? 'Website lead — Sample Lead ' + i : 'Sample Job ' + (i * 3 % 500), to: lead ? 'lead' + i + '@lead-customer.test' : 'client' + i + '@sample-customer.test',
      subject: 'GrayCo Construction — item ' + i, html: '<p>Hi Sample,</p><p>' + 'This is a made-up e-mail body for the test. '.repeat(20) + '</p>', text: 'This is a made-up e-mail body. '.repeat(20), attachments: [],
      meta: lead ? { leadId: 'LEADIN-w' + i, name: 'Sample Lead ' + i, email: 'lead' + i + '@lead-customer.test', phone: '(901) 555-0100', address: i + ' Lead Ln, Memphis TN', message: REAL, source: 'Website (grayco-cs.com)', websiteForm: 'Free estimate', at: ago(i + 1) } : { amount: 1000 + i },
      createdAt: ago(i + 1), updatedAt: ago(i + 1), adminSince: ago(i + 1), log: [{ at: ago(i + 1), by: 'system', what: 'made' }] });
  }
  cset('gc_approval_queue', Q);
  cset('gc_sub_approvals', Array.from({ length: 20 }, (_, i) => ({ id: 'invId:SI' + i, invId: 'SI' + i, amt: 500 + i, pid: 'P' + i * 2, sub: 'Made-up Sub ' + i + ' LLC', desc: 'Bill #' + i, pmName: 'Demo PM', status: 'pending_pm', matched: true, createdAt: Date.now() - 3600e3 })));
  cset('invoices', Array.from({ length: 300 }, (_, i) => ({ id: 'SI' + i, type: i < 20 ? 'sub' : 'client', pid: 'P' + (i % 500), sub: 'Made-up Sub ' + i + ' LLC', amt: 500 + i, status: i < 20 ? 'received' : 'paid' })));
  ['subs', 'expenses', 'schedule', 'estimates', 'vendors', 'gc_expense_approvals', 'customers'].forEach(k => cset(k, []));
}
let MODE = 'perf';
const CALLS = [];
const whoOf = e => { const a = H.ACCOUNTS[e] || {}; return { email: e, name: a.name, role: a.role === 'staff' ? 'staff' : a.role, admin: a.role === 'admin', office: a.role === 'office' }; };
H.onFn('portal', async ({ body, A }) => {
  const b = body || {}; if (b.action !== 'approval') return { ok: true };
  if (MODE === 'perf') { if (b.op === 'list') return { ok: true, items: list() }; return { ok: true }; }
  CALLS.push(Object.assign({ fn: 'portal', who: A.name }, b)); const o = await C.approvalAction(b, whoOf(A.name)); return { status: o.status, body: o.out };
});
H.onFn('salesblock', async ({ query, body, method, A }) => {
  const w = whoOf(A.name); CALLS.push({ fn: 'salesblock', who: A.name, query, body });
  if (!(w.admin || w.office)) return { status: 403, body: { ok: false } };
  if (query.act === 'blocksender') { const r = await SB.blockSender(body || {}, w); return { status: r.code, body: r.body }; }
  if (query.act === 'undoblock') { const r = await SB.undoBlock(body || {}, w); return { status: r.code, body: r.body }; }
  if (query.count) return { ok: true, held: 0, subs: 0, screened: 0 };
  return { ok: true, held: [], subs: [], done: [], block: await SG.def().blockList(true), counts: {}, log: [], screenedN: 0 };
});
H.onFn('automation-pause', async () => ({ ok: true, paused: false, flag: { on: false } }));
const errsOf = A => A.errs.filter(e => !/ResizeObserver|Script error/.test(e));
const INIT = `(() => { window.__lt = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {} })()`;
const sumLt = (l, t0) => { const w = l.filter(x => x[0] >= t0); return { n: w.length, total: w.reduce((a, x) => a + x[1], 0), max: w.reduce((a, x) => Math.max(a, x[1]), 0) }; };
async function measure(dir, label){
  seedPerf(120);
  const A = await H.computer('ngray@grayco-cs.com', { build: dir, init: INIT, viewport: { width: 1366, height: 900 } });
  try {
    await H.signIn(A, 'ngray@grayco-cs.com', 30000);
    await H.waitFor(A, () => { const c = window._gcCustApprovals && window._gcCustApprovals(); return c && (c.all || []).length >= 120 && (window._crm.projects || []).length >= 500; }, null, 120000);
    await sleep(12000);
    const cdp = await A.ctx.newCDPSession(A.page()); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const lt = () => A.ev(() => window.__lt.slice()), mark = () => A.ev(() => { window.__lt = []; return performance.now(); });
    const out = {};
    let t = await mark();
    await A.ev(() => { window.__o0 = performance.now(); window._setView('approvals'); });
    /* many waiting: every type is one closed line (owner 12/29); the first card shows when a type is opened */
    const fr = await H.waitFor(A, () => { if (!document.querySelector('#gc-apx-mount .apx-row')) { const d = document.querySelector('#gc-apx-mount .slim-g:not([open])>summary'); if (d && !window.__opn) { window.__opn = 1; d.click(); } } return document.querySelector('#gc-apx-mount .apx-row') ? performance.now() - window.__o0 : null; }, null, 40000);
    /* then the other types too, so the list on screen is as long as it was before the sections */
    for (let k = 0; k < 12; k++) { const m = await A.ev(() => { const d = document.querySelector('#gc-apx-mount .slim-g:not([open])>summary'); if (!d) return 0; d.click(); return 1; }); if (!m) break; await sleep(300); }
    await sleep(4000);
    out.open = Object.assign({ firstRowMs: Math.round(fr || -1), rows: await A.ev(() => document.querySelectorAll('#gc-apx-mount .apx-row').length) }, sumLt(await lt(), t));
    t = await mark(); await sleep(20000); out.idle = sumLt(await lt(), t);
    t = await mark();
    { const l = list(); l[5].subject = 'Changed subject'; l[5].updatedAt = new Date().toISOString(); cset('gc_approval_queue', l); }
    await A.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} }); await sleep(5000); out.sync = sumLt(await lt(), t);
    t = await mark();
    out.tap = await A.ev(async () => {
      const f = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))), o = {};
      const rows = [...document.querySelectorAll('#gc-apx-mount .apx-row')];
      const nb = rows[2] && [...rows[2].querySelectorAll('button')].find(x => /📝 Note/.test(x.textContent));
      if (nb) { const t0 = performance.now(); nb.click(); for (let i = 0; i < 200 && !document.querySelector('[data-apx-note-in]'); i++) await f(); o.noteMs = Math.round(performance.now() - t0); }
      return o; });
    Object.assign(out.tap, sumLt(await lt(), t));
    await A.page().focus('[data-apx-note-in]').catch(() => {});
    t = await mark(); const lat = [];
    for (const ch of 'Checked the amount ok') { await A.ev(() => { window.__k0 = performance.now(); window.__kd = new Promise(r => requestAnimationFrame(() => setTimeout(() => r(performance.now() - window.__k0), 0))); }); await A.page().keyboard.type(ch); lat.push(await A.ev(() => window.__kd)); }
    lat.sort((a, b) => a - b);
    out.typing = Object.assign({ p50: Math.round(lat[lat.length >> 1]), p95: Math.round(lat[Math.floor(lat.length * 0.95)]), value: await A.ev(() => (document.querySelector('[data-apx-note-in]') || {}).value) }, sumLt(await lt(), t));
    out.errs = errsOf(A).slice(0, 3);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await A.page().screenshot({ path: SHOTS + '/apprfast_' + label + '_120cards.png' }).catch(() => {});
    console.log('perf ' + label + ' ' + JSON.stringify(out));
    return out;
  } finally { await A.close(); }
}
const baseDir = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'apprfast-base-'));
let before = null, after = null;
try {
  const ref = process.env.APPRFAST_BASE || 'origin/main';
  fs.writeFileSync(path.join(baseDir, 'index.html'), execFileSync('git', ['-C', BUILD, 'show', ref + ':index.html'], { encoding: 'utf8', maxBuffer: 256 << 20 }));
  for (const n of fs.readdirSync(BUILD)) { if (n === 'index.html' || n === '.git') continue; fs.symlinkSync(path.join(BUILD, n), path.join(baseDir, n)); }
  before = await measure(baseDir, 'before');
} catch (e) { console.log('before: ' + String(e && e.message).slice(0, 300)); }
finally { fs.rmSync(baseDir, { recursive: true, force: true }); }
after = await measure(BUILD, 'after');
ok('7a. open the tab (120 cards, 4x CPU): long tasks down, first card no slower', before && after.open.total < before.open.total && after.open.firstRowMs <= before.open.firstRowMs * 1.1, { before: before && before.open, after: after.open });
ok('7b. sitting on the tab 20 s: long-task time at most half of before', before && after.idle.total <= before.idle.total * 0.5, { before: before && before.idle, after: after.idle });
ok('7c. a sync of one changed card: busy time down', before && after.sync.total < before.sync.total, { before: before && before.sync, after: after.sync });
ok('7d. 📝 Note opens in under 400 ms (4x CPU) and faster than before', before && after.tap.noteMs < 400 && after.tap.noteMs < before.tap.noteMs, { before: before && before.tap, after: after.tap });
ok('7e. typing a note: every key drawn, p95 under 200 ms (4x CPU), no page errors', after.typing.value === 'Checked the amount ok' && after.typing.p95 < 200 && !after.errs.length, after.typing);

/* ═════ 8-11. the office (desk) ═════ */
MODE = 'real'; await seed();
cset('gc_appr_trust', { pm: { 'pm@grayco-cs.com': { mode: {}, office: true, admin: false } } });   /* APPRTRUST (owner 12/16): the office acts on a PM's job cards only when that PM lets it — this PM does */
const fo1 = await WI.fileLead({ type: 'commercial', name: 'Vend Sample', email: 'rep@pitchvendor-sample.test', phone: '9015550166', company: 'Sample Vendor', message: 'Commercial bid inquiry for 7 Sample Plaza.' }, { customer: null, screened: true });
await qLead('LV', 'LEADIN-v1', 'rep@pitchvendor-sample.test', 'Vend Sample', 'Commercial bid inquiry for 7 Sample Plaza.', { meta: { leadId: fo1.id, name: 'Vend Sample', email: 'rep@pitchvendor-sample.test', phone: '9015550166', message: 'Commercial bid inquiry for 7 Sample Plaza.' } });
await qLead('LG', 'LEADIN-g1', 'gsample.test@gmail.com', 'Gmail Sample', 'Need a fence fixed at 5 Sample Rd.', { meta: { leadId: 'LEADIN-g1', name: 'Gmail Sample', email: 'gsample.test@gmail.com', phone: '9015550155', message: 'Need a fence fixed at 5 Sample Rd.' } });
await qLead('LE', 'LEADIN-e1', 'eason@lead-customer.test', 'Eason Sample');
await C.queueApproval({ id: 'PL1', kind: 'portal_link', pid: 'P1', jobName: 'Sample Ceiling Repair', pm: null, to: 'pat@sample-customer.test', title: '🔗 Portal link — Sample Ceiling Repair', subject: 'Your portal', html: '<p>Hi</p>', text: 'Hi Pat', meta: {} });
const O = await H.computer('office@grayco-cs.com', { build: BUILD, viewport: { width: 1280, height: 900 } });
await H.signIn(O, 'office@grayco-cs.com', 20000);
await H.waitFor(O, () => !!(window._crm && (window._crm.leads || []).length >= 2 && window._gcApprFast), null, 90000);
await sleep(4000);
await O.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
/* a portal link is Routine: open that section and its types (owner 12/29) */
await H.waitFor(O, () => document.querySelector('#gc-apx-mount .slim-rt') ? true : null, null, 30000);
for (let k = 0; k < 12; k++) { const m = await O.ev(() => { const d = document.querySelector('#gc-apx-mount .slim-rt:not([open])>summary') || document.querySelector('#gc-apx-mount .slim-g:not([open])>summary'); if (!d) return 0; d.click(); return 1; }); if (!m) break; await sleep(400); }
const bt = await H.waitFor(O, () => { const t = k => { const e = document.querySelector('.apx-row[data-k="ap2:' + k + '"]'); return e ? [...e.querySelectorAll('button')].map(x => x.textContent.trim()) : null; };
  const a = t('LV'), b = t('PL1'); return a && b ? { lv: a, pl: b } : null; }, null, 40000);
ok('8a. lead cards have 🚫 Spam — archive and ⛔ Block sender (office); the portal-link card does not', bt && bt.lv.includes('🚫 Spam — archive') && bt.lv.includes('⛔ Block sender') && !bt.pl.some(x => /Spam — archive|Block sender/.test(x)), bt);
const lag = await O.ev(async () => { const f = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  const b = [...document.querySelectorAll('.apx-row[data-k="ap2:LG"] button')].find(x => x.textContent.trim() === '⛔ Block sender'); const t0 = performance.now(); b.click();
  for (let i = 0; i < 200 && !document.querySelector('[data-apf-box="ap2:LG"]'); i++) await f(); const bx = document.querySelector('[data-apf-box="ap2:LG"]');
  return { ms: Math.round(performance.now() - t0), btns: bx ? [...bx.querySelectorAll('button')].map(x => x.textContent.trim()) : null }; });
ok('8b. ⛔ Block sender on a gmail lead: this e-mail / this phone, no whole-domain choice; the box opens in under 250 ms', lag.btns && lag.btns.some(x => /This e-mail/.test(x)) && lag.btns.some(x => /This phone/.test(x)) && !lag.btns.some(x => /Whole domain/.test(x)) && lag.ms < 250, lag);
await O.ev(() => [...document.querySelectorAll('[data-apf-box="ap2:LG"] button')].find(x => x.textContent.trim() === 'Cancel').click());
await O.ev(() => [...document.querySelectorAll('.apx-row[data-k="ap2:LV"] button')].find(x => x.textContent.trim() === '⛔ Block sender').click());
const dbx = await H.waitFor(O, () => { const bx = document.querySelector('[data-apf-box="ap2:LV"]'); return bx ? [...bx.querySelectorAll('button')].map(x => x.textContent.trim()) : null; }, null, 8000);
ok('8c. a business domain offers ⛔ Whole domain: @pitchvendor-sample.test', dbx && dbx.some(x => x === '⛔ Whole domain: @pitchvendor-sample.test'), dbx);
await O.page().locator('.apx-row[data-k="ap2:LV"]').screenshot({ path: SHOTS + '/apprfast_block_choices.png', timeout: 8000 }).catch(e => console.log('shot: ' + e.message.slice(0, 120)));
await O.ev(() => [...document.querySelectorAll('[data-apf-box="ap2:LV"] button')].find(x => /Whole domain/.test(x.textContent)).click());
const tst = await H.waitFor(O, () => { const t = [...document.querySelectorAll('.apf-toast')].pop(); return t && /Blocked/.test(t.textContent) ? { t: t.textContent, undo: !!t.querySelector('[data-apf-undo]') } : null; }, null, 15000);
ok('8d. the toast "⛔ Blocked @pitchvendor-sample.test — 1 lead archived, 1 card closed" with ↩ Undo; the card gone; nothing sent', tst && /Blocked @pitchvendor-sample\.test — 1 lead archived/.test(tst.t) && tst.undo && item('LV').status === 'rejected' && MAILS.length === 0, { tst, lv: item('LV').status });
await O.page().screenshot({ path: SHOTS + '/apprfast_blocked_toast.png' }).catch(() => {});
await O.ev(() => { const t = [...document.querySelectorAll('.apf-toast')].pop(); t.querySelector('[data-apf-undo]').click(); });
for (let i = 0; i < 40 && item('LV').status !== 'waiting'; i++) await sleep(250);
ok('8e. ↩ Undo: the card waits again, the lead is back, unblocked', item('LV').status === 'waiting' && (inbox().find(x => x.id === fo1.id) || {}).status !== 'dismissed' && !(await SG.def().blocked({ email: 'rep@pitchvendor-sample.test' }, { log: false })), item('LV').status);
await O.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} });
await H.waitFor(O, () => document.querySelector('.apx-row[data-k="ap2:LG"]') ? true : null, null, 20000);
await O.ev(() => [...document.querySelectorAll('.apx-row[data-k="ap2:LG"] button')].find(x => x.textContent.trim() === '🚫 Spam — archive').click());
for (let i = 0; i < 40 && item('LG').status !== 'rejected'; i++) await sleep(250);
const sp = await H.waitFor(O, () => { const t = [...document.querySelectorAll('.apf-toast')].pop(); return t && /Archived as spam/.test(t.textContent) ? t.textContent : null; }, null, 10000);
ok('8f. 🚫 Spam — archive: one tap, the card closed as spam, "nothing was sent", no e-mail', item('LG').status === 'rejected' && item('LG').spam && /nothing was sent/.test(sp || '') && MAILS.length === 0, { st: item('LG').status, sp });
/* 9. deny needs a reason; sent back → fix & resend */
await O.ev(() => [...document.querySelectorAll('.apx-row[data-k="ap2:PL1"] button')].find(x => x.textContent.trim() === '✕ Deny').click());
await sleep(11500);
const dn = await O.ev(() => ({ box: !!document.querySelector('[data-apx-deny-in="ap2:PL1"]'), toast: document.body.innerText.includes('needs a reason') }));
ok('9a. ✕ Deny with no reason: not sent back (still waiting), the reason box opens and says why', item('PL1').status === 'waiting' && dn.box && dn.toast, { st: item('PL1').status, dn });
await O.page().fill('[data-apx-deny-in="ap2:PL1"]', 'Wrong link, use the new portal');
await O.ev(() => document.querySelector('[data-apx-act$="|denygo"]').click());
for (let i = 0; i < 40 && item('PL1').status !== 'rejected'; i++) await sleep(250);
const rj = CALLS.filter(c => c.op === 'reject' && c.id === 'PL1').pop();
ok('9b. with a reason → sent back (sendBack: true, the reason kept)', item('PL1').status === 'rejected' && rj && rj.sendBack === true && /Wrong link/.test(item('PL1').reason), { st: item('PL1').status, rj });
/* the live loop: the "↩ Fix and resend" To-Do is ticked done with no edit → the card stays sent back */
await O.ev(() => { try { const l = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]'); l.forEach(t => { if (t && t._deny && t._deny.id === 'PL1') { t.done = true; t.completedAt = new Date().toISOString(); } }); localStorage.setItem('gc_office_tasks', JSON.stringify(l)); localStorage.removeItem('gc_deny_resub'); } catch (e) {} });
await sleep(17000);
ok('9c. its To-Do ticked done with no edit (the "keeps coming back" loop): no resubmit, still sent back', item('PL1').status === 'rejected' && !CALLS.some(c => c.op === 'resubmit' && c.id === 'PL1'), { st: item('PL1').status, rs: CALLS.filter(c => c.op === 'resubmit').length });
await O.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} });
const sbh = await H.waitFor(O, () => document.querySelector('[data-apx-sb-open="PL1"]') ? true : null, null, 20000);
ok('9d. "↩ Sent back — needs a fix" lists it with ✏️ Fix & resend', !!sbh);
await O.ev(() => document.querySelector('[data-apx-sb-open="PL1"]').click());
await H.waitFor(O, () => document.querySelector('[data-apx-sb-subj="PL1"]') ? true : null, null, 8000);
await O.page().locator('[data-apx-sb="PL1"]').screenshot({ path: SHOTS + '/apprfast_sentback_fix.png', timeout: 8000 }).catch(() => {});
await O.ev(() => document.querySelector('[data-apx-sb-go="PL1"]').click());
const nm = await H.waitFor(O, () => { const m = document.querySelector('[data-apx-sb-msg="PL1"]'); return m ? m.textContent : null; }, null, 8000);
ok('9e. Resend with nothing changed → "Change what was sent back first", not resent', /Change what was sent back first/.test(nm || '') && item('PL1').status === 'rejected', nm);
await O.page().fill('[data-apx-sb-subj="PL1"]', 'Your new portal link');
await O.ev(() => document.querySelector('[data-apx-sb-go="PL1"]').click());
for (let i = 0; i < 40 && item('PL1').status !== 'waiting'; i++) await sleep(250);
ok('9f. with the edit → back on Approvals (waiting, the new subject), nothing sent', item('PL1').status === 'waiting' && item('PL1').subject === 'Your new portal link' && MAILS.length === 0, { st: item('PL1').status, sj: item('PL1').subject });
/* 10. one search at a time */
const srch = await O.ev(async () => {
  const sl = document.createElement('select'); sl.id = 'apf-test-sel'; sl.style.cssText = 'position:fixed;top:120px;left:300px;z-index:5;width:240px';
  for (let i = 0; i < 30; i++) { const o = document.createElement('option'); o.value = 'j' + i; o.textContent = 'Sample Job ' + i; sl.appendChild(o); } document.body.appendChild(sl);
  const r = sl.getBoundingClientRect(); sl.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: r.left + 5, clientY: r.top + 5 }));
  await new Promise(r => setTimeout(r, 200)); const p1 = !!document.getElementById('_gcOnePicker');
  if (window._gcUniversalSearch) window._gcUniversalSearch(); await new Promise(r => setTimeout(r, 300));
  const inp = document.getElementById('_usInput'); if (inp) { inp.focus(); inp.value = 'ceil'; inp.dispatchEvent(new Event('input', { bubbles: true })); }
  await new Promise(r => setTimeout(r, 600));
  const p2 = !!document.getElementById('_gcOnePicker');
  if (window._gcUniversalSearch) window._gcUniversalSearch(); await new Promise(r => setTimeout(r, 300));
  const n = document.querySelectorAll('#_usInput').length, res = (inp && inp.closest('._gcSheetOv') || document.body).innerText;
  return { p1, p2, n, ceiling: /Sample Ceiling Repair/.test(res), noMatch: /No matches for/.test(document.body.innerText) };
});
ok('10a. the job picker\'s search closes when the global search opens and is typed in; one global search only; it shows its real results', srch.p1 && !srch.p2 && srch.n === 1 && srch.ceiling && !srch.noMatch, srch);
await O.page().screenshot({ path: SHOTS + '/apprfast_one_search.png' }).catch(() => {});
await O.ev(() => { document.querySelectorAll('._gcSheetOv').forEach(x => x.remove()); const s = document.getElementById('apf-test-sel'); if (s) s.remove(); });
/* 11. ⛔ Blocked senders in ⚙ Lead settings */
await SB.blockSender({ email: 'rep@pitchvendor-sample.test' }, OFF);
const ls = await O.ev(async () => { try { window._setView('leads'); } catch (e) {} await new Promise(r => setTimeout(r, 1500)); try { window._gcLeadSettings && window._gcLeadSettings.open(); } catch (e) { return 'err ' + e.message; }
  await new Promise(r => setTimeout(r, 800)); const d = document.querySelector('[data-apf-blocked]'); if (!d) return null; d.open = true; d.dispatchEvent(new Event('toggle')); await new Promise(r => setTimeout(r, 1500)); return d.innerText; });
ok('11a. ⚙ Lead settings has "⛔ Blocked senders" (Admin / Office) listing the blocked e-mail', ls && /Blocked senders/.test(ls) && /rep@pitchvendor-sample\.test/.test(ls), ls);
await O.page().screenshot({ path: SHOTS + '/apprfast_blocked_senders.png' }).catch(() => {});
ok('11b. office: no pop-ups, no page errors', !O.dialogs.length && !errsOf(O).length, { d: O.dialogs.map(d => d.message), e: errsOf(O).slice(0, 5) });
await O.close();
/* a PM: no spam / block buttons */
const P = await H.computer('pm@grayco-cs.com', { build: BUILD, mobile: true, viewport: { width: 390, height: 844 } });
await H.signIn(P, 'pm@grayco-cs.com', 20000);
await H.waitFor(P, () => !!(window._crm && (window._crm.users || []).length >= 3 && window._gcApprFast), null, 90000);
await sleep(3000);
await P.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
await sleep(5000);
const pb = await P.ev(() => ({ spam: [...document.querySelectorAll('#gc-apx-mount button')].filter(b => /Spam — archive|Block sender/.test(b.textContent)).length, sw: document.documentElement.scrollWidth, w: window.innerWidth }));
ok('8g. a PM (phone) gets no 🚫 Spam / ⛔ Block sender buttons; no sideways scroll; no page errors', pb.spam === 0 && pb.sw <= pb.w + 1 && !errsOf(P).length && !P.dialogs.length, { pb, e: errsOf(P).slice(0, 3) });
await P.page().screenshot({ path: SHOTS + '/apprfast_pm_phone.png' }).catch(() => {});
await P.close();
ok('nothing went to a customer in the whole run (no e-mail, no text)', MAILS.length === 0 && SMS.filter(x => !/9015550(099|111|112)/.test(String(x.To || '').replace(/\D/g, ''))).length === 0, { m: MAILS.length, s: SMS.length });
const n = R.filter(Boolean).length; console.log('APPRFAST ' + n + '/' + R.length + ' in ' + Math.round((RealDate.now() - T0) / 1000) + ' s · shots: ' + SHOTS); process.exit(n === R.length ? 0 : 1);
