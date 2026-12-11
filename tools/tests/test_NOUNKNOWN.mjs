// test_NOUNKNOWN.mjs <build-dir> [shot-png] — patch NOUNKNOWN (owner 12/10: the bid site's staff 💬 Messages list showed
// "Unknown · 1 msg · 15h ago" — "No one should be unknown. Why does it say that?"). Made-up people only; nothing leaves this computer.
//   A. /threadwho-core.js — every label path, best first: a matched contact (bid-site account by id; customer / sub + its contacts /
//      vendor / staff / lead on the 10-digit phone in any format or the e-mail, any case) → caller ID / sender name → "(901) 555-0123"
//      / the e-mail → the channel ("Web form", "Voicemail", …); never "Unknown", "Someone", "Anonymous", "Wireless caller"
//   B. _lib/threadwho.js annotate — the root cause: an account that has not confirmed its e-mail (left out of the staff users list)
//      and a deleted account (only its 'acctarch' copy is left) are still named; the CRM is read only when an account has no name
//   C. the REAL subportal.js (in-memory Supabase): an admin's messages carry threadWho; a staff save never stores it; a sub's own
//      load has none
//   D. the BUILT bid site, staff, a job's 💬 Messages: every thread named (no "Unknown"); "➕ Link to…" only on threads that are not
//      a known contact, and it opens 🔨 Approved Subs; a sub's view unchanged
//   E. the CRM 💬 Messages → 📥 Unsorted: a nameless bid-site message and a text from a number named by its customer record
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const SHOT = process.argv[3] || '';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const BAD = /\b(unknown|someone)\b/i;

/* ═══ A. the shared rules ═══ */
const TW = require(path.join(BUILD, 'threadwho-core.js'));
const SRC = {
  accounts: [{ id: 'acc1', role: 'sub', company: 'Demo Bidsite Framing', name: 'Al Demo', phone: '901-555-0101', email: 'al@demoframing.test' }],
  subs: [{ id: 's1', name: 'Demo Earthworks LLC', phone: '(901) 555-0102', contacts: [{ name: 'Pat Foreman', phone: '+1 901 555 0103', email: 'Pat@DemoEarth.test' }] }],
  vendors: [{ id: 'v1', name: 'Demo Lumber Yard', email: 'orders@demolumber.test', isSub: false }, { id: 's2', company: 'Demo Vendor-Sub Paint', cell: '901.555.0104', isSub: true }],
  customers: [{ id: 'c1', name: 'Dana Customer', phone: '19015550105', altEmail: 'dana@home.test' }],
  staff: [{ id: 'u1', name: 'Demo Office', email: 'office@grayco-cs.com', cell: '9015550106' }],
  leads: [{ id: 'l1', name: '', contact: { name: 'Lee Lead', phone: '901 555 0107' } }, { id: 'l2', name: 'Gone Lead', phone: '9015550199', deleted: true }],
};
const IX = TW.index(SRC);
const L = t => TW.resolve(t, IX);
ok('A1 ph10 / fmtPhone: "+1 (901) 555-0123", "19015550123", "901.555.0123" → 9015550123 → "(901) 555-0123"', TW.ph10('+1 (901) 555-0123') === '9015550123' && TW.ph10('19015550123') === '9015550123' && TW.ph10('901.555.0123') === '9015550123' && TW.fmtPhone('19015550123') === '(901) 555-0123' && TW.ph10('555-0123') === '');
ok('A2 1. a bid-site account by its id', L({ id: 'acc1' }).label === 'Demo Bidsite Framing' && L({ id: 'acc1' }).matched === true, L({ id: 'acc1' }));
ok('A3 1. a sub on its phone written another way ("+1 901-555-0102" vs "(901) 555-0102")', L({ phone: '+1 901-555-0102' }).label === 'Demo Earthworks LLC' && L({ phone: '+1 901-555-0102' }).kind === 'sub');
ok('A4 1. a SUB CONTACT\'s phone (the root-cause kind: a contact\'s number was never searched) → "company (contact)"', L({ phone: '9015550103' }).label === 'Demo Earthworks LLC (Pat Foreman)' && L({ phone: '9015550103' }).matched, L({ phone: '9015550103' }));
ok('A5 1. a sub contact\'s e-mail, any case', L({ email: 'pat@demoearth.TEST' }).label === 'Demo Earthworks LLC (Pat Foreman)');
ok('A6 1. a vendor by e-mail; a vendors-list record marked isSub is a sub', L({ email: 'Orders@DemoLumber.test' }).label === 'Demo Lumber Yard' && L({ email: 'orders@demolumber.test' }).kind === 'vendor' && L({ phone: '9015550104' }).kind === 'sub');
ok('A7 1. a customer by phone ("1901…") and by a second e-mail field', L({ phone: '(901) 555-0105' }).label === 'Dana Customer' && L({ email: 'DANA@home.test' }).label === 'Dana Customer');
ok('A8 1. staff by cell; a lead by its contact\'s phone; a deleted lead is not a match', L({ phone: '901-555-0106' }).label === 'Demo Office' && L({ phone: '9015550107' }).label === 'Lee Lead' && L({ phone: '9015550199' }).matched === false);
ok('A9 2. not a contact: the caller ID / sender name', L({ phone: '9015550150', name: 'JOHN Q CALLER' }).label === 'JOHN Q CALLER' && L({ phone: '9015550150', name: 'JOHN Q CALLER' }).matched === false);
ok('A10 2. "Unknown", "WIRELESS CALLER", "Anonymous", "Someone", a number as a name are not names', ['Unknown', 'WIRELESS CALLER', 'Anonymous', 'Someone', '📱 9015550150', ' (bid site)', 'unknown@x'].every(n => L({ phone: '9015550150', name: n }).label === '(901) 555-0150'), ['Unknown', 'WIRELESS CALLER'].map(n => L({ phone: '9015550150', name: n })));
ok('A11 3. the phone, formatted "(901) 555-0123"; else the e-mail', L({ phone: '+19015550123' }).label === '(901) 555-0123' && L({ email: 'New.Person@Mail.test' }).label === 'new.person@mail.test');
ok('A12 4. the channel: Web form / Voicemail / Text message / E-mail / Phone call / Sub portal message; else "Message"',
  L({ channel: 'webform' }).label === 'Web form' && L({ channel: 'voicemail' }).label === 'Voicemail' && L({ channel: 'sms' }).label === 'Text message' && L({ channel: 'email' }).label === 'E-mail' && L({ channel: 'callrail' }).label === 'Phone call' && L({ channel: 'subportal' }).label === 'Sub portal message' && L({}).label === 'Message');
