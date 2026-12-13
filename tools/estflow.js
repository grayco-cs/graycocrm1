/* __GC_PATCH_ESTFLOW__ — every estimate goes through the CRM: the job's 📄 Paperwork packet + the customer's portal (owner 12/4).
   "all estimates have to go through the CRM. For PMs, when they add an estimate into the CRM it will pop out paperwork for them to have
   on that job, things needed to sign etc., where they can download or print things, and it goes to the portal automatically too. The PMs
   can do things by text or themselves, but it has to be in here first so we can update portals." + "all PMs should have the same stuff."
   • 📄 Paperwork (a card on the job page — desk: under the job's header; GrayCo Field: on the job page): the job's packet for its newest
     estimate, made ONLY from papers the CRM already has templates for — never new legal text:
       Proposal & Contract (the estimate's template — patch PORTALTPL: "GrayCo — Residential" by role, or the GrayCo standard, both with
       the portal section, the job's link and QR) · Signature page (the same proposal's acceptance + signature block) · Change Order form
       (📚 library gcb_change_order) · Warranty Certificate (gcb_warranty) · Notice of Cancellation (legal2.js — residential / insurance
       jobs) · the state's lien notice (the document library's Notice to Owner / AR pre-construction notice) when that template is there.
     Each: ⬇ Download (a printable page) and 🖨 Print; and ⬇ Download all / 🖨 Print all (one page, a page each). Who sees it: by role —
     admin, owner, office, PM, estimator (never by name).
   • The portal (patch ESTREVIEW, owner decision 12/13): SAVING an estimate never puts it in the customer's portal. The proposal shows
     there only after its Send is approved: 📤 Send estimate, or "📤 Send (needs approval)" on this card, makes ONE ✅ Approvals card
     ("📨 Put proposal in customer portal + send"); approved → it is in the portal and the notice goes. A draft that came in by text
     (source text-in) is the same.
   • ?estreview=<estimate id> (the link in the reply to a PM's text-in estimate) opens that estimate in the CRM.
   No timers that reach the cloud: the card reads the job's papers-to-sign once when it is drawn; placing it rides the CRM's own render.
   API: window._gcEstFlow = { packet(pid), make(pid, docId), card(pid), post(pid, estId, o), onSave(est), estOf(pid), download, print, state } */
