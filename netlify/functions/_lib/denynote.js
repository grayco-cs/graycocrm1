// netlify/functions/_lib/denynote.js — patch DENYNOTE (owner 12/3: "if i deny a coi on approvals because i cant read it make sure when
// sub gets on their portal they get notified that i denied please enter manually or send a more clean picture or document").
//
// 1. notices(): every COI / W-9 GrayCo denied for this sub (✕ Deny on ✅ Approvals — patch SUBDOCDENY), wherever the file came from
//    (filed in the CRM, e-mailed, the sub portal, the bid site): the CRM sub record's files marked { rejected }, the server reads closed
//    'rejected' (gc_subdoc_reads), and the bid site's own My Documents items marked rejected. A notice stays until the sub sends a newer
//    paper of that kind (sub portal Papers, bid site My Documents, a newer file on their record) or types it in by hand (below), or
//    GrayCo confirms a newer one. The first time the sub is shown a notice it is marked seen (gc_kv gc_subdoc_notice_seen) — it stays.
// 2. typed(): "✍ Enter it by hand" — the sub types the COI / W-9 values. Nothing is written to the sub record: it becomes one more
//    "COI / W-9 to confirm" read (gc_subdoc_reads, status 'new', source 'typed', the values as fields) that the office confirms with
//    📄 Read & confirm → ✅ Fill the sub record (applySubRead), exactly like a read document. Until then it counts for nothing.
//    THE TAX ID: the full number goes only to gc_kv gc_tax_ids (the admin-class key the W-9 reader uses), with no sub linked until the
//    office confirms (act 'link'); the read and every answer carry only the masked number (XX-XXX1234 / XXX-XX-1234). Never logged.
// Used by portal-access.js (portal.grayco-cs.com, the sub's own session) and subportal.js (bids.grayco-cs.com, the sub's own sign-in).
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function clip(v, n){ const t = s(v).replace(/\s+/g, ' '); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function digits(v){ return s(v).replace(/\D/g, ''); }
function ymd(v){ const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s(v)); return m && !isNaN(Date.parse(m[0] + 'T12:00:00Z')) ? m[0] : ''; }
function money(v){ if (v == null || v === '') return null; const n = Number(s(v).replace(/[$,\s]/g, '')); return isFinite(n) && n > 0 && n < 1e10 ? Math.round(n) : NaN; }
const READS = 'gc_subdoc_reads', SEEN = 'gc_subdoc_notice_seen';
function PC(){ return require('../portal.js')._core; }
function SDR(){ return require('../sub-doc-read.js')._core; }
function Fail(status, message){ const e = new Error(message); e.status = status; return e; }

/* which paper a file / item / event is */
function fileKind(f){ const tx = [f.kind, f.cat, f.sub, f.label, f.name].map(s).join(' '); if (/w-?9/i.test(tx)) return 'w9'; return /\bcoi\b|insurance|\bwc\b|certificate|acord|liability/i.test(tx) ? 'coi' : ''; }
function bidKind(t){ t = s(t); return t === 'w9' ? 'w9' : /^insurance/.test(t) ? 'coi' : ''; }
function paperKind(p){ p = s(p); return p === 'w9' ? 'w9' : (p === 'coi' || p === 'wc') ? 'coi' : ''; }
/* v (a time, or a day) came after the denial at */
function after(v, at){ v = s(v); if (!v || !at) return false; if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v > at.slice(0, 10); const a = Date.parse(v), b = Date.parse(at); return !!a && !!b && a > b; }

