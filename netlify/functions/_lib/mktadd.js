'use strict';
/* patch MKTADDPHOTO (owner 12/28: "Marketing can upload their photos into our Grayco photos too").
   The Marketing Manager's own pictures → the company's GrayCo Photos (gc_kv "gc_photos", the list everybody has):
     · on a job, active or completed; or without a job: the album GENERAL ("GrayCo in general": team, office, trucks, events);
     · never on the customer portal, never to a sub, and no message goes out, until a staff member shares it the normal way
       (shared:false, hideSubs:true, source:'marketing'; shareSet stays empty: nobody has decided about it yet);
     · the same picture on the same job is one photo, also when a phone sends it again because the answer got lost;
     · written with the one writer of the shared lists (kvListUpdate): several people at once lose nothing; "saved" only when it is in the list.
   He changes the job, the choice (before / during / after) or the note of his OWN pictures and takes them off (kept 30 days and more:
   ⚙ Admin → Data → Recently deleted). One the office has already shown to the customer is the office's to change.
   For a post nothing is new: a job's pictures only when that customer said yes, every post is approved first. */
const crypto = require('crypto');
const GENERAL = 'gc_general', GENERAL_NAME = 'GrayCo in general';
const TAGS = { Before: 1, During: 1, After: 1 }, MAX = 4.5 * 1024 * 1024, THUMB_MAX = 300 * 1024;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
const MM = function(){ return require('./mm.js'); };
const ans = function(st, o){ return { status: st, out: o }; };
/* final: sending it again changes nothing (the page asks him instead of trying again) */
const no = function(st, e){ return ans(st, st >= 400 && st < 500 ? { ok: false, error: e, final: true } : { ok: false, error: e }); };
const BUSY = 'Not saved, try again.';