const every = [{}, { id: 'nope' }, { name: 'Unknown' }, { phone: 'x' }, { email: 'no' }, { channel: 'zzz' }].map(L).map(r => r.label);
ok('A13 no input ever gives "Unknown" / "Someone" / an empty label', every.every(x => x && !BAD.test(x)), every);
ok('A14 the core never throws on junk records', (() => { try { TW.index({ customers: [null, 5, 'x', { phone: 9015550111 }], subs: [{ contacts: [null, 'x'] }], leads: [{}] }); return true; } catch (e) { return false; } })());

/* ═══ B. _lib/threadwho.js — the server's annotation (the root cause) ═══ */
const THW = require(path.join(BUILD, 'netlify/functions/_lib/threadwho.js'));
const msg = (id, key, sub, extra) => Object.assign({ id, jobId: 'J1', at: ago(15), body: 'demo', readBy: [] }, sub ? { senderId: key, senderRole: 'sub', recipientSubId: null } : { senderId: 'st_own', senderRole: 'admin', senderName: 'Demo Owner', senderCompany: 'GrayCo Construction Services', recipientSubId: key }, extra || {});
const USERS_B = [
  { id: 'st_own', role: 'admin', email: 'owner@grayco-cs.com', name: 'Demo Owner', company: 'GrayCo Construction Services' },
  { id: 'u_ok', role: 'sub', approved: true, email: 'ok@demo.test', company: 'Demo Earthworks LLC', name: 'Ed Demo', emailVerifiedAt: ago(500) },
  { id: 'u_unc', role: 'sub', approved: false, email: 'unc@demo.test', company: 'Demo Unconfirmed Paving', name: 'Una Demo', emailUnverified: true },
  { id: 'u_noname', role: 'sub', approved: true, email: '', phone: '+1 (901) 555-0142', company: '', name: '' }];
