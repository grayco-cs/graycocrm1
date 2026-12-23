/* netlify/functions/_lib/jobshare.js — patch FIELDSIMPLE (owner 12/5): 📄 Documents / 📸 Photos on a job → ✉️ E-mail · 💬 Text.
   The SERVER's rules (the phone shows the same ones, but this file decides):
     · a person tapped Send (send-email.js mode 'jobshare', texts.js ?share=1 — both staff only); nothing here sends by itself;
     · every file must be one of THIS job's own files, found on the server (projectDocs, the job's estimates / invoices / change orders,
       its file lists, permit cards, work orders, GrayCo Photos, expense receipts, its subs' COIs) — a reference the job does not have is refused;
     · a CUSTOMER never gets a sub-cost paper (a sub's bill / invoice / agreement / quote / bid / prices, profit, job cost, W-9, payroll)
       nor a photo a person kept from the customer ("Customer sees it" off — the portal's own rule);
     · a SUB never gets the customer's price (estimate / proposal / contract / invoice / change order …) unless the paper is sub-facing
       (a sub's own scope / work order / plans), nor a photo hidden from subs;
     · an address / number that is neither the job's customer nor a sub: both rules (unless the person said it is the customer's side).
   Links: a customer's text carries their own portal link (portal.grayco-cs.com/#t=…) — so only papers already in their portal; a sub's
   carries file links that run out (the file store's signed links, 72 h), never a public address. Every send is logged on the job
   (gc_kv "gc_job_shares", never purged). */
