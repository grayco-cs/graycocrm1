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
   • patch ESTFLOW (owner 12/4: "all PMs should have the same stuff" + "Initial proposals now need to talk about portal.grayco-cs.com, and
     customers can sign in with their address"): the built-in template is "GrayCo — Residential" and is the default BY ROLE — every
     estimate made by a PM, estimator, office or admin user on a residential (not commercial) job of the template's company — never by a
     person's name. A saved record with its own "default for" users keeps working as before (a person's edit is permanent). The portal
     section also says "Sign in at portal.grayco-cs.com with your job address — your project is already there." (ADDR_TEXT), and the
     GrayCo standard proposal (and the 5-page proposal) get the same portal section with the job's link and QR (portalOnto).
   API: window._gcEstTpl = { list, get, forEst, designFor, wrap, html, linkFirst, onSave, chosen, editor, users, mountBuilder, portalOnto, roleOf } */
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
var ADDR_TEXT = 'Sign in at portal.grayco-cs.com with your job address — your project is already there.';   /* patch ESTFLOW */
var ROLES = ['pm', 'estimator', 'office', 'admin', 'owner'];   /* patch ESTFLOW: who the built-in default is for — by role */
var CLAUSE = 'Portal and documents: GrayCo will post this signed contract, every change order, invoices and receipts, the schedule, job photos and the warranty papers to your portal as the job goes. Paper copies are available from your project manager on request.';
/* patch ESTFLOW (owner 12/4: "commercial, mitigation, insurance — all the jobs are different"): one built-in template per job kind; an estimate
   picks the one of its job's type (kindOf), by role (every PM / estimator / office / admin the same). Their notes, exclusions, contract
   clauses and payment terms come from patch ESTFLOW's rules (tools/propterms.js — admin-editable data). */
function builtin(id, kind, name, title, resi){
  return { id: id, kind: kind, name: name, base: 'grayco', title: title, companyId: '', resi: resi,
    portal: { on: true, link: true, host: 'portal.grayco-cs.com', text: PORTAL_TEXT, clause: CLAUSE }, team: true, notes: [], exclusions: [], defaultFor: null, defaultRoles: ROLES.slice(), residential: kind === 'residential',
    since: '2026-12-01T06:00:00.000Z', builtin: true };
}
var BUILTIN = [builtin('grayco-resi-portal', 'residential', 'GrayCo — Residential', 'PROPOSAL & CONTRACT', true),
  builtin('grayco-roofing', 'roofing', 'GrayCo — Roofing', 'PROPOSAL & CONTRACT', true),   /* ROOFTPL */   /* owner 12/7: "a template for roofing specifically not just residential" — residential and commercial roof jobs */
  Object.assign(builtin('grayco-commercial', 'commercial', 'Commercial — GrayCo as subcontractor', 'PROPOSAL', false), { role: 'sub' }),   /* owner 12/4: GrayCo works for another GC */
  Object.assign(builtin('grayco-commercial-gc', 'commercial', 'Commercial — GrayCo as GC', 'PROPOSAL', false), { role: 'gc' }),   /* owner 12/4: GrayCo is the GC, contracted with the owner / client */
  builtin('grayco-mitigation', 'mitigation', 'GrayCo — Mitigation (water / fire / mold)', 'PROPOSAL & CONTRACT', true),
  builtin('grayco-insurance', 'insurance', 'GrayCo — Insurance restoration', 'PROPOSAL & CONTRACT', true),
  builtin('grayco-environmental', 'environmental', 'GrayCo — Environmental (lead / asbestos)', 'PROPOSAL & CONTRACT', true),
  builtin('grayco-newcon', 'newcon', 'GrayCo — New construction', 'PROPOSAL & CONTRACT', false)];
/* patch ESTFLOW (owner 12/4): on a commercial job, is GrayCo a SUB to another GC or the GC itself (direct to the owner)? From the job's own
   fields: its bid role (bidRole sub / prime, as the bid board sets it), its GC company (gc / gcName / generalContractor / gcCompany / the bid's
   dueToCompany) when that is not GrayCo, the customer record's type. Unclear → 'sub' (sure: false — the builder shows the PM a switch). */