const ARCH_B = [{ id: 'u_del.k1', profileId: 'u_del', role: 'sub', company: 'Demo Gone Roofing', archivedAt: ago(40) }];
let crmReads = 0;
const depsB = (users, arch, crm) => ({ users: async () => users, arch: async () => arch, crm: async () => { crmReads++; return crm; } });
const CRM_B = { subs: [{ id: 'cs1', name: 'Demo CRM Concrete', contacts: [{ name: 'Pat Demo', phone: '901-555-0142' }] }], vendors: [], customers: [], users: [], leads: [] };
const MB = [msg('m1', 'u_ok', true), msg('m2', 'u_unc', false), msg('m3', 'u_del', false), msg('m4', 'u_x', true, { senderCompany: 'Demo Sender Co', senderName: 'Sid' }), msg('m5', 'u_none', false), msg('m6', 'u_noname', false)];
const outB = await THW.annotate(MB, depsB(USERS_B, ARCH_B, CRM_B));
const tw = id => (outB.find(m => m.id === id) || {}).threadWho || {};
ok('B1 a confirmed account: its company', tw('m1').label === 'Demo Earthworks LLC' && tw('m1').matched === true, tw('m1'));
ok('B2 ROOT CAUSE — an account that has not confirmed its e-mail (left off the staff list) is named, with a note', tw('m2').label === 'Demo Unconfirmed Paving' && tw('m2').matched && /not confirmed/.test(tw('m2').note), tw('m2'));
ok('B3 ROOT CAUSE — a deleted account: named from its archived copy ("account deleted")', tw('m3').label === 'Demo Gone Roofing' && /deleted/.test(tw('m3').note), tw('m3'));
ok('B4 no account at all: the sender\'s own company on the message (not matched)', tw('m4').label === 'Demo Sender Co' && tw('m4').matched === false, tw('m4'));
ok('B5 nothing known: "Sub portal message" (not matched) — never "Unknown"', tw('m5').label === 'Sub portal message' && tw('m5').matched === false, tw('m5'));
ok('B6 an account with no name: the CRM sub contact on its phone ("+1 (901) 555-0142" = "901-555-0142")', tw('m6').label === 'Demo CRM Concrete (Pat Demo)' && tw('m6').matched, tw('m6'));
ok('B7 the CRM lists were read once (only because some thread had no account name)', crmReads === 1, crmReads);
crmReads = 0; await THW.annotate([msg('n1', 'u_ok', true), msg('n2', 'u_unc', false)], depsB(USERS_B, ARCH_B, CRM_B));
ok('B8 every thread named by its account → the CRM is not read', crmReads === 0, crmReads);
ok('B9 the messages are copies (the input list is unchanged)', !MB[0].threadWho && outB.length === MB.length);
const outB2 = await THW.annotate(MB, { users: async () => { throw new Error('down'); }, arch: async () => { throw new Error('down'); }, crm: async () => { throw new Error('down'); } });
ok('B10 everything unreadable: still a label for every thread, none "Unknown"', outB2.every(m => m.threadWho && m.threadWho.label && !BAD.test(m.threadWho.label)), outB2.map(m => m.threadWho));

