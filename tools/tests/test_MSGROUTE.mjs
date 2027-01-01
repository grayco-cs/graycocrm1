// test_MSGROUTE.mjs <build-dir> [shot-dir] — patch MSGROUTE in the browser (offline harness: made-up people and messages; msg-route
// answers from the real _lib/msgroute.js rules over the harness cloud; the bid portal, approvals, push / text / e-mail are recorded, nothing
// leaves this computer):
//   1. 💬 Messages as the owner: bid-site messages are filed under "🏗 Bid jobs" → "Bid: <title>" (a bid job linked to a CRM lead gets
//      📋 Open lead; the answer post goes with its question), not in 📥 Unsorted; a message with no job stays in Unsorted (Pick a job / Move)
//   2. ➡ Send to… on a bid question: people grouped by role with the job's people suggested first, a note → the estimator; the card says
//      "📍 With …" and "➡ Sent to … by …"; a re-send to the office is logged too; the cloud copy has routes[] (additive)
//   3. ↩ Reply on the bid question: Answer privately / 📣 to all bidders → the bid portal's reply path; "✓ Answered by"
//   4. a 📩 plan request: ✅ Mark sent → bid-hub planreq sent
//   5. a customer's text (Unsorted and in the job thread): ↩ Reply → ✅ Approvals only (nothing is texted)
//   6. the estimator's own 🔔 For you shows what was sent to him
//   7. roles: the office routes; a PM gets ↩ Reply but no ➡ Send to…
//   8. no page errors, no dialogs
import { pathToFileURL } from 'url';
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
const MR = require(path.join(build, 'netlify/functions/_lib/msgroute.js'));
const NP = require(path.join(build, 'netlify/functions/_lib/notifyprefs.js'));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = H.sleep;
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADM = mail('u-wesley'), NICK = mail('u-nick'), OFF = mail('u-office'), EST = mail('u-sbiffle'), PM = mail('u-pm');
const ago = h => new Date(Date.now() - h * 36e5).toISOString();
const parse = v => { if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return Array.isArray(v) ? v : []; };
const USERS = [
  { id: 'u1', name: 'Wesley Johnson', email: ADM, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Office Demo', email: OFF, role: 'Office Admin', title: 'office manager', active: true },
  { id: 'u4', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
  { id: 'u5', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }];
const MSGS = [
  { id: 'M_PR_A', pid: 'bidjob:jA', authorId: 'bidsite:s1', authorName: 'Demo Paint Co (bid site)', text: '📩 @Demo Estimator — Demo Paint Co (Manny · phone · e-mail) asked for plans on the bid portal job "Demo School Athletics": “Painting” Answer in 🏗 Bid portal → 📂 Manage', at: ago(30), source: 'bidsite', bidJobId: 'jA', planReqId: 'prA',
    sf: { kind: 'planreq', id: 'prA', userId: 's1', company: 'Demo Paint Co', jobTitle: 'Demo School Athletics' }, notify: [{ id: 'u4', e: EST, n: 'Demo Estimator', why: 'mention' }], tags: ['u4'] },
  { id: 'M_SF_Q', pid: 'bidjob:jB', authorId: 'bidsite:s2', authorName: 'Demo Builders LLC (sub portal)', text: '❓ @Demo PM @Wesley Johnson — Demo Builders LLC (Jay Demo) asked a question on the bid job "Demo Hunting Club": “What is the address of this location?”', at: ago(3), source: 'bidsite', bidJobId: 'jB',
    sf: { kind: 'question', id: 'qB', userId: 's2', company: 'Demo Builders LLC', jobTitle: 'Demo Hunting Club' }, notify: [{ id: 'u5', e: PM, n: 'Demo PM', why: 'mention' }, { id: 'u1', e: ADM, n: 'Wesley Johnson', why: 'mention' }], tags: ['u5', 'u1'] },
  { id: 'M_SFR_1', pid: 'bidjob:jB', authorId: 'u2', authorName: 'Nick Gray', authorEmail: NICK, text: '↩ Answered Demo Builders LLC (privately): 35.43 N, 90.92 W — no address yet', at: ago(2), source: 'bidsite-reply', sfReplyTo: 'M_SF_QOLD', tags: [], notify: [] },
  { id: 'M_SF_L', pid: 'L1', authorId: 'bidsite:s3', authorName: 'Demo Roofing (bid site)', text: '❓ @Demo Estimator — Demo Roofing asked a question on the bid job "Demo Lodge": “Is there a bond?”', at: ago(5), source: 'bidsite', bidJobId: 'jC',
    sf: { kind: 'question', id: 'qC', company: 'Demo Roofing', jobTitle: 'Demo Lodge' }, notify: [{ id: 'u4', e: EST, n: 'Demo Estimator', why: 'mention' }] },
  { id: 'M_NOJOB', pid: '', authorId: 'u2', authorName: 'Nick Gray', authorEmail: NICK, text: 'Old note saved without a job', at: ago(50), tags: [] },
  { id: 'SMS_U', pid: '', authorId: 'sms:9015550177', authorName: 'Text from (901) 555-0177', text: 'Do you do gutters?', at: ago(4), source: 'sms', channel: 'sms', dir: 'in', smsFrom: '+19015550177' },
  { id: 'SMS_P1', pid: 'P1', authorId: 'sms:9015550111', authorName: 'Text from (901) 555-0111', text: 'When does the crew start?', at: ago(1), source: 'sms', channel: 'sms', dir: 'in', smsFrom: '+19015550111' }];
function world(){
  H.resetCloud();
  H.cset('users', USERS);
  H.cset('projects', [{ id: 'P1', autoPO: 'C101', name: 'Demo Roof Job', client: 'Demo Client', clientPhone: '9015550111', address: '1 Demo St', pm: 'Demo PM', status: 'active', contractSigned: true, createdAt: ago(200), updatedAt: ago(5) }]);
  H.cset('leads', [{ id: 'L1', name: 'Demo Lodge', stage: 'Bidding', estimator: 'Demo Estimator', createdAt: ago(100), updatedAt: ago(5) }]);
  H.cset('gc_job_messages', JSON.stringify(MSGS));
  H.cset('gc_office_tasks', JSON.stringify([]));
}
/* msg-route: the real rules over the harness cloud */
const REC = { bidHub: [], approvals: [], notify: [], mail: [], texts: [] };
let ME = ADM;
const D = MR._D;
D.data = async () => ({ users: H.cget('users'), projects: H.cget('projects') });
D.crmData = D.data;
D.listRead = async k => parse(H.cget(k));
D.listUpdate = async (k, f) => { const r = f(parse(H.cget(k))); if (!r) return { ok: true, unchanged: true }; H.cset(k, JSON.stringify(r.list)); return { ok: true }; };
D.queueApproval = async x => { REC.approvals.push(x); return true; };
D.pmOf = () => ({ name: 'Demo PM', email: PM });
D.notify = async (who, b) => { REC.notify.push(b); return { ok: true, to: b.tags.map(e => ({ email: e, pushed: true, texted: true })) }; };
D.prefs = async () => NP.build({ people: {} }, { users: USERS, staff: [] }, [ADM, NICK]);
D.mail = async (to, subj) => { REC.mail.push({ to, subj }); return { ok: true }; };
D.paused = async () => false;
D.bidHub = async (ev, body) => { REC.bidHub.push(body); const post = body.op === 'subreply' ? { id: 'M_SFR_T' + REC.bidHub.length, pid: body.pid, authorId: 'u1', authorName: 'Wesley Johnson', text: '↩ Answered ' + body.company + (body.publish ? ' (to all bidders)' : ' (privately)') + ': ' + body.text, at: new Date().toISOString(), source: 'bidsite-reply', sfReplyTo: body.msgId } : null;
  if (post) { const l = parse(H.cget('gc_job_messages')); l.push(post); H.cset('gc_job_messages', JSON.stringify(l)); }
  return { status: 200, body: { ok: true, post } }; };
const WHO = e => { const a = H.ACCOUNTS[e]; return { ok: true, email: e, name: a.name, admin: a.role === 'admin', office: a.role === 'office' }; };
H.onFn('msg-route', async ({ body }) => {
  const r = body.op === 'route' ? await MR.route(WHO(ME), body) : await MR.reply(WHO(ME), body, {});
  return r.code ? { status: r.code, body: { ok: false, error: r.error } } : r;
});
H.onFn('texts', ({ query, body }) => { if (query.send) REC.texts.push(body); return { ok: true, ready: true, number: '(901) 555-0099', paused: false }; });

const CS = [];
async function open(email, opts){
  ME = email;
  const A = await H.computer(email, Object.assign({ build, viewport: { width: 1280, height: 900 } }, opts || {})); CS.push(A);
  A.ctx.on('page', p => { p.close().catch(() => {}); });
  await H.signIn(A, email, 20000);
  await H.waitFor(A, () => !!(window._crm && (window._crm.projects || []).length >= 1 && (window._crm.users || []).length >= 5 && window._gcMsgRoute && window._gcMsgUnsortedHtml && window._gcMsgUnsortedHtml.__mr), null, 90000);
  await sleep(4000);
  await A.ev(() => { window._setView('messages'); });
  await H.waitFor(A, () => !!document.querySelector('#gc-rp-msg .list'), null, 20000);
  await sleep(2500);
  return A;
}
const txt = (A, sel) => A.ev(sel => { const e = document.querySelector(sel); return e ? e.innerText.replace(/\s+/g, ' ') : ''; }, sel);
const card = id => '[data-mr-card="' + id + '"]';
const clickIn = (A, sel, re) => A.ev(([sel, re]) => { const root = document.querySelector(sel); if (!root) return false; const b = [...root.querySelectorAll('button')].find(x => new RegExp(re).test(x.innerText)); if (!b) return false; b.scrollIntoView({ block: 'center' }); b.click(); return true; }, [sel, re]);
const shot = async (A, sel, name) => {   /* deviceScaleFactor 2 (CDP), the card in the middle of the screen */
  if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true });
  const pg = A.page(), cdp = await A.ctx.newCDPSession(pg);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 2, mobile: false });
  await A.ev(sel => { const e = document.querySelector(sel); if (e) e.scrollIntoView({ block: 'center' }); }, sel); await sleep(500);
  await pg.screenshot({ path: path.join(SHOTS, name), fullPage: false });
  await cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {}); await cdp.detach().catch(() => {});
};

