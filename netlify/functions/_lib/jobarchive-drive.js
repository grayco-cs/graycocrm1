/* netlify/functions/_lib/jobarchive-drive.js — patch JOBARCHIVE: the company Google Drive the job archive files into.
   The owner connects it once (💎 → 📦 Archive → 🔌 Connect Google Drive; Owners only — an Admin who is not an Executive): a Google
   sign-in with the narrow scope drive.file (the CRM sees only the folders / files it made itself). The refresh token is sealed
   (AES-256-GCM, key derived from the server's own key) and kept in the service-only table gc_lead_inbox_kv (Row Level Security on,
   no rules — docs/lead-inbox.sql), key "jobarchive_drive" — the same place as the other Google sign-ins (_lib/gtok.js). The
   browser only ever sees "connected as <account> ✓". Uses the existing Google OAuth client (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
   on Netlify — no secret in any file); the sign-in comes back to /.netlify/functions/jobarchive-drive.
   Folders: "GrayCo Job Archives/<year>/<Job name – PO#>/" (made when needed; found again by their appProperties). */
'use strict';
const crypto = require('crypto');
const SCOPE = 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email';
const TABLE = 'gc_lead_inbox_kv', KEY = 'jobarchive_drive';
const ROOT_NAME = 'GrayCo Job Archives';
function s(v){ return v == null ? '' : String(v).trim(); }
function svc(){ return s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
function sbUrl(){ return (process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function SH(extra){ const k = svc(); return Object.assign(/^[\w-]+\.[\w-]+\.[\w-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }, extra || {}); }
function sealKey(){ return crypto.createHash('sha256').update('gc-jobarchive-drive:' + svc()).digest(); }
function seal(txt){ const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', sealKey(), iv); const enc = Buffer.concat([c.update(String(txt), 'utf8'), c.final()]); return [iv, c.getAuthTag(), enc].map(function(b){ return b.toString('base64'); }).join('.'); }
function unseal(v){ try { const p = s(v).split('.').map(function(x){ return Buffer.from(x, 'base64'); }); const d = crypto.createDecipheriv('aes-256-gcm', sealKey(), p[0]); d.setAuthTag(p[1]); return Buffer.concat([d.update(p[2]), d.final()]).toString('utf8'); } catch (e) { return ''; } }
function redirectUri(){ return s(process.env.JOBARCHIVE_DRIVE_REDIRECT) || ((s(process.env.CRM_URL) || s(process.env.URL) || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/.netlify/functions/jobarchive-drive'); }
function clientOk(){ return !!(s(process.env.GOOGLE_CLIENT_ID) && s(process.env.GOOGLE_CLIENT_SECRET)); }

/* ── the sealed connection ── */
async function readConn(){
  const r = await fetch(sbUrl() + '/rest/v1/' + TABLE + '?select=value&key=eq.' + KEY, { headers: SH() });
  if (!r.ok) { const e = new Error('Run docs/lead-inbox.sql first (the server-only table for Google sign-ins is missing).'); e.setup = true; throw e; }
  const a = await r.json(); let v = a && a[0] ? a[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
  return v && typeof v === 'object' ? v : null;
}
async function writeConn(v){
  const r = await fetch(sbUrl() + '/rest/v1/' + TABLE + '?on_conflict=key', { method: 'POST', headers: SH({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ key: KEY, value: v }) });
  if (!r.ok) throw new Error('Run docs/lead-inbox.sql first (could not save the Drive connection: ' + r.status + ').');
  return true;
}
async function status(){
  let c = null, setup = ''; try { c = await readConn(); } catch (e) { setup = e.message; }
  return { connected: !!(c && c.sealed && !c.off), account: s(c && c.email), at: s(c && c.at), by: s(c && c.by), clientReady: clientOk(), setup: setup };
}
async function disconnect(who){ const c = await readConn(); await writeConn({ off: true, at: new Date().toISOString(), by: s(who && who.name), email: s(c && c.email) }); return true; }

/* ── sign-in ── */
function stateMake(who){ const body = Buffer.from(JSON.stringify({ e: s(who.email), n: s(who.name), x: Date.now() + 10 * 60e3, r: crypto.randomBytes(8).toString('hex') })).toString('base64url'); return body + '.' + crypto.createHmac('sha256', 'gc-jobarchive-drive-state:' + svc()).update(body).digest('base64url'); }
function stateRead(st){ const m = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(s(st)); if (!m) return null; const want = crypto.createHmac('sha256', 'gc-jobarchive-drive-state:' + svc()).update(m[1]).digest('base64url'); if (want.length !== m[2].length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(m[2]))) return null; let p; try { p = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8')); } catch (e) { return null; } return p && +p.x > Date.now() ? p : null; }
function authUrl(who){
  if (!clientOk()) throw new Error('Google sign-in is not set up on the server yet (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET on Netlify).');
  return 'https://accounts.google.com/o/oauth2/v2/auth?client_id=' + encodeURIComponent(process.env.GOOGLE_CLIENT_ID) + '&redirect_uri=' + encodeURIComponent(redirectUri()) +
    '&response_type=code&access_type=offline&prompt=consent&include_granted_scopes=false&scope=' + encodeURIComponent(SCOPE) + '&state=' + encodeURIComponent(stateMake(who));
}
async function callback(code, st){
  const who = stateRead(st); if (!who) throw new Error('This sign-in link is old or was changed — press 🔌 Connect Google Drive again.');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code: s(code), client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, redirect_uri: redirectUri(), grant_type: 'authorization_code' }).toString() });
  const j = await r.json().catch(function(){ return {}; });
  if (!r.ok || !j.refresh_token) throw new Error('Google did not hand back a lasting sign-in — press Connect again and allow access.');
  let email = ''; try { const u = await (await fetch('https://www.googleapis.com/oauth2/v2/userinfo', { headers: { Authorization: 'Bearer ' + j.access_token } })).json(); email = s(u.email); } catch (e) {}
  await writeConn({ sealed: seal(JSON.stringify({ refresh: j.refresh_token })), email: email, at: new Date().toISOString(), by: s(who.n) });
  return { email: email };
}
let TOK = null;
async function token(){
  if (TOK && TOK.exp > Date.now() + 60e3) return TOK.access;
  const c = await readConn(); if (!c || !c.sealed || c.off) throw new Error('Google Drive is not connected.');
  const inner = JSON.parse(unseal(c.sealed) || '{}'); if (!inner.refresh) throw new Error('Google Drive must be connected again.');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ refresh_token: inner.refresh, client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, grant_type: 'refresh_token' }).toString() });
  const j = await r.json().catch(function(){ return {}; });
  if (!r.ok || !j.access_token) throw new Error('Google Drive refused the sign-in — the owner must connect it again.');
  TOK = { access: j.access_token, exp: Date.now() + (+j.expires_in || 3000) * 1000 };
  return TOK.access;
}
async function api(path, opts){
  opts = opts || {};
  const r = await fetch('https://www.googleapis.com/drive/v3/' + path, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json' }, opts.headers || {}) }));
  if (!r.ok) throw new Error('Google Drive answered ' + r.status);
  return r.json();
}
/* one folder under a parent, found by its appProperties key (made when missing) */
async function child(parent, name, key){
  const q = encodeURIComponent("mimeType = 'application/vnd.google-apps.folder' and trashed = false and appProperties has { key='gcja' and value='" + key.replace(/'/g, '') + "' }" + (parent ? " and '" + parent + "' in parents" : ''));
  const f = await api('files?q=' + q + '&fields=files(id,name,webViewLink)&pageSize=5');
  if (f.files && f.files.length) return f.files[0];
  return api('files?fields=id,name,webViewLink', { method: 'POST', body: JSON.stringify({ name: name, mimeType: 'application/vnd.google-apps.folder', parents: parent ? [parent] : undefined, appProperties: { gcja: key } }) });
}
/* "GrayCo Job Archives/<year>/<Job name – PO#>" → { id, url, path } */
async function folder(year, jobFolder, pid){
  const root = await child('', ROOT_NAME, 'root'), y = await child(root.id, String(year), 'y' + year), j = await child(y.id, jobFolder, 'job_' + String(pid).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60));
  return { id: j.id, url: j.webViewLink || ('https://drive.google.com/drive/folders/' + j.id), path: ROOT_NAME + '/' + year + '/' + jobFolder };
}
/* upload bytes (resumable session, one PUT) → { id, name, size, md5Checksum, webViewLink } */
async function upload(folderId, name, buf, type){
  const init = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,md5Checksum,webViewLink', { method: 'POST',
    headers: { Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type || 'application/octet-stream', 'X-Upload-Content-Length': String(buf.length) },
    body: JSON.stringify({ name: name, parents: [folderId] }) });
  const loc = init.headers.get('location'); if (!init.ok || !loc) throw new Error('Google Drive did not open the upload (' + init.status + ')');
  const put = await fetch(loc, { method: 'PUT', headers: { 'Content-Type': type || 'application/octet-stream', 'Content-Length': String(buf.length) }, body: buf });
  const j = await put.json().catch(function(){ return {}; }); if (!put.ok || !j.id) throw new Error('Google Drive upload failed (' + put.status + ')');
  return j;
}
/* patch QARCHIVE: a resumable upload the CRM page fills itself in pieces (the quarterly archive ZIP can be GBs — too big for a
   function). The session is opened here with the CRM's Origin so the page may PUT the pieces straight to Google. → the session URL */
async function uploadSession(folderId, name, size, type, origin){
  const init = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,md5Checksum,webViewLink', { method: 'POST',
    headers: Object.assign({ Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type || 'application/zip', 'X-Upload-Content-Length': String(size) }, origin ? { Origin: origin } : {}),
    body: JSON.stringify({ name: name, parents: [folderId] }) });
  const loc = init.headers.get('location'); if (!init.ok || !loc) throw new Error('Google Drive did not open the upload (' + init.status + ')');
  return loc;
}
async function meta(id){ return api('files/' + encodeURIComponent(id) + '?fields=id,name,size,md5Checksum,trashed,webViewLink'); }
async function download(id){ const r = await fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?alt=media', { headers: { Authorization: 'Bearer ' + await token() } }); if (!r.ok) throw new Error('Google Drive answered ' + r.status); return Buffer.from(await r.arrayBuffer()); }

module.exports = { SCOPE, ROOT_NAME, status, disconnect, authUrl, callback, folder, upload, uploadSession, meta, download, redirectUri, _t: { seal, unseal, stateMake, stateRead } };
