/* ============================================================================
   GrayCo — THE FILE ON AN E-MAILED BID, READ.   netlify/functions/_lib/emailbidread.js   (patch MAILQUOTE, owner 12/3)

   Owner (12/3, the live Belltower "Bids received"): a sub's bid that is only in the attached PDF showed "$0" — "none of these are right".
   When the e-mail body has no price (_lib/mailquote.js read) and the e-mail has a PDF / picture / Word / Excel file, the file is read by
   the same document reader the bid site uses for sub bid PDFs (_lib/bidread.js — total, every line with qty / unit / price, inclusions,
   exclusions, alternates, clarifications), and the read is kept on the e-mailed bid (x.read) so staff compare quotes line by line.
   Until it is read the bid shows "❓ amount not found — open the PDF" (never $0) and staff can type the amount.
   Runs in the bid inbox's background function (no browser timers): when the e-mail arrives, and for e-mailed bids already stored the
   first time GrayCo staff load them (each one once; a failed read is not retried by itself — 📄 Read again).
   Staff only; never sent to a sub.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }

const READABLE = /\.(pdf|png|jpe?g|gif|webp|docx|xlsx|xlsm|csv|txt)$/i;
function fileOf(x){
  const fs = arr(x && x.files).filter(function(f){ return f && s(f.ref) && (READABLE.test(s(f.name)) || /pdf|image\/|officedocument|csv|text\/plain/i.test(s(f.type))); });
  /* a PDF first (the proposal), then a picture, then a document */
  return fs.filter(function(f){ return /pdf/i.test(s(f.type)) || /\.pdf$/i.test(s(f.name)); })[0] || fs.filter(function(f){ return /image\//i.test(s(f.type)) || /\.(png|jpe?g|gif|webp)$/i.test(s(f.name)); })[0] || fs[0] || null;
}
/* does this e-mailed bid need its file read? (no price in the body, a readable file, not read / queued yet) */
function needs(x){
  if (!x || typeof x !== 'object' || x.kind === 'unsorted') return false;
  if (x.read && typeof x.read === 'object') return false;
  if (x.readQueuedAt && Date.now() - Date.parse(x.readQueuedAt) < 6 * 3600e3) return false;
  if (x.amount != null && x.amount !== '') return false;
  /* patch MAILQUOTE2 (owner 12/10: "the real amount is in the PDF"): a quote file is ALWAYS read — its total wins over the body */
  try { if (require('./subbids.js').isOwnRec(x)) return false; } catch (e) {}
  return !!fileOf(x);
}
async function fileBuf(f){
  const ref = s(f && f.ref), m = /^sb:crm-files\/([0-9a-f]{64}\.[a-z0-9]{1,8})$/.exec(ref);
  if (!m) return null;
  const k = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY), H = /^[\w-]+\.[\w-]+\.[\w-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k };
  const base = (process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '');
  const r = await fetch(base + '/storage/v1/object/crm-files/' + m[1], { headers: H }).catch(function(){ return null; });
  return r && r.ok ? Buffer.from(await r.arrayBuffer()) : null;
}
/* read the e-mailed bid's file → the read record (never throws) */
async function readFile(x, opt){
  opt = opt || {};
  const f = fileOf(x), at = new Date().toISOString();
  if (!f) return { status: 'failed', at: at, why: 'No file to read.' };
  const buf = await (opt.fileBuf || fileBuf)(f);
  if (!buf) return { status: 'failed', at: at, why: 'The file could not be opened.', file: s(f.name).slice(0, 160) };
  const BR = require('./bidread.js'), name = s(f.name), ext = (/\.([a-z0-9]{2,5})$/i.exec(name) || [])[1] || '';
  let kind = 'pdf';
  if (/image\//i.test(s(f.type)) || /^(png|jpe?g|gif|webp)$/i.test(ext)) kind = 'image';
  else if (!/pdf/i.test(s(f.type)) && !/^pdf$/i.test(ext)) kind = 'text';
  let r;
  if (kind === 'pdf') r = await BR.read(buf, null, { name: name, timeoutMs: opt.timeoutMs || 60000 });
  else {
    let text = '';
    if (kind === 'text') { try { text = require('./tradeguess.js').text(buf, ext.toLowerCase()); } catch (e) { text = ''; } if (!text) return { status: 'failed', at: at, why: 'No text in the file.', file: name.slice(0, 160) }; }
    r = await BR.read(buf, null, { name: name, timeoutMs: opt.timeoutMs || 60000, media: kind === 'image' ? (s(f.type) || 'image/' + (ext.toLowerCase() === 'jpg' ? 'jpeg' : ext.toLowerCase())) : '', text: text });
  }
  r = Object.assign({}, r, { file: name.slice(0, 160), auto: opt.by ? undefined : true, by: opt.by || undefined });
  return r;
}
/* the background drain: read each listed e-mailed bid's file and keep the read on its record */
async function drain(ids, deps){
  const out = [];
  for (const id of arr(ids).map(s).filter(Boolean).slice(0, 6)) {
    const x = arr(await deps.kvGet(deps.KEY)).find(function(y){ return y && y.id === id; });
    if (!x || (x.read && typeof x.read === 'object' && !deps.force)) { out.push({ id: id, skipped: true }); continue; }
    const r = await readFile(x, { by: deps.by, fileBuf: deps.fileBuf });
    await deps.kvCas(deps.KEY, function(v){ const l = arr(v); const y = l.find(function(z){ return z && z.id === id; }); if (!y) return undefined; y.read = r; delete y.readQueuedAt; return l; });
    out.push({ id: id, status: r.status });
  }
  return out;
}
/* staff load: mark the ones that need a read as queued and hand them to the background function (each once) */
async function queue(items, deps){
  const ids = arr(items).filter(needs).map(function(x){ return s(x.id); }).slice(0, 6);
  if (!ids.length) return { queued: 0 };
  try {
    const at = new Date().toISOString();
    await deps.kvCas(deps.KEY, function(v){ const l = arr(v); let n = 0; l.forEach(function(y){ if (y && ids.indexOf(y.id) >= 0 && !y.read) { y.readQueuedAt = at; n++; } }); return n ? l : undefined; });
    const ok = await deps.handOff({ type: 'subbid.read', ids: ids });
    return { queued: ok ? ids.length : 0 };
  } catch (e) { return { queued: 0, error: s(e && e.message).slice(0, 120) }; }
}
module.exports = { needs, fileOf, readFile, drain, queue };