try {
  world();
  console.log('1. 💬 Messages as the owner');
  const A = await open(ADM);
  const un = await txt(A, '.gc-qa-unsorted'), bids = await txt(A, '.gcmr-bids');
  /* the Unsorted picker now lists leads too ("pick a job or lead"): the bid-site check reads the cards without the picker's options */
  const unCards = await A.ev(() => { const e = document.querySelector('.gc-qa-unsorted'); if (!e) return ''; const c = e.cloneNode(true); c.querySelectorAll('select, option, datalist').forEach(x => x.remove()); return c.textContent.replace(/\s+/g, ' '); });
  ok(/Unsorted — pick a job( or lead)? \(2\)/.test(un) && /Old note saved without a job/.test(un) && /Do you do gutters/.test(un), '📥 Unsorted keeps the 2 messages with no job (Pick a job / Move)', un.slice(0, 400));
  ok(!/Demo Hunting Club|Demo School|Demo Lodge|Answered Demo Builders/.test(unCards), 'bid-site messages are not in Unsorted', unCards.slice(0, 400));
  ok(/Bid jobs/.test(bids) && /Bid: Demo School Athletics ?›? \(1/.test(bids) && /Bid: Demo Hunting Club ?›? \(2/.test(bids) && /Bid: Demo Lodge ?›? \(1/.test(bids), '"🏗 Bid jobs": Bid: <title> threads (the question and its answer together)', bids.slice(0, 600));
  ok(await A.ev(() => !!document.querySelector('[data-mr-grp="j:jC"] [data-mr-act="lead"]') && !!document.querySelector('[data-mr-grp="j:jA"] [data-mr-act="bidopen"][data-mr-job="jA"]')), 'a bid job linked to a CRM lead has 📋 Open lead; each has 🏗 Open in Bid portal');
  ok(/For you \(\d\)/.test(await txt(A, '.gcjm-fy')), '🔔 For you still on top');
  const st0 = await A.ev(() => window._gcMsgRoute.state().groups);
  ok(st0.length === 3, 'three bid threads', st0);

  console.log('2. ➡ Send to…');
  ok(await clickIn(A, card('M_SF_Q'), '➡ Send to'), 'the bid question card has ➡ Send to…');
  await H.waitFor(A, () => !!document.querySelector('[data-mr-box="M_SF_Q"] select'), null, 5000);
  const opt = await A.ev(() => { const s = document.querySelector('[data-mr-box="M_SF_Q"] select'); return [...s.querySelectorAll('optgroup')].map(g => g.label + ': ' + [...g.querySelectorAll('option')].map(o => o.textContent).join(', ')); });
  ok(/^Suggested for this job: Demo PM — named on it, Wesley Johnson — named on it/.test(opt[0]) && opt.some(x => /^Estimators: Demo Estimator/.test(x)) && opt.some(x => /^Office: Office/.test(x)) && opt.some(x => /^Project managers: Demo PM/.test(x)) && opt.some(x => /^Admins & owners: .*Nick Gray.*Wesley Johnson/.test(x)), 'people grouped by role; the job\'s people suggested first', opt);
  await A.page().selectOption('[data-mr-box="M_SF_Q"] select', EST);
  await A.page().fill('[data-mr-box="M_SF_Q"] input[data-mr-f="note"]', 'Can you answer this one?');
  await sleep(1500);   /* a redraw keeps what was picked / typed */
  ok(await A.ev(() => document.querySelector('[data-mr-box="M_SF_Q"] select').value) === EST, 'the pick survives the page\'s redraw');
  await shot(A, '[data-mr-box="M_SF_Q"]', 'msgroute_send_to.png');
  await clickIn(A, '[data-mr-box="M_SF_Q"]', '➡ Send$');
  await H.waitFor(A, () => /With Demo Estimator/.test((document.querySelector('[data-mr-card="M_SF_Q"]') || {}).innerText || ''), null, 8000);
  const c1 = await txt(A, card('M_SF_Q'));
  ok(/📍 With Demo Estimator/.test(c1) && /Sent to Demo Estimator by Wesley Johnson/.test(c1) && /Can you answer this one/.test(c1), 'the card: "📍 With Demo Estimator" + "➡ Sent to Demo Estimator by Wesley Johnson · <time> — note"', c1);
  const cl = parse(H.cget('gc_job_messages')), q1 = cl.find(m => m.id === 'M_SF_Q'), post = cl.find(m => m.routeOf === 'M_SF_Q');
  ok(q1.routes.length === 1 && q1.text === MSGS[1].text && q1.pid === 'bidjob:jB' && post && post.notify[0].e === EST, 'the cloud: routes[] added (text / pid unchanged) + a post naming the estimator', { routes: q1.routes, post });
  ok(REC.notify.length === 1 && REC.mail.length === 1 && REC.mail[0].to === EST, 'his push / text and e-mail went through his settings');
  ok(parse(H.cget('gc_office_tasks')).some(t => t.kind === 'mention' && t.forUser === EST), 'his mention To-Do');
  await clickIn(A, card('M_SF_Q'), '➡ Send to');
  await H.waitFor(A, () => !!document.querySelector('[data-mr-box="M_SF_Q"] select'), null, 5000);
  await A.page().selectOption('[data-mr-box="M_SF_Q"] select', OFF);
  await clickIn(A, '[data-mr-box="M_SF_Q"]', '➡ Send$');
  await H.waitFor(A, () => /With Office/.test((document.querySelector('[data-mr-card="M_SF_Q"]') || {}).innerText || ''), null, 8000);
  const c2 = await txt(A, card('M_SF_Q'));
  ok(/With Office/.test(c2) && /Sent to Demo Estimator/.test(c2) && /Sent to Office/.test(c2), 're-sent to the office: both are logged', c2);

  console.log('3. ↩ Reply on the bid question');
  ok(await clickIn(A, card('M_SF_Q'), '↩ Reply'), '↩ Reply opens the box');
  await H.waitFor(A, () => !!document.querySelector('[data-mr-box="M_SF_Q"] textarea'), null, 5000);
  const bx = await txt(A, '[data-mr-box="M_SF_Q"]');
  ok(/Answer Demo Builders LLC's question/.test(bx) && /Answer privately/.test(bx) && /Answer to all bidders/.test(bx) && /Open the job's Q&A/.test(bx), 'privately or 📣 to all bidders (as the bid portal offers) + 📂 the job\'s Q&A', bx);
  await A.page().fill('[data-mr-box="M_SF_Q"] textarea', 'It has no street address yet — 35.43 N, 90.92 W.');
  await sleep(1300);
  await shot(A, '[data-mr-box="M_SF_Q"]', 'msgroute_reply_bid.png');
  await clickIn(A, '[data-mr-box="M_SF_Q"]', 'Answer privately');
  await H.waitFor(A, () => /Answered by/.test((document.querySelector('[data-mr-card="M_SF_Q"]') || {}).innerText || ''), null, 8000);
  const b1 = REC.bidHub[0] || {};
  ok(b1.op === 'subreply' && b1.kind === 'question' && b1.id === 'qB' && b1.publish === false && b1.pid === 'bidjob:jB' && b1.msgId === 'M_SF_Q', 'answered through the bid portal\'s reply path (privately)', b1);
  ok(/✓ Answered by Wesley Johnson/.test(await txt(A, card('M_SF_Q'))) && parse(H.cget('gc_job_messages')).find(m => m.id === 'M_SF_Q').answeredBy === 'Wesley Johnson', 'the item is marked answered');
  const g1 = await H.waitFor(A, () => { const e = document.querySelector('[data-mr-grp="j:jB"]'); return e && /Answered Demo Builders LLC \(privately\): It has no street address/.test(e.innerText) ? 1 : 0; }, null, 10000);
  ok(!!g1, 'the answer shows in the bid thread');

  console.log('4. 📩 plan request');
  await clickIn(A, card('M_PR_A'), '↩ Reply');
  await H.waitFor(A, () => !!document.querySelector('[data-mr-box="M_PR_A"] textarea'), null, 5000);
  ok(/Mark sent/.test(await txt(A, '[data-mr-box="M_PR_A"]')) && /Reply to Demo Paint Co/.test(await txt(A, '[data-mr-box="M_PR_A"]')), '↩ Reply to the sub / ✅ Mark sent');
  await clickIn(A, '[data-mr-box="M_PR_A"]', 'Mark sent');
  await H.waitFor(A, () => /Answered by/.test((document.querySelector('[data-mr-card="M_PR_A"]') || {}).innerText || ''), null, 8000);
  ok(REC.bidHub.some(b => b.op === 'planreq' && b.id === 'prA' && b.act === 'sent'), '✅ Mark sent → the bid portal\'s plan-request action', REC.bidHub);

  console.log('5. a customer\'s text → ✅ Approvals only');
  await A.ev(() => window._gcMsgRoute.decorate());
  ok(await A.ev(() => { const r = [...document.querySelectorAll('.gc-qa-urow')].find(x => /gutters/.test(x.innerText)); return !!(r && r.querySelector('[data-mr-act="reply"]') && r.querySelector('[data-mr-act="route"]') && r.querySelector('[data-qa-move]')); }), 'the Unsorted text has ↩ Reply + ➡ Send to… next to Pick a job / Move');
  await A.ev(() => { const r = [...document.querySelectorAll('.gc-qa-urow')].find(x => /gutters/.test(x.innerText)); r.querySelector('[data-mr-act="reply"]').click(); });
  await H.waitFor(A, () => !!document.querySelector('[data-mr-box="SMS_U"] textarea'), null, 5000);
  ok(/wait on ✅ Approvals/.test(await txt(A, '[data-mr-box="SMS_U"]')), 'it says customer replies wait on ✅ Approvals');
  await A.page().fill('[data-mr-box="SMS_U"] textarea', 'Yes we do — can we come look Tuesday?');
  await clickIn(A, '[data-mr-box="SMS_U"]', 'Send to ✅ Approvals');
  await H.waitFor(A, () => !document.querySelector('[data-mr-box="SMS_U"]'), null, 8000);
  for (let i = 0; i < 20 && !REC.approvals.length; i++) await sleep(300);
  const ap = REC.approvals[0] || {}; if (!ap.kind) console.log('    box:', await txt(A, '[data-mr-box="SMS_U"]'));
  ok(ap.kind === 'msg_reply' && ap.channel === 'sms' && ap.to === '9015550177' && /Tuesday/.test(ap.html) && REC.texts.length === 0, 'an approvals item (sms), nothing texted', { ap, texts: REC.texts.length });
  await sleep(2600);
  ok(/Unsorted — pick a job( or lead)? \(2\)/.test(await txt(A, '.gc-qa-unsorted')) && /🛡 Reply by Wesley Johnson waits on ✅ Approvals/.test(await A.ev(() => ([...document.querySelectorAll('.gc-qa-urow')].find(x => /gutters/.test(x.innerText)) || {}).innerText || '')), 'the reply note is on the text\'s card (not a new Unsorted item): "🛡 Reply by … waits on ✅ Approvals"');
  /* the job thread: a customer text bubble has ↩ Reply too */
  await A.ev(() => window._gcOpenJobMessages('P1'));
  await H.waitFor(A, () => !!document.querySelector('#_gcJobMsgOv [data-mr-bar="SMS_P1"] [data-mr-act="reply"]'), null, 8000);
  await A.ev(() => document.querySelector('#_gcJobMsgOv [data-mr-bar="SMS_P1"] [data-mr-act="reply"]').click());
  await H.waitFor(A, () => !!document.querySelector('#_gcJobMsgOv [data-mr-box="SMS_P1"] textarea'), null, 5000);
  await A.page().fill('#_gcJobMsgOv [data-mr-box="SMS_P1"] textarea', 'Monday at 8');
  await A.ev(() => [...document.querySelectorAll('#_gcJobMsgOv [data-mr-box="SMS_P1"] button')].find(b => /Approvals/.test(b.innerText)).click());
  await H.waitFor(A, () => !document.querySelector('#_gcJobMsgOv [data-mr-box="SMS_P1"]'), null, 8000);
  ok(REC.approvals.length === 2 && REC.approvals[1].pid === 'P1' && REC.approvals[1].to === '9015550111' && REC.texts.length === 0, 'the job thread: ↩ Reply on the customer\'s text → ✅ Approvals (the job, its PM), nothing texted', REC.approvals[1]);
  await A.ev(() => { const o = document.getElementById('_gcJobMsgOv'); if (o) o.remove(); });
  ok(A.errs.length === 0 && A.dialogs.length === 0, 'no page errors, no dialogs (owner)', { errs: A.errs.slice(0, 3), d: A.dialogs });

  console.log('6. the estimator\'s 🔔 For you');
  const E = await open(EST);
  const fy = await H.waitFor(E, () => { const e = document.querySelector('#gc-rp-msg .gcjm-fy'); return e && /sent this to @Demo Estimator/.test(e.innerText) ? e.innerText.replace(/\s+/g, ' ') : ''; }, null, 20000);
  ok(/Wesley Johnson @mentioned you on .*sent this to @Demo Estimator: Can you answer this one/.test(fy), 'what was sent to him is in his 🔔 For you', fy);
  ok(!(await E.ev(() => !!document.querySelector('[data-mr-act="route"]'))) && await E.ev(() => !!document.querySelector('.gcmr-bids [data-mr-act="reply"]')), 'an estimator: ↩ Reply, no ➡ Send to…');

  console.log('7. roles');
  const O = await open(OFF);
  ok(await O.ev(() => !!document.querySelector('[data-mr-card="M_SF_L"] [data-mr-act="route"]')), 'the office has ➡ Send to…');
  const P = await open(PM);
  ok(await P.ev(() => !document.querySelector('[data-mr-act="route"]')), 'a PM has no ➡ Send to…');
  ME = PM;
  const r403 = await P.ev(() => fetch('/.netlify/functions/msg-route', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'route', msgId: 'M_SF_L', to: 'x' }) }).then(r => r.status));
  ok(r403 === 403, 'the server refuses a PM\'s route too', r403);
  for (const C of [E, O, P]) ok(C.errs.length === 0 && C.dialogs.length === 0, 'no page errors, no dialogs', C.errs.slice(0, 3));
} catch (e) { fail++; console.log('  ✗ FAIL crashed', e && e.stack); }
for (const C of CS) await C.close().catch(() => {});
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
