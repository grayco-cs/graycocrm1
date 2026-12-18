// netlify/functions/est-pdf.js — patch ESTSEND (owner 12/18): the estimate PDF a PM texted to a customer.
//   PUBLIC (no sign-in; the public-endpoint guard): GET /ep/<code> (netlify.toml → ?c=<code>) → the exact PDF the CRM stored for
//   that send (private file storage, read with the service key; its fingerprint checked), shown inline. Twilio fetches the same
//   address as the MMS media. An unknown / expired / turned-off code → the SAME "not active" answer every time, after the same wait.
//   The code is never stored (only its SHA-256, _lib/estlink.js); the link runs out in 30 days. Nothing is sent from here.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: every outbound send is checked first (this function sends nothing) */
const EL = require('./_lib/estlink.js');
const MIN_FAIL_MS = 250, OFFICE_PHONE = '901-585-0944', INLINE_MAX = 5 * 1024 * 1024;
function s(v){ return v == null ? '' : String(v).trim(); }
function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
function core(){ return (exports._deps && exports._deps.core) || require('./portal.js')._core; }
function EP(){ return require('./_lib/estpdf.js'); }
function notActive(t0){
  const wait = MIN_FAIL_MS - (Date.now() - t0);
  return (wait > 0 ? sleep(wait) : Promise.resolve()).then(function(){
    return { statusCode: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
      body: '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GrayCo</title><body style="font:16px Arial,sans-serif;max-width:480px;margin:40px auto;padding:0 16px;color:#14202E"><h2>This link is not active</h2><p>It may have run out. Your estimate is also in your GrayCo portal, or call GrayCo at ' + OFFICE_PHONE + '.</p></body>' };
  });
}
exports.handler = async function(event){
  event = event || {};
  const t0 = Date.now(), m = s(event.httpMethod).toUpperCase() || 'GET';
  if (m !== 'GET' && m !== 'HEAD') return { statusCode: 405, headers: { Allow: 'GET, HEAD' }, body: '' };
  const q = event.queryStringParameters || {};
  let code = s(q.c); if (!code) { const mm = /\/ep\/([^/?#]+)/.exec(s(event.path || event.rawUrl)); if (mm) code = decodeURIComponent(mm[1]); }
  let rec = null; try { rec = await EL.resolve(core(), code); } catch (e) { rec = null; }
  if (!rec) return notActive(t0);
  const got = await EP().readPdf(rec.ref);
  if (!got.ok || (rec.sha256 && got.sha256 !== rec.sha256)) return notActive(t0);
  const name = (s(rec.name) || 'Estimate.pdf').replace(/[^\w .()#-]+/g, '-').replace(/(\.pdf)?$/i, '.pdf');
  const hd = { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="' + name + '"', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' };
  if (got.size > INLINE_MAX) {   /* too big for one answer: a fresh signed link to the private file that runs out in 10 minutes */
    const lk = await require('./_lib/jobshare.js').signLinks([rec.ref], 600);
    return lk[rec.ref] ? { statusCode: 302, headers: { Location: lk[rec.ref], 'Cache-Control': 'no-store' }, body: '' } : notActive(t0);
  }
  return { statusCode: 200, headers: hd, body: m === 'HEAD' ? '' : got.buf.toString('base64'), isBase64Encoded: m !== 'HEAD' };
};
exports._deps = null;
/* patch MAILGUARD: 🛡 the public-endpoint guard (_lib/pubguard.js) */
exports.handler = require('./_lib/pubguard.js').wrap('est-pdf', exports.handler, { preset: 'open' });