function comRole(p, e){
  p = p || {}; e = e || {};
  var br = low(p.bidRole || e.bidRole); if (br === 'sub') return { role: 'sub', sure: true, why: 'bid role' }; if (br === 'prime' || br === 'gc') return { role: 'gc', sure: true, why: 'bid role' };
  var gc = [p.gc, p.gcName, p.generalContractor, p.gcCompany, p.dueToCompany].map(s).filter(function(x){ return x && !/^gray\s*co\b/i.test(x); })[0];
  if (gc) return { role: 'sub', sure: true, why: 'GC: ' + gc };
  var name = s(e.client || e.gc || p.client), c = arr(C().customers).filter(function(x){ return x && name && (low(x.name) === low(name) || low(x.company) === low(name)); })[0], ty = low(c && (c.type || c.customerType || c.category)) + ' ' + low(p.customerType || p.clientType);
  if (/\bgc\b|general contractor|contractor|builder/.test(ty)) return { role: 'sub', sure: true, why: 'customer is a GC' };
  if (/owner|property|commercial|client|homeowner|manag/.test(ty)) return { role: 'gc', sure: true, why: 'customer is the owner' };
  if (/construct|builders?\b|contracting|general contractor/i.test(name)) return { role: 'sub', sure: false, why: 'customer name' };
  return { role: 'sub', sure: false, why: 'unclear' };
}
/* the job's kind, from the CRM's own job types (the job's type first, then the estimate's 📐 Job type) */
function kindOf(p, e){
  var t = [p && p.type, p && p.jobType, p && p.jobTypeLabel, p && p.category, p && p.division].map(s).join(' ');
  var k = kindText(t, p);
  if (k) return k;
  return kindText(s(e && e.jobType), null) || 'residential';
}
var ROOF_JOB = /\broof|re-?roof|shingle/i;   /* ROOFTPL */   /* roof / roofing / re-roof / reroof / shingle job types */
/* ROOFTPL: a commercial job (its flag or its type words — the estimate's 📐 Job type too): a commercial roof job's proposal gets the commercial draws */
function comJob(p, e){ var t = [p && p.type, p && p.jobType, p && p.jobTypeLabel, p && p.category, p && p.division, e && e.jobType].map(s).join(' '); return !!(p && (p.isCommercial === true || p.commercial === true)) || /commercial|industrial|tenant|\bti\b|government|municipal|church|school|retail|warehouse|office build/i.test(t); }
var KIND_WORD = { residential: 'residential', roofing: 'roofing (residential and commercial)', commercial: 'commercial', mitigation: 'mitigation', insurance: 'insurance', environmental: 'environmental', newcon: 'new construction' };   /* ROOFTPL */
function kindText(t, p){
  if (/environ|asbestos|\blead\b|abatement/i.test(t)) return 'environmental';
  if (/mitigation|water damage|fire damage|\bmold\b|dry-?out/i.test(t)) return 'mitigation';
  if ((p && p.isInsurance === true) || /insurance|claim|restoration|storm/i.test(t)) return 'insurance';
  if (ROOF_JOB.test(t)) return 'roofing';   /* ROOFTPL: residential or commercial — before new construction / commercial / residential */
  if (/new construction/i.test(t)) return 'newcon';
  if ((p && (p.isCommercial === true || p.commercial === true)) || /commercial|industrial|tenant|\bti\b|government|municipal|church|school|retail|warehouse|office build/i.test(t)) return 'commercial';
  if (/resid|home|remodel|reno|kitchen|bath|roof|addition/i.test(t)) return 'residential';
  return '';
}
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
/* "default for": the user ids a saved template names (a person's edit — kept as it is); never set → BY ROLE (patch ESTFLOW: every PM,
   estimator, office and admin user — no names) */
function byRole(t){ return !Array.isArray(t.defaultFor); }
function rolesOf(t){ var r = arr(t.defaultRoles).map(low).filter(Boolean); return r.length ? r : ROLES; }
function defaultIds(t){ return byRole(t) ? [] : t.defaultFor.map(s).filter(Boolean); }
var ROLE_LABEL = { pm: 'project managers', estimator: 'estimators', office: 'the office', admin: 'admins', owner: 'owners' };
function defaultNames(t){ if (byRole(t)) return ['every ' + rolesOf(t).filter(function(r){ return r !== 'owner'; }).map(function(r){ return ROLE_LABEL[r] || r; }).join(', ').replace(/^(.*), /, '$1 and ') + ' (by role)'];
  return defaultIds(t).map(function(id){ var u = userById(id); return u ? s(u.name) : ''; }).filter(Boolean); }