/* a picture sent as a data address: what is really in it counts, not what it says it is */
function picture(d, max){
  const m = /^data:image\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/=]+)$/i.exec(String(d || '')); if (!m) return { error: 'A picture, please.', st: 400 };
  if (m[1].length > max * 4 / 3 + 8) return { error: 'That picture is too big.', st: 413 };
  const b = Buffer.from(m[1], 'base64'), h = b.toString('latin1', 0, 12);
  const t = h.slice(0, 3) === '\xff\xd8\xff' ? ['image/jpeg', 'jpg'] : h.slice(0, 8) === '\x89PNG\r\n\x1a\n' ? ['image/png', 'png'] : h.slice(0, 4) === 'RIFF' && h.slice(8, 12) === 'WEBP' ? ['image/webp', 'webp'] : null;
  if (!t) return { error: 'A picture, please.', st: 400 };
  return { buf: b, type: t[0], name: crypto.createHash('sha256').update(b).digest('hex') + '.' + t[1] };
}
async function store(p){
  const sb = s(process.env.SUPABASE_URL).replace(/\/$/, ''), k = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  try { const r = await fetch(sb + '/storage/v1/object/crm-files/' + p.name, { method: 'POST', headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': p.type, 'x-upsert': 'true' }, body: p.buf }); return r.ok ? 'sb:crm-files/' + p.name : ''; } catch (e) { return ''; }
}
/* the day it was taken, when it can be true; else now */
function taken(v, now){ const t = Date.parse(s(v)); return isFinite(t) && t > Date.UTC(2000, 0, 1) && t <= now + 864e5 ? new Date(Math.min(t, now)).toISOString() : new Date(now).toISOString(); }
/* his own: sent from his sign-in (an upload from before this has only his name) */
function mine(r, who){ return !!(r && r.source === 'marketing' && who && (s(r.byKey) ? low(r.byKey) === low(who.email) : !!s(r.by) && (s(r.by) === s(who.name) || low(r.by) === low(who.email)))); }
/* may a picture be offered for a post? A staff photo that is not hidden; a marketing picture nobody has decided about yet */
function forPosts(r){ return !!r && (r.shared !== false || (r.source === 'marketing' && r.shareSet !== true)); }
function isGeneral(r){ return !!r && s(r.jobId) === GENERAL && r.source === 'marketing'; }
const live = function(r){ return !!r && r.deleted !== true && r.source !== 'ccflag'; };
const isSame = function(r, jid, h, sh){ return live(r) && s(r.jobId) === jid && !!((h && s(r.hash) === h) || (sh && s(r.srcHash) === sh) || (h && s(r.ref).indexOf('/' + h + '.') > 0)); };
function view(r, who){ return { id: s(r.id), jobId: s(r.jobId), ref: s(r.ref), thumbRef: s(r.thumbRef), tag: s(r.tag), note: MM().maskMoney(r.note).slice(0, 500), at: s(r.at), by: s(r.by), mine: mine(r, who) }; }
async function jobThere(dep, jid){
  if (jid === GENERAL) return true;
  const d = await dep.M.crmData(['projects', 'gc_deleted_projects']); if (!arr(d.projects).length) return null;   /* the jobs could not be read just now */
  return MM().jobsFull(d).some(function(j){ return j.id === jid; });
}

/* { jobId ('gc_general' = no job), dataUrl, thumb?, srcHash? (of the file on the phone), at? (taken), tag?, note?, name? } */
async function add(dep, b, who){
  const jid = s(b.jobId), there = jid ? await jobThere(dep, jid) : false;
  if (there === null) return no(503, BUSY); if (!there) return no(404, 'That job is not here any more.');
  const p = picture(b.dataUrl, MAX); if (p.error) return no(p.st, p.error);
  const th = b.thumb ? picture(b.thumb, THUMB_MAX) : null, hash = p.name.slice(0, 64), sh = /^[0-9a-f]{64}$/.test(s(b.srcHash)) ? s(b.srcHash) : hash;
  const ref = await store(p); if (!ref) return no(502, BUSY);
  const thumbRef = th && !th.error ? await store(th) : '', now = Date.now(), iso = new Date(now).toISOString();
  const rec = { id: '', jobId: jid, ref: ref, thumbRef: thumbRef, tag: jid !== GENERAL && TAGS[s(b.tag)] ? s(b.tag) : '', note: s(b.note).slice(0, 500), by: s(who.name || who.email), byKey: low(who.email), at: taken(b.at, now), addedAt: iso, updatedAt: iso,
    lat: null, lng: null, shared: false, hideSubs: true, source: 'marketing', annotatedRef: '', pairId: '', hash: hash, srcHash: sh, size: p.buf.length, fileName: s(b.name).slice(0, 120) };
  const base = 'mkp_' + jid.replace(/[^A-Za-z0-9]/g, '').slice(-20) + '_' + hash.slice(0, 16); let done = null, dup = false;
  const w = await dep.core.kvListUpdate('gc_photos', function(l){
    const old = arr(l).find(function(r){ return isSame(r, jid, hash, sh); }); if (old) { done = old; dup = old.id !== rec.id; return null; }
    const ids = {}; arr(l).forEach(function(r){ if (r) ids[s(r.id)] = 1; }); let id = base; for (let n = 2; ids[id]; n++) id = base + '_' + n;   /* the id of one that was taken off or moved stays that one's */
    rec.id = id; done = rec; dup = false; return { list: arr(l).concat([rec]), check: function(x){ return arr(x).some(function(r){ return isSame(r, jid, hash, sh); }); } };
  });
  if (!w || w.ok === false || !done) return no(502, BUSY);
  return ans(200, Object.assign({ ok: true, photo: view(done, who) }, dup ? { dup: true } : {}));
}

/* one of his own: { id, jobId?, tag?, note? } — or taken off (remove) */
async function change(dep, b, who, remove){
  const id = s(b.id), to = !remove && b.jobId != null ? s(b.jobId) : '';
  if (!id) return no(400, 'Which photo?');
  if (to) { const there = await jobThere(dep, to); if (there === null) return no(503, BUSY); if (!there) return no(404, 'That job is not here any more.'); }
  let bad = null, out = null;
  const w = await dep.core.kvListUpdate('gc_photos', function(l){
    bad = null; out = null; const r = arr(l).find(function(x){ return x && s(x.id) === id; });
    if (!r || r.source === 'ccflag') { bad = no(404, 'That photo is not here any more.'); return null; }
    if (!mine(r, who)) { bad = no(403, 'Only the photos you added yourself.'); return null; }
    if (r.deleted === true) { if (remove) { out = r; return null; } bad = no(404, 'That photo is not here any more.'); return null; }
    if (r.shared === true) { bad = no(409, 'The office has shown this one to the customer. Ask the office to change it.'); return null; }
    const n = Object.assign({}, r), iso = new Date().toISOString();
    if (remove) { n.deleted = true; n.deletedAt = iso; n.deletedBy = s(who.name || who.email); }
    else {
      if (to && to !== s(r.jobId)) { if (arr(l).some(function(x){ return x && x.id !== r.id && isSame(x, to, s(r.hash), s(r.srcHash)); })) { bad = no(409, 'That job already has this photo.'); return null; }
        n.jobId = to; n.pairId = ''; n.shared = false; delete n.shareSet; n.hideSubs = true; }   /* on another job nobody has decided about it */
      if (b.tag != null) n.tag = TAGS[s(b.tag)] ? s(b.tag) : ''; if (s(n.jobId) === GENERAL) n.tag = '';
      if (b.note != null) n.note = s(b.note).slice(0, 500);
    }
    n.updatedAt = iso; out = n; const js = JSON.stringify(n);
    return { list: arr(l).map(function(x){ return x === r ? n : x; }), check: function(x){ return arr(x).some(function(q){ return q && q.id === id && (JSON.stringify(q) === js || s(q.updatedAt) > iso); }); } };
  });
  if (bad) return bad; if (!w || w.ok === false || !out) return no(502, BUSY);
  return ans(200, remove ? { ok: true, id: id, removed: true } : { ok: true, photo: view(out, who) });
}
module.exports = { GENERAL: GENERAL, GENERAL_NAME: GENERAL_NAME, add: add, edit: function(d, b, w){ return change(d, b, w, false); }, remove: function(d, b, w){ return change(d, b, w, true); }, mine: mine, forPosts: forPosts, isGeneral: isGeneral, picture: picture, taken: taken };