/* the denials, newest first: { key, paper, ref, fileId, file, fileAt, at, reason } */
function denials(sub, reads, bidDocs){
  const out = [], refs = {}, subId = s(sub && sub.id);
  arr(sub && sub.files).forEach(function(f){
    if (!f || typeof f !== 'object' || !f.rejected || !s(f.rejected.at)) return;
    const k = fileKind(f); if (!k) return;
    const ref = s(f.ref); if (ref && refs[ref]) return; if (ref) refs[ref] = 1;
    out.push({ key: 'f:' + (ref || s(f.id)).slice(-40), paper: k, ref: ref, fileId: s(f.id), file: clip(f.name, 120), fileAt: s(f.at || f.uploadedAt || f.date), at: s(f.rejected.at), reason: clip(f.rejected.reason, 200) });
  });
  if (subId) arr(reads).forEach(function(r){
    if (!r || r.status !== 'rejected' || s(r.subId) !== subId || (s(r.ref) && refs[s(r.ref)])) return;
    if (s(r.ref)) refs[s(r.ref)] = 1;
    out.push({ key: 'r:' + s(r.id), paper: r.kind === 'w9' ? 'w9' : 'coi', ref: s(r.ref), fileId: '', file: clip(r.name, 120), fileAt: r.stub ? '' : s(r.at), at: s(r.doneAt || r.at), reason: clip(r.reason, 200) });
  });
  arr(bidDocs).forEach(function(d){
    if (!d || d.fromCrm || !d.rejected || !s(d.rejected.at)) return;
    const k = bidKind(d.type); if (!k) return;
    if (out.some(function(n){ return n.fileId === 'SBPAP_' + s(d.id) || (n.paper === k && n.reason === clip(d.rejected.reason, 200) && n.at.slice(0, 10) === s(d.rejected.at).slice(0, 10)); })) return;
    out.push({ key: 'b:' + s(d.id), paper: k, ref: '', fileId: 'SBPAP_' + s(d.id), file: clip(d.fileName || d.label, 120), fileAt: s(d.uploadedAt), at: s(d.rejected.at), reason: clip(d.rejected.reason, 200) });
  });
  return out.sort(function(a, b){ return b.at.localeCompare(a.at); });
}
/* the sub sent (or typed, or GrayCo confirmed) a newer paper of that kind since the denial */
function resolved(n, c, deniedRefs){
  const k = n.paper, at = n.at, sub = c.sub || {}, subId = s(sub.id);
  if (arr(sub.files).some(function(f){ return f && typeof f === 'object' && !f.rejected && !deniedRefs[s(f.ref)] && fileKind(f) === k && after(f.at || f.uploadedAt || f.date, at); })) return true;
  if (arr(c.events).some(function(e){ return e && e.kind === 'paper' && paperKind((e.data || {}).paper) === k && after(e.created_at, at); })) return true;
  if (subId && arr(c.reads).some(function(r){ return r && !r.stub && s(r.subId) === subId && (r.kind === 'w9' ? 'w9' : r.kind === 'coi' ? 'coi' : '') === k && !deniedRefs[s(r.ref)] && after(r.at, at); })) return true;
  if (arr(c.bidDocs).some(function(d){ return d && !d.fromCrm && !d.rejected && bidKind(d.type) === k && after(d.uploadedAt, at); })) return true;
  return after(k === 'w9' ? sub.w9ReadAt : sub.coiReadAt, at);
}
function day(v){ v = s(v); return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : ''; }
/* c = { sub, reads, events, bidDocs, seen } → what the portal shows (no refs, ids or tax numbers) */
function notices(c){
  const all = denials(c.sub, c.reads, c.bidDocs), refs = {};
  all.forEach(function(n){ if (n.ref) refs[n.ref] = 1; });
  const seen = c.seen || {};
  return all.filter(function(n){ return !resolved(n, c, refs); }).slice(0, 6).map(function(n){
    return { key: n.key, paper: n.paper, file: n.file || (n.paper === 'w9' ? 'W-9' : 'COI'), date: day(n.fileAt) || day(n.at), deniedOn: day(n.at), reason: n.reason, seen: !!seen[n.key] };
  });
}
/* typed in by the sub, waiting for GrayCo */
function waiting(c){
  const subId = s(c.sub && c.sub.id), bu = s(c.bidUser);
  return arr(c.reads).filter(function(r){ return r && r.source === 'typed' && r.status === 'new' && ((subId && s(r.subId) === subId) || (bu && s(r.bidUser) === bu)); })
    .map(function(r){ return { paper: r.kind === 'w9' ? 'w9' : 'coi', at: day(r.at), tinMasked: s(r.tinMasked) }; });
}

