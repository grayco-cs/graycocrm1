// test_ESTSEND.mjs [build-dir] — patch ESTSEND (owner 12/18): the estimate goes to the customer the way the PM taps — and saving never sends.
//   Owner: "A pm made an estimate and it only went to the portal … it should be sent as a pdf in the text and a portal link if we click
//   text or email instead of post to portal or if we click send it has their automation which default is only portal …" and
//   "When we make estimate and save it as official it goes to portal automatically but sometimes we save and still have to edit."
// Offline: Supabase (gc_kv, gc_portal, storage), Twilio and Resend are fakes; made-up people, jobs and files only — nothing leaves this
// computer, no real text or e-mail is sent.
//   NODE: texts.js ?estsend — the outgoing Twilio text carries the PDF (MediaUrl to /ep/<code>) and its words carry the PDF link AND
//   the portal link; never to a sub's number; a missing / wrong PDF blocks it; est-pdf.js serves exactly the stored bytes for a live
//   code and the same "not active" page for a wrong one; missed-call sendSms puts MediaUrl on the Twilio form; an automatic customer
//   text at 7 PM is held WITH its PDF and a person's click is not; send-email estimate: the PDF attached + the portal link; portal.js
//   'reach' (the first sign-in "text me / e-mail me too", Portal only by default).
//   BROWSER (with a build dir, offline harness): what the PM did — open the estimate, 📤 Send estimate, tap 📲 Text customer → the
//   CRM stores the PDF first and the text call names exactly those bytes (no e-mail); 📤 Send follows the job's delivery choice
//   (Portal only by default → nothing texted / e-mailed); a SAVE (the proposal maker, 10 quiet minutes) makes no portal approval and
//   sends nothing; an edit after the send shows "the customer has the older version" + 🔁 Re-send (never by itself). Screenshots.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const RealDate = Date;
const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '../..');
const SRC = path.join(ROOT, 'netlify/functions');
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/estsend';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', CRM_URL: 'https://crm.grayco-cs.com', SITE_ORIGIN: 'https://crm.grayco-cs.com',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tw-test', TWILIO_FROM: '+19015550100', SHARE_BASE_URL: 'https://crm.grayco-cs.com' });
['CUST_QUIET_OFF', 'PORTAL_MAIL_OFF', 'PORTAL_AUTO_EMAIL'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } }
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
function pdfBytes(text){ return Buffer.from('%PDF-1.4\n% made-up test estimate\n1 0 obj << /T (' + text + ') >> endobj\ntrailer << >>\n%%EOF\n', 'latin1'); }
const tryReq = p => { try { return require(p); } catch (e) { console.log('  (could not load ' + path.basename(p) + ': ' + String(e && e.message).slice(0, 160) + ')'); return null; } };

