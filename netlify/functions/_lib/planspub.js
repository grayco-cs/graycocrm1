/* ============================================================================
   GrayCo — NO PLANS = PRIVATE ONLY (patch PLANSPUB).   netlify/functions/_lib/planspub.js

   Owner 12/28: "Everything need to be auto filled out and plans have to be attached to bid portal or we will never get bids." … "We can
   post it but it's only private. It can only be public if there are plans."

   A bid job WITHOUT working plans may be on the portal, 🔒 private (only the subs GrayCo invites by hand see it). It is never made 🌐
   public without plans — by nobody, an admin included, whichever way it is tried:
     bid-hub.js      postjob (📢, a CRM job, bid items, Ready to post, a ready card) · visibility (🌐 Make public) · restore / delCascade
                     (back from archived)
     subportal.js    the bid site's own save (＋ New job, ▶ Publish, private → public, archived → open)
     bid-portal.js   publish / setPortal (the Lead Inbox's bid portal copy)
   A job that is public already stays as it is (a storage hiccup never closes a job subs are bidding on); the alert covers it (bidready.js).

   WORKING PLANS = at least one of
     · a plan file a sub may open (_lib/subvis.js) that is really in the store: more than 0 bytes and a PDF, a drawing (DWG, DXF …), a TIFF,
       a ZIP with drawings in it, or a set of plan pictures;
     · a plan folder / file link that opens for anyone (Google Drive, Dropbox, a direct PDF).
   Not a plan: the bid invitation letter, a bid form, a logo, a W-9 / insurance paper, a spec book or a scope alone.
   A residential job (trade by trade): photos and a written scope count as its plans.
     isPlanFile(item, o)  → does the name / kind say plan (no I/O)
     check(job, o)        → { state: 'ok' | 'none' | 'unsure', why, bad: [{ name, why }], good }
     gate(old, job, who, o) → null (fine) | { code: 409 | 503, error, noPlans: {…} }
   ========================================================================== */
'use strict';
function s(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function SV(){ return require('./subvis.js'); }
const GONE = /^(deleted|archived)$/i;
const MSG = 'No plans yet, so this job can only be 🔒 private (the subs you invite). Add the plans to make it public.';
const MSG_BUSY = 'The plans could not be checked just now. Try again in a minute, or post it private.';

const _D = {
  now: () => Date.now(),
  fetch: (u, o) => fetch(u, o),
  base: () => s(process.env.SUPABASE_URL).replace(/\/$/, ''),
  headers: h => { const k = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k }, h || {}); },
  hub: () => require('../subportal.js')._hub,
  drive: url => require('./drivepublic.js').check(url),
  openDrive: (url, hints) => require('./driveopen.js').open(url, hints)   /* owner 12/15: a Drive link that goes on the portal is opened by itself */
};
const BUCKET = 'subportal-files', WAIT = 4000, BUDGET = 9000;   /* one read, and the whole look: a store that hangs is "could not check", never a page that gives up */

/* ── on the portal and seen by every sub? (no visibility saved = public, as the bid site reads it) ── */
function live(j){ return !!j && !GONE.test(s(j.status)) && !s(j.archivedAt) && j.draft !== true && low(j.status) !== 'draft'; }
function isPub(j){ return live(j) && low(j.visibility || 'public') === 'public'; }
function isResidential(j){ try { return !!(j && (s(j.resMode) || require('./bidkinds.js').isResidential(j))); } catch (e) { return false; } }

