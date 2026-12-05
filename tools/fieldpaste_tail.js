/* ── patch FIELDPASTE (owner 12/4) ─────────────────────────────────────────────────────────────────────────────────────────────────────
   1. "I want to have a button where I can enter a text … and it creates info and job from the text message copied words" · "less manual
      entry". GrayCo Field home: 📋 Paste a text → new job. One big box (paste or type; 📋 Paste reads the clipboard when the phone allows
      it), 🔎 Read it → the customer's name, phone, e-mail, job address, job type and what they want (the scope) — read on the phone first
      (a plain pass for phone / e-mail / address / name / type; the 🎤 Speak reader fills what is still empty), then the CRM's own
      voice-note reader on the server (voice-intake.js "route", the ANTHROPIC key there) fills only boxes that are still empty and that
      nobody typed in. Check / change the boxes → ＋ Create: a job (bidding — the GrayCo Field ＋ Add job maker, window._gcCreateJobFromSource)
      or a lead (the Leads list's own setter), the pasted text as its first note, the scope words in the job's scope and the estimate's
      📏 Measurements & notes (✨ Draft estimate reads them). Nobody is contacted.
      No doubles: a job / lead / customer with the same phone or e-mail (or the same street address) is shown first with "➕ Add to <it>"
      (the text goes on it as a note; its empty boxes are filled, a typed value is never changed). Who: admin, office, PMs (construction /
      insurance / mitigation / environmental), estimators — by role, never by name.
   2. "copy and paste stuff on the CRM doesn't work when you hold it": every box (input, textarea, contenteditable) and normal text (notes,
      messages, addresses, phone numbers) can be selected and long-pressed for the phone's own Copy / Paste menu; only buttons, tabs and the
      bottom-bar icons stay unselectable. A long-press on a box is never cancelled by a page handler (touchstart / contextmenu / selectstart
      preventDefault is ignored for boxes and selected text — the one-tap pick list for <select> keeps its own tap).
   3. "if job is a residential reno default the customer address and job address as the same address and if it's different we will change
      it": a residential job (any path: ＋ Add job, a lead made a job, this paste sheet, website / text intake) made in the last 3 days —
      an empty job address takes the customer's address, an empty customer address takes the job address, and "billing = the job
      address" is ticked when nothing was typed there; each marked auto (addressAuto / billingSameAuto) so a person changes it; a typed
      address is never overwritten; once per job (addrSameAt). Commercial / GC / bid / industrial / new-construction jobs keep separate
      addresses.
   4. A SIGNED contract that is uploaded (📐 Estimate → ✍️ Signed contract, or an estimate upload whose paper reads as signed: a signature,
      "signed" / date signed, DocuSign, accepted by …) is stored as a contract: window._gcSignedPaper.check(text) is the reader the
      ESTIN upload door calls; patch CONTRACTAMT then makes its total the job's contract and moves a bidding / estimating job to active
      (logged, admin ↩ Undo; a typed contract gets the "Signed total — use it?" offer). The start date written on the contract is offered.
   Console: _gcFieldPaste.read(text), .open(text), .state() · _gcSignedPaper.check(text, o) · _gcAddrSame.run()  ── */