(function(){
'use strict';
if (window.__GC_PATCH_ESTFLOW__) return; window.__GC_PATCH_ESTFLOW__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function money(n){ return '$' + (Math.round(num(n) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC ESTFLOW]', e && e.message || e); } catch (x) {} }
function C(){ return W._crm || {}; }
var SIGN_FN = '/.netlify/functions/portal-sign';
var S = { posted: {}, busy: {}, reqs: {}, log: [], last: '', placed: '' };
var ROLES = ['admin', 'owner', 'office', 'pm', 'estimator'];

/* ── who ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function me(){ var m = myEmail(); return arr(C().users).filter(function(u){ return m && low(u.email) === m; })[0] || null; }
function myRole(){
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return 'admin'; } catch (e) {}
  var u = me(); if (u && W._gcEstTpl && W._gcEstTpl.roleOf) { var r = W._gcEstTpl.roleOf(u); if (r !== 'other') return r; }
  try { if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return 'office'; } catch (e) {}
  return u ? 'other' : '';
}
function allowed(){ return ROLES.indexOf(myRole()) >= 0; }

/* ── the job and its estimate ── */
function proj(pid){ pid = s(pid); return arr(C().projects).filter(function(p){ return s(p.id) === pid; })[0] || (W._gcOpenProject && s(W._gcOpenProject.id) === pid ? W._gcOpenProject : null); }
function ests(){ var e = W._gcEstimatesState; if (!Array.isArray(e) || !e.length) e = C().estimates; return arr(e); }
function live(e){ return e && e.deleted !== true && e.archived !== true && !e.isTemplate && !/^TMP/.test(s(e.id)) && !e.supersededBy && !/void|cancel|deleted/i.test(s(e.status)); }
function estsOf(pid){ pid = s(pid); return ests().filter(function(e){ return live(e) && (s(e.pid) === pid || s(e.projectId) === pid || s(e.jobId) === pid); })
  .sort(function(a, b){ return s(b.savedAt || b.updatedAt || b.createdAt) < s(a.savedAt || a.updatedAt || a.createdAt) ? -1 : 1; }); }
function estOf(pid){ return estsOf(pid)[0] || null; }
function estById(id){ return ests().filter(function(e){ return s(e.id) === s(id); })[0] || null; }
function linesOf(e){ return arr(e && e.lines); }
function unpriced(e){ return linesOf(e).filter(function(l){ return l.unpriced === true || /^❓/.test(s(l.desc)); }).length; }
function totalOf(e){ return num(e && (e.totalCharge || e.quoteTotal || e.total)); }
function tplName(e){ try { var t = W._gcEstTpl && W._gcEstTpl.forEst(e); return t ? s(t.name) : 'GrayCo proposal'; } catch (x) { return 'GrayCo proposal'; } }

/* ── the papers (existing templates only) ── */
function page(title, body, head){
  return '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(title) + '</title>' + (head || '<style>body{font-family:Arial,Helvetica,sans-serif;color:#111;max-width:800px;margin:24px auto;padding:0 18px;font-size:10.5pt}@media print{body{margin:0 auto}}</style>') + '</head><body>' + body + '</body></html>';
}
function headOf(html){ var m = /<head[^>]*>([\s\S]*?)<\/head>/i.exec(html || ''); return m ? m[1].replace(/<title>[\s\S]*?<\/title>/i, '') : ''; }
function bodyOf(html){ var m = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html || ''); return m ? m[1] : String(html || ''); }
function proposal(e, p){ try { return W._gcEstin && W._gcEstin.proposalHtml ? W._gcEstin.proposalHtml(Object.assign({}, e, { pid: p.id })) : ''; } catch (x) { warn(x); return ''; } }
function sigPage(e, p){
  var h = proposal(e, p); if (!h) return '';
  var at = h.indexOf('<div class="sig">'); if (at < 0) return '';
  var acc = h.lastIndexOf('<div data-gc-cancel-accept', at); if (acc >= 0 && at - acc < 4000) at = acc;
  var end = h.search(/<div[^>]+data-gc-cancel-notice|<\/body>/i); if (end <= at) end = h.length;
  var ref = '<div style="font-size:10pt;margin:0 0 10px;line-height:1.5"><b>' + esc(e.name || 'Estimate') + '</b> · ' + esc(p.autoPO || p.po || '') + '<br>' + esc(p.client || e.client || '') + ' · ' + esc(p.address || e.address || '') + '<br>' + esc(money(totalOf(e))) + '</div>';
  return '<!doctype html><html><head><meta charset="utf-8"><title>Signature page — ' + esc(e.name || '') + '</title>' + headOf(h) + '</head><body><div class="ptitle">SIGNATURE PAGE</div>' + ref + h.slice(at, end) + '</body></html>';
}
/* patch PROPFIX (owner 12/4: "why are these separate — signature page needs to be on the contract"): the Proposal & Contract with its
   signature page as its own LAST page — the same acceptance + signature block (moved, not copied; no new words) under "SIGNATURE PAGE" */
function withSigPage(e, p){
  var h = proposal(e, p); if (!h) return '';
  var at = h.indexOf('<div class="sig">'); if (at < 0) return h;
  var acc = h.lastIndexOf('<div data-gc-cancel-accept', at); if (acc >= 0 && at - acc < 4000) at = acc;
  var end = h.search(/<div[^>]+data-gc-cancel-notice|<div class="pfoot"|<\/body>/i); if (end <= at) end = h.search(/<\/body>/i); if (end <= at) end = h.length;
  var ref = '<div style="font-size:10pt;margin:0 0 10px;line-height:1.5"><b>' + esc(e.name || 'Estimate') + '</b> · ' + esc(p.autoPO || p.po || '') + '<br>' + esc(p.client || e.client || '') + ' · ' + esc(p.address || e.address || '') + '<br>' + esc(money(totalOf(e))) + '</div>';
  return h.slice(0, at) + '<div data-gcef-sigpage="1" style="page-break-before:always;break-before:page"><div class="ptitle">SIGNATURE PAGE</div>' + ref + h.slice(at, end) + '</div>' + h.slice(end);
}
function libDoc(id){ return function(e, p){ if (!W._gcDocLib || !W._gcDocLib.render) return Promise.resolve(''); return Promise.resolve(W._gcDocLib.render(id, p.id)).then(function(r){ return r && r.page ? r.page : ''; }, function(){ return ''; }); }; }
function cancelPage(e, p){ try { if (!W.GCLegal || !W.GCLegal.pages) return ''; var b = W.GCLegal.pages(p); return b ? page('Notice of Cancellation — ' + s(p.name), b, '<style>body{margin:0;background:#fff}</style>') : ''; } catch (x) { warn(x); return ''; } }
function stateOf(p){ try { return W.GCLegal ? W.GCLegal.stateOf(p) : 'TN'; } catch (x) { return 'TN'; } }
/* the document library's own lien notice (its generate() opens a page — caught here, nothing opens) */
function lienDoc(e, p){
  var G = W.gcDocLib; if (!G || typeof G.generate !== 'function') return Promise.resolve('');
  var id = stateOf(p) === 'AR' ? 'ar_prenotice' : 'notice_to_owner', got = null, o0 = W.open, ovl = W._gcDocOverlay, odh = W._gcOpenDocHTML;
  W.open = function(u){ got = { url: u }; return { document: { write: function(x){ got.html = (got.html || '') + x; }, close: function(){} }, focus: function(){}, print: function(){} }; };
  W._gcDocOverlay = function(html){ got = { html: html }; };
  W._gcOpenDocHTML = function(h){ got = { html: (got && got.html || '') + (Array.isArray(h) ? h.join('') : String(h || '')) }; return true; };   /* patch FIELDPASTE: the library opens its papers here now */
  var done = function(){ W.open = o0; W._gcDocOverlay = ovl; W._gcOpenDocHTML = odh; };
  var pr; try { pr = Promise.resolve(G.generate(id, p, true)); } catch (x) { pr = Promise.resolve(); }
  return pr.then(function(){ done(); }, function(){ done(); }).then(function(){
    if (!got) return '';
    if (got.html) return got.html.replace(/<button[^>]*onclick="window\.print\(\)"[^>]*>[\s\S]*?<\/button>/i, '');
    if (got.url && /^blob:/.test(got.url)) return W.fetch(got.url).then(function(r){ return r.text(); }).then(function(t){ try { URL.revokeObjectURL(got.url); } catch (x) {} return t.replace(/<button[^>]*onclick="window\.print\(\)"[^>]*>[\s\S]*?<\/button>/i, ''); }, function(){ return ''; });
    return '';
  });
}
/* patch PROPFIX: a state's paper from the document library — or, when the CRM has no wording for it, a "wording needed" row (staff see it; nothing is made up) */
function hasTpl(id){ try { if (/^gen:/.test(id)) return !!(W.gcDocLib && typeof W.gcDocLib.generate === 'function'); var b = W._gcDocLib && W._gcDocLib.builtins ? W._gcDocLib.builtins() : null; return arr(b).some(function(x){ return x && x.id === id; }) || !!(b && !Array.isArray(b) && b[id]); } catch (x) { return false; } }
function stDoc(id, tpl, name, stateName, e, p){
  if (hasTpl(tpl)) return { id: id, name: name, state: true, make: function(){ return /^gen:/.test(tpl) ? lienDoc(e, p) : libDoc(tpl)(e, p); } };
  return { id: id, name: stateName + ' form — wording needed (' + name + ')', need: true, make: function(){ return page(stateName + ' form — wording needed', '<div data-gcef-need="1" style="font:16px Arial,sans-serif;padding:24px;color:#111"><h2 style="margin:0 0 8px">' + esc(stateName) + ' form — wording needed</h2><p>' + esc(name) + ': the CRM has no approved wording for this ' + esc(stateName) + ' paper yet. The office will add it — nothing is printed in its place.</p></div>', ''); } };
}
function docsFor(p, e){
  var resi = true; try { resi = !(W.GCLegal && W.GCLegal.groupOf(p) === 'commercial'); } catch (x) {}
  var L = [
    { id: 'proposal', name: (W._gcEstTpl && W._gcEstTpl.forEst(e) ? 'Proposal & Contract' : 'Proposal') + ' — ' + tplName(e), make: function(){ return withSigPage(e, p); }, sign: true },   /* patch PROPFIX: the signature page is its last page */
    { id: 'co', name: 'Change Order form', make: function(){ return libDoc('gcb_change_order')(e, p); } },   /* patch FIELDPASTE: with its job (it was made without one → always empty) */   /* patch PROPFIX: no separate signature page — it is the contract's last page */
    { id: 'warranty', name: 'Warranty Certificate', make: function(){ return libDoc('gcb_warranty')(e, p).then(function(h){ var r = ''; try { r = W._gcEstTpl && W._gcEstTpl.reviewHtml ? W._gcEstTpl.reviewHtml(p) : ''; } catch (x) {} return h && r && h.indexOf('data-gc-review=') < 0 ? (/<\/body>/i.test(h) ? h.replace(/<\/body>/i, r + '</body>') : h + r) : h; }); } }   /* ⭐ the company's Google review link + QR */
  ];
  if (resi && W.GCLegal && W.GCLegal.pages) L.push({ id: 'cancel', name: 'Notice of Cancellation (' + stateOf(p) + ')', make: function(){ return cancelPage(e, p); } });
  /* patch PROPFIX (owner 12/4: "Mississippi and Arkansas paperwork needs to be created if jobs are in those states"): the job's state (from its
     address) picks the papers — AR: the Arkansas pre-construction notice (residential) + the Arkansas rider (its tax words); MS: the Mississippi
     notice to owner (not the Tennessee one) + the Mississippi rider (its sales-use / contractor tax words); TN as before. Only forms the CRM
     already has; a paper with no wording in the CRM shows "… form — wording needed" (never made-up text, never in Download all). */
  var st = stateOf(p), SN = { AR: 'Arkansas', MS: 'Mississippi', TN: 'Tennessee' }[st] || st;
  if (st === 'MS') L.push(stDoc('lien', 'gcb_lien_notice_ms', 'Notice to Owner / Pre-Lien Notice (Mississippi)', SN, e, p));
  else if (W.gcDocLib && typeof W.gcDocLib.generate === 'function' && (resi || st !== 'AR')) L.push({ id: 'lien', name: st === 'AR' ? 'Pre-construction Notice to Owner (AR)' : 'Notice to Owner / Pre-lien notice', make: function(){ return lienDoc(e, p); } });
  else if (st === 'AR' && resi) L.push(stDoc('lien', 'gen:ar_prenotice', 'Pre-construction Notice to Owner (AR)', SN, e, p));
  if (resi && (st === 'AR' || st === 'MS')) L.push(stDoc('rider', 'gcb_rider_' + st.toLowerCase(), SN + ' Home Improvement Disclosure Rider', SN, e, p));
  try { if (W._gcJobGate && W._gcJobGate.packetDocs) L = L.concat(W._gcJobGate.packetDocs(p)); } catch (x) { warn(x); }   /* patch ESTFLOW: an environmental job's required forms (the official ones the owner uploaded) */
  return L;
}
function packet(pid){ var p = proj(pid), e = estOf(pid); if (!p || !e) return null; return { pid: s(p.id), job: p, est: e, docs: docsFor(p, e) }; }
function make(pid, docId){
  var k = packet(pid); if (!k) return Promise.resolve('');
  var d = k.docs.filter(function(x){ return x.id === docId; })[0]; if (!d) return Promise.resolve('');
  return Promise.resolve().then(function(){ return d.make(); }).then(function(h){ return s(h); }, function(x){ warn(x); return ''; });
}
function makeAll(pid){
  var k = packet(pid); if (!k) return Promise.resolve('');
  return Promise.all(k.docs.map(function(d){ return Promise.resolve().then(function(){ return d.make(); }).then(function(h){ return { d: d, h: s(h) }; }, function(){ return { d: d, h: '' }; }); })).then(function(all){
    var parts = all.filter(function(x){ return x.h && !x.d.need; }), heads = parts.map(function(x){ return headOf(x.h).replace(/<meta[^>]*>/gi, ''); }).join('\n');
    return '<!doctype html><html><head><meta charset="utf-8"><title>Paperwork — ' + esc(k.job.name) + '</title>' + heads + '<style>.gcef-pp{page-break-after:always;break-after:page}.gcef-pp:last-child{page-break-after:auto;break-after:auto}</style></head><body>' +
      parts.map(function(x){ return '<section class="gcef-pp" data-gcef-doc="' + esc(x.d.id) + '">' + bodyOf(x.h) + '</section>'; }).join('') + '</body></html>';
  });
}
function fileName(k, name){ return (s(k.job.autoPO || k.job.po) + ' ' + name + ' — ' + s(k.job.name)).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 110) + '.html'; }
function download(html, name){
  try { var b = new Blob([html], { type: 'text/html' }), u = URL.createObjectURL(b), a = D.createElement('a'); a.href = u; a.download = name; a.setAttribute('data-gcef-dl', name); D.body.appendChild(a); a.click(); later(function(){ try { URL.revokeObjectURL(u); a.remove(); } catch (x) {} }, 4000); S.last = 'download ' + name; return true; } catch (x) { warn(x); return false; }
}
function print(html, name){
  var old = D.querySelector('iframe[data-gcef-print]'); if (old) old.remove();
  var f = D.createElement('iframe'); f.setAttribute('data-gcef-print', name || '1'); f.setAttribute('aria-hidden', 'true'); f.title = 'Print';
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
  f.onload = function(){ try { if (f.contentWindow && !W.__GC_EF_NOPRINT__) { f.contentWindow.focus(); f.contentWindow.print(); } } catch (x) {} };
  f.srcdoc = html; D.body.appendChild(f); S.last = 'print ' + (name || ''); return true;
}

/* ── the customer's portal (link + the proposal to review and sign; nothing e-mailed or texted) ── */
function call(fn, body){
  return W.fetch(fn, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; j.__s = r.status; return j; }); }, function(){ return { ok: false, __s: 0, error: 'No connection.' }; });
}
function readyWhy(e, p){
  if (!e || !p) return 'no estimate on this job yet';
  if (p.portalOff) return 'this job\'s portal is turned off';
  if (!(totalOf(e) > 0)) return 'it has no total yet';
  if (unpriced(e)) return unpriced(e) + ' line' + (unpriced(e) === 1 ? ' has' : 's have') + ' no price (❓) — price them in the builder';
  if (linesOf(e).some(function(l){ return l && l.roofm && !l.roofm.reviewed; })) return 'the roof lines from the satellite measurement are not reviewed yet — press ✔ I reviewed the roof lines in the builder';   /* ROOFMEASURE: portal hold */
  if (/won|signed|accept|lost|declin|dead/i.test(s(e.status))) return 'it is ' + low(e.status);
  return '';
}
function scope(e){ return linesOf(e).filter(function(l){ return s(l.desc); }).slice(0, 30).map(function(l){ return { l: s(l.desc).slice(0, 140), r: l.charge != null && num(l.charge) ? money(l.charge) : '' }; }); }
function link(p){
  try { if (W._gcJA && typeof W._gcJA.allows === 'function' && !W._gcJA.allows(p, 'portalLink')) return Promise.resolve(''); } catch (x) {}
  var cl = function(u){ return W._gcCustLink ? W._gcCustLink(s(u)) : s(u); };
  if (s(p.portalUrl)) return Promise.resolve(cl(p.portalUrl));
  if (!W._gcPortal || typeof W._gcPortal.link !== 'function') return Promise.resolve('');
  return Promise.resolve(W._gcPortal.link(p.id)).then(function(u){ return cl(u); }, function(){ return ''; });
}
function post(pid, estId, o){
  o = o || {}; var p = proj(pid), e = estId ? estById(estId) : estOf(pid);
  if (!allowed()) return Promise.resolve({ ok: false, why: 'not your role' });
  var why = readyWhy(e, p); if (why) return Promise.resolve({ ok: false, why: why });
  if (S.busy[e.id]) return S.busy[e.id];
  var sig = JSON.stringify([totalOf(e), scope(e), s(e.name)]);
  if (!o.force && S.posted[e.id] === sig) return Promise.resolve({ ok: true, already: true });
  var pr = link(p).then(function(url){
    return call(SIGN_FN, { action: 'request', projectId: s(p.id), kind: 'estimate', refId: s(e.id), title: ('Proposal & Contract — ' + s(e.name || p.name)).slice(0, 120), amount: totalOf(e) || null, lines: scope(e), auto: true, apprTitle: ('📨 Put proposal in customer portal + send — ' + s(e.name || p.name)).slice(0, 120), note: 'Please review your proposal. Sign it here when you are ready.' })
      .then(function(j){ delete S.busy[e.id]; if (j.ok) { S.posted[e.id] = sig; S.reqs[s(p.id)] = null; } S.log.push({ at: new Date().toISOString(), pid: s(p.id), est: s(e.id), ok: !!j.ok, id: s(j.id), link: !!url, error: s(j.error) }); repaint(s(p.id)); return Object.assign({ link: url }, j); });
  }, function(x){ delete S.busy[e.id]; return { ok: false, error: s(x && x.message) }; });
  S.busy[e.id] = pr; return pr;
}
/* the 📐 builder's Save (patch ESTFLOW hook in doSave) — patch ESTREVIEW: Save keeps it in the CRM; the portal gets it only after Send is approved */
function onSave(est){
  try {
    if (est) return;   /* patch ESTREVIEW (owner decision 4): Save never puts a proposal in the portal — Send (approved) does */
    if (!est || !est.id || !allowed()) return;
    var id = s(est.id), n = 0;
    (function go(){ n++; var e = estById(id), pid = e ? s(e.pid || e.projectId || e.jobId) : '';
      if (!pid) { if (n < 8) later(go, 1500); return; }
      if (s(e.source) === 'text-in' && !e.estflowReviewed) { repaint(pid); return; }
      post(pid, id).then(function(r){ if (r && !r.ok && r.why) S.last = 'not posted: ' + r.why; }, warn); })();
  } catch (x) { warn(x); }
}

