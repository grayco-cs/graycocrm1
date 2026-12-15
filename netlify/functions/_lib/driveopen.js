/* netlify/functions/_lib/driveopen.js — patch DRIVEOPEN (owner 12/15: "All Google Drive links let's everyone have access for invited
   don't make me say they can have access"). A Google Drive / Docs link that goes on the bid portal (and that subs may see: _lib/subvis.js)
   is turned to "Anyone with the link → Viewer" by the CRM itself — never "discoverable", never editor, never a staff-only / 🔒 link.
   How (the first that works):
     1. the GrayCo Drive service account (GDRIVE_SA_JSON, gdrive.js) — files in the GrayCo plans folders or shared with it;
     2. Google Workspace domain-wide delegation (GOOGLE_SA_KEY, docs/EMAIL-ALL.md) acting as the file's OWNER (a grayco-cs.com
        person) — needs the scope https://www.googleapis.com/auth/drive added to that service account in Google Admin once.
   It never deletes or narrows a permission and never touches a file owned outside grayco-cs.com. */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function b64u(buf){ return Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); }
const SCOPE = 'https://www.googleapis.com/auth/drive', TOKEN_URL = 'https://oauth2.googleapis.com/token', API = 'https://www.googleapis.com/drive/v3/';
const DOMAIN = /@grayco-cs\.com$/i;

