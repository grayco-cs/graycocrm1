/* patch BULKSIGN — papers that need the customer's signature, and "the customer signed" for the PM (owner 12/4: "when I bulk enter files
   they need to match well to the jobs in the CRM … Contract value needs to be read, all signatures need to be signed, the portal should
   work together and help everything get signed. Once the customer signs, the PM gets a notification they signed and it's in the system.
   I need it easy for the PMs.")
   · window._gcBulkSign.classify(name, text) — what a paper is, from its name (+ the words inside, when read): contract, proposal /
     estimate, change order, schedule of values, RRP / lead form, permit / inspection, insurance (COI), W-9, lien waiver, invoice / bill,
     pay application, receipt, plans, specs, warranty, bid, schedule, photo … → the CRM's own job-document category (the job Docs tab's
     list + Lien Waivers / Photos of the job upload), the portal section, signed / not signed, and whether the CUSTOMER signs it.
     The 📦 ZIP import (patch ZIPIMPORT + this patch's part in it) uses it to file each paper in the right spot.
   · On a job (the CRM's job page above Files & Docs, and the GrayCo Field job page): "✍️ Needs signing" — the job's papers the customer
     signs that have no signature yet (an unsigned contract / proposal / change order / RRP-type acknowledgment) — each with ONE button
     "✍️ Send to portal for signing" (big on a phone). It uses the existing request (window._gcPortalESign → portal-sign.js 'request'):
     the paper waits in the customer's portal (✍️ Papers to sign) and the e-mail asking them to sign waits on ✅ Approvals (the existing
     rules — nothing reaches a customer by itself). Sent → "⏳ In the customer's portal — waiting for their signature". A paper that is
     already signed (its name / record / a signed copy from the portal / a signed version of the same paper), or a contract / proposal on
     a job whose contract is signed, is not listed. Internal / sub papers never.
   · "✍️ Signed" cards — "<customer> signed <paper> — in the system, contract $X" — on the job page, and on the PM's GrayCo Field home
     (the jobs he runs), from the signature list the CRM already pulls (patch AUTO5's gc_sign_requests, every minute while the page is
     open); a tap clears it (this person, this device) and on the Field home opens the job. The PM's text comes from the server
     (portal-sign.js → _lib/signtext.js). Last 14 days only.
   Who: admins, the office and PMs (by role, never by name). No cloud timer: a local repaint every 1.5 s (DOM only).
   Console: _gcBulkSign.classify(name, text), .needs(pid), .signed(pid), .send(pid, docId) */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_BULKSIGN__) return; W.__GC_BULKSIGN__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ return '$' + (Math.round(num(v) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function warn(e){ try { console.warn('[GC bulk sign]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function proj(pid){ return arr(crm().projects).filter(function(p){ return String(p.id) === String(pid); })[0] || null; }
function toast(m){ try { var t = D.createElement('div'); t.textContent = m; t.setAttribute('data-gc-keep', '1'); t.className = 'bks-toast'; D.body.appendChild(t); later(function(){ t.remove(); }, 5200); } catch (e) {} }

/* ══ what a paper is ══════════════════════════════════════════════════════════════════════════════════════════════════════════════
   [kind, words in the NAME, words in the TEXT (a title near the top), label, category, portal kind, the customer signs it]
   The category is one the CRM already files job documents in (the job Docs tab / Files & Docs, and the job upload's Lien Waivers /
   Photos); the portal kind is the docKind patch PORTALFIX3 (portalsec-core.js) sorts the customer's documents by. */
var K = [
  ['lien', /\blien\b|\bwaiver\b/, /\blien\s*waiver|waiver\s+and\s+release|release\s+of\s+lien|\blien\s+release\b/, 'lien waiver', 'Lien Waivers', 'lien', false],
  ['coi', /\bcoi\b|certificate of (liability )?insurance|insurance cert|\bacord\b/, /certificate\s+of\s+(liability\s+)?insurance|\bacord\s*25\b/, 'insurance certificate (COI)', 'Insurance Certs', '', false],
  ['w9', /\bw ?9\b/, /\bform\s*w-?9\b|request\s+for\s+taxpayer\s+identification/, 'W-9', 'Sub Docs', '', false],
  ['sub', /\bsub ?contract|\bsub(contractor)? agreement|\bsub scope\b|\bsubs?\b/, /\bsub(contract(or)?)?\s*agreement\b/, 'sub paperwork', 'Sub Docs', '', false],
  ['pay_app', /\bpay ?app(lication)?s?\b|\bapplication for payment\b|\bg ?70[23]\b/, /\bapplication\s+(and\s+certificate\s+)?for\s+payment\b/, 'pay application', 'Invoices', 'pay_app', false],
  ['co', /\bchange ?orders?\b|\bco ?#? ?\d+\b|\bc o ?#? ?\d+\b/, /\bchange\s+order\b/, 'change order', 'Change Orders', 'change_order', true],
  ['sov', /\bschedule of values\b|\bsov\b/, /\bschedule\s+of\s+values\b/, 'schedule of values', 'Contracts', '', false],
  ['rrp', /\brrp\b|renovate right|pre ?renovation|\blead\b.*\b(paint|safe|left|form|notice|disclosure|acknowledg\w*|pamphlet)\b|\blead left in place\b|\blead based\b|\basbestos\b.*\b(notice|acknowledg\w*|disclosure)\b|\bmold\b.*\b(disclosure|acknowledg\w*)\b/,
    /renovate\s+right|pre-?\s*renovation\s+(form|disclosure|notice)|lead-?\s*based\s+paint|lead\s+left\s+in\s+place/, 'RRP / lead form', 'Other', 'safety', true],
  ['permit', /\bpermits?\b|\binspection\b|certificate of occupancy/, /\bbuilding\s+permit\b|\bpermit\s*(no|#|number)\b|\binspection\s+(report|result|record)\b/, 'permit / inspection', 'Permits', 'permit', false],
  ['receipt', /\breceipts?\b/, /\breceipt\b|thank\s+you\s+for\s+(shopping|your\s+purchase)/, 'receipt', 'Receipts', 'receipt', false],
  ['invoice', /\binvoices?\b|\binv ?#? ?\d|\bbills?\b|\bbilling\b|\bstatement\b/, /\binvoice\b/, 'invoice / bill', 'Invoices', 'invoice', false],
  ['plans', /\bplans?\b|\bdrawings?\b|blue ?prints?|\belevations?\b|\bsheet [a-z]? ?\d|\bdwg\b|\bdxf\b/, /\b(plan\s*set|blue\s*prints?|floor\s*plans?)\b/, 'plans', 'Plans/Drawings', 'plans', false],
  ['warranty', /\bwarrant(y|ies)\b/, /\bwarranty\s+(certificate|agreement)\b/, 'warranty', 'Warranty Docs', 'warranty', false],
  ['specs', /\bspecs?\b|\bspecifications?\b|\bsubmittals?\b|\bproduct data\b|\bdata sheet\b/, /\bsubmittal\b/, 'specs / submittals', 'Specs', '', false],
  ['bid', /\bbid (response|form|tab|sheet)\b|\bquote from\b|\bproposal from\b/, /$^/, 'bid / quote from a sub or supplier', 'Bid Responses', '', false],
  ['schedule', /\bschedule\b|\blook ?ahead\b|\bgantt\b|\btimeline\b/, /$^/, 'schedule', 'Other', 'schedule', false],
  ['contract', /\bcontracts?\b|\bagreements?\b|notice to proceed|\bntp\b|purchase order|\bwork auth(orization)?\b|\bawards?\b/, /\b(this\s+)?(agreement|contract)\s+(is\s+)?(made|entered)|\bcontract\s+(sum|price|amount)\b|\bnotice\s+to\s+proceed\b/, 'contract', 'Contracts', 'contract', true],
  ['proposal', /\bproposals?\b|\bestimates?\b|\bquotes?\b/, /\bproposal\b|\bestimate\b/, 'proposal / estimate', 'Contracts', 'proposal', true],
  ['ack', /\backnowledg\w*|\bdisclosures?\b|\bauthori[sz]ation\b|\bconsent\b|for signature|\bto sign\b/, /$^/, 'acknowledgment / form to sign', 'Other', '', true]
];
var PHOTO = /\.(jpe?g|png|gif|webp|heic|heif|bmp|tiff?)$/i, VIDEO = /\.(mp4|mov|m4v|avi|3gp)$/i;
function words(t){ return ' ' + low(t).replace(/\.[a-z0-9]{2,5}$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-.,()#[\]+&]+/g, ' ').replace(/\s+/g, ' ').trim() + ' '; }
/* signed / not signed: the name first, then the words inside */
var UNSIGNED_N = /\bunsigned\b|\bnot signed\b|\bto (be )?signed?\b|\bfor (signature|signing)\b|\bplease sign\b|\bsign here\b|\bdraft\b|\bblank\b|\btemplate\b|\b(?:^|\s)sign(?=\s|$)/;
var SIGNED_N = /\bsigned\b|\bexecuted\b|\bcounter ?signed\b|\baccepted\b|\bsignature (page|copy)\b/;
var SIG_T = /\/s\/\s*[A-Za-z]|\b(?:signed|accepted|approved)\s+(?:and\s+agreed\s+)?by\s*:?\s*(?:\/s\/\s*)?[A-Z][a-z]+|\b(?:digitally|electronically)\s+signed\b|\bsigned\s+in\s+the\s+customer\s+portal\b|\bdocu\s*sign\s+envelope\s+id\b[\s\S]{0,6000}\b(?:completed|signed\s+on)\b/i;
var BLANK_T = /\b(?:signature|signed|owner|customer|homeowner|client|buyer|accepted\s+by)\b[^\n]{0,40}_{4,}|_{6,}\s*(?:date|signature)\b/i;
function classify(name, text, path){
  var nm = s(name), n = words((path ? s(path) + ' ' : '') + nm), t = s(text).slice(0, 30000), head = low(t.slice(0, 1500));
  var o = { k: 'other', label: 'paper', cat: 'Other', docKind: '', sign: false, signed: '', why: '', photo: false };
  if (PHOTO.test(nm)) return Object.assign(o, { k: 'photo', label: 'photo', cat: 'Photos', photo: true });
  if (VIDEO.test(nm)) return Object.assign(o, { k: 'video', label: 'video', cat: 'Other', photo: true });
  var hit = null, nOnly = words(nm);
  for (var i = 0; i < K.length && !hit; i++) if (K[i][1].test(nOnly)) hit = K[i];   /* the file's own name first */
  for (var j = 0; j < K.length && !hit; j++) if (K[j][1].test(n)) hit = K[j];        /* then its folders */
  for (var k = 0; k < K.length && !hit && head; k++) if (K[k][2].test(head)) hit = K[k];   /* then the title in the text */
  if (hit) { o.k = hit[0]; o.label = hit[3]; o.cat = hit[4]; o.docKind = hit[5]; o.sign = hit[6]; o.why = 'name'; }
  /* signed? */
  if (UNSIGNED_N.test(nOnly)) { o.signed = 'unsigned'; o.sigWhy = 'the file name'; }
  else if (SIGNED_N.test(nOnly)) { o.signed = 'signed'; o.sigWhy = 'the file name'; }
  else if (t && SIG_T.test(t)) { o.signed = 'signed'; o.sigWhy = 'a signature in the text'; }
  else if (t && BLANK_T.test(t)) { o.signed = 'unsigned'; o.sigWhy = 'blank signature lines'; }
  if (o.k === 'ack' && o.signed === 'signed') o.sign = false;
  return o;
}
/* the label a person reads: "signed contract", "change order (not signed)" */
function say(c){
  if (!c) return 'paper';
  if (c.photo) return c.label;
  if (c.signed === 'signed') return 'signed ' + c.label;
  if (c.sign && c.signed === 'unsigned') return c.label + ' — not signed';
  return c.label;
}
function isBase(c){ return !!c && (c.k === 'contract' || c.k === 'proposal'); }

/* ══ who ══ */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return e && low(u.email) === e; })[0] || null; }
function myName(){ var u = meU(); if (u && s(u.name)) return s(u.name); try { return s(localStorage.getItem('grayco_user')); } catch (e) { return ''; } }
function role(){ try { if (W._gcRP && typeof W._gcRP.role === 'function') { var r = s(W._gcRP.role()); if (r) return r; } } catch (e) {} var u = meU(); return s(u && u.role); }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function staffOk(){
  if (!myEmail()) return false;
  var st = null; try { st = W._gcRP && W._gcRP.status ? W._gcRP.status() : null; } catch (e) {}
  if (st && st.admin && st.viewAs) return /^(office|admin)|project manager|^pm$|^apm$|assistant\s*(pm|project)/i.test(s(st.viewAs));
  if (realAdmin()) return true;
  var r = role(), u = meU();
  return /office|admin|project manager|^pm$|^apm$|assistant\s*(pm|project)|owner/i.test(r) || !!(u && (/office|admin|project manager|^pm$|^apm$/i.test(s(u.role)) || low(u.payType) === 'owner'));
}

/* ══ the job's papers and the signature list the CRM already pulls (patch AUTO5) ══ */
var DOCS_IDB = [], IDB_AT = 0;
/* the job papers: the longest of the CRM's list, its React copy and this device's store (a ZIP import writes the store first) */
function docsAll(){ var L = [arr(crm().projectDocs), arr(W._gcProjectDocs), DOCS_IDB]; return L.sort(function(a, b){ return b.length - a.length; })[0]; }
function loadIdb(){ if (typeof W.idbGet !== 'function' || Date.now() - IDB_AT < 4000) return; IDB_AT = Date.now(); Promise.resolve(W.idbGet('projectDocs')).then(function(v){ if (Array.isArray(v)) DOCS_IDB = arr(v); }, function(){}); }   /* this device only, no cloud */
function docPid(d){ return s(d && (d.pid != null && d.pid !== '' ? d.pid : (d.projectId || d.jobId))); }
function docName(d){ return s(d && (d.name || d.fileName || d.title)); }
function reqs(){ try { return arr(W._gcAuto5 && W._gcAuto5.requests ? W._gcAuto5.requests() : []); } catch (e) { return []; } }
function PS(){ return W.GCPortalSec || null; }
function hidden(d){ return d.deleted === true || d._deleted === true || d.archived === true; }
function internal(d){ return d.portalNever === true || d.hideFromCustomer === true || !!s(d.subOnly) || (d.internal === true && d.portalShare !== true) || d.shareSubs === true && d.portalShare !== true; }
function clsOf(d){
  if (d.bsKind) return { k: s(d.bsKind), label: s(d.bsLabel) || s(d.bsKind), sign: d.bsSign === true, signed: s(d.bsSigned), cat: s(d.cat), docKind: s(d.docKind) };
  return classify(docName(d), '', s(d.zipPath));
}
function docSigned(d, c){
  if (!d) return false;
  if (s(d.source) === 'portal-signature' || d.customerSigned === true || d.signed === true || s(d.signedAt) || s(d.signedBy) || d.executed === true) return true;
  if (c && c.signed === 'signed') return true;
  try { if (W._gcCAmt && W._gcCAmt.signedMark && W._gcCAmt.signedMark(d)) return true; } catch (e) {}
  try { if (PS() && PS().signRank(d) > 0) return true; } catch (e) {}
  return false;
}
function keyOf(d){ try { return PS() ? PS().paperKey(d) : low(docName(d)); } catch (e) { return low(docName(d)); } }
function jobSigned(p){ return !!p && (low(p.contractStatus) === 'signed' || !!s(p.contractSignedAt) || !!(p.contractSigned && (p.contractSigned === true || p.contractSigned.at))); }
/* the papers on a job the customer signs that are not signed yet: [{ d, c, req, state: 'send' | 'waiting' }] */
function needs(pid){
  var p = proj(pid); if (!p) return [];
  var L = docsAll().filter(function(d){ return docPid(d) === String(pid) && !hidden(d); });
  var R = reqs().filter(function(r){ return String(r.pid) === String(pid) && r.status !== 'void'; });
  var signedKeys = {}, baseSigned = jobSigned(p), out = [], seen = {};
  L.forEach(function(d){ var c = clsOf(d); if (docSigned(d, c)) { signedKeys[keyOf(d)] = 1; if (isBase(c) || s(d.source) === 'portal-signature' && /contract|estimate/.test(low(d.name))) baseSigned = true; } });
  R.forEach(function(r){ if (r.status === 'signed' && (r.kind === 'contract' || r.kind === 'estimate')) baseSigned = true; });
  L.slice().sort(function(a, b){ return s(b.uploadedAt || b.savedAt).localeCompare(s(a.uploadedAt || a.savedAt)); }).forEach(function(d){
    var c = clsOf(d); if (!c.sign || c.photo) return;
    /* staff-only papers stay off the list — except a contract / proposal / change order the portal's money rule keeps out of the
       customer's library: the customer still signs those, through the signature request (the paper shows only there) */
    if (s(d.source) === 'portal-signature' || docSigned(d, c)) return;
    if (internal(d) && !((isBase(c) || c.k === 'co') && !s(d.subOnly) && d.hideFromCustomer !== true && !(d.shareSubs === true && d.portalShare !== true))) return;
    if (isBase(c) && baseSigned) return;   /* the job's contract is signed: an older proposal / contract copy needs nothing */
    var key = keyOf(d); if (signedKeys[key] || seen[key]) return; seen[key] = 1;   /* a signed version of the same paper, or an older copy */
    if (!/^sb:crm-files\//.test(s(d.ref)) && !/^https:\/\//.test(s(d.url))) return;   /* nothing the portal could show */
    var rq = R.filter(function(r){ return (s(r.docRef) && s(r.docRef) === s(d.ref)) || s(r.refId) === 'bks_' + s(d.id); })[0] || null;
    if (rq && rq.status === 'signed') return;
    out.push({ d: d, c: c, req: rq, state: rq && rq.status === 'pending' || SENT[s(d.id)] ? 'waiting' : 'send', declined: rq && rq.status === 'declined' });
  });
  return out;
}
/* signed in the customer portal in the last 14 days, not cleared by me */
var SEEN_LS = 'gc_bks_seen';
function seen(){ try { var v = JSON.parse(localStorage.getItem(SEEN_LS + ':' + myEmail()) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
function setSeen(id){ var v = seen(); v[id] = Date.now(); var ks = Object.keys(v); if (ks.length > 300) ks.sort(function(a, b){ return v[a] - v[b]; }).slice(0, ks.length - 300).forEach(function(k){ delete v[k]; }); try { localStorage.setItem(SEEN_LS + ':' + myEmail(), JSON.stringify(v)); } catch (e) {} }
function signedList(pid, mineOnly){
  var t0 = Date.now() - 14 * 864e5, sn = seen(), me = low(myName());
  return reqs().filter(function(r){
    if (r.status !== 'signed' || !r.signed || sn[s(r.id)]) return false;
    if ((Date.parse(r.signed.at) || 0) < t0) return false;
    if (pid != null && String(r.pid) !== String(pid)) return false;
    var p = proj(r.pid); if (!p) return false;
    if (mineOnly && !(me && low(p.pm || p.projectManager) === me)) return false;
    return true;
  }).sort(function(a, b){ return s(b.signed.at).localeCompare(s(a.signed.at)); });
}
function signedLine(r){
  var p = proj(r.pid) || {}, who = s(r.signed && r.signed.name) || s(p.client) || 'The customer';
  var kind = { contract: 'contract', estimate: 'estimate', change_order: 'change order', doc: 'paper' }[r.kind] || 'paper';
  var amt = '';
  if (r.kind === 'change_order' && r.amount != null) amt = ', change ' + money(r.amount);
  else { var c = num(p.contract != null && p.contract !== '' ? p.contract : p.contractAmount) || ((r.kind === 'contract' || r.kind === 'estimate') ? num(r.amount) : 0); if (c > 0) amt = ', contract ' + money(c); }
  var ttl = W._gcJobUpdates ? W._gcJobUpdates.words(r.title) : '';   /* patch UPDNOMONEY: an amount in the paper's name too */
  return { who: who, what: ttl || kind, job: s(p.name), text: who + ' signed ' + (ttl ? '“' + ttl + '”' : 'the ' + kind) + ' — in the system' + (W._gcJobUpdates && !W._gcJobUpdates.noMoney() ? amt : '') };
}

/* ══ send one paper to the customer's portal for signing (the existing request: portal-sign.js through patch AUTO5) ══ */
var SENT = {}, BUSY = {};
function kindFor(c){ return c.k === 'co' ? 'change_order' : isBase(c) ? 'contract' : 'doc'; }
function send(pid, docId){
  var d = docsAll().filter(function(x){ return String(x.id) === String(docId) && docPid(x) === String(pid); })[0];
  if (!d) return Promise.resolve({ ok: false, error: 'That paper is not on the job any more.' });
  if (!staffOk()) return Promise.resolve({ ok: false, error: 'Sending papers to sign is for admins, the office and PMs.' });
  if (typeof W._gcPortalESign !== 'function') return Promise.resolve({ ok: false, error: 'The portal signing is not ready on this screen yet — try again in a moment.' });
  if (BUSY[docId]) return BUSY[docId];
  var c = clsOf(d), p = proj(pid) || {}, rd = (p.contractDocReads || {})[s(d.id)], amt = rd && num(rd.a) > 0 ? num(rd.a) : undefined;
  var title = (PS() && PS().cleanTitle ? PS().cleanTitle(docName(d)) : docName(d).replace(/\.[a-z0-9]{2,5}$/i, '')).slice(0, 110);
  BUSY[docId] = Promise.resolve(W._gcPortalESign({ pid: pid, kind: kindFor(c), refId: 'bks_' + s(d.id), title: title, name: docName(d), ref: s(d.ref) || undefined, amount: amt }))
    .then(function(r){ SENT[s(d.id)] = r && r.id || 1; return { ok: true, id: r && r.id, queued: !!(r && r.queued) }; }, function(e){ return { ok: false, error: s(e && e.message) || 'The signature request did not go through.' }; })
    .then(function(r){ delete BUSY[docId]; SIG = ''; paint(); return r; });
  return BUSY[docId];
}

/* ══ the boxes ══ */
function css(){
  if (D.getElementById('bks-css')) return;
  var st = D.createElement('style'); st.id = 'bks-css';
  st.textContent = [
    '.bks{margin:8px 0;display:flex;flex-direction:column;gap:8px;font:14px Inter,-apple-system,Arial,sans-serif;color:#1f2937}',
    '.bks-sg{display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;text-align:left;background:#ecfdf5;border:1px solid #86efac;color:#14532d;border-radius:12px;padding:10px 12px;font:600 14px Inter,-apple-system,Arial,sans-serif;cursor:pointer;touch-action:manipulation}',
    '.bks-sg .e{font-size:20px}.bks-sg .t{flex:1;min-width:0;overflow-wrap:anywhere}.bks-sg small{display:block;font-weight:500;color:#166534;font-size:12px;margin-top:2px}.bks-sg .x{color:#166534;font-size:12px;white-space:nowrap}',
    '.bks-ns{background:#fffbeb;border:1px solid #fcd34d;border-radius:12px;padding:10px 12px}',
    '.bks-ns h4{margin:0 0 6px;font:800 14px Inter,-apple-system,Arial,sans-serif;color:#78350f}',
    '.bks-it{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:6px 0;border-top:1px solid #fde68a}.bks-it:first-of-type{border-top:0}',
    '.bks-it .n{flex:1 1 220px;min-width:0;overflow-wrap:anywhere}.bks-it .n small{display:block;color:#92400e;font-size:12px}',
    '.bks-go{border:1px solid #b45309;background:#d97706;color:#fff;border-radius:10px;padding:8px 14px;font:700 14px Inter,-apple-system,Arial,sans-serif;cursor:pointer;touch-action:manipulation}.bks-go[disabled]{opacity:.6}',
    '.bks-wait{color:#92400e;font-size:13px;font-weight:600}',
    '.bks.ph .bks-go{width:100%;min-height:52px;font-size:16px;border-radius:14px}.bks.ph .bks-it .n{flex-basis:100%}.bks.ph .bks-sg{min-height:56px}',
    '.bks-home{margin:0 0 10px}',
    '.bks-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#fff;color:#1f2937;border:1px solid #d6dbe3;box-shadow:0 8px 24px rgba(15,23,42,.16);padding:10px 18px;border-radius:10px;z-index:2147483200;font:600 14px Inter,Arial,sans-serif;max-width:92vw}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(st);
}
function signedHtml(L, home){
  return L.slice(0, home ? 4 : 3).map(function(r){ var x = signedLine(r);
    return '<button type="button" class="bks-sg" data-bks-signed="' + esc(r.id) + '" data-pid="' + esc(r.pid) + '"><span class="e">✍️</span><span class="t">' + esc(x.text) + (home && x.job ? '<small>' + esc(x.job) + '</small>' : '') + '</span><span class="x">' + (home ? 'Open ›' : 'Got it ✓') + '</span></button>'; }).join('');
}
function needsHtml(N){
  if (!N.length) return '';
  return '<div class="bks-ns" data-bks-needs="' + N.length + '"><h4>✍️ Needs signing (' + N.length + ')</h4>' + N.map(function(x){
    var t = PS() && PS().cleanTitle ? PS().cleanTitle(docName(x.d)) : docName(x.d);
    return '<div class="bks-it" data-bks-doc="' + esc(x.d.id) + '"><span class="n">📄 ' + esc(t) + '<small>' + esc(x.c.label) + (x.declined ? ' · the customer did not sign it last time' : '') + '</small></span>' +
      (x.state === 'waiting' ? '<span class="bks-wait">⏳ In the customer’s portal — waiting for their signature</span>'
        : '<button type="button" class="bks-go" data-bks-send="' + esc(x.d.id) + '"' + (BUSY[x.d.id] ? ' disabled' : '') + '>' + (BUSY[x.d.id] ? 'Sending…' : '✍️ Send to portal for signing') + '</button>') + '</div>'; }).join('') + '</div>';
}
function jobBox(pid, phone){
  var S1 = signedList(pid, false), N = needs(pid);
  if (!S1.length && !N.length) return '';
  return signedHtml(S1, false) + needsHtml(N);
}
/* the CRM job page: above the Files & Docs strip; the GrayCo Field job page: at the top of its body */
function filesStrip(){ var b = [].slice.call(D.querySelectorAll('main button, #root button')).filter(function(x){ return /^Files & Docs \(/.test(s(x.textContent)); })[0]; return b ? b.parentElement : null; }
var SIG = '';
function put(id, host, before, html, pid, phone){
  var el = D.getElementById(id);
  if (!html) { if (el) el.remove(); return; }
  if (!el) { el = D.createElement('div'); el.id = id; el.setAttribute('data-gc-keep', '1'); }
  el.className = 'bks' + (phone ? ' ph' : ''); el.setAttribute('data-pid', pid);
  if (el.__h !== html) { el.innerHTML = html; el.__h = html; }
  if (before) { if (el.nextElementSibling !== before || el.parentNode !== before.parentNode) before.parentNode.insertBefore(el, before); }
  else if (el.parentNode !== host) host.insertBefore(el, host.firstChild);
}
function paint(){
  try {
    if (!staffOk()) { ['bks-job', 'bks-fjob', 'bks-home'].forEach(function(i){ var e = D.getElementById(i); if (e) e.remove(); }); return; }
    loadIdb(); css(); wrapHome();
    /* the CRM job page */
    var op = W._gcOpenProject, pid = op && op.id, st = pid ? filesStrip() : null;
    var bkBack = st ? [].slice.call(D.querySelectorAll('main button')).filter(function(x){ return /^\s*\u2190\s*All Projects\s*$/.test(x.textContent || ''); })[0] : null, bkBox = bkBack && typeof W._gcJobBox === 'function' ? W._gcJobBox(bkBack) : null;   /* patch JOBTOP2: in Job tools, first — nothing between the summary strip and the tab bar */
    if (bkBox) put('bks-job', bkBox, null, jobBox(pid, false), pid, false); else if (st) put('bks-job', null, st, jobBox(pid, false), pid, false); else { var e1 = D.getElementById('bks-job'); if (e1) e1.remove(); }
    /* the GrayCo Field job page */
    var ov = D.getElementById('_gcJobDash'), fp = '';
    if (ov) { var pc = ov.querySelector('.gcq-card[data-pid]') || ov.querySelector('.gcfd-row[data-pid]'); fp = s(pc && pc.getAttribute('data-pid')); }
    if (ov && !fp) { try { var cj = W._gcCurrentJob; fp = s(cj && typeof cj === 'object' ? cj.id : cj); } catch (e) {} }
    if (ov && fp) { var body = ov.querySelector('.gcfp-body') || ov.children[1] || ov; put('bks-fjob', body, null, jobBox(fp, true), fp, true); }
    else { var e2 = D.getElementById('bks-fjob'); if (e2) e2.remove(); }
    /* the GrayCo Field home: the PM's own jobs */
    var home = D.querySelector('#_gcJobPick .gc-pmf') || D.querySelector('#_gcJobPick.gc-fh'), hx = D.querySelector('#_gcJobPick #bks-home-x');
    if (home && hx) { var e4 = D.getElementById('bks-home'); if (e4) e4.remove(); if (!hx.querySelector('[data-bks-signed]')) hx.remove(); }   /* the home's own HTML has the cards (wrapHome) */
    else if (home) { var L = signedList(null, true), hh = L.length ? signedHtml(L, true) : ''; put('bks-home', home, null, hh, '', true); var eh = D.getElementById('bks-home'); if (eh) eh.classList.add('bks-home'); }
    else { var e3 = D.getElementById('bks-home'); if (e3) e3.remove(); }
  } catch (e) { warn(e); }
}
/* the Field home's own HTML carries the card too (so a redraw of the home never drops it for a moment) */
function wrapHome(){
  var f = W._gcRaFieldTop; if (typeof f !== 'function' || f.__gcBKS) return;
  var w = function(a, h0, kit){
    var h = f.apply(this, arguments);
    try { if (typeof h === 'string' && staffOk() && h.indexOf('data-bks-signed') < 0) { var L = signedList(null, true); if (L.length) h = '<div id="bks-home-x" class="bks ph bks-home">' + signedHtml(L, true) + '</div>' + h; } } catch (e) { warn(e); }
    return h;
  };
  Object.keys(f).forEach(function(k){ w[k] = f[k]; }); if (f.takes) w.takes = f.takes;
  w.__gcBKS = true; W._gcRaFieldTop = w;
}
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target : null; if (!t) return;
  var b = t.closest('[data-bks-send]');
  if (b) {
    ev.preventDefault(); ev.stopPropagation();
    var box = b.closest('.bks'), pid = box && box.getAttribute('data-pid'), id = b.getAttribute('data-bks-send');
    b.disabled = true; b.textContent = 'Sending…';
    send(pid, id).then(function(r){
      if (!r.ok) { toast('⚠️ ' + r.error); b.disabled = false; b.textContent = '✍️ Send to portal for signing'; return; }
      toast(r.queued ? '✍️ In the customer’s portal. The e-mail asking them to sign waits on ✅ Approvals.' : '✍️ In the customer’s portal (Papers to sign).');
    });
    return;
  }
  var sgn = t.closest('[data-bks-signed]');
  if (sgn) {
    ev.preventDefault(); ev.stopPropagation();
    var rid = sgn.getAttribute('data-bks-signed'), jp = sgn.getAttribute('data-pid'), onHome = !!sgn.closest('.bks-home');
    setSeen(rid);
    Array.prototype.forEach.call(D.querySelectorAll('[data-bks-signed="' + rid.replace(/"/g, '') + '"]'), function(x){ x.remove(); });
    if (onHome && jp) { try { if (typeof W._gcJobDashboard === 'function') W._gcJobDashboard(jp); else if (typeof W._navToJob === 'function') W._navToJob(jp); } catch (e) { warn(e); } }
    later(paint, 50);
  }
}, true);
SI.call(W, function(){ if (!D.hidden) paint(); }, 1500);   /* local only: draws from what the page already has */

W._gcBulkSign = { classify: classify, say: say, needs: needs, signed: function(pid){ return signedList(pid == null ? null : pid, pid == null); }, send: send, paint: paint, line: signedLine, seen: setSeen };
try { console.log('[GC] ✍️ Needs signing on jobs + "customer signed" cards (patch BULKSIGN) — _gcBulkSign'); } catch (e) {}
})();
