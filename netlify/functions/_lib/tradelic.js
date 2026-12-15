/* ============================================================================
   GrayCo — A LICENSED TRADE NEEDS THE LICENSE ON FILE.   netlify/functions/_lib/tradelic.js   (patch TRADELIC)

   Owner 12/10: a sub may not sign up for Electrical or HVAC (or add that trade on My Profile) without uploading their state contractor
   license for that trade — the license number AND the license file (PDF or image). Plumbing is split: "Plumbing — general (service &
   repair)" needs no license; "Plumbing — new construction" needs one, like Electrical / HVAC. An expired license counts as missing.
   Enforced HERE, on the server (the bid site's form only helps). The trade rule itself (which trades, which papers count) is in
   /trades-core.js (licNeed / licMissing — one file for the server, the bid site and the CRM page).

     preUpload(body, D)       the sign-up's license file goes up BEFORE the account exists: a signed upload into
                              pre/lic/<yyyy-mm>/<random>-<name> + a ticket (HMAC of that path) — nothing else can be named there
     signup(p, D)             register(): the licensed trades picked → each needs a license entry { trades, number, state, expires,
                              path, ticket, read }: the ticket holds, the file is there and IS a PDF / image (its first bytes), a
                              number, not expired (the date read from the paper — sealed by coiread — wins over a typed one).
                              Missing → 400 code license_required (missing: the trade ids, English / Spanish message). → the cleaned list
     saveSignup(profile, lics, D)  after the account is made: each file copied to u/<id>/ (the sub's own folder, the pre copy kept) and
                              saved as a My Documents paper (type license, licTrades, licNumber, licState, expirationDate, docRead)
     profileAdd(nx, old, items, lang)  My Profile: a licensed trade being ADDED (not one they already had) needs a valid license on
                              file covering it → 400 code license_required. Trades they already had are never refused (no data loss).
   Nothing here sends an e-mail or a text.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function clip(v, n){ return s(v).slice(0, n); }
function Fail(status, message, extra){ const e = new Error(message); e.status = status; if (extra) e.extra = extra; return e; }
function TC(){ return require('./trades.js'); }
function today(){ return new Date().toISOString().slice(0, 10); }
function ymd(v){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); return m ? m[0] : ''; }

const PRE = /^pre\/lic\/\d{4}-\d{2}\/[0-9a-f]{16}-[A-Za-z0-9._-]{1,80}$/;
function secret(){ return 'tradelic|' + (s(process.env.SUPABASE_SERVICE_KEY) || s(process.env.SUPABASE_SERVICE_ROLE_KEY) || 'dev'); }
function ticketOf(path){ return crypto.createHmac('sha256', secret()).update(s(path)).digest('hex').slice(0, 32); }
function ticketOk(path, t){ if (!PRE.test(s(path)) || !/^[0-9a-f]{32}$/.test(s(t))) return false; const a = Buffer.from(ticketOf(path)), b = Buffer.from(s(t)); return a.length === b.length && crypto.timingSafeEqual(a, b); }

/* the words (English / Spanish) */
function say(lang, ids, kind, V){
  const es = lang === 'es', names = TC().licLabel(ids, es ? 'es' : 'en', V);
  if (kind === 'expired') return es ? 'La licencia para ' + names + ' está vencida. Suba su licencia vigente (el archivo y el número) — una licencia vencida cuenta como faltante.'
    : 'The license for ' + names + ' has expired. Upload your current license (the file and its number) — an expired license counts as missing.';
  if (kind === 'file') return es ? 'El archivo de la licencia para ' + names + ' no llegó o no es un PDF / foto. Escójalo otra vez.'
    : 'The license file for ' + names + ' did not arrive or is not a PDF / photo. Pick it again.';
  if (kind === 'profile') return es ? 'Para agregar ' + names + ' necesita su licencia estatal de contratista en archivo. Súbala en Mis Documentos → Licencia (el archivo y su número) y luego agregue el oficio.'
    : 'To add ' + names + ' you need your state contractor license on file. Upload it in My Documents → License (the file and its number), then add the trade.';
  return es ? names + ' necesita su licencia estatal de contratista: escriba el número de licencia y suba el archivo (PDF o foto). Plomería general (servicio y reparación) no la necesita.'
    : names + ' needs your state contractor license: type the license number and upload the license file (PDF or photo). General plumbing (service & repair) does not need one.';
}
function need(ids, lang, kind, V){ return Fail(400, say(lang, ids, kind, V), { code: 'license_required', missing: ids, why: kind || 'missing' }); }