/* a user's role key (the same words the server's notify profiles use: _lib/notifyprefs.js roleOf) */
function roleOf(u){
  u = u || {}; var t = [u.role, u.title, u.profile].map(s).join(' ');
  if (low(u.payType) === 'owner' || /^owner/i.test(s(u.role))) return 'owner';
  if (/^admin/i.test(s(u.role))) return 'admin';
  if (/estimat/i.test(t)) return 'estimator';
  if (/office|admin\s*assist|reception/i.test(t)) return 'office';
  if (/project\s*manager|\bpm\b|\bapm\b|superintendent/i.test(t)) return 'pm';
  return 'other';
}
function isResi(p, e){
  var g = ''; try { g = W.GCLegal && W.GCLegal.groupOf ? W.GCLegal.groupOf(p || e || {}) : ''; } catch (x) { g = ''; }
  if (g) return g !== 'commercial';
  return !/commercial|tenant|build-?out|government|bid/i.test(s((p && (p.type || p.jobType)) || (e && e.jobType)));
}
function proj(pid){ pid = s(pid); if (!pid) return null; return arr(C().projects).filter(function(p){ return p && s(p.id) === pid; })[0] || null; }
function jobOfEst(e){ if (!e) return null; return proj(e.pid || e.projectId || e.jobId) || arr(C().projects).filter(function(p){ return p && (s(p.estimateId) === s(e.id) || s(p._lastEstId) === s(e.id)); })[0] || null; }
function coOf(p){ try { return W._gcCo && p ? W._gcCo.ofJob(p) : 'construction'; } catch (e) { return 'construction'; } }
function firstAt(e){ return s(e.firstSavedAt || e.createdAt || e.created || e.savedAt || e.date); }
function peopleOf(e, p){
  return [e.estimator, e.estimatorName, e.estimatorEmail, e.by, e.createdBy, e.pm, e.pmName, e.pmEmail, p && p.pm, p && p.pmName, p && p.pmEmail, p && p.estimator].map(low).filter(Boolean);
}
function isFor(t, e, p){
  var who = peopleOf(e, p);
  if (byRole(t)) {   /* patch ESTFLOW: by role — the estimate's people (estimator / PM / the job's PM) that are users; nobody on file → a staff estimate all the same */
    if (t.kind) { if (t.kind !== kindOf(p, e)) return false; if (t.role && t.role !== comRole(p, e).role) return false; }   /* patch ESTFLOW: the job's kind */
    else if (t.residential !== false && !isResi(p, e)) return false;
    var R = rolesOf(t), us = arr(C().users).filter(function(u){ return u && (who.indexOf(low(u.name)) >= 0 || (u.email && who.indexOf(low(u.email)) >= 0)); });
    return !us.length || us.some(function(u){ return R.indexOf(roleOf(u)) >= 0; });
  }
  if (!who.length) return false;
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
  var my = personalFor(e, at); if (my) return my.t;   /* ROOFTPL:mydef */
  if (at >= '2026-12-14' && W._gcEstShape) {   /* patch ESTREVIEW (owner decision 6): homeowner jobs → GrayCo Residential, commercial / new construction → GrayCo standard */
    var _KL = list();   /* patch ESTKINDTERMS: decision 6 is the LAYOUT — the job kind's template (its own terms: bond, deductible / permit, license, dumpster) still wins */
    for (var _k = 0; _k < _KL.length; _k++) { var _kt = _KL[_k]; if (_kt && _kt.kind && at >= s(_kt.since || _kt.createdAt) && isFor(_kt, e, p)) return _kt; }
    var lay = W._gcEstShape.layoutFor(W._gcEstShape.keyOf(e.jobType) || W._gcEstShape.typeOfRec(p) || 'Residential');
    return lay === 'std' ? null : (get(lay) || null);
  }   /* the creator's own default ('std' → the GrayCo standard) */
  var L = list();
  for (var i = 0; i < L.length; i++) {
    var t = L[i];
    if (!(at >= s(t.since || t.createdAt))) continue;   /* estimates made before the template began are never changed */
    if (t.companyId && !t.kind && coOf(p) !== t.companyId) continue;   /* patch ESTFLOW: the kind templates are for every company */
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
function linkOf(p){ if (!p || p.portalOff) return ''; var u = s(p.portalUrl); if (!LINK.test(u)) u = s(S.made[p.id]); return LINK.test(u) ? custLink(u) : ''; }
/* patch ESTFLOW: what the customer sees is always the portal's own address (a stored crm…/portal.html#t= link is printed as portal.grayco-cs.com/#t=) */
function custLink(u){ return W._gcCustLink ? W._gcCustLink(u) : String(u || '').replace(/^https:\/\/[^\/\s]+\/(?:portal\.html)?(#[tg]=)/, 'https://portal.grayco-cs.com/$1'); }
function linkFirst(e, pid){
  try {
    var p = proj(pid) || jobOfEst(e); if (!p) return null;
    var t = forEst(e) || BUILTIN[0]; if (!(t.portal && t.portal.on !== false && t.portal.link !== false)) return null;   /* patch ESTFLOW: the standard proposal has the link + QR too */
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
    address: addr, license: s(c.license) || (W._gcPropTerms && W._gcPropTerms.licenseFor ? W._gcPropTerms.licenseFor(p) : '') || s(B.licenses),   /* patch ESTFLOW: the license of the job's state when the admin list has it */
    review: s(B.reviewUrl), web: s(B.web) || 'https://grayco-cs.com' };
}
function person(name){ var n = low(name); if (!n) return null; return arr(C().users).filter(function(u){ return u && (low(u.name) === n || low(u.email) === n); })[0] || null; }
function teamHtml(e, p){
  var co = coInfo(p), est = s(e.estimator || e.by), pm = s(p && p.pm), rows = [];
  var who = function(label, n){ var u = person(n), ph = s(u && (u.phone || u.cell)).replace(/\D/g, ''); return '<div><b>' + label + ':</b> ' + esc(s(u && u.name) || n) + (ph.length >= 10 ? ' · (' + ph.slice(-10, -7) + ') ' + ph.slice(-7, -4) + '-' + ph.slice(-4) : '') + (u && /@grayco-cs\.com$/i.test(s(u.email)) ? ' · ' + esc(low(u.email)) : '') + '</div>'; };
  /* patch PROPROLE (owner 12/23): what the person who made it is, by role */
  var pe = person(est), pp = person(pm), same = !!est && !!pm && (low(pm) === low(est) || (!!pe && pe === pp)), ro = low(s(pe && pe.role) + ' ' + s(pe && pe.profile)), isPm = same || (/project manager|\bpm\b/.test(ro) && !/estimat/.test(ro));
  if (est) rows.push(who(!isPm ? 'Your estimator' : pm && !same ? 'Prepared by' : 'Your project manager', est)); if (pm && !same) rows.push(who('Your project manager', pm));
  rows.push('<div><b>Office:</b> ' + esc(co.phone) + ' · ' + esc(co.email) + (co.address ? ' · ' + esc(co.address) : '') + '</div>');
  if (co.license) rows.push('<div><b>Licensed:</b> ' + esc(co.license) + '</div>');
  /* patch ESTFLOW: the Google review link has its own block with its QR (reviewHtml) — not repeated here */
  return '<div class="gc-tplteam" data-gc-tpl-team="1" style="margin:14px 0 6px;padding:8px 12px;border:1px solid #d6d3d1;border-radius:6px;font-size:9.5pt;line-height:1.5;page-break-inside:avoid;break-inside:avoid">' +
    '<div style="font-weight:700;text-transform:uppercase;letter-spacing:.03em;font-size:10pt;margin-bottom:3px">Your GrayCo team</div>' + rows.join('') + '</div>';
}
/* patch ESTFLOW (owner 12/4, v4.1): two small cards side by side near the signatures, left-aligned, about 2.4 in wide each (thin light
   border, rounded corners): a QR (both exactly the same size, crisp SVG with a quiet zone) and two short lines to its right —
   "Your GrayCo portal" / "portal.grayco-cs.com — sign in with your job address" and "Review us on Google" / "Scan to leave a review".
   The QR carries the job's own link; the long link is not printed. No review link for the company → the portal card only, the same
   size. The portal / documents clause is with the other clauses (clauseHtml). */
var STRIP_TEXT = 'portal.grayco-cs.com — sign in with your job address';
var REVIEW_TEXT = 'Scan to leave a review';
var PORTAL_HOME = 'https://portal.grayco-cs.com/';
/* one QR as a crisp SVG (data URI): one path of square modules, a 4-module quiet zone, crispEdges */
function qrSvgUri(q){
  var n = q.getModuleCount(), m = 4, d = '';
  for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + m) + ' ' + (r + m) + 'h1v1h-1z';
  var w = n + m * 2, svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + w + '" width="' + (w * 8) + '" height="' + (w * 8) + '" shape-rendering="crispEdges"><rect width="' + w + '" height="' + w + '" fill="#fff"/><path fill="#000" d="' + d + '"/></svg>';
  return 'data:image/svg+xml;base64,' + W.btoa(svg);
}
/* the QR codes of one strip: the same rendering call, the same QR version (module count) and the same size for all */
function qrSet(urls){
  var out = urls.map(function(){ return ''; });
  try {
    if (typeof W.__gcQr !== 'function') return out;
    var ty = 1;
    urls.forEach(function(u){ if (!u) return; var q = W.__gcQr(0, 'M'); q.addData(u); q.make(); ty = Math.max(ty, Math.round((q.getModuleCount() - 17) / 4)); });
    out = urls.map(function(u){ if (!u) return ''; var q = W.__gcQr(ty, 'M'); q.addData(u); q.make(); return qrSvgUri(q); });
  } catch (e) { warn(e); }
  return out;
}
var QR_CARD = 'box-sizing:border-box;display:flex;align-items:center;gap:8px;width:2.4in;max-width:100%;padding:5px 8px 5px 5px;border:1px solid #e5e7eb;border-radius:8px;background:#fff;page-break-inside:avoid;break-inside:avoid';
var QR_IMG = 'width:0.78in;height:0.78in;flex:0 0 0.78in;display:block';
var QR_TXT = 'font-size:8pt;line-height:1.3;color:#374151;min-width:0';
function qrCell(src, kind, alt, label, line){
  if (!src) return '';
  return '<div data-gc-qr-cell="' + kind + '" style="' + QR_CARD + '"><img ' + (kind === 'portal' ? 'data-gc-tpl-qr="1"' : 'data-gc-review-qr="1"') + ' src="' + src + '" alt="' + esc(alt) + '" width="75" height="75" style="' + QR_IMG + '">' +
    '<div style="' + QR_TXT + '"><div data-gc-qr-label="' + kind + '" style="font-weight:700;font-size:9pt;color:#111827">' + esc(label) + '</div><div' + (kind === 'portal' ? ' data-gc-tpl-addr="1"' : '') + '>' + esc(line) + '</div></div></div>';
}
function stripHtml(url, rev, text){
  var q = qrSet([url || PORTAL_HOME, rev]);
  return '<div class="gc-tplstrip" data-gc-tpl-portal="1"' + (rev ? ' data-gc-review="1"' : '') + (url ? '' : ' data-gc-tpl-nolink="1"') + ' style="box-sizing:border-box;display:flex;flex-wrap:wrap;justify-content:flex-start;gap:8px;margin:10px 0 6px;page-break-inside:avoid;break-inside:avoid">' +
    qrCell(q[0], 'portal', 'QR code for your GrayCo portal', 'Your GrayCo portal', text || STRIP_TEXT) + qrCell(q[1], 'review', 'QR code to review GrayCo on Google', 'Review us on Google', REVIEW_TEXT) + '</div>';
}
function clauseHtml(t){ var P = (t && t.portal) || {}; return s(P.clause) ? '<div class="small" style="margin-top:8px" data-gc-tpl-clause="1">' + esc(P.clause) + '</div>' : ''; }
function portalHtml(t, e, p, url){
  var P = t.portal || {}, text = s(P.text) && s(P.text) !== PORTAL_TEXT && s(P.text).length <= 70 ? s(P.text) : STRIP_TEXT;   /* an admin's own SHORT line wins (the card has room for one) */
  return stripHtml(P.link !== false ? url : '', reviewFor(p), text);
}
/* patch ESTFLOW (owner 12/4): "⭐ Review us on Google" — the job's company's own Google review link + its QR, next to (never inside) the portal
   section, each QR labelled. No link for the company → no block (the builder tells staff to add one). */
function reviewFor(p){
  var co = coOf(p), u = '';
  try {
    if (co && co !== 'construction') { var c = W._gcCo && W._gcCo.get ? W._gcCo.get(co) || {} : {}, m = c.marketing && typeof c.marketing === 'object' ? c.marketing : {}; u = s((m.accounts || {}).reviewLink) || s(c.reviewLink); }
    else {
      var X = W._gcMktExt, cf = {}; try { cf = X && X.MK && X.MK.get ? X.MK.get('cfg', 'main') || {} : {}; } catch (e) {}
      var ls = ''; try { ls = localStorage.getItem('gc_google_review_url') || ''; } catch (e) {}
      var B = W.GC_BRAND || {}; u = s(cf.reviewLink) || s(W._GOOGLE_REVIEW_LINK) || s(ls) || s(B.reviewUrl) || s(B.reviewLink);
    }
  } catch (x) { u = ''; }
  if (!/^https:\/\/[^\s"'<>]+$/.test(u)) return '';
  if (/^https:\/\/([a-z0-9-]+\.)*grayco-cs\.com\//i.test(u) && !/utm_source=/.test(u)) u += (u.indexOf('?') >= 0 ? '&' : '?') + 'utm_source=paperwork&utm_medium=qr&utm_campaign=review';   /* our own site: counted like the marketing links */
  return u;
}
function reviewHtml(p){
  var u = reviewFor(p); if (!u) return '';
  var q = qrSet([u]);
  return '<div class="gc-tplstrip" data-gc-review="1" style="box-sizing:border-box;display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 6px;page-break-inside:avoid;break-inside:avoid">' + qrCell(q[0], 'review', 'QR code to review GrayCo on Google', 'Review us on Google', REVIEW_TEXT) + '</div>';
}

function liList(a){ return arr(a).map(s).filter(Boolean).map(function(x){ return '<li>' + esc(x) + '</li>'; }).join(''); }
/* patch ESTFLOW: the GrayCo standard proposal (and the 5-page one) — the same portal section, the job's link and QR, above the signatures */
function portalOnto(html, e){
  html = String(html || ''); if (!html || html.indexOf('data-gc-tpl-portal') >= 0) return html;
  e = e || {}; var p = jobOfEst(e); if (p && p.portalOff) return html;
  var sec = clauseHtml(BUILTIN[0]) + portalHtml(BUILTIN[0], e, p, linkOf(p)).replace('data-gc-tpl-portal="1"', 'data-gc-tpl-portal="1" data-gc-std-portal="1"');
  var box = /<div class="gc-portal-box"[^>]*>[\s\S]*?<\/div>/;
  if (box.test(html)) html = html.replace(box, '');
  sec = '<!--gc-std-portal-->' + sec + '<!--/gc-std-portal-->';   /* patch PROPFIX */
  var at = html.indexOf('<div class="sig">'); if (at < 0) at = html.search(/<\/body>/i);
  return at < 0 ? html + sec : html.slice(0, at) + sec + html.slice(at);
}
/* patch PROPFIX: the party name by job type on every path (a template's notes come back with the GC wording) */
function wrap(html, e, id){ var h = wrap0(html, e, id); try { if (W._gcPartyWords) h = W._gcPartyWords(h, e || {}); } catch (x) { warn(x); } return h; }
function wrap0(html, e, id){
  html = String(html || ''); if (!html) return html;
  var PT = W._gcPropTerms; if (PT && PT.frozen(e || {})) return html;   /* patch ESTFLOW: a proposal already sent stays exactly as it was */
  var t0 = s(id) === 'std' ? null : (id ? get(id) : forEst(e));
  try { if (PT) html = PT.apply(html, e || {}, t0 ? t0.id : 'std'); } catch (x) { warn(x); }   /* patch ESTFLOW: the job's notes / exclusions / terms / lines */
  if (s(id) === 'std') return portalOnto(html, e);
  var t = t0; if (!t) return portalOnto(html, e);
  e = e || {};
  var p = jobOfEst(e), url = linkOf(p);
  if (s(t.title)) html = html.replace('<div class="ptitle">PROPOSAL</div>', '<div class="ptitle">' + esc(t.title) + '</div>').replace(/<title>GrayCo Proposal/, '<title>GrayCo ' + esc(t.title));
  if (t.resi !== false) html = html.replace(/\(GrayCo Construction Services, LLC &(amp;)? GC\/Ownership\)/g, '(GrayCo Construction Services, LLC &amp; the Owner)').replace(/a representative of GC\/Ownership/g, 'the Owner').replace(/GC\/Ownership/g, 'the Owner').replace(/the GC\/owner/g, 'the Owner').replace(/GC\/owner/g, 'the Owner');
  if (!PT && arr(t.notes).length) html = html.replace(/<h2>Notes:<\/h2>\s*<ul class="notes small">[\s\S]*?<\/ul>/, '<h2>Notes:</h2><ul class="notes small">' + liList(t.notes) + '</ul>');
  if (!PT && arr(t.exclusions).length) html = html.replace(/<h2>Exclusions:<\/h2>\s*<ul class="notes small">[\s\S]*?<\/ul>/, '<h2>Exclusions:</h2><ul class="notes small">' + liList(t.exclusions) + '</ul>');
  var add = (t.portal && t.portal.on !== false ? clauseHtml(t) : '') + (t.team !== false ? teamHtml(e, p) : '') + (t.portal && t.portal.on !== false ? portalHtml(t, e, p, url) : '');
  if (t.portal && t.portal.on !== false) html = html.replace(/<!--gc-std-portal-->[\s\S]*?<!--\/gc-std-portal-->/, '');   /* patch PROPFIX: the base proposal's standard strip → this template's own */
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
  var tid = id || (forEst(e) || {}).id || BUILTIN[0].id;
  /* patch ESTFLOW: the CRM's proposal wrapped ONCE with this template (the 'std' choice already carries the standard portal strip) */
  try { if (W._gcEstin && W._gcEstin.proposalHtml) return W._gcEstin.proposalHtml(e, { tpl: tid }); } catch (x) { warn(x); }
  var base = ''; try { base = W._gcBuildGrayCoProposal ? W._gcBuildGrayCoProposal(e) : ''; } catch (x) { warn(x); }
  return wrap(base, e, tid);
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
  for (var j = 0; j < L.length; j++) if (byRole(L[j]) && !L[j].kind && rolesOf(L[j]).indexOf(roleOf(u)) >= 0) return L[j];   /* patch ESTFLOW: by role (the job-kind templates are picked automatically by the job's type) */
  return null;
}

/* ROOFTPL:mydef (owner 12/7: "Each PM can do their own default in the estimate cuz some do more roofs or more commercial etc."): a person's OWN
   default template, set by themselves only (📐 Estimate Builder → ☆ Make this my default), kept per user id in gc_kv gc_estimate_templates
   .personal[userId] = { tpl, at, hist: [{ tpl, at }] } (tpl '' = none, 'std' = the GrayCo standard). A NEW estimate: its own saved choice >
   its creator's default as it was when the estimate began (estimates made before keep theirs) > the job-kind default. A deleted template →
   the job-kind default. By user id and role — never a name in the code. */
var MY_ROLES = ['pm', 'estimator', 'office', 'admin', 'owner'];
function personalMap(){ var sv = S.saved || lsGet('gc_esttpl_v1') || {}; return sv.personal && typeof sv.personal === 'object' ? sv.personal : {}; }
function myHist(uid){ var r = personalMap()[s(uid)]; if (!r || typeof r !== 'object') return []; var h = arr(r.hist).filter(function(x){ return x && s(x.at); }); return h.length ? h : (s(r.at) ? [{ tpl: s(r.tpl), at: s(r.at) }] : []); }
function resolveMine(id){ id = s(id); if (!id) return null; if (id === 'std') return { id: 'std', t: null }; var t = get(id); return t ? { id: id, t: t } : null; }
function personalNow(uid){ var r = personalMap()[s(uid)]; return r && typeof r === 'object' ? resolveMine(r.tpl) : null; }
function personalAt(uid, at){ var pick = null; myHist(uid).forEach(function(x){ if (s(x.at) <= at && (!pick || s(x.at) >= s(pick.at))) pick = x; }); return pick ? resolveMine(pick.tpl) : null; }
function creatorOf(e){
  var c = [e.createdBy, e.by, e.estimator, e.estimatorEmail, e.estimatorName].map(low).filter(Boolean);
  for (var i = 0; i < c.length; i++) { var u = arr(C().users).filter(function(x){ return x && x.id && (low(x.name) === c[i] || (x.email && low(x.email) === c[i])); })[0]; if (u) return u; }
  return null;
}
function personalFor(e, at){ var u = creatorOf(e); return u ? personalAt(u.id, at) : null; }
function canMine(u){ u = u || myUser(); if (!u || !u.id) return false; if (isAdmin()) return true; return MY_ROLES.indexOf(roleOf(u)) >= 0; }
/* set / clear MY default (only mine); the templates list and everyone else's defaults are kept as they are */
function setMine(tplId){
  var u = myUser(); tplId = s(tplId); if (!canMine(u) || (tplId && !resolveMine(tplId))) return Promise.resolve(false);
  return kvRead(KEY).then(function(cur){
    if (cur === undefined) return false;   /* not reachable: nothing is overwritten */
    var base = cur && typeof cur === 'object' ? cur : {}, P = Object.assign({}, base.personal && typeof base.personal === 'object' ? base.personal : {}), old = P[u.id] && typeof P[u.id] === 'object' ? P[u.id] : {}, at = nowIso();
    P[u.id] = { tpl: tplId, at: at, hist: arr(old.hist).concat([{ tpl: tplId, at: at }]).slice(-20) };
    var val = Object.assign({}, base, { list: arr(base.list), v: 1, personal: P });
    S.saved = val; lsSet('gc_esttpl_v1', val);
    return kvWrite(KEY, val);
  });
}
/* a NEW estimate in the builder: my own default, else the estimator's / by role (as before) */
function newDefault(name){ var u = myUser(), m = u ? personalNow(u.id) : null; if (m) return m.id; var t = defaultForPerson(name); return t ? t.id : ''; }
function paintMine(){
  var b = D.getElementById('ej-ptpl-my'), sel = D.getElementById('ej-ptpl'); if (!b || !sel) return;
  var u = myUser(), cur = s(sel.value), m = u ? personalNow(u.id) : null, mine = !!(m && m.id === cur), show = canMine(u) && !!cur;
  b.style.display = show ? '' : 'none'; b.textContent = mine ? '★ My default' : '☆ Make this my default'; b.setAttribute('aria-pressed', mine ? 'true' : 'false');
  b.title = mine ? 'Your new estimates start with this template (only yours) — tap to stop' : 'Start your new estimates with this template (only yours)';
}
function personalCard(){
  if (!isAdmin()) return '';
  var rows = users().map(function(u){ var m = personalNow(u.id); return m ? '<li data-pt-mine="' + esc(u.id) + '">' + esc(u.name) + ' — ' + esc(m.id === 'std' ? 'GrayCo standard proposal' : m.t.name) + '</li>' : ''; }).join('');
  return '<div class="gcpt-card" data-pt-mine-list="1"><b>Personal defaults</b><span class="gcpt-note">Each person sets their own (📐 Estimate Builder → ☆ Make this my default); their new estimates start with it. ' + (rows ? '' : 'Nobody has one yet — the job type picks the template.') + '</span>' + (rows ? '<ul style="margin:6px 0 0 18px;padding:0;font-size:13px">' + rows + '</ul>' : '') + '</div>';
}
/* ── 📐 Estimate Builder: "📄 Proposal template" ── */
function optsHtml(cur, autoLabel){
  var o = '<option value=""' + (!cur ? ' selected' : '') + '>' + esc(autoLabel || 'Automatic (by the job\'s type)') + '</option><option value="std"' + (cur === 'std' ? ' selected' : '') + '>GrayCo standard proposal</option>';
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
      else { var f = D.getElementById('ej-est'); sl.proposalTemplate = newDefault(f && f.value); sl._ptplAuto = true; }   /* ROOFTPL:mydef */
    }
    cur = s(sl.proposalTemplate);
  }
  var _h = optsHtml(cur); if (sel.__gcH !== _h || sel.options.length < 2) { sel.innerHTML = _h; sel.__gcH = _h; }   /* patch ESTLAG: only when the list changed */
  if (sel.value !== cur) sel.value = cur;
  paintMine();   /* ROOFTPL:mydef */
}
function mountBuilder(){
  var est = D.getElementById('ej-est'); if (!est) return false;
  if (!D.getElementById('ej-ptpl')) {
    var host = est.parentNode, box = D.createElement('div'); box.className = 'gc-ptpl-f'; box.setAttribute('data-gc-keep', '1');
    box.innerHTML = '<label for="ej-ptpl" style="display:block;font-size:11px;font-weight:700;color:#4b5563;margin:6px 0 3px">📄 Proposal template</label><select id="ej-ptpl" style="width:100%;max-width:100%;box-sizing:border-box;min-height:40px;padding:6px 8px;border:1px solid #d1d5db;border-radius:8px;background:#fff;color:#111827;font-size:14px"></select>' +
      '<button type="button" id="ej-ptpl-my" aria-pressed="false" style="display:none;margin-top:6px;min-height:36px;padding:6px 10px;border:1px solid #d1d5db;border-radius:8px;background:#fff;color:#92400e;font:700 13px Inter,Arial,sans-serif;cursor:pointer">☆ Make this my default</button>';   /* ROOFTPL:mydef */
    if (host && host.parentNode) host.parentNode.insertBefore(box, host.nextSibling); else return false;
    var sel = box.querySelector('select');
    sel.addEventListener('change', function(){ var sl = slot(); if (sl) { sl.proposalTemplate = s(sel.value); sl._ptplAuto = false; } paintMine(); });
    var my = box.querySelector('#ej-ptpl-my');   /* ROOFTPL:mydef: ☆ / ★ — my own default (only mine) */
    my.addEventListener('click', function(){ var cur = s(sel.value), u = myUser(), m = u ? personalNow(u.id) : null; if (!cur) return; my.disabled = true;
      setMine(m && m.id === cur ? '' : cur).then(function(){ my.disabled = false; paintMine(); }, function(){ my.disabled = false; paintMine(); }); });
    est.addEventListener('change', function(){ var sl = slot(); if (sl && sl._ptplAuto && !sl._savedEstId) { sl.proposalTemplate = newDefault(est.value); paintBuilder(); } });   /* ROOFTPL:mydef */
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
      personalCard() +   /* ROOFTPL:mydef */
      L.map(function(t){ var n = defaultNames(t); return '<div class="gcpt-card" data-pt-card="' + esc(t.id) + '"><b>' + esc(t.name) + '</b><span class="gcpt-note">' + (n.length ? 'Default for ' + esc(n.join(', ')) + '' : 'No default person — anyone can pick it') + ' · ' + (t.portal && t.portal.on !== false ? 'portal sign-in section + the job\'s link / QR' : 'no portal section') + '</span>' +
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
    '<label class="gcpt-ck"><input type="checkbox" id="gcpt-byrole"' + (byRole(t) ? ' checked' : '') + '> Default for every project manager, estimator, office and admin user on ' + esc(KIND_WORD[t.kind] || 'residential') /* ROOFTPL */ + ' jobs (by role — nobody needs to be ticked below)</label>' +
    '<label>Or only for these people (ticking someone turns "by role" off)</label><div class="gcpt-users">' +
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
    defaultFor: (function(){ var ids = Array.prototype.filter.call(o.querySelectorAll('[data-pt-user]'), function(c){ return c.checked; }).map(function(c){ return c.getAttribute('data-pt-user'); }); return ids.length || !v('#gcpt-byrole') ? ids : null; })(),   /* patch ESTFLOW: none ticked + "by role" → by role */
    defaultRoles: rolesOf(t), residential: t.residential !== false,
    since: t.since || nowIso(), base: 'grayco', editedBy: meName(), editedAt: nowIso(), _fe: nowIso() };
  return kvRead(KEY).then(function(cur){
    var l = arr(cur && cur.list).filter(function(x){ return x && x.id !== rec.id; }); l.push(rec);
    var val = { list: l, v: 1, updatedAt: nowIso(), by: meName(), personal: (cur && cur.personal) || (S.saved && S.saved.personal) || {} };   /* ROOFTPL:mydef: everyone's own defaults kept */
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
  defaultForPerson: defaultForPerson, mountBuilder: mountBuilder, paintBuilder: paintBuilder, optsHtml: optsHtml, load: load, isAdmin: isAdmin, PORTAL_TEXT: PORTAL_TEXT, BUILTIN: BUILTIN, linkOf: linkOf,
  portalOnto: portalOnto, roleOf: roleOf, byRole: byRole, ADDR_TEXT: ADDR_TEXT, qrData: qrData, comRole: comRole, qrSet: qrSet, STRIP_TEXT: STRIP_TEXT, kindOf: kindOf, comJob: comJob /* ROOFTPL */, mine: { now: personalNow, at: personalAt, set: setMine, can: canMine, creatorOf: creatorOf, newDefault: newDefault } /* ROOFTPL:mydef */, reviewFor: reviewFor, reviewHtml: reviewHtml, jobOfEst: jobOfEst, coOf: coOf };   /* patch ESTFLOW */
try { console.log('[GC] 📄 Estimate templates: GrayCo — Residential with the customer portal section (patch PORTALTPL) — _gcEstTpl'); } catch (e) {}
})();