/* ═══ C + D. the real functions, the built bid site ═══ */
const W = await import('./qaa_world.mjs');
const { DB, ACC, putRow, rowData } = W;
W.install();
const F = W.fns(BUILD);
const OWN = 'owner@grayco-cs.com', SUB = 'ed@demoearth.test';
W.H.ACCOUNTS[OWN] = { id: 'u-owner', name: 'Demo Owner', role: 'admin' };
W.H.resetCloud();
W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
W.H.cset('vendors', [{ id: 'cs1', name: 'Demo CRM Concrete', isSub: true, contacts: [{ name: 'Pat Demo', phone: '901-555-0142' }] }]);
W.H.cset('customers', [{ id: 'c1', name: 'Dana Customer', phone: '9015550177' }]);
W.H.cset('projects', [{ id: 'P1', autoPO: 'C101', name: 'Demo Roof Job', client: 'Dana Customer', address: '1 Demo St', pm: 'Demo Owner', status: 'active', createdAt: ago(200), updatedAt: ago(5) }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Owner-Pass-1', id: 'auth-st_own' };
putRow('users', 'u_ok', { id: 'u_ok', role: 'sub', approved: true, email: SUB, name: 'Ed Demo', company: 'Demo Earthworks LLC', trades: ['Site work'], authUserId: 'auth-sub', emailVerifiedAt: ago(500) }, { user_id: 'u_ok', email: SUB });
ACC[SUB] = { pw: 'Sub-Pass-123', id: 'auth-sub' };
putRow('users', 'u_unc', { id: 'u_unc', role: 'sub', approved: false, email: 'una@demopave.test', name: 'Una Demo', company: 'Demo Unconfirmed Paving', emailUnverified: true, emailVerify: { hash: 'x', exp: DAY(2) } }, { user_id: 'u_unc', email: 'una@demopave.test' });
putRow('users', 'u_noname', { id: 'u_noname', role: 'sub', approved: true, email: 'nn@demo.test', phone: '+1 (901) 555-0142', name: '', company: '', emailVerifiedAt: ago(500) }, { user_id: 'u_noname', email: 'nn@demo.test' });
putRow('acctarch', 'u_del.k1', { id: 'u_del.k1', profileId: 'u_del', role: 'sub', company: 'Demo Gone Roofing', name: 'Gil Demo', archivedAt: ago(40) }, {});
putRow('jobs', 'J1', { id: 'J1', title: 'Demo Thread Job', address: '1 Demo St, Demo TN', status: 'open', visibility: 'public', draft: false, tradesSought: 'Site work', bidDueDate: DAY(6), pmId: 'st_own', estimatorId: 'st_own', postedAt: ago(100), postedBy: OWN, createdAt: ago(100), updatedAt: ago(50) }, { job_id: 'J1' });
putRow('invites', 'I1', { id: 'I1', jobId: 'J1', email: SUB }, { job_id: 'J1', email: SUB });
const MD = [msg('m1', 'u_ok', true, { senderName: 'Ed Demo', senderCompany: 'Demo Earthworks LLC', at: ago(20), readBy: ['u_ok'] }), msg('m2', 'u_unc', false, { at: ago(15.2) }), msg('m3', 'u_del', false, { at: ago(16) }),
  msg('m4', 'u_x', true, { senderCompany: 'Demo Sender Co', senderName: 'Sid', at: ago(17) }), msg('m5', 'u_none', false, { at: ago(18) }), msg('m6', 'u_noname', false, { at: ago(19) })];
MD.forEach(m => putRow('messages', m.id, m, { job_id: 'J1', user_id: m.senderRole === 'sub' ? m.senderId : m.recipientSubId }));

/* C. the real subportal.js, straight */
const call = async (email, body) => { const tok = 't-c' + Math.random().toString(36).slice(2, 8); W.TOK[tok] = email;
  const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, queryStringParameters: {}, body: JSON.stringify(body), path: '/.netlify/functions/subportal' });
  let j = null; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
try {
  const g = await call(OWN, { action: 'load', keys: ['messages'] });
  const list = (g.j && g.j.data && g.j.data.messages) || [];
  const lw = id => ((list.find(m => m.id === id) || {}).threadWho || {}).label;
  ok('C1 an admin\'s messages load: every message has threadWho (unconfirmed / deleted / sender / CRM contact / channel)', list.length === 6 && lw('m2') === 'Demo Unconfirmed Paving' && lw('m3') === 'Demo Gone Roofing' && lw('m4') === 'Demo Sender Co' && lw('m5') === 'Sub portal message' && lw('m6') === 'Demo CRM Concrete (Pat Demo)' && lw('m1') === 'Demo Earthworks LLC', { code: g.code, keys: g.j && Object.keys(g.j), list: list.map(m => [m.id, m.threadWho]) });
  const m2 = list.find(m => m.id === 'm2');
  if (m2) await call(OWN, { action: 'save', key: 'messages', upsert: [Object.assign({}, m2, { readBy: ['st_own'] })], del: [] });
  const saved = rowData('messages/m2');
  ok('C2 a staff save never stores threadWho (worked out on each load)', saved && !('threadWho' in saved), saved);
  const gs = await call(SUB, { action: 'load', keys: ['messages'] });
  const sl = (gs.j && gs.j.data && gs.j.data.messages) || null;
  ok('C3 a sub\'s own messages load: no threadWho (staff only)', Array.isArray(sl) && sl.every(m => !m.threadWho), { code: gs.code, sl });
} catch (e) { ok('C ran', false, String(e && e.stack || e).slice(0, 900)); }

const PW = require(path.join('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'));
const errs = []; let dialogs = 0;
async function newPage(ctx, tag){ const p = await ctx.newPage(); p.on('pageerror', e => errs.push(tag + ': ' + String(e.message).slice(0, 200))); p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); }); await p.goto('https://bids.test/'); return p; }
const C = await W.H.computer(OWN, { build: BUILD });
let bidShot = null;
try {
  const ctx = await W.bidsCtx(C.b, BUILD, F, 'desktop', { deviceScaleFactor: 2, viewport: { width: 1180, height: 860 } });
  const A = await newPage(ctx, 'staff');
  await W.bidsLogin(A, OWN, 'Owner-Pass-1');
  await until(() => A.evaluate(() => [...document.querySelectorAll('h3')].some(h => /Demo Thread Job/.test(h.textContent))), 30000);
  await A.evaluate(() => { const h = [...document.querySelectorAll('h3')].find(h => /Demo Thread Job/.test(h.textContent)); (h.closest('[role=button],button,a,div[style*="cursor"]') || h).click(); });
  await until(() => A.evaluate(() => document.querySelectorAll('[data-tw-label]').length >= 6), 30000);
  const rows = await A.evaluate(() => [...document.querySelectorAll('[data-tw-label]')].map(e => ({ t: e.textContent.trim(), m: e.getAttribute('data-tw-label'), sub: (e.closest('button') || e).innerText.replace(/\s+/g, ' ') })));
  const names = rows.map(r => r.t);
  ok('D1 staff, the job\'s 💬 Messages: six threads, none "Unknown"', rows.length === 6 && !rows.some(r => BAD.test(r.sub)), rows);
  ok('D2 the names: the account, the unconfirmed sign-up, the deleted account, the sender\'s company, the CRM contact, "Sub portal message"',
    ['Demo Earthworks LLC', 'Demo Unconfirmed Paving', 'Demo Gone Roofing', 'Demo Sender Co', 'Demo CRM Concrete (Pat Demo)', 'Sub portal message'].every(n => names.includes(n)), names);
  ok('D3 the row still says "N msg · <time> ago"', rows.every(r => /1 msg · \d+h ago/.test(r.sub)), rows.map(r => r.sub));
  const open = async n => { await A.evaluate(n => { const e = [...document.querySelectorAll('[data-tw-label]')].find(x => x.textContent.trim() === n); e.closest('button').click(); }, n); await sleep(300);
    return A.evaluate(() => { const h = document.querySelector('[data-tw-head]'); return h ? { t: h.innerText.replace(/\s+/g, ' '), link: !!h.querySelector('[data-tw-link]') } : null; }); };
  const hUnc = await open('Demo Unconfirmed Paving'), hSend = await open('Demo Sender Co'), hNone = await open('Sub portal message'), hOk = await open('Demo Earthworks LLC');
  ok('D4 thread header: the unconfirmed sign-up is a known account — its name + "sign-up e-mail not confirmed yet", no ➕', hUnc && /Demo Unconfirmed Paving/.test(hUnc.t) && /not confirmed/.test(hUnc.t) && !hUnc.link, hUnc);
  ok('D5 a thread that is not a known contact (sender name only / nothing): "➕ Link to…"', hSend && hSend.link && hNone && hNone.link && /Link to/.test(hNone.t), { hSend, hNone });
  ok('D6 a known account: no ➕ Link to…', hOk && !hOk.link, hOk);
  await open('Sub portal message');
  bidShot = await A.screenshot({ clip: await A.evaluate(() => { const h = document.querySelector('[data-tw-head]'); const c = h.closest('[id],div'); const r = (h.parentElement.parentElement.parentElement).getBoundingClientRect(); window.scrollBy(0, r.top - 20); const r2 = h.parentElement.parentElement.parentElement.getBoundingClientRect(); return { x: Math.max(0, r2.x - 10), y: Math.max(0, r2.y - 10), width: Math.min(1160, r2.width + 20), height: Math.min(820, r2.height + 20) }; }) });
  await A.click('[data-tw-link]');
  const went = await until(() => A.evaluate(() => /Approved Subs/.test(document.body.innerText) && !document.querySelector('[data-tw-head]')), 8000);
  ok('D7 ➕ Link to… opens 🔨 Approved Subs (the bid site\'s own list) — no popup', !!went && dialogs === 0);
  await ctx.close();
  const ctx2 = await W.bidsCtx(C.b, BUILD, F, 'desktop');
  const P = await newPage(ctx2, 'sub');
  await W.bidsLogin(P, SUB, 'Sub-Pass-123');
  await until(() => P.evaluate(() => [...document.querySelectorAll('h3')].some(h => /Demo Thread Job/.test(h.textContent))), 30000);
  await P.evaluate(() => { const h = [...document.querySelectorAll('h3')].find(h => /Demo Thread Job/.test(h.textContent)); (h.closest('[role=button],button,a,div[style*="cursor"]') || h).click(); });
  await until(() => P.evaluate(() => /Messages/.test(document.body.innerText)), 15000); await sleep(800);
  ok('D8 a sub\'s job page: their own thread, no thread list / ➕ Link to…', await P.evaluate(() => !document.querySelector('[data-tw-label],[data-tw-head],[data-tw-link]')));
  await ctx2.close();
} catch (e) { ok('D ran', false, String(e && e.stack || e).slice(0, 900)); }