/* ── the upload before the account exists ── */
async function preUpload(body, D){
  body = body || {};
  const size = Number(body.size) || 0;
  if (size <= 0 || size > D.MAX_FILE) throw Fail(413, 'Files can be up to 50 MB.');
  const name = D.safeName(body.name), type = s(body.type).toLowerCase();
  if (!(/^(application\/pdf|image\/)/.test(type) || /\.(pdf|png|jpe?g|gif|webp|heic|heif|tiff?|bmp)$/i.test(name))) throw Fail(400, body.lang === 'es' ? 'La licencia debe ser un PDF o una foto.' : 'The license must be a PDF or a photo.');
  const path = 'pre/lic/' + new Date().toISOString().slice(0, 7) + '/' + crypto.randomBytes(8).toString('hex') + '-' + name;
  const r = await fetch(D.sbUrl() + '/storage/v1/object/upload/sign/' + D.BUCKET + '/' + path.split('/').map(encodeURIComponent).join('/'), { method: 'POST', headers: D.H(), body: '{}' });
  if (!r.ok) throw Fail(502, 'Could not prepare the upload (' + r.status + ').');
  const j = await r.json();
  return { ok: true, path: path, ticket: ticketOf(path), url: D.sbUrl() + '/storage/v1' + j.url, apikey: D.anonKey() };
}
/* the first bytes of a stored file → 'pdf' | 'image' | '' */
function kindOf(buf){
  if (!buf || buf.length < 4) return '';
  const h = buf.slice(0, 16), a = h.toString('latin1');
  if (buf.slice(0, 1024).toString('latin1').indexOf('%PDF') > -1) return 'pdf';
  if (h[0] === 0xFF && h[1] === 0xD8) return 'image';                                   // JPEG
  if (h[0] === 0x89 && a.slice(1, 4) === 'PNG') return 'image';                         // PNG
  if (a.slice(0, 4) === 'GIF8' || (a.slice(0, 4) === 'RIFF' && a.slice(8, 12) === 'WEBP')) return 'image';
  if (a.slice(4, 8) === 'ftyp' && /heic|heix|hevc|mif1|msf1|heif|avif/.test(a.slice(8, 12))) return 'image';   // HEIC / HEIF
  if (a.slice(0, 4) === 'II*\u0000' || a.slice(0, 4) === 'MM\u0000*' || a.slice(0, 2) === 'BM') return 'image';  // TIFF / BMP
  return '';
}
async function fetchFile(path, D){
  try {
    const g = await fetch(D.sbUrl() + '/storage/v1/object/' + D.BUCKET + '/' + s(path).split('/').map(encodeURIComponent).join('/'), { headers: D.H() });
    if (!g.ok) return null;
    return Buffer.from(await g.arrayBuffer());
  } catch (e) { return null; }
}

