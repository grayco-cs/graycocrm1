/* ============================================================================
   GrayCo — THE ESTIMATE PDF BY TEXT (patch ESTSEND).   netlify/functions/_lib/estlink.js

   Owner 12/18: a PM texted an estimate to a customer and all they got was a portal link — "when we send estimate to a
   customer … it should be sent as a pdf in the text and a portal link".

   A text cannot carry a private file, so the text carries a SHORT, SIGNED, EXPIRING link to the exact PDF the CRM stored
   (crm-files, private — never a public bucket): crm.grayco-cs.com/ep/<code> (netlify.toml → est-pdf.js). The same link is
   the MMS media (Twilio fetches it once and attaches the PDF on US numbers that take MMS).
     · the code is random (128 bits), shown once in the text and never stored: only its SHA-256 is kept (like 📱 photo links);
     · it runs out in 30 days (at most 90); "off" archives it (offAt / offBy) — never deleted;
     · it opens ONE file: the estimate PDF the PM chose to send (its fingerprint is checked again on every open).
   Store: gc_kv "gc_est_pdf_links" (a list, written with portal.js kvListUpdate so no save is lost).
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const KEY = 'gc_est_pdf_links', DAYS = 30, MAX_DAYS = 90, KEEP = 5000;
const CODE_RE = /^[A-Za-z0-9_-]{20,40}$/;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function hashOf(code){ return crypto.createHash('sha256').update(s(code)).digest('hex'); }
function base(){ const v = s(process.env.SHARE_BASE_URL).replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : 'https://crm.grayco-cs.com'; }
function live(rec, now){ return !!rec && !s(rec.offAt) && rec.deleted !== true && Date.parse(s(rec.expiresAt)) > (now || Date.now()); }
function urlOf(code){ return base() + '/ep/' + code; }
/* o: { ref, sha256, estId, pid, name, by, days } → { ok, url, expiresAt, id } */
async function create(core, o){
  o = o || {};
  if (!/^sb:crm-files\/[0-9a-f]{64}\.pdf$/i.test(s(o.ref))) return { ok: false, error: 'not a PDF in the CRM' };
  const days = Math.max(1, Math.min(MAX_DAYS, Number(o.days) || DAYS)), now = Date.now();
  const code = crypto.randomBytes(16).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const rec = { id: 'el_' + now.toString(36) + crypto.randomBytes(3).toString('hex'), hash: hashOf(code), ref: s(o.ref), sha256: s(o.sha256).toLowerCase(),
    estId: s(o.estId).slice(0, 90), pid: s(o.pid).slice(0, 80), name: s(o.name).replace(/[\\/\r\n\0"]/g, ' ').slice(0, 140) || 'Estimate.pdf',
    createdAt: new Date(now).toISOString(), createdBy: s(o.by).slice(0, 120), expiresAt: new Date(now + days * 86400000).toISOString(), via: s(o.via).slice(0, 30) || 'text' };
  const has = function(l){ return l.some(function(x){ return x && x.id === rec.id; }); };
  const w = await core.kvListUpdate(KEY, function(l){ return has(l) ? null : { list: l.concat([rec]).slice(-KEEP), check: has }; });
  if (!w || !w.ok) return { ok: false, error: 'The PDF link could not be saved — try again.' };
  return { ok: true, url: urlOf(code), expiresAt: rec.expiresAt, id: rec.id };
}
/* the code from a text → its record while it is live, else null */
async function resolve(core, code){
  if (!CODE_RE.test(s(code))) return null;
  const cur = await core.kvListRead(KEY); if (!cur) return null;
  const h = hashOf(code), rec = arr(cur.list).find(function(x){ return x.hash === h; }) || null;
  return live(rec) ? rec : null;
}
/* the words of the text: no price (staff-only numbers stay in the PDF the PM chose to send) */
function smsText(o){
  o = o || {};
  const lead = s(o.text) || ('GrayCo: your estimate for ' + (s(o.job) || 'your project') + ' is ready.');
  return [lead, o.pdfUrl ? 'Estimate PDF: ' + o.pdfUrl : '', o.portal ? 'Review and sign in your portal: ' + o.portal : '', o.pdfUrl ? '(the PDF link works for 30 days)' : ''].filter(Boolean).join('\n');
}
module.exports = { KEY, DAYS, CODE_RE, hashOf, base, urlOf, live, create, resolve, smsText };