/* ═══ E. the CRM 💬 Messages → 📥 Unsorted ═══ */
try {
  W.H.cset('gc_job_messages', JSON.stringify([
    { id: 'BS0', pid: '', authorId: 'bidsite:u_x', authorName: ' (bid site)', text: 'Demo nameless bid-site note', at: ago(15), source: 'bidsite', tags: [] },
    { id: 'SMS0', pid: '', authorId: 'sms:9015550177', authorName: '📱 (901) 555-0177 (text)', text: 'Demo text from a customer', at: ago(14), source: 'sms', channel: 'sms', dir: 'in', smsFrom: '+19015550177' },
    { id: 'SMS1', pid: '', authorId: 'sms:9015550188', authorName: '', text: 'Demo text from a stranger', at: ago(13), source: 'sms', channel: 'sms', dir: 'in', smsFrom: '+1 901 555 0188' },
    { id: 'N0', pid: '', authorId: 'x', authorName: 'Demo Real Name', text: 'Demo named note', at: ago(12), tags: [] }]));
  await W.wireCrm(C, BUILD, F);
  ok('E0 the owner signs in to the CRM', await W.H.signIn(C, OWN, 60000));
  await until(() => C.ev(() => !!(window._gcMsgWho && window._gcThreadWho && window._gcMsgUnsortedHtml && window._crm && (window._crm.customers || []).length && (window._crm.projects || []).length)), 90000);
  await C.ev(() => window._setView('messages'));
  await until(() => C.ev(() => !!document.querySelector('#gc-rp-msg .gc-qa-unsorted')), 30000);
  const un = await C.ev(() => [...document.querySelectorAll('#gc-rp-msg .gc-qa-urow b')].map(b => b.textContent.trim()));
  ok('E1 📥 Unsorted: no "Unknown" / "Someone"', un.length >= 4 && !un.some(x => BAD.test(x)), { un, dbg: await C.ev(() => ({ ls: (localStorage.getItem('gc_job_messages') || '').length, uns: (window._gcMsgUnsorted ? window._gcMsgUnsorted().length : -1), co: window._gcCo && window._gcCo.filter && window._gcCo.filter(), html: (document.querySelector('#gc-rp-msg') || {}).innerText.slice(0, 300) })) });
  ok('E2 a nameless bid-site message → "Bid site message"; a real name stays as it was', un.includes('Bid site message') && un.includes('Demo Real Name'), un);
  ok('E3 a text whose number is a customer\'s ("+1…" vs 10 digits) → the customer\'s name (text)', un.includes('Dana Customer (text)'), un);
  ok('E4 a text from a number nobody has → "(901) 555-0188"; its ➕ Make a lead is still there', un.includes('(901) 555-0188') && await C.ev(() => !!document.querySelector('[data-qa-mklead="SMS1"]')), un);
  ok('E5 no page errors in the CRM', !(C.errs || []).length, C.errs);
} catch (e) { ok('E ran', false, String(e && e.stack || e).slice(0, 900)); }

try { if (SHOT && bidShot) { fs.mkdirSync(path.dirname(SHOT), { recursive: true }); fs.writeFileSync(SHOT, bidShot); } } catch (e) {}
ok('Z1 no page errors (bid site)', errs.length === 0, errs);
ok('Z2 no dialogs', dialogs === 0, dialogs);
await C.close();
const n = R.filter(Boolean).length; console.log('\nNOUNKNOWN ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