async function readsList(){ try { const r = await PC().kvListRead(READS); return r ? r.list : []; } catch (e) { return []; } }
async function seenOf(who){ try { const r = await PC().kvListRead(SEEN); const o = {}; arr(r && r.list).forEach(function(x){ if (x && s(x.who) === who) o[s(x.key)] = s(x.at); }); return o; } catch (e) { return {}; } }
async function markSeen(who, keys, where){
  if (!who || !keys.length) return;
  const at = new Date().toISOString();
  try { await PC().kvListUpdate(SEEN, function(l){ const add = keys.filter(function(k){ return !l.some(function(x){ return x && s(x.who) === who && s(x.key) === k; }); }); if (!add.length) return null;
    return { list: l.concat(add.map(function(k){ return { who: who, key: k, at: at, where: where }; })).slice(-2000), check: function(l2){ return add.every(function(k){ return l2.some(function(x){ return x && s(x.who) === who && s(x.key) === k; }); }); } }; }); } catch (e) {}
}
/* o = { sub (CRM record or null), events?, bidDocs?, bidUser?, where, noSeen? } → { notices, waiting } (marks the new ones seen) */
async function forSub(o){
  const sub = o.sub || { id: '' }, reads = await readsList(), who = s(sub.id) || (o.bidUser ? 'bid:' + s(o.bidUser) : '');
  const seen = await seenOf(who);
  const c = { sub: sub, reads: reads, events: o.events, bidDocs: o.bidDocs, bidUser: o.bidUser, seen: seen };
  const list = notices(c);
  if (!o.noSeen) await markSeen(who, list.filter(function(n){ return !n.seen; }).map(function(n){ return n.key; }), s(o.where));
  return { notices: list, waiting: waiting(c) };
}