/* ── the fake clock + cloud ── */
let NOW = RealDate.parse('2026-12-07T16:00:00Z');   /* Mon 10 AM Central */
const realNow = Date.now;
Date.now = () => NOW;
const KV = new Map(), FILES = new Map(), MAIL = [], SMS = [], PORTAL_ROWS = [];
let tick = 0;
const stamp = () => new RealDate(RealDate.parse('2026-12-01T00:00:00Z') + (++tick) * 1000).toISOString();
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: k => /content-type/i.test(k) ? 'application/json' : null }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => Buffer.from(JSON.stringify(body)) });
const setKv = (k, v) => KV.set(k, { value: typeof v === 'string' ? v : JSON.stringify(v), updated_at: stamp() });
const getKv = k => { let v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; };
const STAFF_EMAIL = 'estimator.demo@grayco-cs.com';   /* made up */
const TOKENS = { 'tok-est': STAFF_EMAIL };
const STAFF = { [STAFF_EMAIL]: { name: 'Demo Estimator', role: 'staff' } };
const PTOKEN = 'Ptok' + 'x'.repeat(39);   /* a made-up portal link code (43 characters) */
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  if (u.host === 'sb.test') {
    if (u.pathname === '/auth/v1/user') { const t = String((init.headers || {}).Authorization || '').replace(/^Bearer /, ''); return TOKENS[t] ? J(200, { id: 'u', email: TOKENS[t] }) : J(401, {}); }
    if (u.pathname === '/rest/v1/gc_staff') { const e = (u.searchParams.get('email') || '').replace(/^eq\./, ''); return J(200, STAFF[e] ? [Object.assign({ email: e, active: true }, STAFF[e])] : []); }
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_portal') {
      if (m === 'GET') { let rows = PORTAL_ROWS.slice(); const tq = (u.searchParams.get('token') || '').replace(/^eq\./, ''), pq = (u.searchParams.get('project_id') || '').replace(/^eq\./, '');
        if (tq) rows = rows.filter(r => r.token === tq); if (pq) rows = rows.filter(r => r.project_id === pq); if (u.searchParams.get('revoked') === 'eq.false') rows = rows.filter(r => !r.revoked); return J(200, rows); }
      if (m === 'POST') { const b = JSON.parse(init.body || '{}'); PORTAL_ROWS.push(Object.assign({ created_at: stamp() }, b)); return J(201, null); }
      return J(200, []);
    }
    if (u.pathname.startsWith('/storage/v1/object/sign/')) { const b = JSON.parse(init.body || '{}'); return J(200, (b.paths || []).map(p => ({ path: p, signedURL: '/object/sign/crm-files/' + p + '?token=t' }))); }
    if (u.pathname.startsWith('/storage/v1/object/crm-files/')) {
      const p = u.pathname.split('/').pop();
      if (m === 'GET') { const b = FILES.get(p); return b ? { ok: true, status: 200, headers: { get: () => 'application/pdf' }, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), text: async () => '' } : J(404, { error: 'not found' }); }
      FILES.set(p, Buffer.from(init.body)); return J(200, { Key: p });
    }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}');
      if (m === 'POST') { (Array.isArray(body) ? body : [body]).forEach(b => KV.set(b.key, { value: b.value, updated_at: stamp() })); return J(201, null); }
      if (m === 'PATCH') { const key = kq.replace(/^eq\./, ''); KV.set(key, { value: body.value, updated_at: stamp() }); return J(200, [{}]); }
    }
    if (u.pathname.startsWith('/rest/v1/')) return J(m === 'GET' ? 200 : 201, m === 'GET' ? [] : null);
    return J(404, {});
  }
  if (u.host === 'api.twilio.com') { const f = {}, media = []; new URLSearchParams(String(init.body || '')).forEach((v, k) => { if (k === 'MediaUrl') media.push(v); else f[k] = v; }); SMS.push(Object.assign({ at: NOW, media }, f)); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { MAIL.push(Object.assign({ at: NOW }, JSON.parse(init.body))); return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
require(path.join(SRC, '_lib/pause.js')).install();
setKv('gc_automation_pause', { on: false });

/* ── a made-up world ── */
setKv('users', [{ id: 'U1', name: 'Demo Estimator', email: STAFF_EMAIL, role: 'Estimator', active: true }]);
setKv('projects', [{ id: 'P1', name: 'Demo Roof Job', autoPO: 'S900', client: 'Demo Pat Customer', clientEmail: 'pat.customer@example.com', clientPhone: '901-555-0123', address: '1 Demo Way, Memphis, TN 38103', pm: 'Demo Estimator', status: 'bidding', type: 'Residential' }]);
setKv('estimates', [{ id: 'E1', pid: 'P1', name: 'Demo Roof Job', status: 'Draft', totalCharge: 12345.67, createdAt: '2026-12-01T00:00:00Z' }]);
setKv('customers', [{ id: 'C1', name: 'Demo Pat Customer', phone: '901-555-0123', email: 'pat.customer@example.com' }]);
setKv('subs', [{ id: 'S1', company: 'Demo Sub Roofing', phone: '901-555-0177' }]);
setKv('leads', []); setKv('projectDocs', []);
PORTAL_ROWS.push({ token: PTOKEN, project_id: 'P1', revoked: false, created_by: 'test', created_at: stamp() });
function put(text){ const b = pdfBytes(text), h = sha(b); FILES.set(h + '.pdf', b); return { ref: 'sb:crm-files/' + h + '.pdf', sha256: h, name: 'Estimate - ' + text + '.pdf', bytes: b }; }
const WHO = { email: STAFF_EMAIL, name: 'Demo Estimator', role: 'staff' };

console.log('— NODE: 📲 Text customer on an estimate (texts.js ?estsend) —');
const TX = tryReq(path.join(SRC, 'texts.js'));
const PORTAL = tryReq(path.join(SRC, 'portal.js'));
const CORE = PORTAL && PORTAL._core;
let lastText = '';
{
  const f = put('roof v1'), OUT = [];
  const fakeSend = async (who, b) => { OUT.push(b); return { code: 200, body: { ok: true, id: 'SM1' } }; };
  const est = TX && TX._t && TX._t.estSend;
  ok(typeof est === 'function', 'texts.js has the estimate text (📲 Text customer — the PDF + the portal link)', TX && TX._t && Object.keys(TX._t));
  let r = null;
  if (est) { try { r = await est(WHO, { estId: 'E1', pid: 'P1', to: '901-555-0123', text: 'Hi Pat, here is your GrayCo estimate for Demo Roof Job.', pdf: { ref: f.ref, sha256: f.sha256, name: f.name } }, { send: fakeSend, core: CORE }); } catch (e) { r = { err: String(e && e.stack || e).slice(0, 400) }; } }
  const b = OUT[0] || {};
  const media = Array.isArray(b.media) ? b.media : [];
  lastText = String(b.text || '');
  ok(r && r.code === 200 && r.body && r.body.ok && OUT.length === 1, 'the PM\'s tap sends ONE text', r);
  ok(media.length === 1 && /^https:\/\/crm\.grayco-cs\.com\/ep\/[A-Za-z0-9_-]{20,40}$/.test(media[0]), 'the text carries the estimate PDF (MMS attachment: a signed link to the stored file)', media);
  ok(media[0] && lastText.indexOf(media[0]) >= 0, 'the words have the PDF link too (a phone that drops the attachment still opens it)', lastText);
  ok(/portal\.grayco-cs\.com|\/portal/.test(lastText) && /#t=/.test(lastText) && /go=papers/.test(lastText), 'the words have the portal link (straight to the estimate to sign)', lastText);
  ok(!/\$|12,345|12345/.test(lastText), 'no price in the words — the numbers are only in the PDF the PM chose to send', lastText);
  ok(b.manual === true && b.auto !== true && b.purpose === 'customers', 'a person\'s click: sent as a manual text from the customers number (7 PM–7 AM exempt)', { manual: b.manual, auto: b.auto, purpose: b.purpose });
  const links = getKv('gc_est_pdf_links') || [];
  ok(links.length === 1 && links[0].ref === f.ref && !JSON.stringify(links).includes(media[0] ? media[0].split('/ep/')[1] : '#none#'), 'the link is stored by its fingerprint only (the code itself is never saved)', links.map(x => Object.keys(x)));
  const sent = (getKv('gc_est_sent') || []).filter(x => x.estId === 'E1');
  ok(sent.length === 1 && sent[0].via === 'crm-text' && sent[0].sha256 === f.sha256, 'the estimate\'s sent versions: v1 by text, the exact bytes (sha256)', sent.map(x => x.via + ':' + x.version));

  /* est-pdf.js: the link opens exactly that PDF; a wrong / expired code → "not active" */
  const EPF = tryReq(path.join(SRC, 'est-pdf.js'));
  if (EPF) {
    EPF._deps = { core: CORE };
    const code = media[0] ? media[0].split('/ep/')[1] : 'x';
    const g = await EPF.handler({ httpMethod: 'GET', path: '/ep/' + code, queryStringParameters: { c: code }, headers: { 'x-nf-client-connection-ip': '10.0.0.9' } });
    ok(g && g.statusCode === 200 && g.isBase64Encoded && Buffer.from(g.body, 'base64').equals(f.bytes) && /application\/pdf/.test(g.headers['Content-Type']) && /no-store/.test(g.headers['Cache-Control']), '/ep/<code> opens exactly the stored PDF (inline, not cached)', g && { s: g.statusCode, h: g.headers });
    const bad = await EPF.handler({ httpMethod: 'GET', queryStringParameters: { c: 'nope' + 'z'.repeat(24) }, headers: { 'x-nf-client-connection-ip': '10.0.0.9' } });
    ok(bad && bad.statusCode === 404 && /not active/.test(bad.body), 'a wrong code → "This link is not active" (no file)', bad && bad.statusCode);
    const T0 = NOW; NOW += 31 * 86400e3;
    const old = await EPF.handler({ httpMethod: 'GET', queryStringParameters: { c: code }, headers: { 'x-nf-client-connection-ip': '10.0.0.9' } });
    NOW = T0;
    ok(old && old.statusCode === 404, 'after 30 days the PDF link stops working (the portal still has it)', old && old.statusCode);
  } else ok(false, 'est-pdf.js (the PDF link) exists');

  if (est) {
    OUT.length = 0;
    const s1 = await est(WHO, { estId: 'E1', pid: 'P1', to: '901-555-0177', pdf: { ref: f.ref, sha256: f.sha256, name: f.name } }, { send: fakeSend, core: CORE });
    ok(s1.code === 403 && OUT.length === 0, 'a sub\'s number → refused (an estimate goes to the customer only)', s1);
    const s2 = await est(WHO, { estId: 'E1', pid: 'P1', to: '901-555-0123', pdf: { ref: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf', sha256: 'a'.repeat(64) } }, { send: fakeSend, core: CORE });
    ok(s2.code === 409 && s2.body.blocked && OUT.length === 0, 'no stored PDF → blocked, nothing texted', s2);
    const s3 = await est({ email: 'someone@example.com', name: 'X' }, { estId: 'E1', pid: 'P1', to: '901-555-0123', pdf: { ref: f.ref, sha256: f.sha256 } }, { send: fakeSend, core: CORE });
    ok(s3.code === 403 && OUT.length === 0, 'only a GrayCo account can send it', s3.code);
    const s4 = await est(WHO, { estId: 'E1', pid: 'P1', to: '901-555-0123', auto: true, pdf: { ref: f.ref, sha256: f.sha256, name: f.name } }, { send: fakeSend, core: CORE });
    ok(s4.code === 200 && OUT[0] && OUT[0].auto === true && OUT[0].manual === false, '📤 Send by their choice = an automatic customer text (the 7 AM–6 PM window applies)', OUT[0] && { auto: OUT[0].auto, manual: OUT[0].manual });
    /* MMS refused by the number → the link alone */
    OUT.length = 0; let n = 0;
    const s5 = await est(WHO, { estId: 'E1', pid: 'P1', to: '901-555-0123', pdf: { ref: f.ref, sha256: f.sha256, name: f.name } }, { core: CORE, send: async (w, b) => { OUT.push(b); return ++n === 1 ? { code: 502, body: { ok: false, error: 'Twilio did not send it (400).' } } : { code: 200, body: { ok: true } }; } });
    ok(s5.code === 200 && s5.body.mms === false && OUT.length === 2 && OUT[1].media.length === 0 && /\/ep\//.test(OUT[1].text), 'a number without picture texts → the same text with the PDF link only', OUT.map(x => x.media));
  }
}

console.log('— NODE: Twilio gets the PDF (missed-call sendSms) · quiet hours —');
{
  const MC = tryReq(path.join(SRC, 'missed-call.js')), CQ = tryReq(path.join(SRC, '_lib/custquiet.js'));
  const send = MC && MC._test && MC._test.sendSms;
  if (send) {
    SMS.length = 0;
    const r = await send('9015550123', 'Estimate PDF: https://crm.grayco-cs.com/ep/abcdefghijklmnopqrstuv', '+19015550100', ['https://crm.grayco-cs.com/ep/abcdefghijklmnopqrstuv']);
    ok(r && r.ok && SMS.length === 1 && SMS[0].media.length === 1 && /\/ep\//.test(SMS[0].media[0]), 'the Twilio message has MediaUrl = the PDF link (MMS)', SMS.map(x => x.media));
    if (CQ && CQ.run) {
      NOW = RealDate.parse('2026-12-08T01:00:00Z');   /* 7 PM Central */
      SMS.length = 0;
      const a = await CQ.run('customer', () => send('9015550123', 'auto estimate', '+19015550100', ['https://crm.grayco-cs.com/ep/abcdefghijklmnopqrstuv']), { kind: 'estimate' });
      let items = []; try { items = await CQ.list(); } catch (e) {}
      const held = JSON.stringify(items.filter(x => x.status === 'held').map(x => x.media || []));
      ok(SMS.length === 0 && /ep\/abcdefghijklmnopqrstuv/.test(held), 'an automatic estimate text at 7 PM is held for 7 AM — with its PDF', { sent: SMS.length, a });
      const b = await CQ.run('manual', () => send('9015550123', 'manual estimate', '+19015550100', ['https://crm.grayco-cs.com/ep/abcdefghijklmnopqrstuv']), { kind: 'estimate' });
      ok(SMS.length === 1 && SMS[0].media.length === 1, 'the PM\'s own 📲 Text customer at 7 PM goes now (manual texts are exempt)', { sent: SMS.length, b });
      NOW = RealDate.parse('2026-12-07T16:00:00Z');
    }
  } else ok(false, 'missed-call sendSms is there');
}

console.log('— NODE: ✉️ E-mail customer (send-email.js estimate): the PDF attached + the portal link —');
{
  const SE = tryReq(path.join(SRC, 'send-email.js'));
  const f = put('roof mail');
  MAIL.length = 0;
  const r = SE ? await SE.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer tok-est', origin: 'https://crm.grayco-cs.com' }, body: JSON.stringify({ mode: 'estimate', estId: 'E1', pid: 'P1', to: 'pat.customer@example.com', subject: 'Your GrayCo estimate', html: '<p>Hi</p>', pdf: { ref: f.ref, sha256: f.sha256, name: f.name } }) }) : null;
  const m = MAIL[0] || {};
  ok(r && r.statusCode === 200 && (m.attachments || []).length === 1 && Buffer.from(m.attachments[0].content, 'base64').equals(f.bytes), 'the e-mail has the stored PDF attached', r && r.statusCode);
  ok(/Open my GrayCo portal/.test(m.html || '') && /#t=[^"]*go=papers/.test(m.html || ''), 'the e-mail has the link to the estimate in their portal', String(m.html || '').slice(-400));
}

console.log('— NODE: the portal\'s first sign-in choice (portal.js reach) —');
if (PORTAL) {
  const call = async b => { const r = await PORTAL.handler({ httpMethod: 'POST', headers: { 'x-portal-token': PTOKEN, origin: 'https://portal.grayco-cs.com', 'x-nf-client-connection-ip': '10.0.0.8' }, body: JSON.stringify(Object.assign({ action: 'reach' }, b)) }); return Object.assign({ __s: r.statusCode }, JSON.parse(r.body || '{}')); };
  const a = await call({ op: 'state' });
  ok(a.ok && a.set === false && a.ch.length === 0 && a.canText === true && a.canEmail === true && !/901|example\.com/.test(JSON.stringify(a)), 'a new customer: no choice yet (Portal only), both ways on file — never the number or address', a);
  const b = await call({ op: 'save', ch: ['text', 'email'] });
  ok(b.ok && b.ch.join() === 'text,email', '"Text me too" + "E-mail me too" → saved', b);
  const c = await call({ op: 'state' });
  ok(c.ok && c.set === true && c.ch.indexOf('text') >= 0 && c.ch.indexOf('email') >= 0, 'their choice is the setting staff see on the job (📣 How they want to hear from us)', c);
  const CRL = require(path.join(SRC, '_lib/custreach.js')); let pr = {}; try { pr = await CRL._D.prefs(); } catch (e) {}
  ok(Object.values(pr).some(x => x && Array.isArray(x.ch) && x.ch.indexOf('text') >= 0), 'saved in the same place staff save it (contact prefs, reach)', Object.keys(pr));
  const d = await call({ op: 'save', ch: [], preview: true });
  ok(d.__s === 403, 'a staff preview never saves it', d.__s);
}

/* ── BROWSER ── */
async function browser(build){
  const HARNESS = process.env.GC_HARNESS || path.join(ROOT, 'tools/tests/lib/wN/harness_N.mjs');
  const H = await import(pathToFileURL(HARNESS).href);
  const LB = await import('./lib/slice1/libs.mjs');
  const { computer, sleep, waitFor, cset, cget, signIn, cloud, ACCOUNTS } = H;
  const ADMIN = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === 'u-wesley');
  fs.mkdirSync(SHOTS, { recursive: true });
  Date.now = realNow;   /* the harness's waits time out by the real clock (the node part froze it) */
  console.log('\n— BROWSER (offline harness, made-up data) —');
  cloud.clear();
  const iso = new RealDate(NOW).toISOString(), day = iso.slice(0, 10);
  cset('projects', [{ id: 'PRJES1', name: 'Demo Send Test', autoPO: 'T880', client: 'Demo Pat Tester', clientEmail: 'pat.tester@example.com', clientPhone: '901-555-0123', address: '1 Test Way, Memphis, TN 38103', pm: 'Wesley Johnson', status: 'bidding', type: 'Commercial', created: day, createdAt: iso, savedAt: iso, updatedAt: iso }]);
  cset('customers', [{ id: 'CUES1', name: 'Demo Pat Tester', email: 'pat.tester@example.com', phone: '901-555-0123', address: '1 Test Way, Memphis, TN 38103', billingAddress: '1 Test Way, Memphis, TN 38103', contact: 'Demo Pat Tester', prefer: 'email', createdAt: iso }]);
  cset('estimates', [{ id: 'ESTES1', pid: 'PRJES1', name: 'Demo Send Test', status: 'Draft', date: day, createdAt: iso, savedAt: iso, updatedAt: iso, totalCharge: 4321.5, proposalTemplate: 'std', client: 'Demo Pat Tester',
    lines: [{ id: 'l1', desc: 'Roof tear-off', qty: 10, cost: 100, type: 'labor', cat: 'Roofing', charge: 1500 }, { id: 'l2', desc: 'Shingles', qty: 30, cost: 50, type: 'material', cat: 'Roofing', charge: 2821.5 }] }]);
  cset('leads', []);
  const old = new RealDate(RealDate.now() - 3600e3).toISOString(); for (const [k, r] of cloud) cloud.set(k, Object.assign({}, r, { updated_at: old }));
  const PAGE_CLOCK = '(() => { const R = Date, T = ' + RealDate.parse('2026-12-07T16:00:00Z') + ', off = T - R.now(); class F extends R { constructor(...a){ if (a.length) super(...a); else super(R.now() + off); } static now(){ return R.now() + off; } } F.parse = R.parse; F.UTC = R.UTC; window.Date = F; })();';
  /* app.local is not a secure context: a plain SHA-256 stands in only when crypto.subtle is missing (checked against Node's below) */
  const PAGE_SHA = `(() => { if (window.crypto && window.crypto.subtle && window.crypto.subtle.digest) return;
    const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
    const sha = buf => { const m = new Uint8Array(buf.buffer ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : buf), l = m.length, n = ((l + 9 + 63) >> 6) << 6, b = new Uint8Array(n); b.set(m); b[l] = 0x80;
      const dv = new DataView(b.buffer); dv.setUint32(n - 4, (l * 8) >>> 0); dv.setUint32(n - 8, Math.floor(l / 0x20000000));
      const H = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]), w = new Uint32Array(64), r = (x, k) => (x >>> k) | (x << (32 - k));
      for (let o = 0; o < n; o += 64) { for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4); for (let i = 16; i < 64; i++) { const a = w[i - 15], c = w[i - 2]; w[i] = (w[i - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + w[i - 7] + (r(c, 17) ^ r(c, 19) ^ (c >>> 10))) >>> 0; }
        let [A, B, C, D, E, F, G, X] = H; for (let i = 0; i < 64; i++) { const t1 = (X + (r(E, 6) ^ r(E, 11) ^ r(E, 25)) + ((E & F) ^ (~E & G)) + K[i] + w[i]) >>> 0, t2 = ((r(A, 2) ^ r(A, 13) ^ r(A, 22)) + ((A & B) ^ (A & C) ^ (B & C))) >>> 0; X = G; G = F; F = E; E = (D + t1) >>> 0; D = C; C = B; B = A; A = (t1 + t2) >>> 0; }
        H[0] += A; H[1] += B; H[2] += C; H[3] += D; H[4] += E; H[5] += F; H[6] += G; H[7] += X; }
      const out = new ArrayBuffer(32), ov = new DataView(out); H.forEach((h, i) => ov.setUint32(i * 4, h)); return out; };
    Object.defineProperty(window.crypto, 'subtle', { configurable: true, value: { digest: (alg, data) => /^SHA-256$/i.test(String(alg && alg.name || alg)) ? Promise.resolve(sha(data)) : Promise.reject(new Error('only SHA-256 here')) } }); })();`;
  const C = await computer('owner', { build, init: [PAGE_CLOCK, PAGE_SHA] });
  const STORE = new Map(), FN = [];
  await C.ctx.route(u => /\/storage\/v1\/object\//.test(new URL(u).pathname), async r => {
    const req = r.request(), m = req.method(), p = new URL(req.url()).pathname.split('/').pop();
    const hd = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (m === 'OPTIONS') return r.fulfill({ status: 200, headers: hd });
    if (m === 'POST') { STORE.set(p, req.postDataBuffer()); return r.fulfill({ status: 200, headers: hd, contentType: 'application/json', body: JSON.stringify({ Key: 'crm-files/' + p }) }); }
    const b = STORE.get(p); return b ? r.fulfill({ status: 200, headers: hd, contentType: 'application/pdf', body: b }) : r.fulfill({ status: 404, headers: hd, contentType: 'application/json', body: '{"error":"not found"}' });
  });
  await C.ctx.route(u => new URL(u).pathname.startsWith('/.netlify/functions/'), async r => {
    const req = r.request(), uu = new URL(req.url()), fn = uu.pathname.split('/').pop(); let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) {}
    FN.push({ fn, q: uu.search, body });
    const stored = b => { const p = String(b && b.ref || '').replace('sb:crm-files/', ''), x = STORE.get(p); return !!x && sha(x) === b.sha256; };
    let out = {};
    if (fn === 'send-email' && body.mode === 'estimate') out = stored(body.pdf) ? { ok: true, id: 'm1', from: 'Wesley Johnson <owner@grayco-cs.com>', held: false, portalLink: true, sent: { id: 'es_m' + FN.length, version: 1 } } : { ok: false, blocked: true, error: 'blocked' };
    else if (fn === 'texts' && /estsend/.test(uu.search)) out = stored(body.pdf) ? { ok: true, estSend: true, mms: true, portal: true, id: 'SM1', sent: { id: 'es_t' + FN.length, version: FN.filter(x => x.fn === 'texts' || (x.fn === 'send-email' && x.body.mode === 'estimate')).length } } : { ok: false, blocked: true, error: 'blocked' };
    else if (fn === 'portal-sign') out = { ok: true, id: 'sr' + FN.length, mailed: true };
    else if (fn === 'portal') out = { ok: true, queued: 1 };
    return r.fulfill({ status: out.blocked ? 409 : 200, contentType: 'application/json', body: JSON.stringify(out) });
  });
  await C.ctx.route(u => /html2pdf/.test(u), r => r.abort('blockedbyclient'));
  await C.ctx.route(u => /jspdf\.umd\.min\.js/.test(u), r => r.fulfill({ path: LB.lib('jspdf/dist/jspdf.umd.min.js'), contentType: 'text/javascript' }));
  const p = C.page(); await p.setViewportSize({ width: 1400, height: 900 });
  await signIn(C, ADMIN, 9000);
  await waitFor(C, () => !!(window._gcEstPdf && window._crm && (window._crm.projects || []).some(x => x.id === 'PRJES1') && (window._gcEstimatesState || window._crm.estimates || []).some(x => x.id === 'ESTES1')), null, 90000);
  const shot = async (name, sel) => { const f = path.join(SHOTS, name + '.png'); try { if (sel) { const h = await p.$(sel); if (h) { await h.screenshot({ path: f }); return f; } } await p.screenshot({ path: f }); return f; } catch (e) { return 'screenshot failed: ' + e.message; } };

  /* ── 1. a SAVE never posts: the proposal maker after the quiet minutes (patch ESTIN process) ── */
  const own = pdfBytes('demo own estimate'), ownH = sha(own); STORE.set(ownH + '.pdf', own);
  await p.evaluate(([ref]) => { const set = window._gcSetEstimates; const now = new Date(Date.now() - 20 * 60e3).toISOString();
    set(prev => prev.concat([{ id: 'ESTSAVE1', pid: 'PRJES1', name: 'Demo Saved Official', status: 'Draft', source: 'upload', sourceRef: ref, sourceName: 'Demo own.pdf', totalCharge: 900, createdAt: now, savedAt: now, updatedAt: now, by: 'Wesley Johnson', lines: [{ id: 'l1', desc: 'Gutters', qty: 1, charge: 900 }] }])); }, ['sb:crm-files/' + ownH + '.pdf']);
  await sleep(600);
  const fn0 = FN.length;
  const saveRun = await p.evaluate(async () => {
    /* the shipped setting: the proposal maker ON (automations row default), data-entry mode off — exactly when a save posted it before */
    window._gcPause = { state: () => ({ paused: false }) }; const g0 = window._gcAutoGate; window._gcAutoGate = (k, d, a) => k === 'proposal_maker' ? true : (g0 ? g0(k, d, a) : false);
    const e = (window._gcEstimatesState || window._crm.estimates).find(x => x.id === 'ESTSAVE1');
    let r; try { r = await window._gcEstin.process(e, false); } catch (x) { r = { err: String(x && x.message) }; }
    window._gcAutoGate = g0;
    const e2 = (window._gcEstimatesState || window._crm.estimates).find(x => x.id === 'ESTSAVE1') || {};
    const d = (window._gcProjectDocs || window._crm.projectDocs || []).find(x => x.id === 'DPROP_ESTSAVE1') || null;
    return { r, st: e2.estin && e2.estin.state, doc: d && { share: d.portalShare, wait: d.estinWaiting, note: d.internalNote } };
  });
  await sleep(800);
  const signCalls = FN.slice(fn0).filter(x => (x.fn === 'portal-sign' && x.body.action === 'request') || (x.fn === 'portal' && x.body.action === 'gate'));
  ok(signCalls.length === 0, 'SAVE as official: no portal approval / post is made by the save (owner: "sometimes we save and still have to edit")', signCalls.map(x => x.fn + ':' + String(x.body.apprTitle || x.body.action || '').slice(0, 60)));
  ok((saveRun.st === 'ready' || (saveRun.r && saveRun.r.state === 'ready')) && FN.slice(fn0).every(x => !(x.fn === 'texts' && /estsend|share/.test(x.q)) && !(x.fn === 'texts' && x.body && x.body.to) && !(x.fn === 'send-email' && x.body.mode === 'estimate')), 'the save only keeps the PDF on the job (state "ready") — nothing texted or e-mailed', saveRun);
  ok(!saveRun.doc || (saveRun.doc.share === false), 'the saved PDF is not shown in the portal', saveRun.doc);

  /* ── 2. what the PM did: open the estimate → 📤 Send → 📲 Text customer ── */
  await p.evaluate(() => { window._gcEstPdf._S.busy = false; window._gcEstPdf.openSend('ESTES1'); });
  let dlg = await waitFor(C, () => !!document.getElementById('gc-estpdf-send') || !!document.getElementById('gc-estpdf-prof'), null, 10000);
  if (await p.evaluate(() => !!document.getElementById('gc-estpdf-prof'))) {   /* finish the customer profile when the sheet asks */
    await p.evaluate(() => { const box = document.getElementById('gc-estpdf-prof'); const f = (k, v) => { const i = box.querySelector('[data-f="' + k + '"]'); if (i && !i.value) i.value = v; };
      f('phone', '901-555-0123'); f('email', 'pat.tester@example.com'); const same = box.querySelector('[data-f="same"]'); if (same) { same.checked = true; same.dispatchEvent(new Event('change')); } f('prefer', 'email'); box.querySelector('[data-save]').click(); });
    dlg = await waitFor(C, () => !!document.getElementById('gc-estpdf-send'), null, 10000);
  }
  const ways = await p.evaluate(() => { const o = document.getElementById('gc-estpdf-send'); if (!o) return null; const t = x => { const b = o.querySelector(x); return b ? b.textContent.trim() : null; };
    return { auto: t('[data-auto]'), portal: t('[data-ch="portal"]'), text: t('[data-ch="text"]'), email: t('[data-send]'), both: t('[data-ch="both"]'), ph: (o.querySelector('[data-ph]') || {}).value || '', tx: (o.querySelector('[data-tx]') || {}).value || '' }; });
  ok(ways && /Send/.test(ways.auto || '') && /Portal only/.test(ways.auto || ''), '📤 Send — "their choice: Portal only" (the default)', ways);
  ok(ways && /Post to portal/.test(ways.portal || '') && /Text customer/.test(ways.text || '') && /E-mail customer/.test(ways.email || '') && /Text \+ e-mail/.test(ways.both || ''), 'the send sheet has 📋 Post to portal · 📲 Text customer · ✉️ E-mail customer · 📲 + ✉️ Text + e-mail', ways);
  ok(ways && ways.ph.replace(/\D/g, '').length === 10 && !/\$|4,321|4321/.test(ways.tx), 'the mobile is filled in; the text\'s words carry no price', ways && { ph: ways.ph.length, tx: ways.tx });
  await p.setViewportSize({ width: 1400, height: 1000 });
  await p.evaluate(() => { const b = document.querySelector('#gc-estpdf-send .gcep-how'); if (b) b.scrollIntoView({ block: 'center' }); });
  await sleep(400);
  console.log('    screenshot (send sheet): ' + await shot('1_send_sheet'));
  await p.setViewportSize({ width: 1400, height: 900 });
  const before = FN.length;
  await p.evaluate(() => { const b = document.querySelector('#gc-estpdf-send [data-ch="text"]'); if (b) b.click(); });
  await waitFor(C, () => /Texted|did not go|Not texted|Not sent|Couldn/.test((document.querySelector('#gc-estpdf-send [data-m]') || {}).textContent || ''), null, 30000);
  const said = await p.evaluate(() => (document.querySelector('#gc-estpdf-send [data-m]') || {}).textContent || '');
  const tcall = FN.slice(before).find(x => x.fn === 'texts' && /estsend/.test(x.q));
  const stored = tcall && tcall.body.pdf ? STORE.get(String(tcall.body.pdf.ref).replace('sb:crm-files/', '')) : null;
  ok(!!tcall, '📲 Text customer → the estimate text call (texts ?estsend) — not just a portal link', FN.slice(before).map(x => x.fn + x.q));
  ok(tcall && stored && sha(stored) === tcall.body.pdf.sha256 && stored.slice(0, 5).toString() === '%PDF-', 'the PDF was stored FIRST and the text names exactly those bytes (sha256)', tcall && tcall.body.pdf);
  ok(tcall && String(tcall.body.to).replace(/\D/g, '').length === 10 && tcall.body.auto === false && tcall.body.pid === 'PRJES1', 'to the customer\'s mobile, as the PM\'s own click (not automatic)', tcall && { pid: tcall.body.pid, auto: tcall.body.auto });
  ok(!FN.slice(before).some(x => x.fn === 'send-email' && x.body.mode === 'estimate'), '📲 Text customer does not e-mail');
  ok(/📲 Texted the PDF \+ the portal link/.test(said), 'the sheet says "📲 Texted the PDF + the portal link"', said);
  ok(FN.slice(before).some(x => x.fn === 'portal-sign' && x.body.docRef === (tcall && tcall.body.pdf.ref)), 'the same PDF goes to their portal (portal approval as before)', FN.slice(before).map(x => x.fn));
  await sleep(1200);
  const v1 = await p.evaluate(() => window._gcEstPdf.versions((window._gcEstimatesState || window._crm.estimates).find(x => x.id === 'ESTES1')).map(x => ({ v: x.version, via: x.via, ch: x.channels, sig: !!x.contentSig, to: x.sentTo })));
  ok(v1.length === 1 && v1[0].via === 'crm-text' && v1[0].sig && /text \(…0123\)/.test(v1[0].to || ''), 'the estimate keeps v1 "by text" (only the last 4 of the number shown)', v1);
  /* the mocked outgoing text, as the customer's phone shows it (the words the server makes — node part above) */
  { const pg = await C.ctx.newPage(); await pg.setViewportSize({ width: 390, height: 640 });
    const esc = t => String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    await pg.setContent('<html><body style="margin:0;background:#f2f2f7;font:15px -apple-system,Arial,sans-serif"><div style="padding:14px 12px;text-align:center;color:#555;font-size:12px">GrayCo · Text Message · Today 10:02 AM<br><i>(test mock — nothing was sent)</i></div>' +
      '<div style="margin:0 12px;max-width:290px;border-radius:18px;overflow:hidden;background:#e5e5ea"><div style="background:#fff;padding:14px;display:flex;gap:10px;align-items:center;border-bottom:1px solid #ddd"><div style="width:38px;height:48px;background:#d33;color:#fff;font-weight:700;display:flex;align-items:center;justify-content:center;border-radius:4px">PDF</div><div><b>Estimate - Demo Roof Job.pdf</b><br><span style="color:#666;font-size:12px">MMS attachment</span></div></div>' +
      '<div style="padding:10px 14px;white-space:pre-wrap;word-break:break-word">' + esc(lastText || '(no text was made)') + '</div></div></body></html>');
    await pg.screenshot({ path: path.join(SHOTS, '4_mock_outgoing_text.png') }); await pg.close(); console.log('    screenshot (mocked text): ' + path.join(SHOTS, '4_mock_outgoing_text.png')); }
  await p.evaluate(() => { const o = document.getElementById('gc-estpdf-send'); if (o) o.remove(); });

  /* ── 3. 📤 Send by their choice: Portal only by default → nothing texted / e-mailed; ['text'] → a text, automatic ── */
  const isText = x => x.fn === 'texts' && /estsend/.test(x.q);   /* the estimate text (other texts calls are the page's own polling) */
  const doSend = async (how, setup) => {
    await p.evaluate(setup || (() => {}));
    await p.evaluate(() => { window._gcEstPdf._S.busy = false; const o = document.getElementById('gc-estpdf-send'); if (o) o.remove(); window._gcEstPdf.openSend('ESTES1'); });
    await waitFor(C, () => !!document.getElementById('gc-estpdf-send'), null, 10000);
    await sleep(400);
    const lab = await p.evaluate(() => (document.querySelector('#gc-estpdf-send [data-auto]') || {}).textContent || '');
    const n0 = FN.length;
    await p.evaluate(h => { const o = document.getElementById('gc-estpdf-send'); const b = h === 'auto' ? o.querySelector('[data-auto]') : h === 'email' ? o.querySelector('[data-send]') : o.querySelector('[data-ch="' + h + '"]'); if (b) b.click(); }, how);
    await waitFor(C, () => /Posted|Texted|E-mailed|Sent to|did not go|Not sent|Not texted|Couldn|goes at/.test((document.querySelector('#gc-estpdf-send [data-m]') || {}).textContent || ''), null, 20000);
    const msg = await p.evaluate(() => (document.querySelector('#gc-estpdf-send [data-m]') || {}).textContent || '');
    await sleep(600);
    return { lab, msg, calls: FN.slice(n0) };
  };
  const a1 = await doSend('auto');
  ok(/Portal only/.test(a1.lab) && !a1.calls.some(x => isText(x) || (x.fn === 'send-email' && x.body.mode === 'estimate')) && /Posted for the customer portal/.test(a1.msg), '📤 Send with no choice saved = Portal only: posted, nothing texted or e-mailed', { lab: a1.lab, msg: a1.msg, calls: a1.calls.map(x => x.fn + x.q) });
  const a2 = await doSend('auto', () => { const CPx = window._gcContactPref; if (CPx && CPx._cp) { CPx._cp.people = CPx._cp.people || {}; CPx._cp.people[CPx.pkey('job', 'PRJES1')] = { reach: { ch: ['text'] } }; } });
  const t2 = a2.calls.find(isText);
  ok(/Text \(\+ portal\)/.test(a2.lab) && t2 && t2.body.auto === true && !a2.calls.some(x => x.fn === 'send-email' && x.body.mode === 'estimate'), 'staff turned texts on for the job → 📤 Send texts the PDF + portal link (an automatic text: 7 AM–6 PM)', { lab: a2.lab, calls: a2.calls.map(x => x.fn + (x.body.auto ? ':auto' : '')) });
  const a3 = await doSend('email');
  ok(a3.calls.some(x => x.fn === 'send-email' && x.body.mode === 'estimate') && !a3.calls.some(isText), '✉️ E-mail customer (one-off, whatever their choice) → the e-mail only', a3.calls.map(x => x.fn));
  const a4 = await doSend('both');
  ok(a4.calls.some(x => x.fn === 'send-email' && x.body.mode === 'estimate') && a4.calls.some(x => isText(x) && x.body.auto === false), '📲 + ✉️ Text + e-mail → both, as the PM\'s click', a4.calls.map(x => x.fn));
  await p.evaluate(() => { const o = document.getElementById('gc-estpdf-send'); if (o) o.remove(); });

  /* ── 4. the estimate card: the buttons, and "older version" after an edit (never re-sent by itself) ── */
  await p.evaluate(() => { try { sessionStorage.setItem('grayco_subtab', 'projestimates'); } catch (e) {} const j = (window._crm.projects || []).find(x => x.id === 'PRJES1'); if (window._navToJob) window._navToJob('PRJES1'); else if (window._openJobDetail) window._openJobDetail(j); });
  await sleep(1500);
  await p.evaluate(() => { const b = [...document.querySelectorAll('button,div')].find(x => x.offsetParent && /^📝 Estimates \(/.test((x.textContent || '').trim())); if (b) b.click(); });
  await waitFor(C, () => !!document.querySelector('.gcep-slot[data-est="ESTES1"]'), null, 20000);
  await sleep(4500);
  const card1 = await p.evaluate(() => { const s = document.querySelector('.gcep-slot[data-est="ESTES1"]'); return s ? { t: s.textContent, only: [...s.querySelectorAll('[data-ep="send"]')].map(b => b.getAttribute('data-only')), old: !!s.querySelector('[data-ep-old]') } : null; });
  ok(card1 && ['auto', 'portal', 'text', 'email', 'both'].every(k => card1.only.indexOf(k) >= 0), 'the estimate card has the same buttons (📤 Send again · 📋 · 📲 · ✉️ · both)', card1 && card1.only);
  ok(card1 && !card1.old, 'no "older version" warning while the estimate is what was sent', card1 && card1.t.slice(0, 200));
  const n5 = FN.length;
  await p.evaluate(() => { window._gcSetEstimates(prev => prev.map(x => x.id === 'ESTES1' ? Object.assign({}, x, { totalCharge: 4999, lines: x.lines.concat([{ id: 'l3', desc: 'Drip edge', qty: 1, charge: 677.5 }]), updatedAt: new Date().toISOString() }) : x)); });
  await sleep(4500);
  const card2 = await p.evaluate(() => { const s = document.querySelector('.gcep-slot[data-est="ESTES1"]'); const o = s && s.querySelector('[data-ep-old]'); return o ? { t: o.textContent, btn: !!o.querySelector('[data-ep="send"]') } : null; });
  ok(card2 && /older version/.test(card2.t) && /Re-send/.test(card2.t) && card2.btn, 'edited after it went out → "⚠ Changed since v… — the customer has the older version" + 🔁 Re-send / re-post', card2);
  ok(!FN.slice(n5).some(x => isText(x) || (x.fn === 'portal-sign' && x.body.action === 'request') || (x.fn === 'send-email' && x.body.mode === 'estimate')), 'the edit re-sends nothing by itself', FN.slice(n5).map(x => x.fn));
  await p.evaluate(() => { const s = document.querySelector('.gcep-slot[data-est="ESTES1"]'); if (s) s.scrollIntoView({ block: 'center' }); });
  await sleep(400);
  console.log('    screenshot (card, older version): ' + await shot('5_card_older_version', '.gcep-slot[data-est="ESTES1"]'));
  /* the delivery choice on the job (📣 How they want to hear from us — the setting 📤 Send follows) */
  const prefSel = await p.evaluate(() => { let x = [...document.querySelectorAll('div,section,details')].filter(d => d.offsetParent && /How they want to hear from us/.test(d.textContent || '') && (d.textContent || '').length < 900).sort((a, b) => a.textContent.length - b.textContent.length)[0]; if (!x && window._gcCustReach && window._gcCustReach.jobSlot) { const s = document.querySelector('.gcep-slot[data-est="ESTES1"]'), pj = (window._crm.projects || []).find(q => q.id === 'PRJES1'); if (s && pj) { const d = document.createElement('div'); d.style.cssText = 'padding:10px;background:#fff;max-width:640px'; d.innerHTML = '<b>Customer — ' + pj.client + '</b>' + window._gcCustReach.jobSlot(pj); s.parentNode.insertBefore(d, s); x = d; } }   /* the job's 👷 Subs & portal sheet shows this same control */
    if (!x) return null; x.setAttribute('data-test-pref', '1'); x.scrollIntoView({ block: 'center' }); return x.textContent.slice(0, 160); });
  await sleep(400);
  console.log('    screenshot (job delivery choice): ' + (prefSel ? await shot('2_job_delivery_choice', '[data-test-pref="1"]') : '(📣 control not on this screen)'));
  ok(!C.errs.filter(e => !/favicon|ResizeObserver/i.test(String(e))).length, 'no page errors', C.errs.slice(0, 5));

  /* ── the portal's first sign-in card (portal-reach.js on the portal's own styles; the portal answer is faked) ── */
  { const css = (fs.readFileSync(path.join(build, 'portal.html'), 'utf8').match(/<style[\s\S]*?<\/style>/g) || []).join('\n');
    const pg = await C.ctx.newPage(); await pg.setViewportSize({ width: 390, height: 720 });
    let saved = null;
    await pg.route(u => /^https:\/\/portal\.test\//.test(u), r => { const u = new URL(r.request().url());
      if (u.pathname === '/') return r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + css + '</head><body><div id="tabs"><nav class="tabs"><button data-tab="home" aria-selected="true">Home</button></nav></div><main id="main"><div class="col-r"><div class="card"><h2>Demo Roof Job</h2><p>Welcome to your GrayCo portal.</p></div></div></main><script>window.GCPortalMain={cur:function(){return {token:"' + PTOKEN + '",pid:"P1",shown:true,lang:"en"};}};</script><script src="/portal-reach.js"></script></body></html>' });
      if (u.pathname === '/portal-reach.js' && !fs.existsSync(path.join(build, 'portal-reach.js'))) return r.fulfill({ status: 404, body: '' });
      if (u.pathname === '/portal-reach.js') return r.fulfill({ contentType: 'text/javascript; charset=utf-8', path: path.join(build, 'portal-reach.js') });
      if (u.pathname === '/.netlify/functions/portal') { const b = JSON.parse(r.request().postData() || '{}'); if (b.op === 'save') saved = b; return r.fulfill({ contentType: 'application/json', body: JSON.stringify(b.op === 'save' ? { ok: true, set: true, ch: b.ch } : { ok: true, set: false, ch: [], canText: true, canEmail: true }) }); }
      return r.fulfill({ status: 404, body: '' }); });
    await pg.goto('https://portal.test/');
    const has = await pg.waitForSelector('#gcReach', { timeout: 8000 }).then(() => true, () => false);
    ok(has && await pg.evaluate(() => /Text me too/.test(document.getElementById('gcReach').textContent) && /E-mail me too/.test(document.getElementById('gcReach').textContent) && /Portal only is fine/.test(document.getElementById('gcReach').textContent)), 'portal first sign-in: "📲 How should we keep you updated?" — ☐ Text me too · ☐ E-mail me too · Portal only is fine');
    await pg.screenshot({ path: path.join(SHOTS, '3_portal_first_signin.png') }); console.log('    screenshot (portal first sign-in): ' + path.join(SHOTS, '3_portal_first_signin.png'));
    if (has) { await pg.evaluate(() => { const i = document.querySelector('#gcReach input[data-pr="text"]'); if (i) i.click(); document.getElementById('gcReachSave').click(); }); await sleep(800); }
    ok(saved && Array.isArray(saved.ch) && saved.ch.join() === 'text', 'ticking "Text me too" + Save saves their choice (text)', saved);
    await pg.close(); }
  await C.b.close();
}

const build = process.argv[2];
if (build) await browser(build);
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