(function(){
'use strict';
var W = window, D = document;
if (W._gcFieldPaste) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function crm(){ return W._crm || {}; }
function nowIso(){ return new Date().toISOString(); }
function today(){ try { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) { return nowIso().slice(0, 10); } }
function warn(e){ try { console.warn('[GC fieldpaste]', e && e.message || e); } catch (x) {} }
function digits(v){ return s(v).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); }
var S = { reads: 0, made: [], added: [], addr: [], log: [] };
function note(t){ S.log.unshift(new Date().toLocaleTimeString() + ' ' + t); S.log = S.log.slice(0, 30); }

/* ── who ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return e && low(u.email) === e; })[0] || null; }
function myName(){ var u = meU(); if (u && s(u.name)) return s(u.name); try { return s(localStorage.getItem('grayco_user')) || myEmail(); } catch (e) { return myEmail(); } }
function roleTxt(){ var r = ''; try { if (W._gcRP && typeof W._gcRP.role === 'function') r = s(W._gcRP.role()); } catch (e) {} var u = meU(); return r + ' ' + s(u && u.role) + ' ' + s(u && u.payType); }
function isAdmin(){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} return /\badmin|\bowner/i.test(roleTxt()); }
/* the roles that already make leads / jobs: admin, office, PMs of every kind, estimators */
function canMake(){ if (!myEmail()) return false; if (isAdmin()) return true; return /office|project manager|\bpm\b|\bapm\b|estimat|sales|insurance|mitigation|environmental/i.test(roleTxt()); }
function canEditJobs(){ if (isAdmin()) return true; return /office|project manager|\bpm\b|\bapm\b|assistant\s*(pm|project)/i.test(roleTxt()); }

/* ═════ 1. the reader (on the phone) ═════ */
var OWN_PHONES = ['9015850944'];
var TYPES = ['Residential Reno', 'Roofing', 'Restoration – Water', 'Restoration – Fire', 'Restoration – Storm', 'Insurance', 'Commercial', 'Industrial', 'Gutters', 'Other'];   /* GrayCo Field's ＋ Add job types */
var SUF = 'St|Street|Rd|Road|Ave|Avenue|Dr|Drive|Ln|Lane|Ct|Court|Cv|Cove|Blvd|Boulevard|Way|Pl|Place|Pkwy|Parkway|Cir|Circle|Trl|Trail|Hwy|Highway|Ter|Terrace|Loop|Pike|Sq|Square|Run|Xing|Crossing|Hollow|Bend|Ridge|Path|Row|Walk|Pass';
var ADDR_RX = new RegExp('\\b(\\d{1,6}\\s+(?:[NSEW]\\.?\\s+)?(?:[A-Za-z0-9.\'-]+\\s+){0,4}?(?:' + SUF + ')\\b\\.?(?:\\s*(?:,\\s*)?(?:Apt|Unit|Suite|Ste|#)\\s*[\\w-]+)?)((?:\\s*,?\\s*[A-Z][A-Za-z.]+(?:\\s+[A-Z][A-Za-z.]+){0,2})?(?:\\s*,?\\s*(?:TN|MS|AR|Tenn\\.?|Tennessee|Mississippi|Arkansas))?(?:\\s*,?\\s*\\d{5}(?:-\\d{4})?)?)', 'i');
var NAME_STOP = /^(hi|hey|hello|good|thanks|thank|yes|no|ok|okay|please|this|i|we|my|our|the|a|an|can|could|would|need|want|looking|call|text|sent|from|at|on|re|fw|fwd|dear|mr|mrs|ms|dr)$/i;
function title(t){ return s(t).toLowerCase().replace(/\b[a-z]/g, function(c){ return c.toUpperCase(); }).replace(/\bMc([a-z])/g, function(m, c){ return 'Mc' + c.toUpperCase(); }); }
function phoneFmt(d){ return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : d; }
function typeOf(t){
  var l = low(t);
  if (/\b(commercial|office building|warehouse|store ?front|restaurant|church|tenant|business|retail|plaza|suite \d|general contractor|\bgc\b|bid due|bid date|plans and specs)\b/.test(l)) return 'Commercial';
  if (/\b(industrial|plant|factory)\b/.test(l)) return 'Industrial';
  if (/\b(fire|smoke)\b/.test(l)) return 'Restoration – Fire';
  if (/\b(water damage|flood|flooded|burst|pipe (broke|burst)|leak(ing)? (in|through)|dry ?out|mitigation|sewage)\b/.test(l)) return 'Restoration – Water';
  if (/\b(storm|hail|wind damage|tree (fell|fall|on))\b/.test(l)) return 'Restoration – Storm';
  if (/\b(insurance|claim|adjuster)\b/.test(l)) return 'Insurance';
  if (/\b(roof|roofing|shingles?|re-?roof)\b/.test(l)) return 'Roofing';
  if (/\bgutters?\b/.test(l)) return 'Gutters';
  return 'Residential Reno';
}
function readText(text){
  var t = String(text == null ? '' : text).replace(/\r/g, ''), used = [], out = { name: '', phone: '', email: '', address: '', type: '', scope: '', from: {} };
  /* e-mail */
  var em = t.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [];
  em = em.filter(function(x){ return !/@grayco-cs\.com$/i.test(x); });
  if (em.length) { out.email = low(em[0]); out.from.email = 'text'; used.push(em[0]); }
  /* phone */
  var PH = /(?:\+?1[\s.-]?)?\(?\b(\d{3})\)?[\s.-]?(\d{3})[\s.-]?(\d{4})\b/g, m;
  while ((m = PH.exec(t))) { var d = m[1] + m[2] + m[3]; if (OWN_PHONES.indexOf(d) >= 0) continue; out.phone = phoneFmt(d); out.from.phone = 'text'; used.push(m[0]); break; }
  /* address */
  var am = ADDR_RX.exec(t.replace(/\n/g, ', '));
  if (am) { var a = s(am[1] + (am[2] || '')).replace(/\s+/g, ' ').replace(/[,\s]+$/, ''); if (!/^\d{3}[\s.-]\d{3}/.test(a)) { out.address = a; out.from.address = 'text'; used.push(am[0].replace(/^,\s*/, '')); } }
  /* name: "Name: …", "This is …", "My name is …", "I'm …", a sign-off ("- Pat", "Thanks, Pat Sample"), else a short first line */
  var nm = '';
  var lab = /(?:^|\n)[ \t]*(?:name|customer|client|homeowner|owner|contact)[ \t]*[:\-–][ \t]*([A-Za-z][A-Za-z.'-]*(?:[ \t]+[A-Za-z][A-Za-z.'-]*){0,3})/i.exec(t);
  var intro = /\b(?:this is|my name is|i am|i'm|it's|its)[ \t]+([A-Z][a-z'-]+(?:[ \t]+[A-Z][a-z'-]+){0,2})/.exec(t);
  var sign = /(?:\n\s*[-–—]\s*|\b(?:thanks|thank you|regards|sincerely)\s*[,!.]?\s*\n?\s*)([A-Z][a-z'-]+(?:[ \t]+[A-Z][a-z'-]+){0,2})\s*$/.exec(t.trim());
  if (lab) nm = lab[1]; else if (intro) nm = intro[1]; else if (sign) nm = sign[1];
  if (!nm) { var first = s(t.split('\n')[0]).replace(/[,:;.!]+$/, ''); if (/^[A-Za-z][A-Za-z.'-]+(?:\s+[A-Za-z][A-Za-z.'-]+){0,2}$/.test(first) && !NAME_STOP.test(first.split(/\s+/)[0])) nm = first; }
  nm = s(nm).split(/\s+/).filter(function(w, i){ return !(i === 0 && NAME_STOP.test(w)); }).join(' ').replace(/[,.;:]+$/, '');
  if (nm && !NAME_STOP.test(nm)) { out.name = /[a-z]/.test(nm) && /[A-Z]/.test(nm) ? nm : title(nm); out.from.name = 'text'; if (lab) used.push(lab[0]); }
  out.type = typeOf(t); out.from.type = 'text';
  /* the scope: the words left once the contact details are taken out */
  var sc = t;
  used.forEach(function(u){ if (u) sc = sc.split(u).join(' '); });
  sc = sc.split('\n').map(function(l){ return s(l).replace(/^(?:name|customer|client|homeowner|owner|contact|phone|cell|mobile|tel|e-?mail|email|address|addr|location)\s*[:\-–]\s*$/i, ''); }).filter(Boolean).join('\n');
  sc = sc.replace(/^\s*(?:hi|hey|hello|good (?:morning|afternoon|evening))\b[^\n.!]*[.!,]?\s*/i, '').replace(/\b(?:this is|my name is|i am|i'm)\s+[A-Z][a-z.'-]+(?:\s+[A-Z][a-z.'-]+){0,2}[.,!]?\s*/, '');
  if (out.name) sc = sc.replace(new RegExp('(?:^|\\n)\\s*[-–—]?\\s*' + out.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$'), '');
  sc = sc.replace(/\b(?:call|text|e-?mail|reach|contact)(?: me)?(?: at| on)?\s*(?:or|and)?\s*(?=[.,;!]|$)/gim, ' ').replace(/\s+(?:or|and|at)\s*(?=[.,;!]|$)/gim, ' ').replace(/(?:\s*[.,;]\s*){2,}/g, '. ');
  sc = sc.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').replace(/^[\s,.;:\-–]+|[\s,;:\-–]+$/g, '');
  out.scope = sc.slice(0, 2000);
  if (out.scope) out.from.scope = 'text';
  S.reads++;
  return out;
}
/* the 🎤 Speak reader (patch SPEAKTILE) for what is still empty */
function speakFill(text, f){
  try {
    if (!W._gcAUTAI || typeof W._gcAUTAI.fill !== 'function') return f;
    var a = W._gcAUTAI.fill(text, 'lead') || {};
    if (!f.phone && s(a.ldPhone)) { f.phone = phoneFmt(digits(a.ldPhone)); f.from.phone = 'speak'; }
    if (!f.email && s(a.ldEmail)) { f.email = low(a.ldEmail); f.from.email = 'speak'; }
    if (!f.address && s(a.ldAddr)) { f.address = s(a.ldAddr); f.from.address = 'speak'; }
  } catch (e) { warn(e); }
  return f;
}
/* the server's reader (voice-intake.js route): only boxes still empty */
function aiFill(text){
  if (!W._gcAUTAI || typeof W._gcAUTAI.route !== 'function') return Promise.resolve(null);
  return Promise.resolve(W._gcAUTAI.route('A text message a customer sent (a new job inquiry — make it a lead action):\n' + text, '')).then(function(j){
    if (!j || !j.ok) return null;
    var a = arr(j.actions).filter(function(x){ return x.type === 'lead'; })[0] || arr(j.actions).filter(function(x){ return x.contactName || x.phone || x.address; })[0];
    return a ? { name: s(a.contactName), phone: s(a.phone), email: s(a.email), address: s(a.address), scope: s(a.text) } : null;
  }, function(){ return null; });
}

/* ═════ duplicates: the same phone or e-mail (or the same street) ═════ */
function streetKey(a){ var m = /(\d+)\s+(?:[nsew]\.?\s+)?([a-z0-9]+)/.exec(low(a).split(',')[0]); return m ? m[1] + ' ' + m[2] : ''; }
function matches(f){
  var ph = digits(f.phone), em = low(f.email), sk = streetKey(f.address), out = [];
  var hit = function(rec){
    var why = [];
    if (ph.length === 10 && [rec.phone, rec.clientPhone, rec.mobile, rec.cell].some(function(v){ return digits(v) === ph; })) why.push('phone');
    if (em && [rec.email, rec.clientEmail, rec.customerEmail].some(function(v){ return low(v) === em; })) why.push('e-mail');
    if (sk && [rec.address, rec.jobAddress].some(function(v){ return streetKey(v) === sk; })) why.push('address');
    return why;
  };
  arr(crm().projects).forEach(function(p){ if (p.deleted === true || p.archived === true || /lost|cancel|dead/i.test(s(p.status))) return; var w = hit(p); if (w.length) out.push({ kind: 'job', id: s(p.id), rec: p, name: s(p.name) || s(p.client), sub: [s(p.client), s(p.address), s(p.status)].filter(Boolean).join(' · '), why: w }); });
  arr(crm().leads).forEach(function(l){ if (l.deleted === true || l.archived === true || l.converted || /lost|dead|junk|archiv/i.test(s(l.stage) + ' ' + s(l.status))) return; var w = hit(l); if (w.length) out.push({ kind: 'lead', id: s(l.id), rec: l, name: s(l.client || l.contactName || l.name), sub: [s(l.name), s(l.address), s(l.stage)].filter(Boolean).join(' · '), why: w }); });
  arr(crm().customers).forEach(function(c){ var w = hit(c); if (w.length) out.push({ kind: 'customer', id: s(c.id || c.name), rec: c, name: s(c.name), sub: [s(c.address), 'customer'].filter(Boolean).join(' · '), why: w }); });
  /* the phone / e-mail ones first; an address alone counts only with nothing better */
  out.sort(function(a, b){ return (b.why.length - a.why.length) || ((a.kind === 'job' ? 0 : a.kind === 'lead' ? 1 : 2) - (b.kind === 'job' ? 0 : b.kind === 'lead' ? 1 : 2)); });
  return out.slice(0, 4);
}

/* ═════ saving (the CRM's own setters) ═════ */
function manual(why){ try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow(why); } catch (e) {} later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 2500); }
function stamp(){ var d = today(); return '[' + (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) + ' ' + myName() + '] '; }
function patchJob(pid, patch, why){
  if (typeof W._gcxPatchJob === 'function') return Promise.resolve(W._gcxPatchJob(String(pid), patch, why)).then(function(r){ return r !== false; }, function(e){ warn(e); return false; });
  manual(why);
  var put = function(l){ return (Array.isArray(l) ? l : []).map(function(p){ return p && String(p.id) === String(pid) ? Object.assign({}, p, patch, { updatedAt: nowIso() }) : p; }); };
  try { if (W._setProjects) W._setProjects(put); } catch (e) { warn(e); }
  try { if (W._crm) W._crm.projects = put(crm().projects); } catch (e) {}
  return Promise.resolve(true);
}
function patchLead(id, patch){
  manual('pasted text on a lead');
  var put = function(l){ return (Array.isArray(l) ? l : []).map(function(x){ return x && String(x.id) === String(id) ? Object.assign({}, x, patch, { updatedAt: nowIso() }) : x; }); };
  try { if (typeof W._setLeads === 'function') W._setLeads(put); } catch (e) { warn(e); return false; }
  try { if (W._crm) W._crm.leads = put(crm().leads); } catch (e) {}
  return true;
}
function saveCustomers(fn){
  manual('customer address');
  var base = arr(crm().customers), out = fn(base.slice());
  try { if (typeof W._setCustomers === 'function') W._setCustomers(function(prev){ return fn(Array.isArray(prev) ? prev.slice() : base.slice()); }); } catch (e) { warn(e); }
  try { if (W._crm) W._crm.customers = out; } catch (e) {}
  try { if (W.idbSet) W.idbSet('customers', out); } catch (e) {}
  try { var f = W._supaUpsertNow || W._supaUpsert; if (f) f('customers', out); } catch (e) {}
  try { if (typeof W._gcSyncDirty === 'function') W._gcSyncDirty(['customers']); } catch (e) {}
  return out;
}
function firstNote(text){ return '📋 From a text (pasted ' + stamp().replace(/^\[|\] $/g, '') + '):\n' + s(text).slice(0, 4000); }
function measureNotes(pid, leadId, scope){
  try {
    var M = W._gcMeasure; if (!M || typeof M.get !== 'function' || !s(scope)) return;
    var o = pid ? { jobId: pid } : { leadId: leadId }, m = M.get(o) || {};
    if (s(m.notes)) return;   /* notes someone already wrote stay */
    M.save(o, Object.assign({}, m, { notes: s(scope) }));
  } catch (e) { warn(e); }
}
function residential(type){ return !/commerc|industr|new construction|\bgc\b|\bbid\b|government|public|municipal/i.test(s(type)); }
function createIt(f, text, kind){
  if (!canMake()) return Promise.resolve({ ok: false, error: 'Your role does not make jobs or leads — ask the office.' });
  var name = s(f.name), ph = s(f.phone), em = low(f.email), ad = s(f.address), ca = s(f.custAddress), type = s(f.type) || 'Residential Reno', scope = s(f.scope);
  if (!name && !ph && !ad) return Promise.resolve({ ok: false, error: 'Who is it? Type a name, a phone or an address.' });
  if (em && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(em)) return Promise.resolve({ ok: false, error: 'That e-mail does not look right.' });
  var resi = residential(type), jobAd = ad || (resi ? ca : ''), custAd = ca || (resi ? ad : '');
  if (kind === 'lead') {
    if (typeof W._setLeads !== 'function') return Promise.resolve({ ok: false, error: 'Leads are not ready on this phone yet — try again in a moment.' });
    var at = nowIso(), co = 'construction'; try { var cf = W._gcCo && W._gcCo.filter(); if (cf && cf !== 'all') co = cf; } catch (e) {}
    var L = { id: 'LEAD' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase(), name: name ? name + ' – ' + type : (ph || ad), client: name, contactName: name, contact: name, phone: ph, email: em,
      address: jobAd, type: type, companyId: co, stage: 'New Lead', status: 'new', priority: 'Medium', estVal: 0, estValue: 0, source: 'Text message', howHeard: '', scope: scope, message: scope,
      notes: stamp() + firstNote(text), date: today(), created: today(), createdAt: at, updatedAt: at, receivedAt: at, origin: 'paste', pastedText: s(text).slice(0, 4000), createdBy: myName(), addedBy: myName() };
    if (resi && jobAd && !ad) L.addressAuto = 'customer';
    if (custAd && custAd !== jobAd) L.customerAddress = custAd;
    try { if (W._gcLeadSrc2 && typeof W._gcLeadSrc2.atCreate === 'function') L = W._gcLeadSrc2.atCreate(L, 'lead', 'paste'); } catch (e) { warn(e); }   /* patch LEADSRC2: GrayCo lead or the PM's own, decided when it is made */
    manual('lead from a pasted text');
    try { W._setLeads(function(prev){ prev = Array.isArray(prev) ? prev : []; return prev.some(function(x){ return x && x.id === L.id; }) ? prev : [L].concat(prev); }); } catch (e) { return Promise.resolve({ ok: false, error: e.message }); }
    try { if (W._crm && Array.isArray(W._crm.leads) && !W._crm.leads.some(function(x){ return x && x.id === L.id; })) W._crm.leads = [L].concat(W._crm.leads); } catch (e) {}
    measureNotes('', L.id, scope);
    S.made.push({ kind: 'lead', id: L.id }); note('lead ' + L.id);
    return Promise.resolve({ ok: true, kind: 'lead', id: L.id, rec: L, where: 'Leads — ' + (name || L.name) + ' · New lead (nobody was contacted)' });
  }
  if (typeof W._gcCreateJobFromSource !== 'function') return Promise.resolve({ ok: false, error: 'Jobs are not ready on this phone yet — try again in a moment.' });
  var d = { client: name, phone: ph, email: em, address: jobAd, type: type, scope: scope, by: myName() };
  return Promise.resolve(W._gcCreateJobFromSource('paste', d)).then(function(p){
    if (!p) return { ok: false, error: 'The job was not made — try again.' };
    if (p.__existing) return { ok: true, kind: 'job', id: s(p.id), rec: p, existing: true, where: s(p.name) + ' (it was already in the CRM — nothing doubled)' };
    var patch = { notes: firstNote(text), pastedText: s(text).slice(0, 4000), createdFrom: 'GrayCo Field 📋 Paste a text' };
    if (scope && !s(p.scope)) patch.scope = scope;
    if (resi && jobAd && !ad) patch.addressAuto = 'customer';
    if (resi && jobAd) { patch.billingSame = true; patch.billingSameAuto = true; patch.addrSameAt = nowIso(); }
    if (custAd && custAd !== jobAd) patch.customerAddress = custAd;
    return patchJob(p.id, patch, 'job from a pasted text').then(function(){
      /* the customer record (its address): an existing one by phone / e-mail / name gets an empty address filled; none → the CRM makes one from the job */
      try {
        var c = arr(crm().customers).filter(function(x){ return (digits(ph).length === 10 && digits(x.phone) === digits(ph)) || (em && low(x.email) === em) || (name && low(x.name) === low(name)); })[0];
        if (c && !s(c.address) && custAd) saveCustomers(function(L2){ return L2.map(function(x){ return x === c || (x && s(x.id) && s(x.id) === s(c.id)) ? Object.assign({}, x, { address: custAd, addressAuto: 'job', updatedAt: nowIso() }) : x; }); });
        if (c && s(c.id)) patchJob(p.id, { customerId: s(c.id) }, 'customer link');
      } catch (e) { warn(e); }
      measureNotes(p.id, '', scope);
      S.made.push({ kind: 'job', id: s(p.id) }); note('job ' + p.id);
      return { ok: true, kind: 'job', id: s(p.id), rec: p, where: s(p.name) + ' — bidding (nobody was contacted)' };
    });
  });
}
/* ➕ Add to an existing job / lead / customer: the text as a note, empty boxes filled, a typed value never changed */
function addTo(m, f, text){
  if (!canMake()) return Promise.resolve({ ok: false, error: 'Your role does not change jobs or leads — ask the office.' });
  var r = m.rec, fill = {};
  var put = function(k, v, cur){ if (s(v) && !s(cur)) fill[k] = v; };
  if (m.kind === 'job') {
    put('clientPhone', f.phone, r.clientPhone); put('clientEmail', low(f.email), r.clientEmail); put('address', f.address, r.address); put('scope', f.scope, r.scope);
    fill.notes = (s(r.notes) ? s(r.notes) + '\n\n' : '') + firstNote(text);
    return patchJob(r.id, fill, 'pasted text added').then(function(ok){ measureNotes(r.id, '', f.scope); S.added.push({ kind: 'job', id: s(r.id) }); return ok ? { ok: true, kind: 'job', id: s(r.id), where: s(r.name) + ' — the text is on it as a note' } : { ok: false, error: 'Not saved — try again.' }; });
  }
  if (m.kind === 'lead') {
    put('phone', f.phone, r.phone); put('email', low(f.email), r.email); put('address', f.address, r.address); put('scope', f.scope, r.scope);
    fill.notes = (s(r.notes) ? s(r.notes) + '\n' : '') + stamp() + firstNote(text);
    var ok = patchLead(r.id, fill); measureNotes('', r.id, f.scope); S.added.push({ kind: 'lead', id: s(r.id) });
    return Promise.resolve(ok ? { ok: true, kind: 'lead', id: s(r.id), where: (s(r.client || r.name)) + ' — the text is on the lead as a note' } : { ok: false, error: 'Not saved — try again.' });
  }
  /* a customer: a new job / lead for that customer (their record is used — nothing typed twice) */
  var f2 = Object.assign({}, f, { name: s(f.name) || s(r.name), phone: s(f.phone) || s(r.phone), email: s(f.email) || s(r.email), custAddress: s(f.custAddress) || s(r.address) });
  return createIt(f2, text, f.kind || 'job').then(function(x){ if (x && x.ok && x.kind === 'job' && s(r.id)) patchJob(x.id, { customerId: s(r.id) }, 'customer link'); return x; });
}

/* ═════ the sheet ═════ */
function css(){
  if (D.getElementById('gcfpaste-css')) return;
  var st = D.createElement('style'); st.id = 'gcfpaste-css';
  st.textContent =
    '#gcfpaste{position:fixed;inset:0;z-index:2147481500;background:rgba(15,23,42,.45);display:flex;align-items:flex-end;justify-content:center}' +
    '#gcfpaste .sh{background:#fff;color:#111827;width:100%;max-width:560px;max-height:92vh;overflow:auto;border-radius:16px 16px 0 0;padding:14px 16px calc(16px + env(safe-area-inset-bottom,0px));box-sizing:border-box;font:15px/1.4 Inter,-apple-system,Segoe UI,Arial,sans-serif}' +
    '#gcfpaste h3{margin:0 0 4px;font-size:18px}#gcfpaste .nt{color:#4b5563;font-size:13px;margin:0 0 8px}' +
    '#gcfpaste textarea,#gcfpaste input,#gcfpaste select{width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:10px;padding:10px;font:16px/1.35 inherit;color:#111827;background:#fff;-webkit-user-select:text;user-select:text}' +
    '#gcfpaste textarea[data-fp=text]{min-height:150px}#gcfpaste label{display:block;font-size:13px;font-weight:600;color:#374151;margin:8px 0 3px}' +
    '#gcfpaste .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}#gcfpaste button{border:1px solid #cbd5e1;background:#f8fafc;color:#111827;border-radius:10px;padding:10px 14px;font:600 15px inherit;cursor:pointer;min-height:44px}' +
    '#gcfpaste button.pri{background:#16a34a;border-color:#16a34a;color:#fff}#gcfpaste button.add{background:#fef3c7;border-color:#f59e0b;color:#78350f}' +
    '#gcfpaste .st{margin-top:8px;font-size:14px;color:#374151;min-height:1px}#gcfpaste .st.bad{color:#b91c1c}#gcfpaste .st.ok{color:#15803d;font-weight:600}' +
    '#gcfpaste .dup{border:1px solid #f59e0b;background:#fffbeb;border-radius:10px;padding:8px 10px;margin-top:10px}#gcfpaste .dup b{display:block}#gcfpaste .dup small{color:#6b7280}' +
    '#gcfpaste .seg{display:flex;gap:6px}#gcfpaste .seg button{flex:1}#gcfpaste .seg button.on{background:#e0f2fe;border-color:#0284c7;color:#075985}' +
    '#gcfpaste .auto{font-size:11px;color:#6b7280;font-weight:400}' +
    '.gc-pmf-t[data-pmf-a="paste"]{grid-column:1/-1}';
  (D.head || D.documentElement).appendChild(st);
}
var SH = null;
function close(){ var o = D.getElementById('gcfpaste'); if (o) o.remove(); SH = null; }
function status(t, cls){ var el = SH && SH.querySelector('[data-fp-st]'); if (el) { el.className = 'st' + (cls ? ' ' + cls : ''); el.textContent = t; } }
function fieldsHtml(f){
  var inp = function(k, lab, type, ph){ return '<label for="gcfp-' + k + '">' + lab + (f.from && f.from[k] ? ' <span class="auto">(read from the text — change it if wrong)</span>' : '') + '</label><input id="gcfp-' + k + '" data-fp-f="' + k + '"' + (type ? ' type="' + type + '"' : '') + ' placeholder="' + esc(ph || '') + '" value="' + esc(f[k]) + '">'; };
  return inp('name', 'Customer name', '', 'Name') + inp('phone', 'Phone', 'tel', 'Phone') + inp('email', 'E-mail', 'email', 'E-mail') +
    inp('address', 'Job address', '', 'Street, city') +
    '<label for="gcfp-custAddress">Customer address <span class="auto">(blank = the same as the job address on a residential job)</span></label><input id="gcfp-custAddress" data-fp-f="custAddress" placeholder="Same as the job address" value="' + esc(f.custAddress) + '">' +
    '<label for="gcfp-type">Job type</label><select id="gcfp-type" data-fp-f="type">' + TYPES.map(function(t){ return '<option' + (t === f.type ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>' +
    '<label for="gcfp-scope">What they want (the scope — goes into the estimate)</label><textarea id="gcfp-scope" data-fp-f="scope" rows="4">' + esc(f.scope) + '</textarea>' +
    '<label>Make it</label><div class="seg"><button type="button" data-fp-k="job" class="' + (f.kind !== 'lead' ? 'on' : '') + '">🏗 A job (bidding)</button><button type="button" data-fp-k="lead" class="' + (f.kind === 'lead' ? 'on' : '') + '">📥 A lead</button></div>' +
    '<div data-fp-dup></div>' +
    '<div class="row"><button type="button" class="pri" data-fp-a="create">＋ Create</button><button type="button" data-fp-a="close">Close</button></div>';
}
function collect(){
  var f = (SH && SH.__f) || { from: {} };
  if (!SH) return f;
  Array.prototype.forEach.call(SH.querySelectorAll('[data-fp-f]'), function(el){ var k = el.getAttribute('data-fp-f'); if (s(el.value) !== s(f[k])) { f[k] = s(el.value); if (f.from) delete f.from[k]; (f.typed = f.typed || {})[k] = 1; } });
  return f;
}
function paintDup(){
  if (!SH) return; var box = SH.querySelector('[data-fp-dup]'); if (!box) return;
  var f = collect(), M = matches(f); SH.__m = M;
  box.innerHTML = M.length ? '<div class="dup"><b>Already in the CRM — add the text to it instead?</b>' + M.map(function(m, i){ return '<div class="row" style="align-items:center"><button type="button" class="add" data-fp-a="addto" data-i="' + i + '">➕ Add to ' + esc(m.name || m.kind) + '</button><small>' + esc(m.kind) + ' · ' + esc(m.sub) + ' · same ' + esc(m.why.join(' + ')) + '</small></div>'; }).join('') + '<small>Or ＋ Create makes a new one anyway.</small></div>' : '';
}
function paintFields(){
  if (!SH) return; var w = SH.querySelector('[data-fp-fields]'); if (!w) return;
  w.innerHTML = fieldsHtml(SH.__f); paintDup();
}
function readNow(){
  if (!SH) return;
  var text = s(SH.querySelector('[data-fp=text]').value);
  if (!text) { status('Paste or type the text in the box first.', 'bad'); return; }
  var old = SH.__f && SH.__f.typed ? collect() : null;
  var f = speakFill(text, readText(text)); f.kind = old ? old.kind : 'job'; f.custAddress = old ? old.custAddress : '';
  if (old) Object.keys(old.typed || {}).forEach(function(k){ f[k] = old[k]; delete f.from[k]; });   /* what a person typed stays */
  f.typed = old ? old.typed : {};
  SH.__f = f; SH.__text = text; paintFields();
  var miss = ['name', 'phone', 'address'].filter(function(k){ return !s(f[k]); });
  status(miss.length ? 'Read on the phone — asking the CRM\'s reader for the ' + miss.join(', ') + '…' : '✓ Read — check the boxes, then ＋ Create.', miss.length ? '' : 'ok');
  if (!miss.length) return;
  var tok = SH.__tok = Date.now();
  aiFill(text).then(function(a){
    if (!SH || SH.__tok !== tok) return;
    var cur = collect(), got = [];
    if (a) ['name', 'phone', 'email', 'address', 'scope'].forEach(function(k){ if (s(a[k]) && !s(cur[k]) && !(cur.typed && cur.typed[k])) { cur[k] = k === 'phone' ? phoneFmt(digits(a[k])) : k === 'email' ? low(a[k]) : s(a[k]); cur.from[k] = 'ai'; got.push(k); } });
    SH.__f = cur; if (got.length) paintFields();
    var left = ['name', 'phone', 'address'].filter(function(k){ return !s(cur[k]); });
    status(left.length ? 'Not in the text: ' + left.join(', ') + ' — type it if you have it, or ＋ Create without it.' : '✓ Read — check the boxes, then ＋ Create.', left.length ? '' : 'ok');
  });
}
function open(text){
  if (!canMake()) { return null; }
  close(); css();
  var o = D.createElement('div'); o.id = 'gcfpaste'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Paste a text → new job');
  o.innerHTML = '<div class="sh"><h3>📋 Paste a text → new job</h3><p class="nt">Paste the customer\'s text (or type it). 🔎 Read it fills the customer, phone, e-mail, address, job type and what they want. Nothing is sent to anyone.</p>' +
    '<textarea data-fp="text" placeholder="Hold here → Paste, or tap 📋 Paste">' + esc(text || '') + '</textarea>' +
    '<div class="row"><button type="button" data-fp-a="paste">📋 Paste</button><button type="button" class="pri" data-fp-a="read">🔎 Read it</button><button type="button" data-fp-a="close">Close</button></div>' +
    '<div class="st" data-fp-st role="status" aria-live="polite"></div><div data-fp-fields></div></div>';
  o.addEventListener('click', function(ev){
    if (ev.target === o) { close(); return; }
    var b = ev.target.closest && ev.target.closest('[data-fp-a],[data-fp-k]'); if (!b) return;
    ev.preventDefault();
    var k = b.getAttribute('data-fp-k');
    if (k) { collect(); SH.__f.kind = k; Array.prototype.forEach.call(SH.querySelectorAll('[data-fp-k]'), function(x){ x.classList.toggle('on', x === b); }); status(k === 'lead' ? 'It goes into Leads as a new lead.' : 'It becomes a job (bidding) with an estimate to fill.', ''); return; }
    var a = b.getAttribute('data-fp-a');
    if (a === 'close') { close(); return; }
    if (a === 'read') { readNow(); return; }
    if (a === 'paste') {
      var ta = SH.querySelector('[data-fp=text]');
      var no = function(){ status('This phone did not let the CRM read the clipboard — hold the box above and tap Paste.', ''); try { ta.focus(); } catch (e) {} };
      try {
        if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') { no(); return; }
        status('Reading the clipboard…', '');
        navigator.clipboard.readText().then(function(t){ if (!s(t)) { no(); return; } ta.value = t; status('Pasted — tap 🔎 Read it.', 'ok'); readNow(); }, no);
      } catch (e) { no(); }
      return;
    }
    if (a === 'create' || a === 'addto') {
      if (!SH.__f) { readNow(); if (!SH.__f) return; }
      var f = collect(), text = s(SH.querySelector('[data-fp=text]').value) || SH.__text;
      b.disabled = true; status(a === 'create' ? 'Making it…' : 'Adding the text…', '');
      var go = a === 'create' ? createIt(f, text, f.kind || 'job') : addTo((SH.__m || [])[+b.getAttribute('data-i')] || {}, f, text);
      go.then(function(r){
        b.disabled = false;
        if (!r || !r.ok) { status(s(r && r.error) || 'Not saved — try again.', 'bad'); return; }
        SH.__done = r;
        status('✓ ' + r.where, 'ok');
        var w = SH.querySelector('[data-fp-fields]');
        if (w) w.innerHTML = '<div class="row"><button type="button" class="pri" data-fp-a="openit" data-kind="' + esc(r.kind) + '" data-id="' + esc(r.id) + '">Open it ›</button><button type="button" data-fp-a="again">📋 Paste another</button><button type="button" data-fp-a="close">Done</button></div>';
      }, function(e){ b.disabled = false; status('Not saved — ' + s(e && e.message || e), 'bad'); });
      return;
    }
    if (a === 'again') { open(''); return; }
    if (a === 'openit') {
      var id = b.getAttribute('data-id'), kind = b.getAttribute('data-kind'); close();
      try {
        if (kind === 'job') { if (typeof W._gcFieldOpenJob === 'function') W._gcFieldOpenJob(id); else if (typeof W._navToJob === 'function') W._navToJob(id); }
        else if (typeof W._gcOpenLead === 'function') W._gcOpenLead(id); else if (W._setView) W._setView('leads');
      } catch (e) { warn(e); }
    }
  });
  o.addEventListener('input', function(ev){ if (ev.target && ev.target.hasAttribute && ev.target.hasAttribute('data-fp-f')) { var k = ev.target.getAttribute('data-fp-f'); if (/^(phone|email|address)$/.test(k)) { clearTimeout(o.__dt); o.__dt = later(paintDup, 300); } } });
  (D.body || D.documentElement).appendChild(o);
  SH = o.querySelector('.sh'); SH.__f = null;
  if (s(text)) readNow();
  return o;
}
/*FIELDSIMPLE*/ /* the whole reader for another screen (patch FIELDSIMPLE's 📐 New estimate): the phone's reader, then the 🎤 one, then the CRM's reader for what is still empty */
function readFull(text){
  var f = speakFill(text, readText(text));
  var miss = ['name', 'phone', 'address'].filter(function(k){ return !s(f[k]); });
  if (!miss.length) return Promise.resolve(f);
  return aiFill(text).then(function(a){ if (a) ['name', 'phone', 'email', 'address', 'scope'].forEach(function(k){ if (s(a[k]) && !s(f[k])) { f[k] = k === 'phone' ? phoneFmt(digits(a[k])) : k === 'email' ? low(a[k]) : s(a[k]); f.from[k] = 'ai'; } }); return f; }, function(){ return f; });
}
W._gcFieldPaste = { open: open, read: readText, readFull: readFull, typeOf: typeOf, matches: matches, create: createIt, addTo: addTo, canMake: canMake, close: close, state: function(){ return { reads: S.reads, made: S.made.slice(-10), added: S.added.slice(-10), addr: S.addr.slice(-10), log: S.log.slice(0, 10) }; } };

/* ═════ 4. a SIGNED paper: the reader the upload door asks ═════
   Signed: the uploader said so, the picture reader's [SIGNED] line, DocuSign / "electronically signed", "/s/ Name", "Signed by: Name",
   "Date signed: 12/3/2026", "Accepted (by / on) …" with a name or a date, a signature line with a name or a date written on it.
   Not signed: blank lines (____), "[NOT SIGNED]", "sign here", "unsigned". The start date written on it (start / commencement). */
var DATE = '(\\d{1,2}[\\/.-]\\d{1,2}[\\/.-]\\d{2,4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{4}-\\d{2}-\\d{2})';
var GENERIC = /^(customer|owner|homeowner|contractor|client|buyer|purchaser|signature|signed|date|print|printed|name|title|by|x|the|and|of|grayco|company|authorized|representative|accepted|approved|agreed|here|below|above|line)$/i;
function ymdOf(t){
  t = s(t); var m;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t))) return t;
  if ((m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/.exec(t))) { var y = +m[3]; if (y < 100) y += 2000; return y + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2); }
  var d = new Date(t.replace(/(\d)(st|nd|rd|th)/, '$1')); return isNaN(d) ? '' : d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
}
function checkSigned(text, o){
  o = o || {}; var t = String(text || ''), why = '', signed = false, start = '';
  var sm = new RegExp('\\b(?:start(?:ing)?|commencement|begin(?:ning)?|work (?:to )?(?:start|begin)s?)\\s*(?:date|on|by)?\\s*[:\\-–]?\\s*(?:on\\s+)?' + DATE, 'i').exec(t);
  if (sm) start = ymdOf(sm[1]);
  if (o.signed) return { signed: true, why: 'the uploader picked ✍️ Signed contract', start: start };
  if (/\[\s*not signed\s*\]/i.test(t)) return { signed: false, why: 'the reader saw blank signature lines', start: start };
  if (/\[\s*signed\s*\]/i.test(t)) return { signed: true, why: 'the reader saw a signature', start: start };
  if (/\bunsigned\b|\bnot (yet )?signed\b/i.test(t)) return { signed: false, why: 'it says unsigned', start: start };
  if (/docusign envelope id|docusigned by|\bdocusign\b[\s\S]{0,200}\bcompleted\b|\b(?:digitally|electronically) signed\b|\bsigned in the customer portal\b|\badobe (?:acrobat )?sign\b[\s\S]{0,80}\bsigned\b/i.test(t)) { signed = true; why = 'an e-signature (DocuSign / electronically signed)'; }
  else if (/\/s\/\s*[A-Z][a-z]/.test(t)) { signed = true; why = 'a typed signature (/s/)'; }
  else if (new RegExp('\\b(?:date\\s+signed|signed\\s+(?:on|date)|date\\s+of\\s+(?:signature|acceptance)|accepted\\s+on|executed\\s+on)\\s*[:\\-–]?\\s*' + DATE, 'i').test(t)) { signed = true; why = 'a signed date is written on it'; }
  else {
    var rx = /\b(?:signed|accepted|approved|agreed)(?:\s+and\s+(?:agreed|accepted))?\s+by\s*[:\-–]?\s*([A-Za-z][A-Za-z.'-]+(?:\s+[A-Za-z][A-Za-z.'-]+){0,2})/gi, m2;
    while ((m2 = rx.exec(t))) { var w = s(m2[1]).split(/\s+/); if (!GENERIC.test(w[0]) && /^[A-Z]/.test(w[0])) { signed = true; why = 'signed by a name'; break; } }
    if (!signed) {
      var rx2 = /\b(?:customer|owner|homeowner|client|buyer|purchaser)?\s*signature\s*[:\-–]?\s*([^\n_]{2,60})/gi, m3;
      while ((m3 = rx2.exec(t))) {
        var v = s(m3[1]);
        if (new RegExp('^(?:date\\s*[:\\-–]?\\s*)?' + DATE).test(v) || (/^[A-Z][a-z]+(?:\s+[A-Z][a-z.'-]+){1,2}\b/.test(v) && !GENERIC.test(v.split(/\s+/)[0]))) { signed = true; why = 'a signature line with a name / date on it'; break; }
      }
    }
  }
  return { signed: signed, why: why || 'no signature found', start: start };
}
W._gcSignedPaper = { check: checkSigned, ymd: ymdOf };

/* ═════ 2. long-press Copy / Paste ═════ */
function selCss(){
  if (D.getElementById('gcfpaste-sel')) return;
  var st = D.createElement('style'); st.id = 'gcfpaste-sel';
  st.textContent =
    /* boxes: always selectable, the phone's Copy / Paste menu on a long-press */
    'input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]),textarea,[contenteditable]:not([contenteditable=false]){-webkit-user-select:text!important;user-select:text!important;-webkit-touch-callout:default!important}' +
    /* normal text (notes, messages, addresses, phone numbers) */
    'body{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}' +
    'p,li,td,th,pre,blockquote,address,small,label,.logbox,.note,[data-gc-copy]{-webkit-user-select:text;user-select:text}' +
    'a[href^="tel:"],a[href^="mailto:"]{-webkit-touch-callout:default}' +
    /* buttons, tabs, the bottom bar icons: not selectable (a tap never selects them) */
    'button,[role=button],[role=tab],#gc-fh-tabs,#gc-fh-tabs *,#_gcAppTabs,#_gcAppTabs *,.gc-ra-qb,.gc-pmf-t,.gc-pmf-big,select{-webkit-user-select:none;user-select:none}';
  (D.head || D.documentElement).appendChild(st);
}
function isBox(el){
  if (!el || el.nodeType !== 1) return false;
  if (el.isContentEditable) return true;
  var n = el.nodeName; if (n === 'TEXTAREA') return true;
  if (n === 'INPUT') return !/^(button|submit|reset|checkbox|radio|range|file|color|image|hidden)$/i.test(el.type || '');
  return false;
}
function textHasSelection(){ try { var sl = W.getSelection && W.getSelection(); return !!(sl && !sl.isCollapsed && s(sl.toString())); } catch (e) { return false; } }
/* a page handler cancelling a long-press / the menu on a box (or selected text) is ignored: the phone's own Copy / Paste wins */
(function guard(){
  try {
    var E = W.Event && W.Event.prototype; if (!E || E.preventDefault.__gcFP) return;
    var pd = E.preventDefault;
    var nw = function(){
      try {
        var ty = this.type, tg = this.target;
        if ((ty === 'contextmenu' || ty === 'selectstart') && (isBox(tg) || (ty === 'contextmenu' && textHasSelection()))) { S.kept = (S.kept || 0) + 1; return; }
        if (ty === 'touchstart' && isBox(tg) && this.touches && this.touches.length === 1 && !(tg.closest && tg.closest('canvas'))) { S.kept = (S.kept || 0) + 1; return; }
      } catch (e) {}
      return pd.apply(this, arguments);
    };
    nw.__gcFP = 1; E.preventDefault = nw;
  } catch (e) { warn(e); }
})();
function boot(){ try { selCss(); css(); } catch (e) { warn(e); } }
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot); else boot();

/* ═════ 3. a residential job: the customer address and the job address the same ═════ */
function isResi(p){
  if (!p) return false;
  if (p.isBid === true || p.bid === true || p.bidJob === true || s(p.gc) || s(p.gcId) || s(p.bidId)) return false;
  return residential(p.type || p.jobType || p.projectType) && !/commerc|industr/i.test(s(p.companyType));
}
function custOf(p){
  var L = arr(crm().customers), id = s(p.customerId);
  return (id && L.filter(function(c){ return s(c.id) === id; })[0]) || (s(p.client) && L.filter(function(c){ return low(c.name) === low(p.client); })[0]) || null;
}
function recent(p){ var t = Date.parse(s(p.createdAt) || s(p.created)); return isFinite(t) && Date.now() - t < 3 * 864e5; }
function addrPlan(p){
  if (!p || p.deleted === true || p.archived === true || s(p.addrSameAt) || !recent(p) || !isResi(p)) return null;
  if (!arr(crm().customers).length && s(p.customerId)) return null;   /* the customer list is not on this page yet */
  var c = custOf(p), ja = s(p.address || p.jobAddress), ca = s(c && c.address) || s(p.customerAddress), out = { job: null, cust: null, billing: false };
  if (!ja && ca) out.job = ca;
  if (ja && c && !s(c.address)) out.cust = { c: c, address: ja };
  if ((ja || ca) && !s(p.billingAddress) && p.billingSame == null && (!ca || !ja || streetKey(ca) === streetKey(ja))) out.billing = true;
  return out.job || out.cust || out.billing ? out : null;   /* nothing to do: not stamped (looked at again while the job is new) */
}
var AR = { busy: false };
function addrRun(){
  if (AR.busy || !canEditJobs()) return 0;
  AR.busy = true; var n = 0;
  try {
    arr(crm().projects).forEach(function(p){
      var pl = addrPlan(p); if (!pl) return;
      if (!(isAdmin() || /office/i.test(roleTxt())) && ![p.pm, p.createdBy, p.estimator].some(function(v){ return low(v) && low(v) === low(myName()); })) return;   /* a PM: his own jobs */
      var patch = { addrSameAt: nowIso() };
      if (pl.job) { patch.address = pl.job; patch.addressAuto = 'customer'; }
      if (pl.billing) { patch.billingSame = true; patch.billingSameAuto = true; }
      if (pl.cust) {
        var c = pl.cust.c, fillC = function(L){ return L.map(function(x){ return x && ((s(c.id) && s(x.id) === s(c.id)) || x === c) && !s(x.address) ? Object.assign({}, x, { address: pl.cust.address, addressAuto: 'job', updatedAt: nowIso() }) : x; }); };
        saveCustomers(fillC);
        later(function(){ var now = custOf(p); if (now && !s(now.address)) saveCustomers(fillC); }, 4000);   /* a customer list that loaded late can drop the first write: fill it again (still only when empty) */
      }
      patchJob(p.id, patch, 'residential: the job and customer address the same');
      S.addr.push({ id: s(p.id), job: !!pl.job, cust: !!pl.cust, billing: pl.billing }); n++;
    });
  } catch (e) { warn(e); }
  finally { AR.busy = false; }
  return n;
}
W._gcAddrSame = { plan: addrPlan, run: addrRun, isResi: isResi };
var arSig = '';
(function tick(n){
  try { var P = crm().projects; if (n >= 3 && Array.isArray(P) && P.length) {   /* lets the page finish loading its lists first */ var sg = P.length + '|' + (P.__gcSig || ''); if (sg !== arSig || n % 6 === 0) { arSig = sg; addrRun(); } } } catch (e) {}
  if (n < 2000) later(function(){ tick(n + 1); }, n < 30 ? 2000 : 10000);   /* looks at this page only; writes only for a job that needs it, once */
})(0);
try { console.log('[GC] 📋 Paste a text → new job · long-press Copy/Paste · residential addresses · signed uploads (patch FIELDPASTE)'); } catch (e) {}
})();
