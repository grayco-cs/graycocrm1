/* __GC_PATCH_PORTALTPL__ — ESTIMATE / CONTRACT TEMPLATES: "GrayCo — Residential (Steven)" (owner 12/1).
   "make me a new template for estimate for Steven with our stuff but have in the contract to go sign in at portal.grayco-cs.com
   so they can see all their documents in one place" + "So Steven will have to create an estimate in the app and it will
   automatically give the customer a QR link etc."
   • A template = the current GrayCo proposal (patch ESTIN's GrayCo layout + its ⚙ Proposal template wording, the company header
     of the job's company — patch MULTICO / LOGO2) with: its own title ("PROPOSAL & CONTRACT"), homeowner wording (GC/Owner →
     the Owner, optional), a "Your GrayCo team" box (the job's company: phone, e-mail, address, license, Google review link; the
     estimator / PM) and, inside the contract above the signatures, the section "Your GrayCo customer portal: sign in at
     portal.grayco-cs.com …" with the job's own portal link and its QR code. A job with no portal link yet gets one when the PDF
     is made — the same "make the link" the CRM uses (patch Q, window._gcPortal.link: the link only, nothing is sent; never when
     the job's portal is turned off or its features say no portal). Nothing goes to the customer until someone presses Send.
   • Templates live in gc_kv "gc_estimate_templates" { list: [...] }. The built-in one is there until an admin saves a change;
     a saved record always wins over the built-in (a person's edit is permanent).
   • "Default for": user records (ids) on the template. Never set → the person named in the template's name "(…)" when exactly
     one active user has that first name (shown in the editor; Save keeps it as the link). An estimate uses its template when:
       its own choice (estimate.proposalTemplate = template id, or "std" for the GrayCo standard) — set in the 📐 Estimate
       Builder ("📄 Proposal template", a new estimate starts on the default of its estimator / me) or in 📤 Send's PDF design;
       else the default: the estimate was first saved after the template began (template.since — older estimates and the ones
       already sent are never changed) AND its estimator / PM (or the job's PM) is one of the "default for" users AND the job is
       the template's company.
   • Selectable by everyone: the builder's select, 📤 Send estimate → PDF design. Admins edit them: Estimates (patch ESTIN
     panel) → 📄 Estimate templates, or the "⚙ Templates" button next to PDF design.
   API: window._gcEstTpl = { list, get, forEst, designFor, wrap, html, linkFirst, onSave, chosen, editor, users, mountBuilder } */
