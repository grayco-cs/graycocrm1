// netlify/functions/_lib/bigupload.js — patch BIGUPLOAD (owner 12/14: "make big plan upload, no limit").
//
// Plans, specs and addenda of any size go from the browser STRAIGHT into Supabase Storage in 6 MB pieces (TUS, resumable —
// /bigupload.js in the page). Nothing big passes through a Netlify function (6 MB body) and no single PUT is made (50 MB).
// This server part only hands out a short-lived SIGNED UPLOAD TOKEN for one exact path (Supabase createSignedUploadUrl, made
// with the service key, which never leaves the server); the browser sends that token as `x-signature` to
// /storage/v1/upload/resumable/sign. GrayCo staff only (the CRM's staff list — roles, never names).
//
//   start  { target: 'bid' | 'crm', name, type, size }  → { ok, bucket, path, fileRef, ref, token, endpoint, contentType, name, size, bucketLimit }
//            bid → bucket subportal-files, path staff/<yyyy-mm>/<16 hex>-<safe name>   (exactly where the bid site's own staff uploads go;
//                  fileRef = the path, as plans-import / addendum-post / the job editor already take it)
//            crm → bucket crm-files, path <64 hex>.<ext>                                (the CRM's file reference "sb:crm-files/<64 hex>.<ext>")
//            the content type and extension follow _lib/plandl.js (a real MIME type; the name always ends in its real extension)
//   renew  { target, path }  → { ok, token }   (a token lasts 2 hours; a long upload asks again for the SAME path)
//
// The size limits that code cannot change (shown to the person as plain steps — limitHelp):
//   · Supabase → Project Settings → Storage → "Upload file size limit" (Free plan: 50 MB at most; Pro: up to 500 GB)
//   · each bucket's own file_size_limit (docs/bigupload.sql sets it to null = the project limit)
// The bucket's limit is read here (service key) so the page can say which one stopped it.
'use strict';
const crypto = require('crypto');
const PDL = require('./plandl.js');

const TARGETS = { bid: 'subportal-files', crm: 'crm-files' };
const TOKEN_SECS = 7200;
const BAD_NAME = /\.(html?|xhtml|shtml|svgz?|xml|xsl|js|mjs|cjs|jsx|ts|php\d?|phtml|asp|aspx|jsp|cgi|pl|py|rb|sh|bash|bat|cmd|com|exe|msi|dll|scr|ps1|psm1|vbs|vbe|wsf|wsh|hta|jar|apk|app|dmg|lnk|reg|swf)$/i;
const MAX_SIZE = 500 * 1024 * 1024 * 1024;   /* Supabase Pro's own ceiling (500 GB) */

function s(v){ return v == null ? '' : String(v).trim(); }
function enc(p){ return String(p).split('/').map(encodeURIComponent).join('/'); }
function safeName(n){ return s(n).replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^[._]+/, '').slice(-80) || 'file'; }
function gb(n){ return Math.round(n / 1073741824 * 10) / 10; }
function mb(n){ return n >= 1073741824 ? gb(n) + ' GB' : Math.max(1, Math.round(n / 1048576)) + ' MB'; }
/* the next round limit above a file (with room): 1, 2, 5, 10, 20, 50, 100, 200, 500 GB */
function niceGb(size){ const want = (Number(size) || 0) * 1.1 / 1073741824; const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500]; for (let i = 0; i < steps.length; i++) if (steps[i] >= want) return steps[i]; return 500; }

/* the owner's steps when Supabase refuses the size. which: 'bucket' (the bucket's own limit is under the file) | 'project' | '' */
function limitHelp(size, bucket, which, bucketLimit){
  const g = niceGb(size), sql = "update storage.buckets set file_size_limit = null where id = '" + (bucket || 'subportal-files') + "';";
  const head = 'This file is ' + mb(size) + ' — more than Supabase lets this project store in one file.';
  const proj = 'Raise the upload limit in Supabase → Storage settings to ' + g + ' GB (Supabase dashboard → Project Settings → Storage → Upload file size limit → ' + g + ' GB → Save; the Free plan stops at 50 MB, the Pro plan allows up to 500 GB).';
  const bk = 'The bucket "' + (bucket || '') + '" has its own limit' + (bucketLimit ? ' (' + mb(bucketLimit) + ')' : '') + ': Supabase → SQL Editor → run  ' + sql + '  (or docs/bigupload.sql).';
  const tail = ' Until then, paste a Drive / Dropbox link instead.';
  if (which === 'bucket') return { message: head + ' ' + bk + ' ' + proj + tail, gb: g, sql: sql, which: 'bucket' };
  return { message: head + ' ' + proj + ' If it still stops, ' + bk.charAt(0).toLowerCase() + bk.slice(1) + tail, gb: g, sql: sql, which: 'project' };
}

function realDeps(){
  const sbUrl = () => s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '');
  const key = () => s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
  const H = (x) => { const k = key(); return Object.assign(/^[\w-]+\.[\w-]+\.[\w-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }, x || {}); };
  return { sbUrl, H, fetch: (a, b) => fetch(a, b), now: () => Date.now(), configured: () => !!key() };
}