/* the file / folder id in a Drive or Docs link (null when it is not one) */
function fileIdOf(url){
  let u = null; try { u = new URL(s(url)); } catch (e) { return null; }
  if (u.protocol !== 'https:' || !/^(drive|docs)\.google\.com$/i.test(u.hostname)) return null;
  const m = u.pathname.match(/\/(?:file\/d|document\/d|spreadsheets\/d|presentation\/d|drawings\/d|forms\/d|drive\/(?:u\/\d+\/)?folders)\/([A-Za-z0-9_-]{10,})/);
  if (m) return m[1];
  const q = u.searchParams.get('id'); return q && /^[A-Za-z0-9_-]{10,}$/.test(q) ? q : null;
}
const TOK = {};
async function saToken(email, key, sub){
  const k = email + '|' + low(sub); const c = TOK[k]; if (c && c.exp - 120000 > Date.now()) return c.t;
  const iat = Math.floor(Date.now() / 1000), claim = { iss: email, scope: SCOPE, aud: TOKEN_URL, iat, exp: iat + 3600 }; if (sub) claim.sub = low(sub);
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' })), body = b64u(JSON.stringify(claim));
  const sig = b64u(crypto.createSign('RSA-SHA256').update(head + '.' + body).sign(key));
  const r = await fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + body + '.' + sig }).toString() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) return '';
  TOK[k] = { t: j.access_token, exp: Date.now() + (parseInt(j.expires_in, 10) || 3600) * 1000 }; return j.access_token;
}
function driveSa(){ let j = null; try { j = JSON.parse(process.env.GDRIVE_SA_JSON || ''); } catch (e) { j = null; } return j && s(j.client_email) && s(j.private_key) ? { email: s(j.client_email), key: String(j.private_key).replace(/\\n/g, '\n') } : null; }
function wsSa(){ try { const a = require('./gmail').account(); return a && a.ok ? { email: a.email, key: a.key } : null; } catch (e) { return null; } }
async function call(t, path, opt){
  const r = await fetch(API + path, Object.assign({}, opt || {}, { headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' } }));
  const j = await r.json().catch(() => ({})); return { ok: r.ok, status: r.status, j };
}
const META = 'fields=id,mimeType,owners(emailAddress),permissions(type,role)&supportsAllDrives=true';
function isOpen(meta){ return arr(meta && meta.permissions).some(p => p && p.type === 'anyone'); }
async function share(t, id){
  const r = await call(t, 'files/' + id + '/permissions?supportsAllDrives=true&sendNotificationEmail=false', { method: 'POST', body: JSON.stringify({ role: 'reader', type: 'anyone', allowFileDiscovery: false }) });
  return r.ok;
}
/* → { ok, id, opened: true (just now) | already: true | why } */
async function open(url, hints){
  const id = fileIdOf(url); if (!id) return { ok: false, why: 'not a Google Drive link' };
  const tried = [];
  const d = driveSa();
  if (d) { const t = await saToken(d.email, d.key, ''); if (t) { const m = await call(t, 'files/' + id + '?' + META);
    if (m.ok) { if (isOpen(m.j)) return { ok: true, id, already: true }; if (await share(t, id)) return { ok: true, id, opened: true, via: 'drive' }; } tried.push('drive'); } }
  const w = wsSa();
  if (w) {
    /* find the owner: as the person who posted it (or another GrayCo person who can see it), then act as the owner */
    const who = Array.from(new Set(arr(hints).map(low).filter(e => DOMAIN.test(e)))).slice(0, 4);
    let owner = '';
    for (const e of who) { const t = await saToken(w.email, w.key, e); if (!t) continue; const m = await call(t, 'files/' + id + '?' + META);
      if (!m.ok) continue; if (isOpen(m.j)) return { ok: true, id, already: true }; owner = low(arr(m.j.owners)[0] && arr(m.j.owners)[0].emailAddress) || ''; if (owner || m.j.permissions) { if (!owner) owner = e; break; } }
    if (owner && !DOMAIN.test(owner)) return { ok: false, id, why: 'owned outside GrayCo' };
    if (owner) { const t = await saToken(w.email, w.key, owner); if (t && await share(t, id)) return { ok: true, id, opened: true, via: 'workspace' }; }
    tried.push('workspace');
  }
  return { ok: false, id, why: tried.length ? 'no access' : 'not set up' };
}
/* every Drive link on a bid job that subs may see → open (at most 8, in parallel, 9 s in all) */
async function openJob(job, who){
  const SV = require('./subvis.js');
  const links = arr(job && job.plansLinks).filter(l => l && fileIdOf(l.url) && SV.visible(l, 'link')).slice(0, 8);
  if (!links.length) return [];
  const hints = [who && who.email, job.postedBy, job.lastPostedBy, job.pmEmail, 'office@grayco-cs.com'];
  const all = Promise.all(links.map(l => open(l.url, hints.concat([l.by])).then(r => Object.assign({ url: s(l.url), label: s(l.label) }, r), () => ({ url: s(l.url), label: s(l.label), ok: false, why: 'error' }))));
  return Promise.race([all, new Promise(res => setTimeout(() => res(links.map(l => ({ url: s(l.url), label: s(l.label), ok: false, why: 'slow' }))), 9000))]);
}
/* patch DRIVEOPEN2 (owner 12/15: "everyone needs to be able to get in the portal tonight … automatically able to see any Google Drive
   links"): when a sub loads their jobs, every Drive link subs may see on those jobs is opened (jobs posted before DRIVEOPEN included).
   Remembered per server: a link opened / already open is not asked again for 6 h, one that could not be opened for 30 min. At most
   8 links per load, in parallel, and the sub's page never waits more than `ms` (4 s). Never a staff-only / plan-room link. */
const SEEN = {};
async function sweep(jobs, ms){
  const SV = require('./subvis.js'), now = Date.now(), todo = [];
  arr(jobs).forEach(j => { arr(j && j.plansLinks).forEach(l => { const id = l && fileIdOf(l.url); if (!id || !SV.visible(l, 'link')) return;
    const c = SEEN[id]; if (c && c > now) return; if (todo.some(x => x.id === id)) return;
    todo.push({ id, url: s(l.url), hints: [j.postedBy, j.lastPostedBy, j.pmEmail, l.by, 'office@grayco-cs.com'] }); }); });
  const run = todo.slice(0, 8).map(x => open(x.url, x.hints).then(r => { SEEN[x.id] = Date.now() + (r.ok ? 6 * 3600e3 : 30 * 60e3); return Object.assign({ id: x.id }, r); },
    () => { SEEN[x.id] = Date.now() + 30 * 60e3; return { id: x.id, ok: false, why: 'error' }; }));
  if (!run.length) return [];
  return Promise.race([Promise.all(run), new Promise(res => setTimeout(() => res([]), ms || 4000))]);
}
module.exports = { fileIdOf, open, openJob, sweep, saToken, driveSa, wsSa, _tok: TOK, _seen: SEEN };   /* patch PLANTAKEOFF: + the sign-in helpers (_lib/drivepdf.js reads the same files) */