/* ── ✍ Enter it by hand ── */
const CLASSES = ['Individual / sole proprietor', 'C corporation', 'S corporation', 'Partnership', 'Trust / estate', 'LLC — C corporation', 'LLC — S corporation', 'LLC — partnership', 'LLC — single member', 'Other'];
function typedFields(b, company){
  const paper = b.paper === 'w9' ? 'w9' : b.paper === 'coi' ? 'coi' : '';
  if (!paper) throw Fail(400, 'Pick COI or W-9.');
  const need = [];
  if (paper === 'coi') {
    const f = { insuredName: clip(company, 120), insCarrier: clip(b.insurer, 100), insPolicy: clip(b.glPolicy, 60), wcPolicy: clip(b.wcPolicy, 60), autoInsPolicy: clip(b.autoPolicy, 60),
      glEach: money(b.glEach), glAgg: money(b.glAgg), wcEach: money(b.wcEach), autoCsl: money(b.autoCsl), insEff: ymd(b.eff), insExp: ymd(b.exp),
      producer: clip([clip(b.agent, 80), clip(b.agentPhone, 30)].filter(Boolean).join(' · '), 120), addlInsured: b.holder === 'yes' };
    if (!f.insCarrier) need.push('the insurance company');
    if (!f.insPolicy && !f.wcPolicy && !f.autoPolicy && !f.autoInsPolicy) need.push('a policy number');
    if (!f.insExp) need.push('the expiration date');
    if (b.holder !== 'yes' && b.holder !== 'no') need.push('whether GrayCo is on the certificate');
    ['glEach', 'glAgg', 'wcEach', 'autoCsl'].forEach(function(k){ if (Number.isNaN(f[k])) need.push('a limit as a number'); });
    if (s(b.eff) && !f.insEff) need.push('the effective date');
    if (need.length) throw Fail(400, 'Please fill in ' + need.filter(function(x, i){ return need.indexOf(x) === i; }).join(', ') + '.');
    if (f.insEff && f.insExp && f.insEff > f.insExp) throw Fail(400, 'The expiration date is before the effective date.');
    if (f.wcPolicy || f.wcEach != null) { f.wcCarrier = f.insCarrier; f.wcExp = f.insExp; f.wcEff = f.insEff; }
    if (f.autoInsPolicy || f.autoCsl != null) { f.autoInsCarrier = f.insCarrier; f.autoInsExp = f.insExp; }
    f.certHolder = b.holder === 'yes' ? 'GrayCo (the sub says GrayCo is on the certificate)' : 'GrayCo NOT on the certificate (the sub says)';
    Object.keys(f).forEach(function(k){ if (f[k] === '' || f[k] == null) delete f[k]; });
    return { paper: paper, fields: f };
  }
  const tin = digits(b.tin), tinType = b.tinType === 'ssn' ? 'ssn' : 'ein';
  const f = { legalName: clip(b.legalName, 120), businessName: clip(b.businessName, 120), taxClass: CLASSES.indexOf(s(b.taxClass)) > -1 ? s(b.taxClass) : clip(b.taxClass, 60), address: clip(b.address, 200), tinType: tinType,
    signedName: clip(b.signName, 80), signed: ymd(b.signDate) || new Date().toISOString().slice(0, 10) };
  if (!f.legalName) need.push('the legal name');
  if (!f.taxClass) need.push('the tax classification');
  if (!f.address) need.push('the address');
  if (tin.length !== 9) need.push('the 9-digit ' + (tinType === 'ssn' ? 'SSN' : 'EIN'));
  if (!f.signedName) need.push('your typed signature');
  if (need.length) throw Fail(400, 'Please fill in ' + need.join(', ') + '.');
  if (!f.businessName) delete f.businessName;
  return { paper: paper, fields: f, tin: tin, tinType: tinType };
}
/* o = { sub (CRM record or null), company, bidUser?, by, via } — the caller has already checked this is the sub's own session */
async function typed(body, o){
  const t = typedFields(body || {}, o.company), subId = s(o.sub && o.sub.id), bu = s(o.bidUser), at = new Date().toISOString();
  const cur = await readsList();
  const mine = function(r){ return r && r.source === 'typed' && ((subId && s(r.subId) === subId) || (bu && s(r.bidUser) === bu)); };
  if (cur.filter(function(r){ return mine(r) && Date.parse(r.at) > Date.now() - 864e5; }).length >= 10) throw Fail(429, 'That is a lot of tries today — call GrayCo and we will help.');
  const id = 'sd_' + crypto.randomBytes(10).toString('hex');
  const rec = { id: id, at: at, by: clip(o.by, 80), subId: subId, bidUser: bu || undefined, name: (t.paper === 'w9' ? 'W-9' : 'COI') + ' typed in by the sub', ref: 'typed:' + id, kind: t.paper, fields: t.fields,
    status: 'new', source: 'typed', typed: true, via: s(o.via) };
  if (t.tin) {
    rec.tinMasked = SDR().mask(t.tin, t.tinType); rec.taxRef = 'tx_' + crypto.createHash('sha256').update(id + ':' + t.tin).digest('hex').slice(0, 20);
    const k = await SDR().keepTin(rec.taxRef, t.tin, t.tinType, '', 'typed by the sub');   /* no sub linked until GrayCo confirms (act 'link') */
    if (!k || !k.ok) throw Fail(503, 'Could not save it just now — try again in a minute.');
    rec.tinStored = true;
  }
  const w = await PC().kvListUpdate(READS, function(l){
    l.forEach(function(r){ if (mine(r) && r.status === 'new' && r.kind === t.paper) { r.status = 'replaced'; r.doneAt = at; r.doneBy = 'the sub typed it again'; } });   /* archived, never deleted */
    return { list: l.concat([rec]).slice(-500), check: function(l2){ return l2.some(function(r){ return r && s(r.id) === id; }); } };
  });
  if (!w || !w.ok) throw Fail(503, 'Could not save it just now — try again in a minute.');
  return { ok: true, paper: t.paper, tinMasked: rec.tinMasked || '', at: at.slice(0, 10) };
}