(function(){
'use strict';
if (window.__GC_PATCH_PORTALTPL__) return; window.__GC_PATCH_PORTALTPL__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC PORTALTPL]', e && e.message || e); } catch (x) {} }
function C(){ return W._crm || {}; }
function nowIso(){ return new Date().toISOString(); }
var SB = 'https://ieeonhpfahmwwecizdut.supabase.co', KEY = 'gc_estimate_templates';
var PORTAL_TEXT = 'Your GrayCo customer portal: sign in at portal.grayco-cs.com to see all your documents in one place — your contract, change orders, invoices and payments, schedule, photos and warranty.';
var CLAUSE = 'Portal and documents: GrayCo will post this signed contract, every change order, invoices and receipts, the schedule, job photos and the warranty papers to your portal as the job goes. Paper copies are available from your project manager on request.';
var BUILTIN = [{ id: 'grayco-resi-portal', name: 'GrayCo — Residential (Steven)', base: 'grayco', title: 'PROPOSAL & CONTRACT', companyId: 'construction', resi: true,
  portal: { on: true, link: true, host: 'portal.grayco-cs.com', text: PORTAL_TEXT, clause: CLAUSE }, team: true, notes: [], exclusions: [], defaultFor: null,
  since: '2026-12-01T06:00:00.000Z', builtin: true }];
var S = { saved: null, loaded: false, made: {} };

/* ── gc_kv (the same way the other patches read / write it) ── */
function creds(){ try { return { u: (localStorage.getItem('grayco_sb_url') || SB).replace(/\/$/, ''), k: localStorage.getItem('grayco_sb_key') || '' }; } catch (e) { return { u: SB, k: '' }; } }
function kvRead(key){
  var c = creds(), h = c.k ? { apikey: c.k, Authorization: 'Bearer ' + c.k } : {};
  return W.fetch(c.u + '/rest/v1/gc_kv?select=value&key=eq.' + encodeURIComponent(key), { headers: h, cache: 'no-store' })
    .then(function(r){ return r.ok ? r.json() : null; }, function(){ return null; })
    .then(function(rows){ if (!Array.isArray(rows)) return undefined; var v = rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v; });
}
function kvWrite(key, value){
  var c = creds(), h = { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }; if (c.k) { h.apikey = c.k; h.Authorization = 'Bearer ' + c.k; }
  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('estimate templates'); } catch (e) {}
  later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
  return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: h, body: JSON.stringify({ key: key, value: value, updated_at: nowIso() }) }).then(function(r){ return !!(r && r.ok); }, function(){ return false; });
}
function lsGet(k){ try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function lsSet(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function load(){
  return kvRead(KEY).then(function(v){ if (v && Array.isArray(v.list)) { S.saved = v; lsSet('gc_esttpl_v1', v); } S.loaded = true; return list(); });
}

/* ── the templates ── */
function list(){
  var saved = S.saved || lsGet('gc_esttpl_v1') || {}, by = {}, out = [];
  arr(saved.list).forEach(function(t){ if (t && t.id) by[t.id] = t; });
  BUILTIN.forEach(function(b){ var x = by[b.id] ? Object.assign({}, b, by[b.id], { portal: Object.assign({}, b.portal, by[b.id].portal || {}) }) : Object.assign({}, b); delete by[b.id]; if (!x.deleted) out.push(x); });
  Object.keys(by).forEach(function(k){ var t = by[k]; if (!t.deleted) out.push(Object.assign({ portal: Object.assign({}, BUILTIN[0].portal), base: 'grayco' }, t)); });
  return out;
}
function get(id){ return list().filter(function(t){ return t.id === s(id); })[0] || null; }
function users(){ return arr(C().users).filter(function(u){ return u && u.id && u.active !== false && !/^(inactive|deactivated|disabled)$/i.test(s(u.status)); }); }
function userById(id){ return arr(C().users).filter(function(u){ return u && s(u.id) === s(id); })[0] || null; }
/* "default for": the user ids on the template; never set → the one active user whose first name is in the template's name "(…)" */
function defaultIds(t){
  if (Array.isArray(t.defaultFor)) return t.defaultFor.map(s).filter(Boolean);
  var m = /\(([^)]+)\)\s*$/.exec(s(t.name)); if (!m) return [];
  var hint = low(m[1]), hit = users().filter(function(u){ return low(s(u.name).split(/\s+/)[0]) === hint; });
  return hit.length === 1 ? [s(hit[0].id)] : [];
}
function defaultNames(t){ return defaultIds(t).map(function(id){ var u = userById(id); return u ? s(u.name) : ''; }).filter(Boolean); }
function proj(pid){ pid = s(pid); if (!pid) return null; return arr(C().projects).filter(function(p){ return p && s(p.id) === pid; })[0] || null; }
function jobOfEst(e){ if (!e) return null; return proj(e.pid || e.projectId || e.jobId) || arr(C().projects).filter(function(p){ return p && (s(p.estimateId) === s(e.id) || s(p._lastEstId) === s(e.id)); })[0] || null; }
function coOf(p){ try { return W._gcCo && p ? W._gcCo.ofJob(p) : 'construction'; } catch (e) { return 'construction'; } }
function firstAt(e){ return s(e.firstSavedAt || e.createdAt || e.created || e.savedAt || e.date); }
function peopleOf(e, p){
  return [e.estimator, e.estimatorName, e.estimatorEmail, e.by, e.createdBy, e.pm, e.pmName, e.pmEmail, p && p.pm, p && p.pmName, p && p.pmEmail, p && p.estimator].map(low).filter(Boolean);
}
function isFor(t, e, p){
  var who = peopleOf(e, p); if (!who.length) return false;
  return defaultIds(t).some(function(id){ var u = userById(id); return u && (who.indexOf(low(u.name)) >= 0 || (u.email && who.indexOf(low(u.email)) >= 0)); });
}
/* the template an estimate uses (null = the GrayCo standard) */
function forEst(e, explicitId){
  if (!e) return null;
  var want = s(explicitId || e.proposalTemplate);
  if (want === 'std') return null;
  if (want) return get(want);
  var p = jobOfEst(e), at = firstAt(e);
  if (!at) return null;
  var L = list();
  for (var i = 0; i < L.length; i++) {
    var t = L[i];
    if (!(at >= s(t.since || t.createdAt))) continue;   /* estimates made before the template began are never changed */
    if (t.companyId && coOf(p) !== t.companyId) continue;
    if (isFor(t, e, p)) return t;
  }
  return null;
}
/* patch ESTPDF's "PDF design": 'tpl:<id>' or '' (an uploaded estimate's own PDF stays its own) */
function designFor(p, e){
  if (!e) return '';
  var cs = s(e.customerSees), up = !!(e.sourceRef && /upload|email/i.test(s(e.source)));
  if (s(e.proposalTemplate) === 'std') return '';
  if (up && cs !== 'template' && !s(e.proposalTemplate)) return '';
  var t = forEst(e); return t ? 'tpl:' + t.id : '';
}

/* ── the portal link: the job's own (patch Q's link format); made when missing (link only — nothing is sent) ── */
var LINK = /^https:\/\/[^\s]+\/(?:portal\.html)?#t=[A-Za-z0-9_-]{43}$/;
function linkOf(p){ if (!p || p.portalOff) return ''; var u = s(p.portalUrl); if (!LINK.test(u)) u = s(S.made[p.id]); return LINK.test(u) ? u : ''; }
function linkFirst(e, pid){
  try {
    var p = proj(pid) || jobOfEst(e); if (!p) return null;
    var t = forEst(e); if (!t || !(t.portal && t.portal.on !== false && t.portal.link !== false)) return null;
    if (linkOf(p) || p.portalOff) return null;
    if (W._gcJA && typeof W._gcJA.allows === 'function' && !W._gcJA.allows(p, 'portalLink')) return null;
    if (!W._gcPortal || typeof W._gcPortal.link !== 'function') return null;
    return new Promise(function(res){
      var done = false, fin = function(u){ if (done) return; done = true; if (u && LINK.test(s(u))) S.made[p.id] = s(u); res(u || ''); };
      later(function(){ fin(''); }, 9000);
      Promise.resolve(W._gcPortal.link(p.id)).then(fin, function(){ fin(''); });
    });
  } catch (x) { warn(x); return null; }
}
function qrData(url){
  try { if (typeof W.__gcQr !== 'function') return ''; var q = W.__gcQr(0, 'M'); q.addData(url); q.make(); return q.createDataURL(4, 2); } catch (e) { warn(e); return ''; }
}

/* ── the template on the GrayCo proposal ── */
function coInfo(p){
  var B = W.GC_BRAND || {}, c = {}; try { c = W._gcCo ? W._gcCo.get(coOf(p)) || {} : {}; } catch (e) {}
  var addr = s(c.address); if (!addr) { try { addr = s(W._gcCompanyAddress ? W._gcCompanyAddress() : B.address); } catch (e) {} }
  return { name: s(c.legal) || s(B.legalName) || 'GrayCo Construction Services, LLC', phone: s(c.phone) || s(B.phone) || '(901) 585-0944', email: s(c.email) || s(B.email) || 'office@grayco-cs.com',
    address: addr, license: s(c.license) || s(B.licenses), review: s(B.reviewUrl), web: s(B.web) || 'https://grayco-cs.com' };
}
function person(name){ var n = low(name); if (!n) return null; return arr(C().users).filter(function(u){ return u && (low(u.name) === n || low(u.email) === n); })[0] || null; }
function teamHtml(e, p){
  var co = coInfo(p), est = s(e.estimator || e.by), pm = s(p && p.pm), rows = [];
  var who = function(label, n){ var u = person(n), ph = s(u && (u.phone || u.cell)).replace(/\D/g, ''); return '<div><b>' + label + ':</b> ' + esc(s(u && u.name) || n) + (ph.length >= 10 ? ' · (' + ph.slice(-10, -7) + ') ' + ph.slice(-7, -4) + '-' + ph.slice(-4) : '') + (u && /@grayco-cs\.com$/i.test(s(u.email)) ? ' · ' + esc(low(u.email)) : '') + '</div>'; };
  if (est) rows.push(who('Your estimator', est)); if (pm && low(pm) !== low(est)) rows.push(who('Your project manager', pm));
  rows.push('<div><b>Office:</b> ' + esc(co.phone) + ' · ' + esc(co.email) + (co.address ? ' · ' + esc(co.address) : '') + '</div>');
  if (co.license) rows.push('<div><b>Licensed:</b> ' + esc(co.license) + '</div>');
  if (co.review) rows.push('<div><b>Happy with our work?</b> A Google review helps a local business: ' + esc(co.review) + '</div>');
  return '<div class="gc-tplteam" data-gc-tpl-team="1" style="margin:14px 0 6px;padding:8px 12px;border:1px solid #d6d3d1;border-radius:6px;font-size:9.5pt;line-height:1.5;page-break-inside:avoid;break-inside:avoid">' +
    '<div style="font-weight:700;text-transform:uppercase;letter-spacing:.03em;font-size:10pt;margin-bottom:3px">Your GrayCo team</div>' + rows.join('') + '</div>';
}
function portalHtml(t, e, p, url){
  var P = t.portal || {}, text = s(P.text) || PORTAL_TEXT, host = s(P.host) || 'portal.grayco-cs.com';
  var body = esc(text).replace(esc(host), '<b>' + esc(host) + '</b>').replace(/^Your GrayCo customer portal:/, '<b>Your GrayCo customer portal:</b>');
  var qr = url && P.link !== false ? qrData(url) : '';
  var linkRow = url && P.link !== false ? '<table style="border-collapse:collapse;margin:8px 0 2px"><tr>' + (qr ? '<td style="padding:0 12px 0 0;vertical-align:middle"><img data-gc-tpl-qr="1" src="' + qr + '" alt="QR code for your portal" style="width:1.15in;height:1.15in;display:block"></td>' : '') +
      '<td style="vertical-align:middle;font-size:9.5pt;line-height:1.45"><b>Your own link for this job</b> (no password to remember — it opens your portal):<br><span data-gc-tpl-link="1" style="word-break:break-all">' + esc(url) + '</span><br>' + (qr ? 'Or point your phone\'s camera at the code.' : '') + '</td></tr></table>'
    : '<div style="font-size:9.5pt;margin-top:4px">Your own portal link comes by e-mail or text from GrayCo once the job is set up.</div>';
  return '<div class="gc-tplportal" data-gc-tpl-portal="1" style="box-sizing:border-box;margin:16px 0 10px;padding:10px 14px;border:1.5px solid #d4a017;border-left:5px solid #d4a017;border-radius:6px;background:#fffbeb;color:#1a1a1a;font-size:10.5pt;line-height:1.5;page-break-inside:avoid;break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact">' +
    '<div style="font-weight:700;text-transform:uppercase;letter-spacing:.03em;font-size:11pt;margin-bottom:4px">Your GrayCo customer portal</div>' +
    '<div data-gc-tpl-text="1">' + body + '</div>' + linkRow +
    (s(P.clause) ? '<div style="font-size:9.5pt;margin-top:6px">' + esc(P.clause) + '</div>' : '') + '</div>';
}
function liList(a){ return arr(a).map(s).filter(Boolean).map(function(x){ return '<li>' + esc(x) + '</li>'; }).join(''); }
function wrap(html, e, id){
  html = String(html || ''); if (!html || s(id) === 'std') return html;
  var t = id ? get(id) : forEst(e); if (!t) return html;
  e = e || {};
  var p = jobOfEst(e), url = linkOf(p);
  if (s(t.title)) html = html.replace('<div class="ptitle">PROPOSAL</div>', '<div class="ptitle">' + esc(t.title) + '</div>').replace(/<title>GrayCo Proposal/, '<title>GrayCo ' + esc(t.title));
  if (t.resi !== false) html = html.replace(/\(GrayCo Construction Services, LLC &(amp;)? GC\/Ownership\)/g, '(GrayCo Construction Services, LLC &amp; the Owner)').replace(/a representative of GC\/Ownership/g, 'the Owner').replace(/GC\/Ownership/g, 'the Owner').replace(/the GC\/owner/g, 'the Owner').replace(/GC\/owner/g, 'the Owner');
  if (arr(t.notes).length) html = html.replace(/<h2>Notes:<\/h2>\s*<ul class="notes small">[\s\S]*?<\/ul>/, '<h2>Notes:</h2><ul class="notes small">' + liList(t.notes) + '</ul>');
  if (arr(t.exclusions).length) html = html.replace(/<h2>Exclusions:<\/h2>\s*<ul class="notes small">[\s\S]*?<\/ul>/, '<h2>Exclusions:</h2><ul class="notes small">' + liList(t.exclusions) + '</ul>');
  var add = (t.team !== false ? teamHtml(e, p) : '') + (t.portal && t.portal.on !== false ? portalHtml(t, e, p, url) : '');
  var box = /<div class="gc-portal-box"[^>]*>[\s\S]*?<\/div>/;
  if (t.portal && t.portal.on !== false && box.test(html)) html = html.replace(box, '');   /* the short portal note becomes the full section */
  var at = html.indexOf('<div class="sig">');
  if (at < 0) at = html.search(/<\/body>/i);
  html = at < 0 ? html + add : html.slice(0, at) + add + html.slice(at);
  html = html.replace(/<body([^>]*)>/i, '<body$1 data-gc-tpl="' + esc(t.id) + '">');
  return html;
}
/* the whole template for an estimate (the GrayCo proposal from patch ESTIN, wrapped) — previews and tests */
function html(e, id){
  var base = ''; try { base = W._gcEstin && W._gcEstin.proposalHtml ? W._gcEstin.proposalHtml(e, { tpl: 'std' }) : (W._gcBuildGrayCoProposal ? W._gcBuildGrayCoProposal(e) : ''); } catch (x) { warn(x); }
  return wrap(base, e, id || (forEst(e) || {}).id || BUILTIN[0].id);
}

/* ── the estimate's own choice ── */
function slot(){ try { /* the builder's globals (classic script, shared global scope) */ return (typeof openSlots !== 'undefined' && typeof activeSlot !== 'undefined') ? openSlots[activeSlot] : null; } catch (e) { return null; } }   // eslint-disable-line no-undef
function builderEsts(){ try { return typeof estimates !== 'undefined' && Array.isArray(estimates) ? estimates : []; } catch (e) { return []; } }   // eslint-disable-line no-undef
function onSave(est){
  try {
    var sl = slot(), sel = D.getElementById('ej-ptpl'), v = sel ? s(sel.value) : (sl && sl.proposalTemplate != null ? s(sl.proposalTemplate) : '');
    if (v) est.proposalTemplate = v;
  } catch (x) { warn(x); }
}
function chosen(estId, design, setEst){
  try {
    var v = /^tpl:/.test(s(design)) ? s(design).slice(4) : (/^(p5|simple)$/.test(s(design)) ? 'std' : '');
    if (v && typeof setEst === 'function') setEst(estId, { proposalTemplate: v });
  } catch (x) { warn(x); }
}
/* the default of a NEW estimate in the builder: the estimator's (else mine) */
function myUser(){ var m = ''; try { m = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {} return arr(C().users).filter(function(u){ return u && m && low(u.email) === m; })[0] || null; }
function defaultForPerson(name){
  var u = person(name) || myUser(); if (!u) return null;
  var L = list(); for (var i = 0; i < L.length; i++) if (defaultIds(L[i]).indexOf(s(u.id)) >= 0) return L[i];
  return null;
}

/* ── 📐 Estimate Builder: "📄 Proposal template" ── */
function optsHtml(cur, autoLabel){
  var o = '<option value=""' + (!cur ? ' selected' : '') + '>' + esc(autoLabel || 'Automatic (by who the estimate is for)') + '</option><option value="std"' + (cur === 'std' ? ' selected' : '') + '>GrayCo standard proposal</option>';
  list().forEach(function(t){ var n = defaultNames(t); o += '<option value="' + esc(t.id) + '"' + (cur === t.id ? ' selected' : '') + '>' + esc(t.name) + (n.length ? ' — default for ' + esc(n.join(', ')) : '') + '</option>'; });
  return o;
}
function paintBuilder(){
  var sel = D.getElementById('ej-ptpl'); if (!sel) return;
  var sl = slot(), cur = '';
  if (sl) {
    if (sl.proposalTemplate == null) {
      var id = s(sl._savedEstId), e = id ? (builderEsts().filter(function(x){ return x && x.id === id; })[0] || arr(W._gcEstimatesState).filter(function(x){ return x && x.id === id; })[0]) : null;
      if (e) sl.proposalTemplate = s(e.proposalTemplate);
      else { var f = D.getElementById('ej-est'), t = defaultForPerson(f && f.value); sl.proposalTemplate = t ? t.id : ''; sl._ptplAuto = true; }
    }
    cur = s(sl.proposalTemplate);
  }
  var _h = optsHtml(cur); if (sel.__gcH !== _h || sel.options.length < 2) { sel.innerHTML = _h; sel.__gcH = _h; }   /* patch ESTLAG: only when the list changed */
  if (sel.value !== cur) sel.value = cur;
}
function mountBuilder(){
  var est = D.getElementById('ej-est'); if (!est) return false;
  if (!D.getElementById('ej-ptpl')) {
    var host = est.parentNode, box = D.createElement('div'); box.className = 'gc-ptpl-f'; box.setAttribute('data-gc-keep', '1');
    box.innerHTML = '<label for="ej-ptpl" style="display:block;font-size:11px;font-weight:700;color:#4b5563;margin:6px 0 3px">📄 Proposal template</label><select id="ej-ptpl" style="width:100%;max-width:100%;box-sizing:border-box;min-height:40px;padding:6px 8px;border:1px solid #d1d5db;border-radius:8px;background:#fff;color:#111827;font-size:14px"></select>';
    if (host && host.parentNode) host.parentNode.insertBefore(box, host.nextSibling); else return false;
    var sel = box.querySelector('select');
    sel.addEventListener('change', function(){ var sl = slot(); if (sl) { sl.proposalTemplate = s(sel.value); sl._ptplAuto = false; } });
    est.addEventListener('change', function(){ var sl = slot(); if (sl && sl._ptplAuto && !sl._savedEstId) { var t = defaultForPerson(est.value); sl.proposalTemplate = t ? t.id : ''; paintBuilder(); } });
  }
  paintBuilder();
  return true;
}
function wrapGlobal(name){
  var f = W[name]; if (typeof f !== 'function' || f.__gcPT) return;
  var w = function(){ var r = f.apply(this, arguments); try { mountBuilder(); } catch (e) { warn(e); } return r; };
  w.__gcPT = true; try { W[name] = w; } catch (e) {}
}

/* ── ⚙ the editor (admins) ── */
function isAdmin(){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} try { return !!(W._gcIsOfficeFull && W._gcIsOfficeFull()); } catch (e) { return false; } }
function meName(){ var u = myUser(); return u ? s(u.name) : ''; }
function css(){
  if (D.getElementById('gcpt-css')) return;
  var st = D.createElement('style'); st.id = 'gcpt-css';
  st.textContent = '.gcpt-ov{position:fixed;inset:0;z-index:2147483200;background:rgba(17,24,39,.45);display:flex;align-items:flex-end;justify-content:center;font-family:Inter,-apple-system,Arial,sans-serif}' +
    '.gcpt-in{background:#fff;color:#111827;width:min(720px,100%);max-height:92vh;overflow:auto;border-radius:16px 16px 0 0;padding:14px 16px calc(18px + env(safe-area-inset-bottom,0px));box-sizing:border-box}' +
    '@media(min-width:760px){.gcpt-ov{align-items:center}.gcpt-in{border-radius:14px}}' +
    '.gcpt-in h3{margin:0 0 6px;font-size:17px}.gcpt-in label{display:block;font-size:12px;font-weight:700;color:#4b5563;margin:10px 0 3px}.gcpt-in input[type=text],.gcpt-in textarea,.gcpt-in select{width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:8px;padding:8px;font:14px Inter,Arial,sans-serif}' +
    '.gcpt-b{border:1px solid #d1d5db;background:#fff;color:#111827;border-radius:9px;padding:8px 12px;font:700 13px Inter,Arial,sans-serif;cursor:pointer;min-height:38px}.gcpt-b.pri{background:#b45309;border-color:#b45309;color:#fff}' +
    '.gcpt-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px}.gcpt-note{font-size:12px;color:#4b5563;margin:4px 0}.gcpt-ck{display:flex!important;gap:8px;align-items:center;font-weight:600!important;color:#111827!important}' +
    '.gcpt-users{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:4px 10px;border:1px solid #e5e7eb;border-radius:8px;padding:8px;max-height:180px;overflow:auto}.gcpt-users label{margin:0;font-weight:500;color:#111827}' +
    '.gcpt-card{border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin:8px 0}.gcpt-card b{display:block}.gcpt-msg{font-size:13px;margin-top:8px;color:#166534}';
  (D.head || D.documentElement).appendChild(st);
}
function overlay(html){
  css(); var old = D.querySelector('.gcpt-ov'); if (old) old.remove();
  var o = D.createElement('div'); o.className = 'gcpt-ov'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gcnav-ignore', '1'); o.setAttribute('data-gc-pu-own', '1');
  o.innerHTML = '<div class="gcpt-in" role="dialog" aria-label="Estimate templates">' + html + '</div>';
  o.addEventListener('click', function(e){ if (e.target === o || (e.target.closest && e.target.closest('[data-pt-x]'))) o.remove(); });
  D.body.appendChild(o); return o;
}
function editor(id){
  var L = list();
  if (!id) {
    return overlay('<h3>📄 Estimate templates</h3><div class="gcpt-note">Every estimate can use any of these (📐 Estimate Builder → 📄 Proposal template, or 📤 Send → PDF design). "Default for" picks it by itself for that person\'s new estimates.</div>' +
      '<div class="gcpt-card"><b>GrayCo standard proposal</b><span class="gcpt-note">Every estimate with no template — its wording: Estimates → ⚙ Proposal template.</span></div>' +
      L.map(function(t){ var n = defaultNames(t); return '<div class="gcpt-card" data-pt-card="' + esc(t.id) + '"><b>' + esc(t.name) + '</b><span class="gcpt-note">' + (n.length ? 'Default for ' + esc(n.join(', ')) + (Array.isArray(t.defaultFor) ? '' : ' (linked from the template name)') : 'No default person — anyone can pick it') + ' · ' + (t.portal && t.portal.on !== false ? 'portal sign-in section + the job\'s link / QR' : 'no portal section') + '</span>' +
        '<div class="gcpt-row">' + (isAdmin() ? '<button type="button" class="gcpt-b" data-pt-edit="' + esc(t.id) + '">✏ Edit</button>' : '') + '<button type="button" class="gcpt-b" data-pt-prev="' + esc(t.id) + '">👁 Preview</button></div></div>'; }).join('') +
      '<div class="gcpt-row"><button type="button" class="gcpt-b" data-pt-x>Close</button></div>');
  }
  var t = get(id); if (!t) return null;
  if (!isAdmin()) { return overlay('<h3>' + esc(t.name) + '</h3><div class="gcpt-note">Only an admin or the office can change a template.</div><div class="gcpt-row"><button type="button" class="gcpt-b" data-pt-x>Close</button></div>'); }
  var ids = defaultIds(t), P = t.portal || {};
  var co = []; try { co = W._gcCo ? W._gcCo.list() : []; } catch (e) {}
  var o = overlay('<h3>✏ ' + esc(t.name) + '</h3><div class="gcpt-note">The GrayCo proposal (logo, company, licenses, scope, terms, signatures) with what you set here. Changes apply to new PDFs; PDFs already made or sent stay as they are.</div>' +
    '<label for="gcpt-name">Name</label><input type="text" id="gcpt-name" value="' + esc(t.name) + '">' +
    '<label for="gcpt-title">Title on the paper</label><input type="text" id="gcpt-title" value="' + esc(t.title || 'PROPOSAL') + '">' +
    '<label>Default for (their new estimates use this template)' + (Array.isArray(t.defaultFor) ? '' : ' — linked from the template name until you save') + '</label><div class="gcpt-users">' +
      users().map(function(u){ return '<label><input type="checkbox" data-pt-user="' + esc(u.id) + '"' + (ids.indexOf(s(u.id)) >= 0 ? ' checked' : '') + '> ' + esc(u.name) + (u.role ? ' <span class="gcpt-note">' + esc(u.role) + '</span>' : '') + '</label>'; }).join('') + '</div>' +
    '<label for="gcpt-co">Company (the default only applies to its jobs)</label><select id="gcpt-co">' + co.map(function(c){ return '<option value="' + esc(c.id) + '"' + (c.id === (t.companyId || 'construction') ? ' selected' : '') + '>' + esc(c.legal) + '</option>'; }).join('') + '</select>' +
    '<label class="gcpt-ck"><input type="checkbox" id="gcpt-portal"' + (P.on !== false ? ' checked' : '') + '> The "Your GrayCo customer portal" section in the contract</label>' +
    '<label class="gcpt-ck"><input type="checkbox" id="gcpt-link"' + (P.link !== false ? ' checked' : '') + '> With the job\'s own portal link and QR code (made for the job if it has none — nothing is sent)</label>' +
    '<label for="gcpt-text">Portal sentence</label><textarea id="gcpt-text" rows="3">' + esc(P.text || PORTAL_TEXT) + '</textarea>' +
    '<label for="gcpt-clause">Contract term under it</label><textarea id="gcpt-clause" rows="3">' + esc(P.clause == null ? CLAUSE : P.clause) + '</textarea>' +
    '<label class="gcpt-ck"><input type="checkbox" id="gcpt-team"' + (t.team !== false ? ' checked' : '') + '> "Your GrayCo team" box (estimator, PM, office phone, license, review link)</label>' +
    '<label class="gcpt-ck"><input type="checkbox" id="gcpt-resi"' + (t.resi !== false ? ' checked' : '') + '> Homeowner wording ("GC/Owner" → "the Owner")</label>' +
    '<label for="gcpt-notes">Notes (one per line — blank = the GrayCo proposal\'s)</label><textarea id="gcpt-notes" rows="4">' + esc(arr(t.notes).join('\n')) + '</textarea>' +
    '<label for="gcpt-excl">Exclusions (one per line — blank = the GrayCo proposal\'s)</label><textarea id="gcpt-excl" rows="4">' + esc(arr(t.exclusions).join('\n')) + '</textarea>' +
    '<div class="gcpt-row"><button type="button" class="gcpt-b pri" data-pt-save="' + esc(t.id) + '">Save template</button><button type="button" class="gcpt-b" data-pt-prev="' + esc(t.id) + '">👁 Preview</button><button type="button" class="gcpt-b" data-pt-list>‹ All templates</button></div><div class="gcpt-msg" data-pt-msg></div>');
  return o;
}
function save(id, o){
  var t = get(id); if (!t) return Promise.resolve(false);
  var v = function(sel){ var e = o.querySelector(sel); return e ? (e.type === 'checkbox' ? e.checked : e.value) : ''; };
  var lines = function(x){ return String(x || '').split(/\n/).map(s).filter(Boolean); };
  var rec = { id: t.id, name: s(v('#gcpt-name')) || t.name, title: s(v('#gcpt-title')) || 'PROPOSAL', companyId: s(v('#gcpt-co')) || 'construction', resi: !!v('#gcpt-resi'), team: !!v('#gcpt-team'),
    portal: { on: !!v('#gcpt-portal'), link: !!v('#gcpt-link'), host: s((t.portal || {}).host) || 'portal.grayco-cs.com', text: s(v('#gcpt-text')) || PORTAL_TEXT, clause: s(v('#gcpt-clause')) },
    notes: lines(v('#gcpt-notes')), exclusions: lines(v('#gcpt-excl')),
    defaultFor: Array.prototype.filter.call(o.querySelectorAll('[data-pt-user]'), function(c){ return c.checked; }).map(function(c){ return c.getAttribute('data-pt-user'); }),
    since: t.since || nowIso(), base: 'grayco', editedBy: meName(), editedAt: nowIso(), _fe: nowIso() };
  return kvRead(KEY).then(function(cur){
    var l = arr(cur && cur.list).filter(function(x){ return x && x.id !== rec.id; }); l.push(rec);
    var val = { list: l, v: 1, updatedAt: nowIso(), by: meName() };
    S.saved = val; lsSet('gc_esttpl_v1', val);
    return kvWrite(KEY, val);
  });
}
function preview(id){
  var e = { id: 'preview', name: 'Sample kitchen remodel', client: 'Sample Homeowner', address: '100 Sample St', estimator: meName(), firstSavedAt: nowIso(), lines: [{ cat: 'Cabinets', desc: 'Install base and wall cabinets', qty: 1, cost: 1000, charge: 6500 }, { cat: 'Counters', desc: 'Quartz countertops', qty: 1, cost: 1000, charge: 4200 }], totalCharge: 10700 };
  var h = html(e, id), o = overlay('<h3>👁 Preview</h3><div class="gcpt-note">A sample estimate. On a real job the portal link and QR code are that job\'s own.</div><iframe title="Template preview" style="width:100%;height:65vh;border:1px solid #e5e7eb;border-radius:8px;background:#fff"></iframe><div class="gcpt-row"><button type="button" class="gcpt-b" data-pt-list>‹ All templates</button><button type="button" class="gcpt-b" data-pt-x>Close</button></div>');
  try { o.querySelector('iframe').srcdoc = h; } catch (x) {}
  return o;
}
D.addEventListener('click', function(e){
  var t = e.target; if (!t || !t.closest) return;
  var b;
  if ((b = t.closest('[data-gcpt-open]'))) { e.preventDefault(); load().then(function(){ editor(); }); editor(); return; }
  if (!t.closest('.gcpt-ov')) return;
  if ((b = t.closest('[data-pt-edit]'))) { editor(b.getAttribute('data-pt-edit')); return; }
  if ((b = t.closest('[data-pt-prev]'))) { preview(b.getAttribute('data-pt-prev')); return; }
  if ((b = t.closest('[data-pt-list]'))) { editor(); return; }
  if ((b = t.closest('[data-pt-save]'))) {
    var o = b.closest('.gcpt-ov'), m = o.querySelector('[data-pt-msg]'); b.disabled = true; if (m) m.textContent = 'Saving…';
    save(b.getAttribute('data-pt-save'), o).then(function(ok){ b.disabled = false; if (m) { m.textContent = ok ? '✓ Saved — new PDFs use it.' : 'Saved on this computer — the cloud did not answer; press Save again with a signal.'; m.style.color = ok ? '#166534' : '#b42318'; } try { paintBuilder(); } catch (x) {} });
  }
}, true);

function start(){
  wrapGlobal('renderSlotTabs'); wrapGlobal('addNewSlot'); wrapGlobal('switchSlot');
  try { mountBuilder(); } catch (e) {}
  load().then(function(){ try { paintBuilder(); } catch (e) {} }, function(){});
}
later(start, 1200);
W._gcEstTpl = { list: list, get: get, forEst: forEst, designFor: designFor, wrap: wrap, html: html, linkFirst: linkFirst, onSave: onSave, chosen: chosen, editor: editor, preview: preview, users: users, defaultIds: defaultIds,
  defaultForPerson: defaultForPerson, mountBuilder: mountBuilder, paintBuilder: paintBuilder, optsHtml: optsHtml, load: load, isAdmin: isAdmin, PORTAL_TEXT: PORTAL_TEXT, BUILTIN: BUILTIN, linkOf: linkOf };
try { console.log('[GC] 📄 Estimate templates: GrayCo — Residential with the customer portal section (patch PORTALTPL) — _gcEstTpl'); } catch (e) {}
})();
