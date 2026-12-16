// test_DENYNOTE.mjs <build-dir> [shot-dir] — patch DENYNOTE (owner 12/3: "if i deny a coi on approvals because i cant read it make sure when
// sub gets on their portal they get notified that i denied please enter manually or send a more clean picture or document").
// Offline: the REAL sub-doc-read.js / subportal.js / portal-access.js on qaa_world's in-memory Supabase (+ the portal tables here), the CRM
// (offline harness), the built bid site (subportal/) and the sub portal (portal.html) in Chromium. Made-up people and papers only; the
// e-mail is captured, nothing leaves this computer.
//   A. node: the words (e-mail / text), the notice rules (any source; a newer paper / typed entry / GrayCo's confirm ends it; the same file
//      filed again does not), the hand-entry checks
//   B. the CRM: ✕ Deny → "Can't read it" first (one tap), W-9 picks; the sub is e-mailed the reason + "Sign in to your GrayCo portal …"
//   C. the bid site (desktop + phone): the banner (both papers, both buttons), seen once; another sub sees nothing; 📷 Upload a clearer copy
//      opens My Documents' upload for that paper → saved → that banner is gone and the paper goes to the CRM (a 'paper' event = the approval)
//   D. the sub portal (phone + desktop): the banner (the W-9 still), 📷 opens Papers' upload, ✍ Enter it by hand → checked, sent; the
//      tax ID never comes back in full; the banner is gone, "GrayCo has the W-9 you typed in (XX-XXX6789)"; another sub sees nothing
//   E. the CRM: "COI / W-9 to confirm" has it ("✍ typed in by the sub", no 📄 The file), Read & confirm shows the typed values (masked
//      tax ID), ✅ Fill the sub record → the sub has the W-9, the read is closed, the tax ID linked to the sub
//   no dialogs, no page errors
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const now = () => new Date().toISOString(), ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const HEX = c => 'sb:crm-files/' + c.repeat(64) + '.jpg';
const REF_C = HEX('c'), REF_W = HEX('d');
const REASON = 'We couldn\'t read it — please enter the details by hand, or upload a clearer picture or the original PDF.';
const TIN = '123456789';

/* ── the world: qaa_world + the portal's own tables, a captured e-mail ── */
W.install();
const T = {}; const MAIL = []; const OWN = ['sp_rows', 'gc_staff', 'gc_kv', 'gc_lead_inbox_kv'];
const resp = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const dv = v => decodeURIComponent(String(v || '')); const inl = v => dv(v).replace(/^in\.\(/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, ''));
const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  init = init || {}; const u = new URL(String(url)), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return resp(200, { id: 'm' + MAIL.length }); }
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (u.host === 'sb.test' && tm && OWN.indexOf(tm[1]) < 0) {
    const tb = T[tm[1]] || (T[tm[1]] = []), q = u.searchParams;
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => { tb.push(Object.assign({ id: r.id || 'r' + tb.length + Math.random().toString(36).slice(2, 6), created_at: now() }, r)); }); return resp(201, []); }
    let rows = tb.slice();
    for (const [k, v] of q.entries()) {
      if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dv(v.slice(3)));
      else if (v.startsWith('neq.')) rows = rows.filter(r => String(r[k]) !== dv(v.slice(4)));
      else if (v.startsWith('in.')) rows = rows.filter(r => inl(v).includes(String(r[k])));
      else if (v === 'is.null') rows = rows.filter(r => r[k] == null);
    }
    if (/created_at\.desc/.test(q.get('order') || '')) rows = rows.slice().reverse();
    if (q.get('limit')) rows = rows.slice(0, +q.get('limit'));
    if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach(r => Object.assign(r, b)); return resp(200, rows); }
    if (m === 'DELETE') { rows.forEach(r => tb.splice(tb.indexOf(r), 1)); return resp(204, ''); }
    return resp(200, JSON.parse(JSON.stringify(rows)));
  }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1', SITE_ORIGIN: 'https://app.local,https://bids.test,https://portal.test' }); delete process.env.PORTAL_MAIL_OFF;
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'ANTHROPIC_API_KEY'].forEach(k => delete process.env[k]);
const FN = path.join(BUILD, 'netlify/functions');
const F = W.fns(BUILD), PA = require(FN + '/portal-access.js'), SDR = require(FN + '/sub-doc-read.js');
const DN = require(FN + '/_lib/denynote.js'), SD = require(FN + '/_lib/subdocdeny.js');

const ADMIN = Object.keys(W.H.ACCOUNTS).find(e => W.H.ACCOUNTS[e].id === 'u-wesley');
const S1 = { id: 'S1', name: 'Demo Drywall LLC', company: 'Demo Drywall LLC', contact: 'Dana Demo', email: 'dana@demodrywall.test', isSub: true, trade: 'Drywall', coi: true, insExp: DAY(200), w9: true, updatedAt: ago(100),
  files: [{ id: 'F_C', ref: REF_C, name: 'blurry-coi.jpg', cat: 'COI', at: ago(20), by: 'Office (from e-mail)' }, { id: 'F_W', ref: REF_W, name: 'w9-photo.jpg', cat: 'W-9', at: ago(20), by: 'Office (from e-mail)' }] };