/* the bid site (subportal.js): action 'paper-notes' / 'paper-typed' for the signed-in sub's own company */
async function bidSite(who, body, action, hub){
  if (!who || who.isAdmin || !who.isSub || who.isSupplier || !who.profile) { if (action === 'paper-typed') throw Fail(403, 'Subcontractors only.'); return { ok: true, notices: [], waiting: [] }; }
  const P = who.profile;
  let sub = null; try { const PA = require('../portal-access.js')._acct; sub = PA.crmSubOf(await PA.crmData(true), P);   /* fresh: a deny a minute ago shows */ } catch (e) { sub = null; }
  if (action === 'paper-typed') return typed(body, { sub: sub, company: s(P.company) || s(P.name), bidUser: s(P.id), by: s((who.member && who.member.name) || P.name) + ' (bid site)', via: 'bid site' });
  let docs = []; try { const r = await hub.getRow('subdocs', P.id); docs = arr(r && r.data && r.data.items); } catch (e) { docs = []; }
  const r = await forSub({ sub: sub, bidDocs: docs, bidUser: s(P.id), where: 'bid site' });
  /* patch DENYNOTE part 2: a paper missing / expired (bids can't go through) and their bids kept as drafts waiting on papers */
  r.papers = []; r.bidsWaiting = [];
  if (hub.items) { try { const PW = require('./paperwait.js'), it = await hub.items();
    let req = false; try { req = hub.wcRequired ? (await hub.wcRequired()) === true : false; } catch (e) { req = false; }
    r.papers = PW.problems(it, null, { wcRequired: req }).filter(function(p){ return p.key === 'wc' || !r.notices.some(function(n){ return n.paper === p.key; }); });
    r.bidsWaiting = await PW.waitingFor(P, it, hub); } catch (e) { r.papers = []; r.bidsWaiting = []; } }
  return Object.assign({ ok: true }, r);
}
/* the sub portal (portal-access.js pHome): the bid site's own documents of the same company, if linked */
async function bidDocsOf(sub, dbGet){
  try {
    const rows = await dbGet('sp_rows', 'select=id,data&collection=eq.users');
    const p = rows.map(function(r){ return r.data || {}; }).find(function(u){ return u.role === 'sub' && s(u.crmSubId) === s(sub.id); });
    if (!p) return [];
    const d = await dbGet('sp_rows', 'select=data&key=eq.' + encodeURIComponent('subdocs/' + p.id));
    return arr(d[0] && d[0].data && d[0].data.items);
  } catch (e) { return []; }
}
async function forPortal(sub, events, papers, dbGet, preview){
  const r = await forSub({ sub: sub, events: events, bidDocs: await bidDocsOf(sub, dbGet), where: 'sub portal', noSeen: !!preview });   /* a staff 👁 preview marks nothing seen */
  ['coi', 'w9'].forEach(function(k){ const x = papers[k]; if (!x) return;
    if (!r.notices.some(function(n){ return n.paper === k; })) x.rejected = null;
    if (r.waiting.some(function(w){ return w.paper === k; })) { x.sent = true; x.typed = true; } });
  return r;
}
module.exports = { notices: notices, denials: denials, forSub: forSub, forPortal: forPortal, typed: typed, typedFields: typedFields, bidSite: bidSite, CLASSES: CLASSES, SEEN: SEEN };