/* ── the card ── */
function reqsOf(pid){
  if (S.reqs[pid] && Date.now() - S.reqs[pid].at < 60e3) return Promise.resolve(S.reqs[pid].items);
  return call(SIGN_FN, { action: 'list', projectId: pid }).then(function(j){ var items = j && j.ok ? arr(j.items) : null; S.reqs[pid] = { at: Date.now(), items: items }; return items; });
}
function css(){
  if (D.getElementById('gcef-css')) return;
  var st = D.createElement('style'); st.id = 'gcef-css';
  st.textContent = '.gcef{box-sizing:border-box;max-width:100%;margin:10px 0;padding:12px 14px;border:1px solid #e5e7eb;border-left:4px solid #b45309;border-radius:12px;background:#fff;color:#111827;font:14px Inter,-apple-system,Arial,sans-serif}' +
    '.gcef h3{margin:0 0 2px;font-size:16px}.gcef .m{color:#4b5563;font-size:12.5px;margin:0 0 8px;overflow-wrap:anywhere}.gcef-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:7px 0;border-top:1px solid #f1f5f9}' +
    '.gcef-row b{flex:1 1 180px;font-weight:600;font-size:14px;overflow-wrap:anywhere}.gcef-b{min-height:40px;min-width:44px;border:1px solid #d1d5db;border-radius:10px;background:#fff;color:#111827;font:700 13px Inter,Arial,sans-serif;padding:6px 10px;cursor:pointer;touch-action:manipulation}' +
    '.gcef-b.pri{background:#b45309;border-color:#b45309;color:#fff}.gcef-acts{display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 6px}.gcef-st{font-size:13px;margin-top:8px;padding:7px 10px;border-radius:10px;background:#f9fafb;border:1px solid #e5e7eb;overflow-wrap:anywhere}' +
    '.gcef-st.ok{background:#ecfdf5;border-color:#a7f3d0;color:#065f46}.gcef-st.warn{background:#fffbeb;border-color:#fde68a;color:#92400e}.gcef-q{color:#b45309;font-weight:700}';
  (D.head || D.documentElement).appendChild(st);
}
var HOST = {};
function card(pid){
  pid = s(pid); css();
  var k = packet(pid); if (!k || !allowed()) return null;
  var h = HOST[pid]; if (!h) { h = D.createElement('section'); h.className = 'gcef'; h.setAttribute('data-gcef', pid); h.setAttribute('data-gc-keep', '1'); h.setAttribute('data-gcnav-ignore', '1'); HOST[pid] = h; }
  var e = k.est, q = unpriced(e), sig = [e.id, e.savedAt || e.updatedAt, totalOf(e), q, k.docs.length].join('|');
  if (h.__sig !== sig) {
    h.__sig = sig;
    h.innerHTML = '<h3>📄 Paperwork</h3><div class="m">' + esc(e.name || 'Estimate') + ' · ' + esc(money(totalOf(e))) + (q ? ' · <span class="gcef-q">❓ ' + q + ' line' + (q === 1 ? '' : 's') + ' with no price</span>' : '') + (s(e.source) === 'text-in' ? ' · from a text by ' + esc(e.estimator || e.by) : '') + '</div>' +
      '<div class="gcef-acts"><button type="button" class="gcef-b pri" data-gcef-a="dlall">⬇ Download all</button><button type="button" class="gcef-b" data-gcef-a="prall">🖨 Print all</button></div>' +
      k.docs.map(function(d){ return '<div class="gcef-row" data-gcef-doc="' + esc(d.id) + '"><b>' + esc(d.name) + '</b><button type="button" class="gcef-b pri" data-gcef-a="open" data-gcef-id="' + esc(d.id) + '" aria-label="Open ' + esc(d.name) + '">👁 Open</button><button type="button" class="gcef-b" data-gcef-a="dl" data-gcef-id="' + esc(d.id) + '" aria-label="Download ' + esc(d.name) + '">⬇ Download</button><button type="button" class="gcef-b" data-gcef-a="pr" data-gcef-id="' + esc(d.id) + '" aria-label="Print ' + esc(d.name) + '">🖨 Print</button></div>'; }).join('') +
      '<div class="gcef-st" data-gcef-st>…</div>' +
      (function(){ try { var rm = myRole() === 'admin' && W._gcPropTerms && W._gcPropTerms.licReminder ? W._gcPropTerms.licReminder() : ''; return rm ? '<div class="m" data-gcef-lic style="color:#b45309">⚠ ' + esc(rm) + '</div>' : ''; } catch (x) { return ''; } })();   /* admin only: the license-by-state reminder */
    status(pid, h);
  }
  return h;
}
function status(pid, h){
  var k = packet(pid); if (!k) return;
  var box = h.querySelector('[data-gcef-st]'); if (!box) return;
  var why = readyWhy(k.est, k.job);
  reqsOf(pid).then(function(items){
    var r = (items || []).filter(function(x){ return x.kind === 'estimate' && s(x.refId) === s(k.est.id) && x.status !== 'void'; }).slice(-1)[0];
    var html, cls = '';
    if (r && r.status === 'signed') { html = '✅ Signed by the customer in their portal.'; cls = 'ok'; }
    else if (/signed/i.test(s(k.est.status)) && s(k.est.signedVia) === 'upload') { html = '✅ Signed contract uploaded (' + esc(s(k.est.sourceName) || 'Files & Docs') + ') — it is the job\'s contract.'; cls = 'ok'; }   /* patch FIELDPASTE */
    else if (r && r.inPortal) { html = '✓ In the customer\'s portal to review and sign (portal.grayco-cs.com — they sign in with the job address). Nothing was e-mailed or texted; 📤 Send estimate sends the notice through ✅ Approvals.'; cls = 'ok'; }
    else if (why) { html = 'Not in the customer\'s portal yet — ' + esc(why) + '.'; cls = 'warn'; }
    else if (r && r.status === 'pending') { html = '⏳ Waiting for approval on ✅ Approvals — it shows in the customer\'s portal once Send is approved.'; cls = 'warn'; }   /* patch ESTREVIEW */
    else { html = 'Not in the customer\'s portal. <button type="button" class="gcef-b pri" data-gcef-a="post">📤 Send (needs approval)</button> <span class="m">Makes one ✅ Approvals card — the proposal shows in their portal only after it is approved.</span>'; cls = 'warn'; }
    box.className = 'gcef-st ' + cls; box.innerHTML = html;
  });
}
function repaint(pid){ var h = HOST[s(pid)]; if (h) { h.__sig = ''; card(pid); } }
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-gcef-a]') : null; if (!b) return;
  var h = b.closest('[data-gcef]'), pid = h ? h.getAttribute('data-gcef') : ''; if (!pid) return;
  ev.preventDefault(); ev.stopPropagation();
  var a = b.getAttribute('data-gcef-a'), id = b.getAttribute('data-gcef-id'), k = packet(pid); if (!k) return;
  var d = k.docs.filter(function(x){ return x.id === id; })[0];
  /* patch PROPFIX (owner 12/4: "I also need to just open these forms here, not only download" · "Change order form didn't download"):
     👁 Open — the paper in the CRM's own viewer (a full-screen page with ‹ Back, ⬇ Download, 📤 Share, 🖨 Print — no pop-up; on an iPhone
     the way to see it); a form that is a file (the environmental Word forms) opens and downloads as that file */
  if (a === 'open') { b.disabled = true; openDoc(pid, k, d).then(function(ok){ b.disabled = false; if (!ok) flash(h, 'That paper could not be opened on this computer.'); }); return; }
  if (a === 'dl' && d && d.href) { b.disabled = true; fileDl(d).then(function(ok){ b.disabled = false; if (!ok) flash(h, 'That form could not be downloaded — use 👁 Open.'); }); return; }
  if (a === 'pr' && d && (D.documentElement.classList.contains('_fieldmode') || (W.innerWidth || 9999) <= 600)) { b.disabled = true; openDoc(pid, k, d).then(function(ok){ b.disabled = false; if (!ok) flash(h, (d.name || 'That paper') + ' could not be opened here — reload and try again.'); }); return; }   /* __GC_PATCH_FIELDSWEEP__ 3 */ /* patch FIELDSWEEP: on a phone 🖨 Print opens the paper in the CRM's viewer (its 🖨 Print / 📤 Share a tap away) — a hidden print frame showed nothing */
  if (a === 'dl' || a === 'pr') { b.disabled = true; make(pid, id).then(function(html){ b.disabled = false; if (!html) { flash(h, (d ? d.name : 'That paper') + ' could not be made here (its template did not load on this screen) — open it from 📄 Forms & Documents, or reload and try again.'); return; }   /* patch FIELDPASTE: say what to do */ if (a === 'dl') download(html, fileName(k, d ? d.name : id)); else print(html, d ? d.name : id); }); return; }
  if (a === 'dlall' || a === 'prall') { b.disabled = true; makeAll(pid).then(function(html){ b.disabled = false; if (a === 'dlall') download(html, fileName(k, 'Paperwork')); else print(html, 'Paperwork'); }); return; }
  if (a === 'post') { b.disabled = true; post(pid, k.est.id, { force: true }).then(function(r){ if (!r.ok) flash(h, r.why || r.error || 'Could not post it — try again.'); }); }
}, true);
function hrefAbs(u){ try { return new URL(u, location.href).href; } catch (x) { return s(u); } }
function baseName(u){ return decodeURIComponent(s(u).split('?')[0].split('/').pop() || 'Form'); }
function openDoc(pid, k, d){
  if (!d) return Promise.resolve(false);
  var V = W._gcViewer;
  if (d.href) { if (!V) return Promise.resolve(false); V.open({ data: hrefAbs(d.href), name: baseName(d.href) }); S.last = 'open ' + d.id; return Promise.resolve(true); }
  return make(pid, d.id).then(function(html){
    if (!html) return false;
    if (V) V.open({ html: html, name: fileName(k, d.name) }); else print(html, d.name);
    S.last = 'open ' + d.id; return true;
  });
}
function fileDl(d){
  return W.fetch(hrefAbs(d.href), { cache: 'no-store' }).then(function(r){ if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }).then(function(bl){
    var u = URL.createObjectURL(bl), a = D.createElement('a'); a.href = u; a.download = baseName(d.href); a.setAttribute('data-gcef-dl', a.download); D.body.appendChild(a); a.click();
    later(function(){ try { URL.revokeObjectURL(u); a.remove(); } catch (x) {} }, 4000); S.last = 'download ' + a.download; return true;
  }).then(null, function(x){ warn(x); return false; });
}
function flash(h, t){ var m = h.querySelector('[data-gcef-st]'); if (m) { m.className = 'gcef-st warn'; m.textContent = t; } }