'use strict';
const MP = require('./moneypaper.js');   /* patch DOCEDIT2: estimates / invoices / change orders / pay apps — never a hand-edited copy */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function d10(v){ return s(v).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); }
const KEYS = ['projects', 'projectDocs', 'estimates', 'invoices', 'invs', 'changeOrders', 'gc_photos', 'expenses', 'subs', 'vendors', 'customers', 'gc_sub_docs', 'schedule'];
const SUBCOST = /\bsub(?:contractor)?s?['’]?\s*(?:[a-z]+\s+){0,2}(?:bill|invoice|agreement|contract|quote|bid|price|pricing|cost|costs|pay|payment|draw|statement|lien)s?\b|\b(?:bill|invoice|quote|bid|statement)s?\s+from\s+(?:the\s+)?(?:sub|vendor)|\bprofit\b|\bmargin\b|\bjob\s*cost|\bcost\s*(?:sheet|report|breakdown)|\bw-?9\b|\bpayroll\b|\bsub[-\s]?costs?\b|\bour\s+cost\b/i;
const CUSTPRICE = /\b(?:estimate|proposal|contract|agreement|invoice|change\s*order|quote|bid|price|pricing|draw|pay\s*app|statement|sov|schedule\s+of\s+values)s?\b/i;
const SUBFACING = /\bsub(?:contractor)?s?\b|\bscope\s+(?:for|of\s+work\s+for)\b|\bwork\s*order\b|\bsub[-\s]?facing\b|\bfor\s+(?:the\s+)?(?:subs?|crew|trades?)\b|\bplans?\b|\bdrawings?\b|\bspecs?\b|\bspecifications?\b|\bselections?\b|\bpermit\b|\bcoi\b|\bcertificate of insurance\b/i;
function textOf(m){ m = m || {}; return [m.name, m.fileName, m.title, m.cat, m.category, m.kind, m.label, m.tag, m.desc, m.drawType, m.source].concat(Array.isArray(m.labels) ? m.labels : []).map(s).join(' '); }
/* GrayCo Photos: the portal's rule (patch U / SUBPHOTOS / CCPHOTOS2) */
function photoCust(r){ if (!r) return false; if (r.source === 'sub') return r.shared === true && !!s(r.custOkBy); return r.shared === true || (r.shared == null && s(r.tag) !== 'Damage'); }
function photoSubs(r){ return !!r && r.hideSubs !== true; }
const DOC_PHOTO = /receipt|invoice|bill\b|permit|contract|agreement|coi\b|certificate|insurance\s*cert|inspection|report|delivery|ticket|packing\s*slip|document|paper|scan|statement|lien|w-?9|warranty|plan\b|drawing|estimate|proposal|change\s*order/i;
function photoIsDoc(r){ return DOC_PHOTO.test([r && r.tag, r && r.category, r && r.cat, r && r.kind, r && r.docType].concat(Array.isArray(r && r.labels) ? r.labels : []).map(s).join(' ')); }

/* patch ESTKEEP: a staff file that carries an estimate's id (the material list, a sub's paper) is never that estimate's proposal */
function notPaper(d){ return d.internal === true || d.materialList === true || !!s(d.scopeDoc) || !!s(d.subId) || d.subOnly === true; }
/* every file of one job, as the server holds it */
function jobFiles(data, pid){
  pid = s(pid); const out = [], p = arr(data.projects).find(function(x){ return s(x.id) === pid; }) || null;
  const on = function(x){ return x && x.deleted !== true && (s(x.pid) === pid || s(x.jobId) === pid || s(x.projectId) === pid); };
  const add = function(k, id, ref, dat, meta, extra){ out.push(Object.assign({ k: k, id: s(id), ref: /^sb:/.test(s(ref)) ? s(ref) : '', data: /^data:/.test(s(dat)) ? s(dat) : '', meta: meta || {} }, extra || {})); };
  const docs = arr(data.projectDocs).filter(on);
  docs.forEach(function(d){ add('doc', d.id, d.ref || d.fileRef, d.data, d, { shown: d.portalShare === true || d.portalLive === true }); });
  arr(data.estimates).filter(on).forEach(function(e){ const pdf = docs.filter(function(d){ return s(d.estimateId) === s(e.id) && !notPaper(d); })[0]; add('est', e.id, pdf && pdf.ref, '', Object.assign({ name: s(e.name) || 'Proposal' }, e), { price: true, shown: e.portalShare === true || /sent|sign|approv|accept|final|won|contract/i.test(s(e.status)) }); });
  arr(data.invoices).concat(arr(data.invs)).filter(function(iv){ return on(iv); }).forEach(function(iv){
    const sub = iv.type === 'sub'; const f = arr(iv.files)[0] || {};
    add('inv', iv.id, f.ref, '', Object.assign({ name: (sub ? 'Sub invoice ' : 'Invoice ') + s(iv.invNum || iv.num) }, iv), { price: !sub, subCost: sub, shown: !sub && iv.needsReview !== true && !/draft/i.test(s(iv.status)) });
  });
  arr(data.changeOrders).filter(on).forEach(function(c){ add('co', c.id, (arr(c.files)[0] || {}).ref, '', Object.assign({ name: 'Change order — ' + s(c.desc || c.title) }, c), { price: true, shown: /approv|sign|accept/i.test(s(c.status)) }); });
  if (p) {
    arr(p.files).forEach(function(f, i){ add('jfile', 'f' + s(f.id || i), f.ref || f.fileRef || f.url, f.data, f, { shown: f.portalShare === true }); });
    arr(p.documents).forEach(function(f, i){ add('jdoc', 'd' + s(f.id || i), f.ref || f.fileRef || f.url, f.data, f, { shown: f.portalShare === true }); });
    arr(p.permits).forEach(function(r, i){ if (r.deleted === true) return; [r.card].concat(arr(r.cards)).forEach(function(cd, j){ if (cd && typeof cd === 'object') add('permit', s(r.id || i) + ':' + j, cd.ref, '', Object.assign({}, cd, { name: 'Permit ' + s(r.number || r.type) + ' ' + s(cd.name), cat: 'permit' }), { shown: r.portal !== false, subFacing: true }); }); });
    arr(p.workOrders).forEach(function(w){ arr(w.files).forEach(function(f, j){ add('wo', s(w.id) + ':' + j, f.ref, f.data, Object.assign({}, f, { cat: 'work order' }), { subFacing: true }); }); });
  }
  arr(data.gc_photos).forEach(function(r){ if (!r || r.deleted === true || r.source === 'ccflag' || s(r.jobId) !== pid || !s(r.ref)) return;
    add(r.source === 'customer' ? 'cphoto' : 'photo', r.id, r.ref, '', Object.assign({ name: s(r.fileName) || 'photo.jpg' }, r), { photo: true, custOk: photoCust(r), subOk: photoSubs(r), shown: photoCust(r), docPhoto: photoIsDoc(r) }); });
  arr(data.expenses).filter(on).forEach(function(e){ const rc = s(e.receiptRef || e.receipt || e.receiptUrl); if (!rc) return;
    const sub = /sub/i.test(s(e.category || e.cat)) || !!s(e.subInvId);
    add('exp', e.id, rc, rc, Object.assign({ name: 'Receipt — ' + s(e.vendor || e.desc || e.description) + (s(e.receiptName) ? ' (' + s(e.receiptName) + ')' : ''), cat: 'receipt' }, e), { subCost: sub, docPhoto: true }); });
  /* the subs working this job → their COI (never the W-9 / agreement) */
  const subIds = {}; const SUBS = arr(data.subs);
  arr(data.schedule).forEach(function(x){ if (on(x)) [x.subId, x.vendorId].forEach(function(v){ if (s(v)) subIds[s(v)] = 1; }); });
  if (p) arr(p.subs).forEach(function(x){ if (s(x.id || x.subId)) subIds[s(x.id || x.subId)] = 1; });
  const SD = data.gc_sub_docs && typeof data.gc_sub_docs === 'object' && !Array.isArray(data.gc_sub_docs) ? data.gc_sub_docs : {};
  Object.keys(SD).forEach(function(id){ const c = SD[id] && SD[id].coi; if (!c || typeof c !== 'object') return; const sb = SUBS.find(function(z){ return s(z.id) === id; });
    add('coi', id, c.ref, c.data, Object.assign({}, c, { name: 'COI — ' + s(sb && (sb.company || sb.name) || id), cat: 'certificate of insurance' }), { subFacing: true, onJob: !!subIds[id] }); });
  /* patch DOCEDIT: an edited version (✏️ Edit before sending — projectDocs.editOf = "<k>:<id>" of the paper it was made from) is
     the same paper: it keeps every block its original has (a sub-cost paper stays one whatever it is called now, a photo kept from
     the customer stays kept) — the original's file is looked up in this same job's list, along the whole chain of edits */
  const byKey = {}; out.forEach(function(f){ byKey[f.k + ':' + f.id] = f; });
  out.forEach(function(f){
    if (f.k !== 'doc') return;
    let o = f, seen = {};
    /* patch DOCEDIT2: an edited copy of an estimate / invoice / change order / pay app is never sent (their numbers live in the CRM) */
    if (s(f.meta && f.meta.editOf) && MP.moneyPaper(f.meta)) f.editBlocked = MP.why(f.meta);
    while (o && s(o.meta && o.meta.editOf) && !seen[o.k + ':' + o.id]) { seen[o.k + ':' + o.id] = 1; o = byKey[s(o.meta.editOf)] || null;
      if (!o) break;
      if (!f.editBlocked && MP.moneyPaper(o.meta)) f.editBlocked = MP.why(o.meta);
      const c = classify(o);
      if (c.subCost) f.subCost = true;
      if (c.price) f.price = true;
      if (o.photo) { f.photo = true; f.custOk = f.custOk !== false && c.custOk; f.subOk = f.subOk !== false && c.subOk; }
    }
  });
  return out;
}
function classify(f){
  const m = f.meta || {}, t = textOf(m);
  const subCost = !!f.subCost || m.type === 'sub' || !!s(m.subInvId) || /sub[-_ ]?(inv|bill|pdf)/i.test(s(m.source)) || SUBCOST.test(t) || (!!s(m.subName || m.subId) && /invoice|bill|quote|bid|price|statement/i.test(t));
  const price = !subCost && (!!f.price || CUSTPRICE.test(t));
  const subFacing = !!f.subFacing || m.subFacing === true || low(m.audience) === 'sub' || SUBFACING.test(t);
  return { subCost: subCost, price: price, subFacing: subFacing, custOk: f.photo ? f.custOk !== false : true, subOk: f.photo ? f.subOk !== false : true };
}
/* why a file may NOT go to this audience ('' = it may) */
function why(aud, f){
  const c = classify(f);
  const cust = function(){ if (c.subCost) return 'a sub-cost paper never goes to a customer'; if (!c.custOk) return 'this photo is kept from the customer'; return ''; };
  const sub = function(){ if (c.price && !c.subFacing) return 'the customer\'s price goes to a sub only on a sub-facing paper'; if (!c.subOk) return 'this photo is hidden from subs'; return ''; };
  const eb = s(f && f.editBlocked);   /* patch DOCEDIT2: after the audience blocks (a sub paper says so first) */
  if (aud === 'customer') return cust() || eb;
  if (aud === 'sub') return sub() || eb;
  return cust() || sub() || eb;
}
/* who it is going to: the job's customer, a sub, or someone else */
function audienceOf(data, p, to, declared){
  const em = low(to), ph = d10(to), cust = arr(data.customers).find(function(c){ return s(c.id) && s(c.id) === s(p && p.customerId); }) || null;
  const isMe = function(rec){ return !!rec && ((em && [rec.email, rec.clientEmail, rec.customerEmail].some(function(v){ return low(v) === em; })) || (ph.length === 10 && [rec.phone, rec.clientPhone, rec.mobile, rec.cell, rec.customerPhone].some(function(v){ return d10(v) === ph; }))); };
  if (isMe(p) || isMe(cust)) return 'customer';
  const sub = arr(data.subs).concat(arr(data.vendors)).find(function(z){ return isMe(z) || (em && low(z.contactEmail) === em) || (ph.length === 10 && d10(z.contactPhone) === ph); });
  if (sub) return 'sub';
  return declared === 'customer' ? 'customer' : 'other';
}
/* patch CLOSEOUT (owner 12/9: "GC gets sub waivers"): a sub's / supplier's LIEN WAIVER (only that — never a W-9, a sub invoice,
   bill, quote or price) may go in a 📦 closeout package to the job's GC side, when a person ticked it. The GC side = an e-mail on the
   job's GC contacts / GC e-mail / the customer's GC billing contact, or — on a GC job — the job's own owner / customer contact.
   A homeowner (a job that is not a GC job) never gets one. */
const SUBWAIVER_BAD = /\bw-?9\b|\binvoice|\bbill(s|ing)?\b|\bquote|\bbid\b|\bprice|\bpricing|\bcost|\bstatement|\bpayroll|\bprofit|\bmargin|\bagreement|\bcontract\b|\bpay\s*app/i;
function subWaiver(f){
  if (!f || ['doc', 'jfile', 'jdoc'].indexOf(f.k) < 0 || f.subCost) return false;   /* sub invoices / receipts are subCost by kind */
  const m = f.meta || {}, t = textOf(m);
  if (m.type === 'sub' || s(m.subInvId) || /sub[-_ ]?(inv|bill|pdf)/i.test(s(m.source))) return false;
  return /\blien\b/i.test(t) && /\bwaiver|\brelease/i.test(t) && !SUBWAIVER_BAD.test(t);
}
function gcJob(p){ return !!p && (p.gcJob === true || arr(p.gcContacts).length > 0 || !!s(p.gcName || p.generalContractor || p.gcEmail)); }
function gcSide(data, p, to){
  const em = low(to); if (!em || !p) return false;
  const cust = arr(data.customers).find(function(c){ return s(c.id) && s(c.id) === s(p.customerId); }) || null, gi = (cust && cust.gcInfo) || {};
  if (arr(p.gcContacts).some(function(c){ return c.active !== false && low(c.email) === em; })) return true;
  if ([p.gcEmail, gi.billingEmail].some(function(v){ return low(v) === em; })) return true;
  if (gcJob(p) && [p.clientEmail, p.customerEmail, p.email, p.ownerEmail, cust && cust.email].some(function(v){ return low(v) === em; })) return true;
  return false;
}
/* the files asked for → found on the job and allowed for this audience (opts.gcWaivers: the closeout package to the GC side) */
function check(data, pid, items, aud, opts){
  opts = opts || {};
  const all = jobFiles(data, pid), docs = [], blocked = [];
  arr(items).slice(0, 40).forEach(function(it){
    const k = s(it.k), id = s(it.id), ref = s(it.ref);
    let f = all.find(function(x){ return k && id && x.k === k && x.id === id; }) || (ref ? all.find(function(x){ return x.ref && x.ref === ref; }) : null);
    if (!f) { blocked.push({ name: s(it.name) || id || ref, why: 'not one of this job\'s files' }); return; }
    if (f.k === 'coi' && !f.onJob && aud !== 'sub') { /* a COI of a sub not on this job: still a job file only when the person picked it on this job */ }
    let w = why(aud, f);
    if (w && opts.gcWaivers && subWaiver(f) && classify(f).custOk) w = '';   /* patch CLOSEOUT: a ticked sub lien waiver → the GC side */
    if (w) { blocked.push({ name: s(f.meta.name) || s(it.name), why: w }); return; }
    docs.push(f);
  });
  return { ok: !blocked.length && docs.length > 0, docs: docs, blocked: blocked };
}
function portalLink(p){
  const u = s(p && p.portalUrl), m = /#t=([A-Za-z0-9_-]{16,})/.exec(u);
  if (!m || (p && p.portalOff)) return '';
  const base = s(process.env.PORTAL_BASE_URL || 'https://portal.grayco-cs.com').replace(/\/$/, '');
  return (/^https:\/\/portal\./.test(base) ? base : 'https://portal.grayco-cs.com') + '/#t=' + m[1];
}
/* the file store's own signed links (they run out) — never a public address */
async function signLinks(refs, secs){
  const base = s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), svc = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
  const paths = refs.map(function(r){ const m = /^sb:crm-files\/(.+)$/.exec(s(r)); return m ? m[1] : ''; }).filter(Boolean), out = {};
  if (!paths.length || !svc) return out;
  const H = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(svc) ? { apikey: svc, Authorization: 'Bearer ' + svc } : { apikey: svc };
  try {
    const r = await fetch(base + '/storage/v1/object/sign/crm-files', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: JSON.stringify({ expiresIn: secs || 72 * 3600, paths: paths }) });
    if (!r.ok) return out;
    const j = await r.json();
    (Array.isArray(j) ? j : []).forEach(function(x){ const u = s(x && (x.signedURL || x.signedUrl)); if (x && x.path && u && !x.error) out['sb:crm-files/' + x.path] = /^https:/.test(u) ? u : base + '/storage/v1' + (u[0] === '/' ? '' : '/') + u; });
  } catch (e) {}
  return out;
}
function fileName(f){
  const m = f.meta || {}; let n = s(m.fileName || m.name || m.title) || 'document';
  if (!/\.[a-z0-9]{2,5}$/i.test(n)) { let e = (/\.([a-z0-9]{2,5})$/i.exec(f.ref) || [])[1]; if (!e) { const d = /^data:(?:image\/(png|jpe?g)|application\/(pdf))/i.exec(f.data); if (d) e = d[1] || d[2]; } if (e) n += '.' + String(e).toLowerCase().replace('jpeg', 'jpg'); }
  return n.replace(/[\\/\r\n\0:*?"<>|]+/g, '-').slice(0, 140);
}
/* the log on the job (never purged) */
async function log(core, entry){
  try { const has = function(l){ return l.some(function(x){ return x && x.id === entry.id; }); };
    return await core.kvListUpdate('gc_job_shares', function(l){ return has(l) ? null : { list: l.concat([entry]), check: has }; }); } catch (e) { return { ok: false }; }
}
module.exports = { subWaiver, gcSide, gcJob, KEYS, SUBCOST, CUSTPRICE, SUBFACING, DOC_PHOTO, jobFiles, classify, why, audienceOf, check, portalLink, signLinks, fileName, log, photoCust, photoSubs, photoIsDoc };