/* ── is this file a plan? by its name and kind ── */
const STRONG = /\b(plans?|plan ?set|drawings?|dwgs?|sheets?|blueprints?|floor ?plans?|site ?plans?|layouts?|elevations?|construction (docs?|documents?)|\d{2,3} ?% ?(cd|dd|set)|cd ?set|bid ?set|permit ?set|pricing ?set|as ?builts?|roof ?reports?|roof ?diagrams?)\b/i;
const FAKE = /\b(sign ?in|time|spread|cover|cut|data|tally|price|rate) ?sheets?\b|\bplan ?holders?\b|\b(payment|safety|meal|insurance) ?plans?\b/gi;   /* these words are not a plan */
const NOT = /\b(invitations?|invites?|itb|ifb|rfp|rfq|bid ?forms?|proposal ?forms?|letter|insurance|certificates?|licen[cs]es?|permits?|agreement|contract|invoice|receipts?|estimate|quote|proposal|bid ?bond|bidders?|sheets?|holders?|attendance|agenda|minutes|e ?mail|sds|addend\w*|specs?|specifications?|project ?manual|scopes?|schedule)\b/i;
const HARDNOT = /\b(logo|signature|letterhead|w ?-?9|coi|business ?card|vcard|banner|icon)\b/i;
const DRAW = /^(dwg|dxf|dgn|dwf|dwfx|rvt|skp|ifc|pln)$/, PAPER = /^(pdf|tif|tiff)$/, PIC = /^(jpe?g|png|webp|gif|bmp|heic|heif)$/;
function extOf(f){ const m = /\.([a-z0-9]{2,5})$/i.exec(s(f && f.name)) || /\.([a-z0-9]{2,5})$/i.exec(s(f && (f.fileRef || f.ref)).split('?')[0]); let e = m ? low(m[1]) : '';
  if (!e) { const t = low(f && f.type); e = /pdf/.test(t) ? 'pdf' : /zip/.test(t) ? 'zip' : /tiff/.test(t) ? 'tif' : /^image\//.test(t) ? 'jpg' : ''; } return e; }
function own(f){ return s(f && f.name).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_\-.]+/g, ' '); }
/* → '' | 'plan' | 'pic' (one picture of a possible set) | 'zip' (its content decides) */
function kindOf(f){
  if (!f || typeof f !== 'object') return '';
  const n = own(f), e = extOf(f), cat = low(f.category || f.kind || f.cat), strong = STRONG.test(n.replace(FAKE, ' '));
  if (!SV().visible(Object.assign({}, f, { subsVisible: f.subsVisible }), 'plan')) return '';
  if (HARDNOT.test(n) || (NOT.test(n) && !strong)) return '';
  if (/spec|scope|addend/.test(cat) && !/plan|drawing/.test(cat) && !strong) return DRAW.test(e) ? 'plan' : '';
  if (DRAW.test(e) || PAPER.test(e)) return 'plan';
  if (e === 'zip') return 'zip';
  if (PIC.test(e)) return strong ? 'plan' : 'pic';
  return '';
}
function isPlanFile(f){ return !!kindOf(f); }
function inZip(name){ const b = s(name).split('/').pop(); if (!b || /^(\.|__MACOSX)/.test(b) || /__MACOSX\//.test(name)) return ''; return kindOf({ name: b, category: 'Plans', type: '' }); }

/* ── is the file really there, and does it open? → { st: 'ok' | 'bad' | 'unsure', why } ── */
function refOf(f){ const r = s(f && (f.ref || f.fileRef)); if (/^sb:crm-files\//.test(r)) return { b: 'crm-files', p: r.slice(13) }; if (/^sb:/.test(r)) return null; return r && !/^(https?:|data:)/i.test(r) && r.indexOf('..') < 0 ? { b: BUCKET, p: r } : null; }
async function read(r, range){
  let x = null; const ac = typeof AbortController === 'function' ? new AbortController() : null, t = ac ? setTimeout(() => ac.abort(), WAIT) : null;
  try { x = await _D.fetch(_D.base() + '/storage/v1/object/' + r.b + '/' + r.p.split('/').map(encodeURIComponent).join('/'), { headers: _D.headers({ Range: 'bytes=' + range }), signal: ac ? ac.signal : undefined });
    const h = k => s(x.headers && x.headers.get ? x.headers.get(k) : '');
    if (x.status === 404) return { st: 'bad', why: 'the file is gone' };
    if (x.status === 416) return { st: 'bad', why: 'the file is empty' };
    if (x.status === 400) { let j = null; try { j = await x.json(); } catch (e) { j = null; } return /404|not.?found/i.test(s(j && j.statusCode) + ' ' + s(j && j.error) + ' ' + s(j && j.message)) ? { st: 'bad', why: 'the file is gone' } : { st: 'unsure', why: 'the file store did not answer' }; }
    if (!x.ok) return { st: 'unsure', why: 'the file store did not answer' };
    const buf = Buffer.from(await x.arrayBuffer()), cr = /\/(\d+)\s*$/.exec(h('content-range'));
    return { st: 'ok', buf, whole: !cr, size: cr ? +cr[1] : buf.length };
  } catch (e) { return { st: 'unsure', why: 'the file store did not answer' }; } finally { if (t) clearTimeout(t); }
}
function zipNames(buf){   /* the names in a ZIP's list of files (as much of it as is in buf) */
  const out = []; let i = 0; const sig = Buffer.from([0x50, 0x4B, 1, 2]);
  while ((i = buf.indexOf(sig, i)) >= 0 && out.length < 20000) { if (i + 46 > buf.length) break; const n = buf.readUInt16LE(i + 28), ex = buf.readUInt16LE(i + 30), c = buf.readUInt16LE(i + 32), size = buf.readUInt32LE(i + 24); if (i + 46 + n > buf.length) break; out.push({ name: buf.toString('utf8', i + 46, i + 46 + n), size }); i += 46 + n + ex + c; }
  return out;
}
async function zipCheck(r, first){
  let tail = first.whole ? first.buf : null;
  if (!tail) { const t = await read(r, Math.max(0, first.size - 66000) + '-' + (first.size - 1)); if (t.st !== 'ok') return t; tail = t.buf; if (t.whole) first = t; }
  const e = tail.lastIndexOf(Buffer.from([0x50, 0x4B, 5, 6])); if (e < 0 || e + 22 > tail.length) return { st: 'bad', why: 'the ZIP is broken' };
  const n = tail.readUInt16LE(e + 10), len = tail.readUInt32LE(e + 12), at = tail.readUInt32LE(e + 16);
  let list = zipNames(tail); const has = l => { const k = l.filter(x => x.size !== 0).map(x => inZip(x.name)).filter(Boolean); return k.some(v => v !== 'pic') || k.length >= 2; };
  if (has(list)) return { st: 'ok' };
  if (at === 0xFFFFFFFF || n === 0xFFFF) return { st: 'ok' };   /* over 4 GB: too big to look into, it is not empty */
  if (list.length < n && !first.whole && len > 0 && len < 8 * 1024 * 1024) { const c = await read(r, at + '-' + (at + len - 1)); if (c.st !== 'ok') return c; list = zipNames(c.buf); if (has(list)) return { st: 'ok' }; }
  return { st: 'bad', why: 'the ZIP has no drawings in it' };
}
async function probe(f){
  const r = refOf(f); if (!r) return { st: 'bad', why: 'no file behind it' };
  const a = await read(r, '0-1023'); if (a.st !== 'ok') return a;
  if (!a.size || !a.buf.length) return { st: 'bad', why: 'the file is empty' };
  const b = a.buf.slice(0, 1024), e = extOf(f), k = require('./plandl.js').sniffExt(b);
  if (k === 'zip' && !/^(pdf|dwf|dwfx)$/.test(e)) return zipCheck(r, a);
  if (e === 'zip') return { st: 'bad', why: 'the ZIP is broken' };
  if (e === 'pdf' && b.indexOf('%PDF') < 0) return { st: 'bad', why: 'the PDF does not open' };
  if (/^\s*(<!doctype|<html|\{\s*"(error|message|statusCode))/i.test(b.toString('latin1', 0, 200))) return { st: 'bad', why: 'the file does not open' };
  return { st: 'ok' };
}
/* ── a plan link: does it open for anyone? ── */
const SHARE = /(^|\.)(dropbox\.com|dropboxusercontent\.com|box\.com|onedrive\.live\.com|1drv\.ms|sharepoint\.com|wetransfer\.com|we\.tl|icloud\.com)$/i;
function pubHost(h){ h = low(h); return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) && !/^\d+(\.\d+){3}$/.test(h) && !/(^|\.)(localhost|local|internal|localdomain|lan|home|arpa)$/.test(h); }
function planLink(l){ const u = s(l && l.url); if (!/^https:\/\//i.test(u) || !l || l.subsVisible === false) return ''; let x = null; try { x = new URL(u); } catch (e) { return ''; }
  if (!pubHost(x.hostname) || x.username || x.password || HARDNOT.test(own({ name: s(l.label || l.name) }))) return '';
  return SV().visible(l, 'link') ? u : ''; }
async function linkCheck(u, open){
  const h = new URL(u).hostname;
  if (/^(drive|docs)\.google\.com$/i.test(h)) { let r = await _D.drive(u);
    if (open && r && r.open === false) { let o = null, w = null; try { o = await Promise.race([_D.openDrive(u, open), new Promise(x => { w = setTimeout(() => x(null), WAIT); })]); } catch (e) { o = null; } clearTimeout(w); if (o && o.ok) r = await _D.drive(u); }   /* being made public: opened for anyone first, then looked at again */
    return r && r.open === true ? { st: 'ok' } : r && r.open === false ? { st: 'bad', why: 'the plan link is not open for everyone' } : { st: 'unsure', why: 'the plan link did not answer' }; }
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), WAIT);
  try {
    let at = u; for (let i = 0; i < 4; i++) {   /* every step stays on https and a public host */
      const r = await _D.fetch(at, { redirect: 'manual', signal: ac.signal, headers: { Range: 'bytes=0-1023', 'User-Agent': 'Mozilla/5.0 (link check)' } });
      const hd = k => s(r.headers && r.headers.get ? r.headers.get(k) : '');
      if (r.status >= 300 && r.status < 400) { let n = null; try { n = new URL(hd('location'), at); } catch (e) { n = null; } if (!n || n.protocol !== 'https:' || !pubHost(n.hostname)) return { st: 'bad', why: 'the plan link does not open' }; if (/\b(login|signin|sign-in|sso|auth)\b/i.test(n.pathname)) return { st: 'bad', why: 'the plan link asks to sign in' }; at = n.toString(); continue; }
      if (r.status === 401 || r.status === 403) return { st: 'bad', why: 'the plan link asks to sign in' };
      if (r.status === 404 || r.status === 410) return { st: 'bad', why: 'the plan link does not open' };
      if (!(r.status === 200 || r.status === 206)) return { st: 'unsure', why: 'the plan link did not answer' };
      if (SHARE.test(new URL(at).hostname)) return { st: 'ok' };
      const ct = low(hd('content-type')); return /html|json/.test(ct) ? { st: 'bad', why: 'the plan link is not a PDF' } : { st: 'ok' };
    }
    return { st: 'bad', why: 'the plan link does not open' };
  } catch (e) { return { st: 'unsure', why: 'the plan link did not answer' }; } finally { clearTimeout(t); }
}

/* ── every place a job's plans can be (what a sub may open) ── */
function filesOf(job, items){
  let vis = arr(items); try { vis = _D.hub().subPlans(arr(items), job || {}); } catch (e) {}
  const out = vis.slice(), add = (l, cat) => arr(l).forEach(f => { if (f && (s(f.fileRef) || s(f.ref))) out.push(Object.assign({}, f, { category: cat })); });
  arr(job && job.addenda).forEach(a => { if (a && s(a.publishedAt)) add(a.files, 'Addenda'); });
  add(job && job.specDocs, 'Specs'); add(job && job.scopeDocs, 'Scope'); arr(job && job.tradeScopes).forEach(t => add(t && t.files, 'Scope'));
  const seen = {}; return out.filter(f => { const r = s(f.fileRef || f.ref); if (!r || seen[r]) return false; seen[r] = 1; return true; });
}
function linksOf(job){ return arr(job && job.plansLinks).map(l => planLink(typeof l === 'string' ? { url: l } : l)).filter((u, i, a) => u && a.indexOf(u) === i); }
function written(job){ const t = [s(job && job.scope)].concat(arr(job && job.tradeScopes).map(x => s(x && x.scope))).filter(Boolean).join(' '); return t.replace(/\s+/g, ' ').length >= 15; }
/* the plans by name only (quick, no I/O): is there anything to look at */
function candidates(job, items, o){ o = o || {}; const res = isResidential(job), F = filesOf(job, items).concat(arr(o.files)), sure = [], pics = [];
  F.forEach(f => { const k = kindOf(f); if (k === 'pic' || (res && !k && PIC.test(extOf(f)) && !HARDNOT.test(own(f)))) pics.push(f); else if (k) sure.push(f); });
  return { res, sure, pics, links: linksOf(job).concat(arr(o.links).map(planLink).filter(Boolean)).filter((u, i, a) => a.indexOf(u) === i) }; }
function sigOf(job, items){ const c = candidates(job, items); return require('crypto').createHash('sha1').update(JSON.stringify([c.res && written(job), c.sure.concat(c.pics).map(f => s(f.fileRef || f.ref)), c.links])).digest('hex').slice(0, 16); }

/* o: { items (the plans row, else read), files (more files: crm-files not copied yet), links, max, open (who: a restricted Drive link is opened first) } */
async function check(job, o){
  o = o || {}; let items = o.items; if (!items) { try { items = s(job && job.id) ? await _D.hub().plansOf(job.id) : []; } catch (e) { return { state: 'unsure', why: MSG_BUSY, bad: [] }; } }
  const c = candidates(job, items, o), bad = [], max = o.max || 24, t0 = _D.now(), hints = o.open ? [low(o.open.email || o.open), low(job && job.postedBy), 'office@grayco-cs.com'].filter(Boolean) : null; let unsure = '', n = 0, dead = 0;
  const late = () => dead >= 2 || _D.now() - t0 > BUDGET;   /* the store hangs, or it takes too long: say so instead of trying every file */
  const ord = c.sure.slice().sort((a, b) => (extOf(a) === 'zip') - (extOf(b) === 'zip'));
  for (const f of ord) { if (n++ >= max) { unsure = 'too many files to check'; break; } if (late()) { unsure = unsure || 'it took too long'; break; } const p = await probe(f); if (p.st === 'ok') return { state: 'ok', good: s(f.name), bad }; if (p.st === 'unsure') { unsure = p.why; dead++; } else bad.push({ name: s(f.name), why: p.why }); }
  for (const u of c.links.slice(0, 6)) { if (_D.now() - t0 > BUDGET) { unsure = unsure || 'it took too long'; break; } const p = await linkCheck(u, hints); if (p.st === 'ok') return { state: 'ok', good: 'the plan link', bad }; if (p.st === 'unsure') unsure = p.why; else bad.push({ name: 'Plan link', why: p.why }); }
  const need = c.res ? (written(job) || o.scope ? 1 : 0) : 2; let got = 0;
  if (need && c.pics.length >= need) for (const f of c.pics.slice(0, 8)) { if (late()) { unsure = unsure || 'it took too long'; break; } const p = await probe(f); if (p.st === 'ok') { if (++got >= need) return { state: 'ok', good: c.res ? 'photos and the written scope' : 'the plan pictures', bad }; } else if (p.st === 'unsure') { unsure = p.why; dead++; } else bad.push({ name: s(f.name), why: p.why }); }
  if (unsure) return { state: 'unsure', why: unsure, bad };
  const why = bad.length ? bad[0].name + ': ' + bad[0].why : c.res && c.pics.length ? 'photos are there, a written scope is missing' : arr(items).length ? 'only a letter, a form or a scope, no plans' : 'no plans added yet';
  return { state: 'none', why, bad };
}

/* where the plans are, when we know (the GC's plan room from the invitation). The address is for the Admin role only (patch BIDFULL) */
function roomOf(job, lead, adm){
  const L = [].concat(arr(lead && lead.plansLinks), arr(job && job.plansLinks), job && job.planRoom && s(job.planRoom.url) ? [{ url: job.planRoom.url, label: s(job.planRoom.name) || 'Plan room' }] : [], s(lead && lead.plansLink) ? [{ url: lead.plansLink }] : []);
  for (const l of L) { const u = s(l && (l.url || (typeof l === 'string' ? l : ''))); let h = ''; try { const x = new URL(u || l); if (!/^https?:$/.test(x.protocol)) continue; h = x.hostname.replace(/^www\./, ''); } catch (e) { continue; }
    if (planLink(l)) continue; const nm = s(l.board || l.label) || h; return adm ? { name: nm, url: u } : { name: nm.replace(/https?:\S+/g, '').trim() || 'the plan room', askAdmin: true }; }
  return null;
}
function isAdminRole(who){ try { return !!(who && who.ok !== false && require('./staff-role.js').isAdminRole(who.role)); } catch (e) { return false; } }
function no(r, room){ return r.state === 'unsure' ? { code: 503, error: MSG_BUSY, plansUnsure: true } : { code: 409, error: MSG, noPlans: { why: s(r.why), bad: arr(r.bad).slice(0, 6), room: room || undefined } }; }
/* the one question: may this job (as it would be saved) be public? old = the job before this save */
async function gate(old, job, who, o){ if (isPub(old) || !isPub(job)) return null; const r = await check(job, Object.assign({ open: who || {} }, o || {})); return r.state === 'ok' ? null : no(r, roomOf(job, o && o.lead, isAdminRole(who))); }
/* private without plans: remembered, so "Plans are here: make it public?" can be asked of the person who posted it */
function mark(job, who, at){ if (job && !s(job.noPlansAt)) { job.noPlansAt = at || new Date(_D.now()).toISOString(); job.noPlansBy = low(who && who.email) || low(job.postedBy); } return job; }
function unmark(job){ delete job.noPlansAt; delete job.noPlansBy; return job; }

module.exports = { MSG, MSG_BUSY, live, isPub, isResidential, kindOf, isPlanFile, inZip, zipNames, probe, linkCheck, planLink, filesOf, linksOf, candidates, sigOf, check, gate, no, roomOf, isAdminRole, mark, unmark, _D };