/* ── where the card goes: the desk job page (under its header) and the Field job page ── */
function openPid(){ try { var op = W._gcOpenProject; return op && op.id ? s(op.id) : ''; } catch (e) { return ''; } }
function gone(pid){ var p = pid && proj(pid); return !p || p.deleted === true || p._deleted === true || p.archived === true || p.tombstoned === true; }
function sweepCards(keep){ /*PAPERGONE*/ try { Array.prototype.forEach.call(D.querySelectorAll('section.gcef[data-gcef]'), function(el){ if (el.getAttribute('data-gcef') !== keep) { if (el.parentNode) el.parentNode.removeChild(el); } }); } catch (x) {} }
function place(){
  try {
    var pid = openPid(), dash = D.getElementById('_gcJobDash');
    if (dash && dash.getAttribute('data-gcef-pid')) pid = dash.getAttribute('data-gcef-pid');
    var onJob = (dash && D.body.contains(dash)) || !!(D.querySelector('main .gc-jobhead') || D.querySelector('.gc-jobhead'));
    if (!pid || !onJob || gone(pid)) { if (pid && gone(pid)) delete HOST[pid]; sweepCards(''); return; }   /* PAPERGONE: no job page / a deleted job → no card */
    sweepCards(pid);
    var h = card(pid); if (!h) return;
    if (dash && D.body.contains(dash)) { var top = dash.querySelector('.gcfd-row') || dash.querySelector('.gcfp-top'), body = dash.querySelector('.gcfp-body') || dash.children[1];
      if (h.parentNode !== dash && !(body && h.parentNode === body) && !(top && h.parentNode === top.parentNode)) { if (top && top.parentNode) top.parentNode.insertBefore(h, top.nextSibling); else if (body) body.insertBefore(h, body.firstChild); else dash.appendChild(h); }
      return; }
    var a = D.querySelector('main .gc-jobhead') || D.querySelector('.gc-jobhead'); if (!a || !a.parentNode) return;
    var du = a.nextSibling && a.nextSibling.getAttribute && a.nextSibling.getAttribute('data-gcdu-host') ? a.nextSibling : a;
    if (h.parentNode !== a.parentNode || (du.nextSibling !== h)) a.parentNode.insertBefore(h, du.nextSibling);
  } catch (x) { warn(x); }
}
function wrapDash(){
  var f = W._gcJobDashboard; if (typeof f !== 'function' || f.__gcEF) return;
  var w = function(jobId){ var r = f.apply(this, arguments); var id = s(jobId && jobId.id ? jobId.id : jobId);
    later(function(){ var d = D.getElementById('_gcJobDash'); if (d) d.setAttribute('data-gcef-pid', id); place(); }, 50); later(place, 600); return r; };
  try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
  w.__gcEF = true; W._gcJobDashboard = w;
}