/* ── register(): every licensed trade picked has a good license ── */
async function signup(p, D, V){
  p = p || {};
  const lang = p.lang === 'es' ? 'es' : 'en';
  if (p.acctType === 'supplier') return [];
  const want = TC().licNeed(arr(p.trades), V); if (!want.length) return [];
  const CR = require('./coiread.js'), t = today(), out = [];
  const given = arr(p.licenses).slice(0, 6);
  const covered = {}, bad = { expired: [], file: [] };
  for (const l of given) {
    if (!l || typeof l !== 'object') continue;
    const trades = arr(l.trades).map(s).filter(function(x){ return want.indexOf(x) > -1; });
    if (!trades.length) continue;
    const path = s(l.path);
    if (!ticketOk(path, l.ticket)) { trades.forEach(function(x){ bad.file.push(x); }); continue; }
    const read = l.read && typeof l.read === 'object' && CR.verify(l.read) ? l.read : null;
    const rl = read && read.license ? read.license : null;
    const number = clip(l.number, 60) || (rl ? s(rl.number) : '');
    const exp = (rl && ymd(rl.expires)) || ymd(l.expires);
    if (!number) continue;   /* no number → missing */
    if (exp && exp < t) { trades.forEach(function(x){ bad.expired.push(x); }); continue; }
    const buf = await fetchFile(path, D), kind = kindOf(buf);
    if (!kind) { trades.forEach(function(x){ bad.file.push(x); }); continue; }
    trades.forEach(function(x){ covered[x] = 1; });
    out.push({ trades: trades, number: number, state: clip(l.state || (rl && rl.state), 2).toUpperCase(), expires: exp, path: path, size: buf.length, kind: kind,
      fileName: clip(l.fileName, 160) || path.split('/').pop().replace(/^[0-9a-f]{16}-/, ''), fileType: clip(l.fileType, 80) || (kind === 'pdf' ? 'application/pdf' : 'image/jpeg'), read: read });
  }
  const miss = want.filter(function(x){ return !covered[x]; });
  if (miss.length && process.env.TRADELIC_BLOCK_SIGNUP === '1') {   /* patch LICAWARD (owner 12/15): a missing license never blocks the sign-up — it blocks the AWARD (bid-hub.js) */
    const exp = miss.filter(function(x){ return bad.expired.indexOf(x) > -1; }), file = miss.filter(function(x){ return bad.file.indexOf(x) > -1; });
    if (exp.length === miss.length) throw need(miss, lang, 'expired', V);
    if (file.length === miss.length) throw need(miss, lang, 'file', V);
    throw need(miss, lang, 'missing', V);
  }
  return out;
}
/* after the account is made: into u/<id>/ and onto My Documents */
async function saveSignup(profile, lics, D){
  if (!profile || !arr(lics).length) return 0;
  const id = s(profile.id), items = [];
  for (const l of lics) {
    let ref = l.path;
    const buf = await fetchFile(l.path, D);
    if (buf) {
      const dest = 'u/' + id + '/' + crypto.randomBytes(8).toString('hex') + '-' + D.safeName(l.fileName);
      try {
        const up = await fetch(D.sbUrl() + '/storage/v1/object/' + D.BUCKET + '/' + dest.split('/').map(encodeURIComponent).join('/'), { method: 'POST', headers: D.H({ 'Content-Type': l.fileType || 'application/octet-stream', 'x-upsert': 'false' }), body: buf });
        if (up.ok) ref = dest;
      } catch (e) {}
    }
    if (!/^u\//.test(ref)) continue;   /* could not copy: the sign-up stands (the pre copy is kept); GrayCo sees "⚠ License needed" */
    const names = l.trades.map(function(x){ return TC().label(x, 'en'); }).join(', ');
    const o = { id: 'd' + crypto.randomBytes(5).toString('hex'), type: 'license', label: ['License', l.state, names, l.number ? '#' + l.number : ''].filter(Boolean).join(' '),
      fileName: l.fileName, fileSize: l.size, fileType: l.fileType, fileRef: ref, expirationDate: l.expires || null, uploadedAt: new Date().toISOString(), atSignup: true,
      licState: l.state, licType: names, licNumber: l.number, licTrades: l.trades.slice(), preRef: l.path };
    if (l.read) o.docRead = l.read;
    require('./coiread.js').stamp(o);
    items.push(o);
  }
  if (!items.length) return 0;
  const old = await D.getRow('subdocs', id), have = arr(old && old.data && old.data.items);
  await D.upsertRows([{ collection: 'subdocs', id: id, user_id: id, data: { items: have.concat(items) } }], s(profile.email) || 'signup');
  return items.length;
}

/* ── My Profile: a licensed trade being added ── */
function profileAdd(nx, old, items, lang, V){
  if (!nx || nx.role === 'supplier') return;
  const had = TC().licNeed(arr(old && old.trades), V), now = TC().licNeed(arr(nx.trades), V);
  const added = now.filter(function(x){ return had.indexOf(x) < 0; }); if (!added.length) return;
  const miss = TC().licMissing(added.map(function(x){ return TC().label(x, 'en', V); }), { items: arr(items) }, today(), V);
  if (miss.length && process.env.TRADELIC_BLOCK_SIGNUP === '1') throw need(miss, lang === 'es' ? 'es' : 'en', 'profile', V);   /* patch LICAWARD: adding a trade is never refused — the award is */
}
/* a My Documents license paper: what it covers (licTrades — only licensed trade ids) and its number, cleaned */
function cleanPaper(d){
  if (!d || d.type !== 'license') return d;
  if (d.licTrades !== undefined) d.licTrades = arr(d.licTrades).map(s).filter(function(x){ return TC().LIC_TRADES.indexOf(x) > -1; }).filter(function(x, i, a){ return a.indexOf(x) === i; });
  if (d.licNumber !== undefined) d.licNumber = clip(d.licNumber, 60);
  if (d.licState !== undefined) d.licState = clip(d.licState, 2).toUpperCase();
  return d;
}

module.exports = { preUpload, signup, saveSignup, profileAdd, cleanPaper, ticketOf, ticketOk, kindOf, say, PRE };