const bucketCache = {};
async function bucketInfo(D, bucket){
  const c = bucketCache[bucket]; if (c && D.now() - c.at < 300000) return c.v;
  let v = null;
  try { const r = await D.fetch(D.sbUrl() + '/storage/v1/bucket/' + encodeURIComponent(bucket), { headers: D.H() }); if (r.ok) v = await r.json(); } catch (e) { v = null; }
  bucketCache[bucket] = { at: D.now(), v: v };
  return v;
}
async function sign(D, bucket, path){
  const r = await D.fetch(D.sbUrl() + '/storage/v1/object/upload/sign/' + bucket + '/' + enc(path), { method: 'POST', headers: D.H({ 'Content-Type': 'application/json' }), body: '{}' });
  const t = await r.text().catch(() => '');
  if (!r.ok) {
    if (/bucket/i.test(t) && /not.?found/i.test(t)) throw Object.assign(new Error('File storage is not set up yet (bucket ' + bucket + ' is missing).'), { code: 503 });
    throw Object.assign(new Error('Could not prepare the upload (' + r.status + ').'), { code: 502 });
  }
  let j = {}; try { j = JSON.parse(t); } catch (e) {}
  const tok = s(j.token) || (/[?&]token=([^&]+)/.exec(s(j.url || j.signedUrl)) || [])[1] || '';
  if (!tok) throw Object.assign(new Error('The file store gave no upload token.'), { code: 502 });
  return decodeURIComponent(tok);
}
function pathOk(target, path){
  if (/\.\./.test(path)) return false;
  return target === 'bid' ? /^staff\/\d{4}-\d{2}\/[0-9a-f]{16}-[A-Za-z0-9._-]{1,80}$/.test(path) : /^[0-9a-f]{64}\.[a-z0-9]{1,8}$/.test(path);
}

async function act(D, who, body){
  body = body || {};
  if (!who || !who.ok) return { ok: false, code: 403, error: 'GrayCo staff only.' };
  const action = s(body.action), target = s(body.target) || 'bid', bucket = TARGETS[target];
  if (!bucket) return { ok: false, code: 400, error: 'Where should the file go?' };
  if (action === 'renew') {
    const path = s(body.path);
    if (!pathOk(target, path)) return { ok: false, code: 400, error: 'That upload is not one of ours.' };
    return { ok: true, token: await sign(D, bucket, path), expiresIn: TOKEN_SECS };
  }
  if (action !== 'start') return { ok: false, code: 400, error: 'Unknown action.' };
  const size = Number(body.size) || 0, raw = s(body.name);
  if (!(size > 0)) return { ok: false, code: 400, error: 'The file is empty.' };
  if (size > MAX_SIZE) return { ok: false, code: 413, error: 'Over 500 GB — Supabase cannot store one file that big. Paste a Drive / Dropbox link.' };
  const name = PDL.fixName(raw, '', body.type), ext = PDL.extOf(name);
  if (BAD_NAME.test(raw) || /^(text\/html|application\/xhtml|image\/svg|text\/javascript|application\/(x-)?javascript)/i.test(s(body.type)))
    return { ok: false, code: 415, error: 'That kind of file cannot be uploaded. Send a PDF, a photo, a drawing or an Office file.' };
  if (!PDL.TYPES[ext]) return { ok: false, code: 415, error: 'The file needs its real extension (.pdf, .dwg, .zip …): ' + (raw || 'file') };
  let contentType = PDL.fixType(body.type, name, '');
  const info = await bucketInfo(D, bucket);
  const bucketLimit = info && Number(info.file_size_limit) > 0 ? Number(info.file_size_limit) : null;
  if (bucketLimit && size > bucketLimit) {
    const h = limitHelp(size, bucket, 'bucket', bucketLimit);
    return { ok: false, code: 413, toobig: true, error: h.message, limit: { which: 'bucket', bucket: bucket, bytes: bucketLimit, gb: h.gb, sql: h.sql } };
  }
  const allowed = info && Array.isArray(info.allowed_mime_types) && info.allowed_mime_types.length ? info.allowed_mime_types.map(x => s(x).toLowerCase()) : null;
  if (allowed && allowed.indexOf(contentType) < 0) contentType = allowed.indexOf('application/octet-stream') > -1 ? 'application/octet-stream' : contentType;
  const path = target === 'bid'
    ? 'staff/' + new Date(D.now()).toISOString().slice(0, 7) + '/' + crypto.randomBytes(8).toString('hex') + '-' + safeName(name)
    : crypto.randomBytes(32).toString('hex') + '.' + ext;
  const token = await sign(D, bucket, path);
  return { ok: true, bucket: bucket, path: path, fileRef: target === 'bid' ? path : 'sb:' + bucket + '/' + path, ref: target === 'crm' ? 'sb:' + bucket + '/' + path : '',
    token: token, expiresIn: TOKEN_SECS, endpoint: D.sbUrl() + '/storage/v1/upload/resumable/sign', contentType: contentType, name: name, size: size,
    bucketLimit: bucketLimit, by: s(who.email) };
}

/* 📢 Put on bid portal / the Lead Inbox: a CRM file too big to pass through a function is copied INSIDE Supabase (crm-files → subportal-files),
   never downloaded here. → true when the copy is there. */
async function copyBig(D, srcBucket, srcKey, dstBucket, dstKey){
  const r = await D.fetch(D.sbUrl() + '/storage/v1/object/copy', { method: 'POST', headers: D.H({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ bucketId: srcBucket, sourceKey: srcKey, destinationBucket: dstBucket, destinationKey: dstKey }) });
  if (r.ok) return true;
  const t = await r.text().catch(() => '');
  return /already exists|Duplicate|"409"/i.test(t);
}

module.exports = { act, realDeps, limitHelp, niceGb, copyBig, pathOk, TARGETS, TOKEN_SECS, _cache: bucketCache };