/* ── ?estreview=<id>: the link in the reply to a PM's text-in estimate ── */
var REVIEW = ''; try { REVIEW = new URLSearchParams(location.search).get('estreview') || ''; } catch (e) {}
function review(){
  if (!REVIEW) return; var e = estById(REVIEW); if (!e) return;
  var id = REVIEW; REVIEW = '';
  try { history.replaceState(null, '', location.pathname + location.hash); } catch (x) {}
  var p = proj(e.pid);
  try { if (p && typeof W._openJobDetail === 'function') W._openJobDetail(p); } catch (x) {}
  later(function(){ try { if (typeof W._gcOpenEstimateObj === 'function') W._gcOpenEstimateObj(e); else if (W._gcOpenEstimateInBuilder) W._gcOpenEstimateInBuilder(id); } catch (x) { warn(x); } }, 400);
}

/* rides the CRM's own render (no timer of its own) */
(function(){ var prev = W.__gcCrmBox; W.__gcCrmBox = function(o){ var r = typeof prev === 'function' ? prev(o) : o; try { wrapDash(); later(function(){ place(); review(); }, 0); } catch (e) {} return r; }; })();
wrapDash();
W._gcEstFlow = { packet: packet, make: make, makeAll: makeAll, open: function(pid, id){ var k = packet(pid); return k ? openDoc(pid, k, k.docs.filter(function(x){ return x.id === id; })[0]) : Promise.resolve(false); },   /* patch PROPFIX */ card: card, place: place, post: post, onSave: onSave, estOf: estOf, download: download, print: print, readyWhy: readyWhy, allowed: allowed, myRole: myRole,
  state: function(){ return { posted: Object.keys(S.posted), log: S.log.slice(-20), last: S.last, review: REVIEW }; } };
try { console.log('[GC] 📄 Paperwork packet + estimate → customer portal (patch ESTFLOW) — _gcEstFlow'); } catch (e) {}
})();