const S2 = { id: 'S2', name: 'Other Paint Co', company: 'Other Paint Co', contact: 'Olly Other', email: 'olly@otherpaint.test', isSub: true, trade: 'Paint', updatedAt: ago(100), files: [] };
W.H.resetCloud();
W.H.cset('users', [{ id: 'u-wesley', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true }]);
W.H.cset('projects', [{ id: 'P1', name: 'Demo Job', address: '1 Demo St, Memphis, TN', client: 'Sample Customer', status: 'active', pm: 'Wesley Johnson', autoPO: 'T901', subs: [{ id: 'r1', subId: 'S1', name: S1.name, trade: 'Drywall', status: 'In Progress' }, { id: 'r2', subId: 'S2', name: S2.name, trade: 'Paint', status: 'In Progress' }], createdAt: ago(300), updatedAt: ago(48), files: [] }]);
W.H.cset('vendors', [S1, S2]); W.H.cset('subs', []);
['schedule', 'leads', 'invs', 'customers', 'projectDocs', 'punch', 'expenses', 'estimates'].forEach(k => W.H.cset(k, []));
W.H.cset('gc_automation_pause', { on: false });
DB.gc_staff.push({ email: ADMIN, name: 'Wesley Johnson', role: 'admin', active: true });
putRow('users', 'st_admin', { id: 'st_admin', email: ADMIN, name: 'Wesley Johnson', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_admin', email: ADMIN }); TOK['tk-wjohnson'] = ADMIN;
const subU = (id, email, name, company, crmSubId) => { putRow('users', id, { id, role: 'sub', approved: true, email, name, company, trades: ['Drywall'], crmSubId, authUserId: 'auth-' + id, emailVerifiedAt: ago(500) }, { user_id: id, email }); TOK['tk-' + id] = email; ACC[email] = { pw: 'Sub-' + id, id: 'auth-' + id }; };
subU('u_dry', S1.email, 'Dana Demo', S1.company, 'S1');
subU('u_oth', S2.email, 'Olly Other', S2.company, 'S2');
const SESS1 = 'A'.repeat(43), SESS2 = 'B'.repeat(43);
T.gc_sub_link = [{ token: 'L'.repeat(43), sub_id: 'S1', revoked: false, created_at: now() }, { token: 'M'.repeat(43), sub_id: 'S2', revoked: false, created_at: now() }];
T.gc_portal_session = [[SESS1, 'S1', 'L'], [SESS2, 'S2', 'M']].map(([k, sid, l]) => ({ id: sha(k), kind: 'partner', sub_id: sid, links: [l.repeat(43)], created_at: now(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), last_seen_at: now(), revoked: false }));
T.gc_sub_event = [];
const reads = () => { const v = W.H.cget('gc_subdoc_reads'); return typeof v === 'string' ? JSON.parse(v) : (v || []); };
const kvl = k => { const v = W.H.cget(k); return typeof v === 'string' ? JSON.parse(v) : (v || []); };
const bids = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': '10.7.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); return { code: r.statusCode, b: JSON.parse(r.body) }; };
const portal = async (sess, action, body) => { const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://portal.test', 'x-portal-session': sess, 'x-nf-client-connection-ip': '10.8.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(Object.assign({ action }, body || {})) }); return { code: r.statusCode, b: JSON.parse(r.body), raw: r.body }; };

/* ═════ A. node ═════ */
console.log('\nA. the words and the rules');
{
  const sent = { mail: [], sms: [] };
  /* STALE: patch SUBQUIET — a denied paper is shown on the sub's portal ("Rejected: <reason>") and e-mailed / texted only when the Admin
     marks "Paper not accepted" urgent. A1 default: portal only; A1b: marked urgent (quiet hours off) → the e-mail + text with the words */
  const SN = require(FN + '/_lib/subnotify.js'), RS0 = SN._D.readSettings;
  const r0 = await SD.reject({ act: 'reject', ref: HEX('e'), subId: 'X1', kind: 'coi', reason: REASON, fileName: 'coi.jpg' }, { email: 'o@example.test' }, {
    readsUpdate: async fn => { const x = fn([]); return { ok: !!x && x.check(x.list) }; }, hub: null, crmSubs: async () => [{ id: 'X1', contact: 'Pat', email: 'pat@example.test', phone: '9015550101' }],
    sendMail: async (to, subj, html) => { sent.mail.push(html); return true; }, sendSms: async (ph, t) => { sent.sms.push(t); return { ok: true }; }, optout: async () => ({}), portalLink: async () => 'https://portal.example.test/', bidsUrl: '' });
  ok('A1 default: portal only — nothing e-mailed or texted, the reason is kept for the portal', r0.ok && !r0.mailed && !r0.texted && !sent.mail.length && !sent.sms.length && r0.why.some(w => /portal only/.test(w)), r0);
  SN._D.readSettings = async () => ({ kinds: { paper_denied: true }, quietFrom: 7, quietTo: 7 }); await SN.settings(true);
  const r = await SD.reject({ act: 'reject', ref: HEX('e'), subId: 'X1', kind: 'coi', reason: REASON, fileName: 'coi-b.jpg' /* a fresh notice ref */ }, { email: 'o@example.test' }, {
    readsUpdate: async fn => { const x = fn([]); return { ok: !!x && x.check(x.list) }; }, hub: null, crmSubs: async () => [{ id: 'X1', contact: 'Pat', email: 'pat@example.test', phone: '9015550101' }],
    sendMail: async (to, subj, html) => { sent.mail.push(html); return true; }, sendSms: async (ph, t) => { sent.sms.push(t); return { ok: true }; }, optout: async () => ({}), portalLink: async () => 'https://portal.example.test/', bidsUrl: '' });
  const txt = sent.sms[0] || '';
  ok('A1b marked urgent → e-mail + text: the same reason, no doubled "please upload a new one", + "Sign in to your GrayCo portal to upload a clearer copy or enter it by hand."', r.ok && r.mailed && r.texted
    && txt.indexOf('We couldn\'t read it — please enter the details by hand, or upload a clearer picture or the original PDF.') > -1 && !/please upload a new one/.test(txt) && txt.indexOf(SD.HOW) > -1
    && (sent.mail[0] || '').indexOf('Sign in to your GrayCo portal to upload a clearer copy or enter it by hand.') > -1, sent);
  SN._D.readSettings = RS0; await SN.settings(true);
  ok('A2 another reason keeps the old words ("Rejected: Expired — please upload a new one")', SD.words('Expired') === 'Rejected: Expired — please upload a new one');
  const sub = { id: 'X1', files: [{ id: 'a', ref: 'r1', name: 'gl.pdf', cat: 'COI', at: ago(30), rejected: { reason: 'Expired', at: ago(10) } }] };
  const n0 = DN.notices({ sub, reads: [], events: [] });
  ok('A3 a COI GrayCo denied → one notice (file, date, reason)', n0.length === 1 && n0[0].paper === 'coi' && n0[0].file === 'gl.pdf' && n0[0].reason === 'Expired' && !!n0[0].date, n0);
  ok('A4 … the SAME file filed again on the record → still shown; a newer, different COI → gone', DN.notices({ sub: { id: 'X1', files: sub.files.concat([{ id: 'b', ref: 'r1', name: 'gl.pdf', cat: 'COI', at: ago(1) }]) }, reads: [] }).length === 1
    && DN.notices({ sub: { id: 'X1', files: sub.files.concat([{ id: 'c', ref: 'r9', name: 'gl2.pdf', cat: 'COI', at: ago(1) }]) }, reads: [] }).length === 0);
  ok('A5 … a COI sent in the portal since (paper event) / typed in since / GrayCo confirmed one since → gone; a W-9 since does not count',
    DN.notices({ sub, events: [{ kind: 'paper', data: { paper: 'coi' }, created_at: ago(1) }] }).length === 0 && DN.notices({ sub, reads: [{ id: 'sd_t', subId: 'X1', kind: 'coi', source: 'typed', status: 'new', ref: 'typed:sd_t', at: ago(1) }] }).length === 0
    && DN.notices({ sub: Object.assign({}, sub, { coiReadAt: ago(1) }) }).length === 0 && DN.notices({ sub, events: [{ kind: 'paper', data: { paper: 'w9' }, created_at: ago(1) }] }).length === 1);
  const nb = DN.notices({ sub: { id: '' }, bidDocs: [{ id: 'd9', type: 'w9', fileName: 'w9.png', uploadedAt: ago(30), rejected: { reason: 'Wrong document', at: ago(5) } }] });
  ok('A6 a paper denied only on the bid site (no CRM record) → a notice too; a server-only denial (the file lost from the record) → a notice', nb.length === 1 && nb[0].paper === 'w9'
    && DN.notices({ sub: { id: 'X1', files: [] }, reads: [{ id: 'sd_q', subId: 'X1', kind: 'coi', ref: 'r5', name: 'q.pdf', status: 'rejected', reason: 'Expired', at: ago(40), doneAt: ago(4) }] }).length === 1, nb);
  let e1 = null, e2 = null; try { DN.typedFields({ paper: 'coi', insurer: 'Acme Mutual' }, 'Co'); } catch (e) { e1 = e; } try { DN.typedFields({ paper: 'w9', legalName: 'A', taxClass: 'C corporation', address: 'x', tin: '12345', signName: 'A' }, 'Co'); } catch (e) { e2 = e; }
  ok('A7 hand entry is checked: a COI needs a policy #, the expiration date and the GrayCo answer; a W-9 needs 9 digits', e1 && e1.status === 400 && /policy number/.test(e1.message) && /expiration/.test(e1.message) && e2 && /9-digit EIN/.test(e2.message), [e1 && e1.message, e2 && e2.message]);
}

/* ═════ B. the CRM: ✕ Deny → Can't read it ═════ */
console.log('\nB. the CRM: ✕ Deny');
const C = await W.H.computer('Admin', { build: BUILD });
const errs = []; let dialogs = 0;
await C.ctx.route(u => { const x = new URL(u); return x.host === 'app.local' && /^\/\.netlify\/functions\/sub-doc-read/.test(x.pathname); }, async r => {
  const rs = await W.callFn(require(FN + '/sub-doc-read.js'), r.request(), 'https://app.local'); return r.fulfill({ status: rs.statusCode, contentType: 'application/json', body: rs.body });
});
try {
  ok('B0 admin signs in', await W.H.signIn(C, ADMIN, 25000));
  await W.H.waitFor(C, () => !!window._gcAUTAI && !!window._gcCoiAppr && !!window._gcAPX, null, 30000);
  await C.ev(() => window._gcAUTAI.scanSubDocs());
  ok('B1 the COI and the W-9 filed from e-mail are waiting to confirm', !!(await W.H.waitFor(C, () => window._gcAUTAI.subDocs().length === 2, null, 30000)));
  await C.ev(() => { try { window._setView('approvals'); } catch (e) {} });
  await W.H.waitFor(C, () => [...document.querySelectorAll('[data-apx-act*="|coideny"]')].length === 2, null, 20000);
  const keyOf = re => C.ev(r => window._gcAPX.rows().find(x => x.src === 'coi' && new RegExp(r).test(x.title)).key, re);
  const kC = await keyOf('blurry-coi'), kW = await keyOf('w9-photo');
  await C.ev(k => [...document.querySelectorAll('[data-apx-act]')].find(b => b.getAttribute('data-apx-act').indexOf(k + '|coideny') >= 0).click(), kC); await sleep(300);
  const picks = await C.ev(() => [...document.querySelectorAll('#gc-coi-deny [data-why]')].map(b => b.textContent));
  ok('B2 Deny: "Can\'t read it" first, then Expired · GrayCo not listed as certificate holder / additional insured · Wrong document · Other', picks.join('|') === 'Can\'t read it|Expired|GrayCo not listed as certificate holder / additional insured|Wrong document|Other', picks);
  await C.ev(() => document.querySelector('#gc-coi-deny [data-dn="go"]').click()); await sleep(300);
  ok('B3 a reason is still required', await C.ev(() => !!document.getElementById('gc-coi-deny')));
  /* STALE: patch SUBQUIET — the sub is e-mailed a denied paper only when "Paper not accepted" is marked urgent (quiet hours off here) */
  W.H.cset('gc_sub_urgent', { kinds: { paper_denied: true }, quietFrom: 7, quietTo: 7 }); await require(FN + '/_lib/subnotify.js').settings(true);
  await C.page().click('#gc-coi-deny [data-why="unread"]'); await C.page().click('#gc-coi-deny [data-dn="go"]');
  const rC = await until(() => reads().find(x => x.ref === REF_C && x.status === 'rejected'), 20000);
  ok('B4 one tap + Deny: the server keeps the decision with the reason the sub sees', rC && rC.reason === REASON && rC.subId === 'S1', rC);
  const mC = await until(() => MAIL.find(m => JSON.stringify(m.to).indexOf(S1.email) > -1 && /blurry-coi/.test(m.html)), 10000);
  ok('B5 the sub is e-mailed the reason + "Sign in to your GrayCo portal to upload a clearer copy or enter it by hand." (tagged subdoc; no customer mail)', mC && mC.html.indexOf('We couldn&#39;t read it') > -1 && mC.html.indexOf('Sign in to your GrayCo portal to upload a clearer copy or enter it by hand.') > -1 && !MAIL.some(m => /customer/i.test(JSON.stringify(m.to))), mC && mC.html);
  await W.H.waitFor(C, k => !!document.querySelector('[data-apx-act*="' + k + '|coideny"]'), kW, 10000);
  await C.ev(k => [...document.querySelectorAll('[data-apx-act]')].find(b => b.getAttribute('data-apx-act').indexOf(k + '|coideny') >= 0).click(), kW); await sleep(300);
  const wp = await C.ev(() => [...document.querySelectorAll('#gc-coi-deny [data-why]')].map(b => b.textContent));
  ok('B6 W-9 picks: Can\'t read it · Wrong document · Other', wp.join('|') === 'Can\'t read it|Wrong document|Other', wp);
  await C.page().click('#gc-coi-deny [data-why="unread"]'); await C.page().click('#gc-coi-deny [data-dn="go"]');
  ok('B7 the W-9 denied the same way', !!(await until(() => reads().find(x => x.ref === REF_W && x.status === 'rejected' && x.reason === REASON), 20000)));
  const cloud = await until(() => { const s1 = (kvl('vendors') || []).find(x => x.id === 'S1'); return s1 && s1.files.filter(f => f.rejected && f.rejected.reason === REASON).length === 2 ? s1 : null; }, 30000);
  ok('B8 both files kept on the sub, marked rejected (saved to the cloud)', !!cloud);

  /* ═════ C. the bid site ═════ */
  console.log('\nC. the bid site');
  const page = async ctx => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push('bids: ' + String(e.message).slice(0, 200))); p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); }); await p.goto('https://bids.test/'); return p; };
  const B = await page(await W.bidsCtx(C.b, BUILD, F, 'desktop'));
  await W.bidsLogin(B, S1.email, 'Sub-u_dry');
  const ban = await until(() => B.evaluate(() => { const b = document.getElementById('bids-denied'); return b && b.querySelectorAll('[data-denied]').length === 2 ? { text: b.innerText, up: b.querySelectorAll('[data-denied] [data-dn-up]').length, ty: b.querySelectorAll('[data-denied] [data-dn-type]').length, top: b.getBoundingClientRect().top, main: document.querySelector('main').getBoundingClientRect().top } : null; }), 30000);
  ok('C1 bid site: a banner at the top (above the page, not a popup) — "⚠ GrayCo couldn\'t accept your COI (blurry-coi.jpg, <date>): <reason>" and the W-9; 📷 Upload a clearer copy + ✍ Enter it by hand on each',
    ban && /GrayCo couldn't accept your COI \(blurry-coi\.jpg, [^)]+\):/.test(ban.text) && /GrayCo couldn't accept your W-9 \(w9-photo\.jpg/.test(ban.text) && ban.text.indexOf(REASON) > -1 && ban.up === 2 && ban.ty === 2 && ban.top < ban.main, ban);
  if (SHOTS) await B.screenshot({ path: path.join(SHOTS, 'denynote_bids_desktop.png') });
  const seen = await until(() => kvl('gc_subdoc_notice_seen').filter(x => x.who === 'S1').length === 2 ? kvl('gc_subdoc_notice_seen') : null, 8000);
  ok('C2 marked seen for this sub (it stays until fixed)', !!seen, kvl('gc_subdoc_notice_seen'));
  /* the hand-entry form opens inline; the tax ID box is masked */
  await B.click('#bids-denied [data-dn-type="w9"]');
  const fm = await until(() => B.evaluate(() => { const f = document.querySelector('[data-dn-form="w9"]'); return f ? { tin: (f.querySelector('[data-dn-tin]') || {}).type, fields: [...f.querySelectorAll('[data-dn-f]')].map(x => x.getAttribute('data-dn-f')) } : null; }), 5000);
  ok('C3 ✍ Enter it by hand (W-9): a short form in the banner — legal name, business name, tax classification, address, EIN/SSN, the tax ID (masked), typed signature + date',
    fm && fm.tin === 'password' && ['legalName', 'businessName', 'taxClass', 'address', 'tinType', 'tin', 'signName', 'signDate'].every(k => fm.fields.includes(k)), fm);
  await B.click('[data-dn-form="w9"] button:has-text("Cancel")');
  await B.click('#bids-denied [data-dn-type="coi"]');
  const fc = await until(() => B.evaluate(() => { const f = document.querySelector('[data-dn-form="coi"]'); return f ? [...f.querySelectorAll('[data-dn-f]')].map(x => x.getAttribute('data-dn-f')) : null; }), 5000);
  ok('C4 … the COI form: insurer, policy numbers, GL / WC / auto limits, effective + expiration, agent name + phone, GrayCo on the certificate (yes/no)', fc && ['insurer', 'glPolicy', 'glEach', 'glAgg', 'wcPolicy', 'wcEach', 'autoPolicy', 'autoCsl', 'eff', 'exp', 'agent', 'agentPhone', 'holder'].every(k => fc.includes(k)), fc);
  await B.click('[data-dn-form="coi"] button:has-text("Cancel")');
  /* another sub */
  const O = await page(await W.bidsCtx(C.b, BUILD, F, 'desktop'));
  await W.bidsLogin(O, S2.email, 'Sub-u_oth'); await O.waitForSelector('main', { timeout: 30000 }); await sleep(2500);
  const on = await bids('tk-u_oth', { action: 'paper-notes' });
  ok('C5 another sub sees nothing of this sub\'s (no denial banner; their paper-notes have no notices — only their own missing papers, part 2)', !(await O.evaluate(() => !!document.querySelector('[data-denied]') || /blurry-coi|w9-photo|Demo Drywall/.test(document.body.innerText))) && on.code === 200 && on.b.notices.length === 0 && on.b.waiting.length === 0, on);
  await O.context().close();
  /* phone */
  const PH = await page(await W.bidsCtx(C.b, BUILD, F, 'phone'));
  await W.bidsLogin(PH, S1.email, 'Sub-u_dry');
  const pb = await until(() => PH.evaluate(() => { const b = document.getElementById('bids-denied'); return b && b.querySelectorAll('[data-denied]').length === 2 ? { w: b.getBoundingClientRect().width, hs: document.documentElement.scrollWidth > window.innerWidth + 1, btn: [...b.querySelectorAll('[data-dn-up]')].every(x => x.getBoundingClientRect().right <= window.innerWidth) } : null; }), 30000);
  ok('C6 phone: the banner fits (no sideways scroll), buttons on screen', pb && !pb.hs && pb.btn, pb);
  if (SHOTS) await PH.screenshot({ path: path.join(SHOTS, 'denynote_bids_phone.png'), fullPage: true });
  await PH.context().close();
  /* 📷 Upload a clearer copy (COI) → My Documents' upload, for the general liability certificate */
  const ev0 = T.gc_sub_event.length;
  await B.click('#bids-denied [data-dn-up="coi"]');
  const up = await until(() => B.evaluate(() => { const s = [...document.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === 'insurance_general')); return s ? s.value : null; }), 8000);
  ok('C7 📷 Upload a clearer copy → My Documents with the upload open for that paper (general liability COI)', up === 'insurance_general', up);
  await B.setInputFiles('input[type=file]', { name: 'clear-coi.pdf', mimeType: 'application/pdf', buffer: W.PDF('coi', 3000) });
  await B.fill('input[type=date]', DAY(300));
  await B.click('button:has-text("Save")');
  const gone = await until(() => B.evaluate(() => { const b = document.getElementById('bids-denied'); return b && b.querySelectorAll('[data-denied]').length === 1 && !b.querySelector('[data-paper-kind="coi"]') ? b.innerText : null; }), 20000);
  ok('C8 saved → the COI banner is gone (the W-9 one stays)', !!gone && /W-9/.test(gone), gone);
  const evC = await until(() => T.gc_sub_event.slice(ev0).find(e => e.kind === 'paper' && e.sub_id === 'S1' && (e.data || {}).paper === 'coi'), 10000);
  ok('C9 … and the new COI goes to the CRM as a new paper (→ ✅ Approvals "COI / W-9 to confirm")', !!evC, T.gc_sub_event.slice(ev0).map(e => e.kind));
  await B.context().close();

  /* ═════ D. the sub portal (portal.grayco-cs.com) ═════ */
  console.log('\nD. the sub portal');
  const portalCtx = async (kind, sess) => {
    const ctx = await C.b.newContext(Object.assign({ serviceWorkers: 'block' }, kind === 'phone' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { viewport: { width: 1366, height: 860 } }));
    await ctx.route('**/*', async r => {
      const rq = r.request(), u = new URL(rq.url());
      if (u.host !== 'portal.test') return r.abort('blockedbyclient');
      const fm = /^\/\.netlify\/functions\/([a-z-]+)$/.exec(u.pathname);
      if (fm) {
        if (fm[1] !== 'portal-access') return r.fulfill({ status: 404, contentType: 'application/json', body: '{"ok":false}' });
        const body = JSON.parse(rq.postData() || '{}');
        if (body.action === 'p-bidjobs') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, approved: true, jobs: [], docs: { ok: true, items: [] } }) });
        const rs = await PA.handler({ httpMethod: rq.method(), headers: Object.assign({ origin: 'https://portal.test', 'x-nf-client-connection-ip': '10.6.' + Math.floor(Math.random() * 200) + '.1' }, rq.headers()), body: rq.postData() || '' });
        return r.fulfill({ status: rs.statusCode, contentType: 'application/json', body: rs.body });
      }
      if (u.pathname === '/' || u.pathname === '/portal.html') return r.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(path.join(BUILD, 'portal.html'), 'utf8') });
      const f = path.join(BUILD, decodeURIComponent(u.pathname));
      if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f });
      return r.fulfill({ status: 404, body: '' });
    });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push('portal: ' + String(e.message).slice(0, 200))); p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
    const bodies = []; p.on('response', async rs => { if (/portal-access/.test(rs.url())) { try { bodies.push(await rs.text()); } catch (e) {} } }); p.__bodies = bodies;
    await p.goto('https://portal.test/'); await p.evaluate(s => { localStorage.setItem('gc_portal_s', s); localStorage.setItem('gc_lang', 'en'); }, sess); await p.reload();
    return p;
  };
  const P = await portalCtx('phone', SESS1);
  const pbn = await until(() => P.evaluate(() => { const b = document.getElementById('dnBanner'), m = document.getElementById('main'); return b && b.querySelector('[data-denied]') ? { text: b.innerText, n: b.querySelectorAll('[data-denied]').length, kind: b.querySelector('[data-denied]').getAttribute('data-paper-kind'), first: m.firstElementChild === b, up: b.querySelectorAll('[data-dn-up]').length, ty: b.querySelectorAll('[data-dn-type]').length, hs: document.documentElement.scrollWidth > window.innerWidth + 1 } : null; }), 30000);
  ok('D1 sub portal (phone): the banner first on the page — the W-9 still ("⚠ GrayCo couldn\'t accept your W-9 (w9-photo.jpg, <date>): <reason>"); the COI fixed on the bid site is not shown; both buttons; fits',
    pbn && pbn.first && pbn.n === 1 && pbn.kind === 'w9' && /GrayCo couldn't accept your W-9 \(w9-photo\.jpg, [^)]+\):/.test(pbn.text) && pbn.text.indexOf(REASON) > -1 && pbn.up === 1 && pbn.ty === 1 && !pbn.hs, pbn);
  if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'denynote_portal_phone.png'), fullPage: true });
  await P.click('#tabs [data-tab="pay"]'); await sleep(400);
  ok('D2 … on every tab (Pay)', await P.evaluate(() => !!document.querySelector('#dnBanner [data-denied]')));
  await P.click('#dnBanner [data-dn-up="w9"]');
  ok('D3 📷 Upload a clearer copy → the Papers upload for the W-9', !!(await until(() => P.evaluate(() => !!document.getElementById('paperPick') && !!document.getElementById('paperSend')), 5000)));
  await P.evaluate(() => { const x = document.querySelector('.sheet .x'); if (x) x.click(); });
  await P.click('#dnBanner [data-dn-type="w9"]');
  await P.waitForSelector('[data-dn-form] [data-dn-f="legalName"]', { timeout: 5000 });
  ok('D4 ✍ Enter it by hand: the form opens inside the banner (no popup); the tax ID box is masked', await P.evaluate(() => document.querySelector('[data-dn-f="tin"]').type === 'password' && !document.querySelector('.sheet')));
  await P.fill('[data-dn-f="legalName"]', 'Dana Demo'); await P.click('[data-dn-send="w9"]');
  const er = await until(() => P.evaluate(() => (document.querySelector('[data-dn-err]') || {}).textContent || ''), 8000);
  ok('D5 missing parts → said inline, nothing sent', /tax classification/.test(er) && /9-digit/.test(er) && !reads().some(x => x.source === 'typed'), er);
  await P.fill('[data-dn-f="businessName"]', 'Demo Drywall LLC'); await P.selectOption('[data-dn-f="taxClass"]', 'LLC — S corporation');
  await P.fill('[data-dn-f="address"]', '5 Sample Rd, Memphis, TN 38117'); await P.fill('[data-dn-f="tin"]', '12-3456789'); await P.fill('[data-dn-f="signName"]', 'Dana Demo');
  await P.click('[data-dn-send="w9"]');
  const done = await until(() => P.evaluate(() => { const b = document.getElementById('dnBanner'); return b && !b.querySelector('[data-denied]') && b.querySelector('[data-dn-typed="w9"]') ? b.innerText : null; }), 15000);
  ok('D6 sent → the banner is gone; "✓ GrayCo has the W-9 you typed in (XX-XXX6789) — they will check it."', done && /GrayCo has the W-9 you typed in \(XX-XXX6789\)/.test(done), done);
  const rd = reads().find(x => x.source === 'typed' && x.kind === 'w9');
  ok('D7 a new "COI / W-9 to confirm" read: status new, typed by the sub, the values (legal name, business, class, address, signature), the tax ID masked only',
    rd && rd.status === 'new' && rd.subId === 'S1' && rd.ref === 'typed:' + rd.id && rd.fields.legalName === 'Dana Demo' && rd.fields.businessName === 'Demo Drywall LLC' && rd.fields.taxClass === 'LLC — S corporation' && /Sample Rd/.test(rd.fields.address) && rd.fields.signedName === 'Dana Demo' && rd.tinMasked === 'XX-XXX6789' && JSON.stringify(rd).indexOf(TIN) < 0, rd);
  const tx = kvl('gc_tax_ids').find(x => x.id === rd.taxRef);
  ok('D8 the full tax ID only in the admin-class tax store, not tied to the sub until GrayCo confirms', tx && tx.tin === TIN && tx.subId === '', tx && { subId: tx.subId });
  ok('D9 the full tax ID never comes back to the page (answers / screen)', !P.__bodies.some(b => b.indexOf(TIN) > -1 || b.indexOf('12-3456789') > -1) && !(await P.evaluate(t => document.body.innerHTML.indexOf(t) > -1, TIN)));
  const s1now = (kvl('vendors') || []).find(x => x.id === 'S1');
  ok('D10 nothing written to the sub record by the sub (it counts only after GrayCo confirms)', !s1now.w9ReadAt && !s1now.legalName && !s1now.taxId, { w9ReadAt: s1now.w9ReadAt, legal: s1now.legalName });
  await P.context().close();
  const PD = await portalCtx('desktop', SESS1);
  await until(() => PD.evaluate(() => !!document.querySelector('[data-myjobs], #tabs button')), 30000); await sleep(1200);
  ok('D11 desktop: no banner left for the W-9 (just the "typed in" note)', await PD.evaluate(() => !document.querySelector('#dnBanner [data-denied]') && !!document.querySelector('[data-dn-typed="w9"]')));
  await PD.context().close();
  const P2 = await portalCtx('desktop', SESS2);
  await until(() => P2.evaluate(() => !!document.querySelector('#tabs button')), 30000); await sleep(1500);
  const h2 = await portal(SESS2, 'p-home');
  ok('D12 another sub\'s portal: no banner, nothing of S1 in their answer', !(await P2.evaluate(() => !!document.getElementById('dnBanner'))) && h2.code === 200 && h2.b.deniedPapers.length === 0 && h2.b.typedPapers.length === 0 && h2.raw.indexOf('w9-photo') < 0 && h2.raw.indexOf('XX-XXX6789') < 0, h2.b.deniedPapers);
  await P2.context().close();
  /* the bid site's own hand entry + who may */
  const tc = await bids('tk-u_dry', { action: 'paper-typed', paper: 'coi', insurer: 'Acme Mutual', glPolicy: 'GL-100', glEach: '1,000,000', glAgg: '2000000', eff: DAY(-10), exp: DAY(355), agent: 'Ann Agent', agentPhone: '901-555-0177', holder: 'yes' });
  const rc = reads().find(x => x.source === 'typed' && x.kind === 'coi');
  ok('D13 bid site ✍ COI typed in → the same kind of read (insurer, policy, limits, dates, agent, GrayCo on it), for the sub\'s CRM record', tc.code === 200 && rc && rc.subId === 'S1' && rc.fields.insCarrier === 'Acme Mutual' && rc.fields.insPolicy === 'GL-100' && rc.fields.glEach === 1000000 && rc.fields.insExp === DAY(355) && rc.fields.addlInsured === true && /Ann Agent/.test(rc.fields.producer), { tc, rc });
  const ta = await bids('tk-wjohnson', { action: 'paper-typed', paper: 'coi' });
  const tp = await portal('X'.repeat(43), 'p-paper-typed', { paper: 'w9' });
  ok('D14 only a signed-in sub, for their own company (staff on the bid site → 403; no session → refused)', ta.code === 403 && tp.code >= 400, [ta.code, tp.code]);

  /* ═════ E. the CRM confirms the typed W-9 ═════ */
  console.log('\nE. the CRM confirms it');
  await C.ev(() => window._gcAUTAI.scanSubDocs());
  const tw = await W.H.waitFor(C, () => window._gcAPX.rows().filter(r => r.src === 'coi').map(r => r.title + ' | ' + (r.sub || '')).find(t => /typed in by the sub/.test(t) && /W-9/.test(t)), null, 20000);
  ok('E1 ✅ Approvals: "🧾 W-9 to confirm — Demo Drywall LLC: W-9 typed in by the sub" (✍ typed in by the sub)', !!tw, await C.ev(() => window._gcAPX.rows().filter(r => r.src === 'coi').map(r => r.title)));
  const kT = await keyOf('W-9 typed in');
  const btn = await W.H.waitFor(C, k => { const b = [...document.querySelectorAll('[data-apx-act]')].filter(x => x.getAttribute('data-apx-act').indexOf(k + '|') >= 0).map(x => x.textContent.trim()); return b.length ? b : null; }, kT, 10000);
  ok('E2 … with 📄 Read & confirm and ✕ Deny, no 📄 The file (there is no file)', btn && btn.some(t => /Read & confirm/.test(t)) && btn.includes('✕ Deny') && !btn.some(t => /The file/.test(t)), btn);
  await C.ev(() => window._gcCoiAppr.open(window._gcCoiAppr.items().find(x => x.typed && x.kind === 'w9').ref));
  const sh = await W.H.waitFor(C, () => { const b = document.querySelector('.gcautai-body'); return b && /Legal name/.test(b.innerText) ? b.innerText : null; }, null, 10000);
  ok('E3 Read & confirm: "✍ Typed in by the sub", the typed values pre-filled (legal name, business, class, address, EIN XX-XXX6789)', sh && /Typed in by the sub/.test(sh) && /Dana Demo/.test(sh) && /LLC — S corporation/.test(sh) && /XX-XXX6789/.test(sh) && sh.indexOf(TIN) < 0, sh);
  await C.ev(() => document.getElementById('_gcSdOk').click());
  const conf = await until(async () => { const r = reads().find(x => x.id === rd.id); const s1 = await C.ev(() => window._crm.subs.find(x => x.id === 'S1')); return r && r.status === 'applied' && s1.w9ReadAt ? { r, s1 } : null; }, 20000);
  ok('E4 ✅ Fill the sub record: the sub has the W-9 (legal name, masked EIN), the read is closed (applied); no file added', conf && conf.s1.w9 === true && conf.s1.legalName === 'Dana Demo' && conf.s1.ein === 'XX-XXX6789' && !conf.s1.files.some(f => /^typed:/.test(f.ref || '')), conf && { w9: conf.s1.w9, ein: conf.s1.ein });
  ok('E5 the tax ID is now tied to the sub (act link)', !!(await until(() => (kvl('gc_tax_ids').find(x => x.id === rd.taxRef) || {}).subId === 'S1', 10000)));
  ok('E6 it leaves the list', !!(await W.H.waitFor(C, () => !window._gcAPX.rows().some(r => r.src === 'coi' && /W-9 typed in/.test(r.title)), null, 10000)));

  const allErr = errs.concat(C.errs).filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::|Load failed/i.test(e));
  ok('Z1 no dialogs, no page errors (CRM, bid site, sub portal)', dialogs === 0 && C.dialogs.length === 0 && allErr.length === 0, { dialogs, crm: C.dialogs, errs: allErr.slice(0, 6) });
} finally { await C.b.close().catch(() => {}); }
console.log('\n' + (R.every(Boolean) ? 'ALL PASS ' : 'FAILED ') + R.filter(Boolean).length + ' passed, ' + R.filter(x => !x).length + ' failed');
process.exit(R.every(Boolean) ? 0 : 1);
