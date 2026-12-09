// netlify/functions/portal-pay.js
// GrayCo — PAY NOW IN THE CUSTOMER PORTAL (patch PORTALPAY, owner 12/7). The rules live in _lib/portalpay.js.
//
// PUBLIC (the customer's link code in x-portal-token, or a portal session — exactly like portal.js / portal-sign.js; a customer only
// ever reaches their OWN job: the job comes from the link / session, never from the request):
//   POST {action:'checkout', invoiceId, method:'card'|'ach'} → { url } — the processor's secure payment page for that invoice's
//        open balance (the server's amount). No processor key → 409 "Pay by check or call us". A staff preview never pays.
//   POST {action:'status', id?}                             → this job's online payments (the return page; read only)
// THE PROCESSOR (Stripe) — no portal code:
//   POST ?hook=stripe   (header Stripe-Signature)         → checkout.session.completed / async_payment_succeeded / _failed / expired.
//        Unsigned or a bad signature → 400 and nothing changes. Only this marks a payment paid.
//   GET  ?ping=1                                          → { ready, processor, missing: [names of the variables still to set] }
// Env: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET (+ the portal's SUPABASE_URL, SUPABASE_SERVICE_KEY, optional PORTAL_BASE_URL).
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const PP = require('./_lib/portalpay.js');
function core(){ return require('./portal.js')._core; }
function s(v){ return v == null ? '' : String(v).trim(); }
function gcHeader(event, name){ const h = (event && event.headers) || {}; const k = Object.keys(h).find(function(x){ return x.toLowerCase() === name; }); return k ? String(h[k] == null ? '' : h[k]) : ''; }
function portalOrigin(){ const v = s(process.env.PORTAL_BASE_URL).replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : 'https://portal.grayco-cs.com'; }
function cors(event){
  const allowed = (process.env.SITE_ORIGIN || 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com').split(',').concat([portalOrigin()]).map(function(x){ return x.trim().replace(/\/$/, ''); }).filter(Boolean);
  const origin = gcHeader(event, 'origin').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], 'Vary': 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, x-portal-token, x-portal-session',
    'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' };
}
function reply(code, headers, obj){ return { statusCode: code, headers: headers, body: JSON.stringify(obj) }; }
function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
const writes = new Map();
function tooManyWrites(k){ const now = Date.now(); let w = writes.get(k); if (!w || now - w.start > 10 * 60e3) { w = { start: now, n: 0 }; writes.set(k, w); } w.n++; if (writes.size > 5000) writes.delete(writes.keys().next().value); return w.n > 12; }

exports.handler = async function(event){
  event = event || {};
  const t0 = Date.now(), qs = event.queryStringParameters || {}, headers = cors(event);
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: headers, body: '' };
  if (event.httpMethod === 'GET' && (qs.ping === '1' || qs.ping === 'true')) {
    const P = PP.processor();
    return reply(200, headers, { ok: true, ready: !!P, processor: P ? P.name : null, mode: P ? (P.live ? 'live' : 'test') : null, missing: PP.setupMissing() });   /* names only, never a value */
  }
  if (event.httpMethod !== 'POST') return reply(405, headers, { ok: false, error: 'Method not allowed' });
  const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : String(event.body || '');
  if (raw.length > 200000) return reply(413, headers, { ok: false, error: 'Too big' });

  /* the processor's webhook: the signature over the RAW body is the only way in */
  if (s(qs.hook) === 'stripe' || gcHeader(event, 'stripe-signature')) {
    try { const r = await PP.webhook(raw, gcHeader(event, 'stripe-signature')); return reply(r.status, headers, r.out); }
    catch (e) { return reply(500, headers, { ok: false, error: 'webhook error' }); }   /* the processor retries */
  }

  let body = {};
  try { body = JSON.parse(raw || '{}') || {}; } catch (e) { return reply(400, headers, { ok: false, error: 'Bad request' }); }
  if (typeof body !== 'object' || Array.isArray(body)) return reply(400, headers, { ok: false, error: 'Bad request' });
  const action = s(body.action);
  if (action !== 'checkout' && action !== 'status') return reply(400, headers, { ok: false, error: 'Bad request' });
  const C = core(), ip = C.ipOf(event);
  if (C.limited(ip)) { await sleep(250); return reply(429, headers, { ok: false, error: 'Too many tries. Please call GrayCo ' + C.OFFICE_PHONE + '.' }); }
  const notActive = async function(){ const wait = 250 + Math.floor(Math.random() * 60) - (Date.now() - t0); if (wait > 0) await sleep(wait); return reply(404, headers, { ok: false, error: C.NOT_ACTIVE }); };
  const token = s(gcHeader(event, 'x-portal-token')), sess = s(gcHeader(event, 'x-portal-session'));
  if ((!C.TOKEN_RE.test(token) && !sess) || !C.svcKey()) { C.noteBad(ip); return notActive(); }
  let row = null;
  try { row = C.TOKEN_RE.test(token) ? await C.tokenRow(token) : await C.sessionRow(sess, s(body.projectId)); } catch (e) { row = null; }
  if (!row && !C.TOKEN_RE.test(token)) { try { row = await C.cpreviewRow(sess, s(body.projectId)); } catch (e) { row = null; } }   /* 👁 staff preview — read only */
  if (!row || row.revoked === true) { C.noteBad(ip); return notActive(); }
  const ctx = { pid: s(row.project_id), ip: ip, preview: !!row.preview || body.preview === true };
  try {
    if (action === 'status') { const r = await PP.status(ctx, body); return reply(r.status, headers, r.out); }
    try { const d0 = await C.crmData(false), p0 = C.findProject(d0, ctx.pid); const pa = p0 ? (await require('./_lib/portaldef.js').forEvent(C, event, d0, p0, body)).a : null;   /* patch PORTALDEF: the pay buttons for THIS person */
      if (pa && !(pa.pay && (pa.doc_invoice || pa.money))) return reply(403, headers, { ok: false, error: 'Paying online is not on your portal. ' + PP.CHECK_SAY }); } catch (e) {}
    if (ctx.preview) return reply(403, headers, { ok: false, preview: true, error: 'This is a preview — only the customer can pay from their own portal.' });
    if (tooManyWrites(s(row.token) || ctx.pid)) return reply(429, headers, { ok: false, error: 'Too many tries. Please call GrayCo ' + C.OFFICE_PHONE + '.' });
    const r = await PP.checkout(ctx, body); return reply(r.status, headers, r.out);
  } catch (e) { return reply(500, headers, { ok: false, error: 'Something went wrong. ' + PP.CHECK_SAY }); }
};
exports._pp = PP;
exports._reset = function(){ writes.clear(); };   /* tests */
