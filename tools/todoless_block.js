/* __GC_PATCH_TODOLESS__ — the To-Do holds important things only (owner 12/28: "important stuff only", "way too many todos",
   "never this disclosure rider", "our pms dont need busy work just have the option to have the busy work but its never required or
   notified unless they want it"). tools/patch_TODOLESS.py; word for word here; tools/tests/test_TODOLESS.mjs, test_TODOLESS_fn.mjs.
   why(r) says why a To-Do row is NOT shown: 'sug' = only suggested (scope of work, schedule of values, COI request, walkthrough,
   finish photos, closeout checklist, verify costs, unsorted papers …: a person can turn these on for himself), 'never' = a state
   disclosure rider, on any job; 'twice' = another row says the same; 'over' = the job is finished and it is not about money, a
   person waiting or a paper the law asks for. '' = it stays.
   A paper makes a To-Do when the rule holds the job for it (🔒), when a law is cited for it (lead, asbestos, HUD, lien notice), when a
   person put it on that one job, or when the job is public work (the CRM's own Davis-Bacon test). Saved rows of the other kinds are
   closed once with "Not needed any more", kept in the archive (↩ Restore brings one back and it stays). Nothing is deleted, nothing is
   sent, no timers. */
(function(){
'use strict';
if (window._gcTodoLess) return;
var W = window, D = document, WHY = 'Not needed any more', OVER = 'The job is finished';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function projOf(pid){ pid = s(pid); return pid ? arr(W._crm && W._crm.projects).filter(function(p){ return s(p.id) === pid; })[0] || null : null; }
function rider(x){ return !!x && (/^gcb_rider_/.test(s(x.doc) || s(x.k)) || /home improvement disclosure|disclosure rider/i.test(s(x.label) + ' ' + (typeof x === 'string' ? x : ''))); }
/* public work = the CRM's own Davis-Bacon test; 'ask' = public, but the job was here before the payroll papers were (a person's "off" wins) */
function publicJob(p){ try { var V = W._gcDavis; if (!p || !V) return false; if (V.on && V.on(p)) return true; return !!(V.stateOf && (V.stateOf(p) || {}).by === 'ask'); } catch (e) { return false; } }
function cited(x){ var c = s(x && x.cite); if (!c) try { c = s((W._gcEpaHudCore && W._gcEpaHudCore.meta && W._gcEpaHudCore.meta(x) || {}).cite); } catch (e) {} return !!c; }
/* must this paper be on the To-Do of this job? */
function mustPaper(p, x){
  if (!x || rider(x)) return false;
  if (x.gate || x.hold || x.xr || x.la || x.ep || cited(x)) return true;
  if (s(x.doc) === 'gcb_contract') return false;   /* the "Upload the signed contract" row says it */
  if (p && obj(obj(p.jobDocs).olderOn).on) return true;   /* an admin turned this job's papers back on by hand (↩ Turn them back on): he wants them */
  return publicJob(p);
}
/* what kind of job: 'co' (commercial / a company or public customer), 'home', '' = not known. No type and a company as the customer is
   never taken for a home. */
var CO_NAME = /\b(llc|l\.l\.c|inc|incorporated|corp|corporation|company|ltd|lp|llp|pllc|church|ministries|school|academy|university|college|city of|county|housing authority|properties|realty|management|holdings|partners|enterprises|associates|group|laundry|laundromat|cleaners|restaurant|hotel|motel|apartments|clinic|hospital|bank|contractors?|construction|builders|services|foundation|association|hoa)\b/i;
function custOf(p){ var L = arr(W._crm && W._crm.customers), id = s(p.customerId || p.custId || p.clientId), nm = low(p.client || p.customer || p.customerName); return L.filter(function(c){ return id && s(c.id) === id; })[0] || L.filter(function(c){ return nm && low(c.name) === nm; })[0] || null; }
function side(p){
  if (!p) return ''; var T = [p.type, p.jobType, p.workType, p.category].map(s).join(' | ');
  if (p.isCommercial === true || p.gcJob === true || /^(commercial|industrial)/i.test(s(p.sector)) || /commercial|industrial|tenant|government|municipal|school/i.test(T) || publicJob(p)) return 'co';
  if (p.isCommercial === false || /^residential/i.test(s(p.sector)) || /residential|homeowner|whole-home|kitchen|bath|addition/i.test(T)) return 'home';
  var c = custOf(p), ct = low(c && (c.type || c.customerType || c.kind));
  if (/commercial|business|\bgc\b|contractor|developer|propert|government|church|school/.test(ct)) return 'co';
  if (/homeowner|residential|individual/.test(ct)) return 'home';
  return CO_NAME.test(s(p.client || p.customer || p.customerName)) ? 'co' : '';
}
/* papers that belong to the other kind of job are not even suggested (worked out when shown; the job's saved list is not touched) */
function fits(p, x){
  var d = s(x && x.doc), k = side(p);
  if (rider(x) || d === 'gcb_selections') return k !== 'co';
  if (d === 'gcb_sov' || d === 'gcb_coi_request') return k === 'co' || arr(p && p.payApps).length > 0;
  return true;
}
function isOver(p){ return !!p && (p.archived === true || p.deleted === true || /complete|closed|close.?out|finished|warrant|paid in full|lost|cancel|dead|archiv/i.test(s(p.status))); }
/* the job's contract is signed (the CRM's own test: a signed proposal or estimate counts), so nothing is to upload */
function signed(p){ try { var R = W._gcSetupReq; return !!(R && R.contractSigned && R.contractSigned(p).signed); } catch (e) { return false; } }
function isActive(p){ return !!p && !isOver(p) && !/\bbid|lead|estimat|proposal|prospect|quote|pending/i.test(s(p.status).replace(/bid won/i, '')); }
function paperId(t){ var m = /^EPAHUD_(ESC_)?(.+)$/.exec(s(t && t.id)); return m ? { esc: !!m[1], rest: m[2] } : null; }
function paperOf(t, p){
  var m = paperId(t); if (!m || !p) return null; var k = m.rest.slice(s(p.id).length + 1), L = arr(obj(p.jobDocs).items);
  if (!L.length) try { L = arr(W._gcJobDocs && W._gcJobDocs.want && W._gcJobDocs.want(p).items); } catch (e) {}
  return L.filter(function(x){ return s(x.k) === k; })[0] || { k: k, doc: /^gcb_/.test(k) ? k : '', label: s(t.label) };
}
function byHand(t){ return /^(quick|mention|nudge|given|admin_seed)$/.test(s(t.kind)) || !!t.self || !!t.reassignedBy || !!t.restored; }
var OM = [[/^Closeout checklist missing\b/i, 'sug'], [/^Verify all costs on\b/i, 'sug'], [/^Job missing a PO\b/i, 'sug'], [/^\d+ unfiled document/i, 'sug'],
  [/^\d+ schedule item\(s\) not tied/i, 'sug'], [/^\d+ job\(s\) missing customer email/i, 'sug'], [/^Post today.s ad\b/i, 'sug'], [/^Import (the latest credit-card statement|this week.s checks)/i, 'twice']];   /* the weekly close lists both */
function why(r, proj){
  if (!r) return ''; var t = r.rec || null, id = s(t && t.id), T = s(r.title), thing = s(r.thing), m;
  if (r.sug) return '';
  if (t && byHand(t)) return '';
  if ((m = /^(?:contract|info|bill|scope|po)\|(.+)$/.exec(thing))) m = m[1];
  var pid = s(r.pid) || s(t && t.pid) || s(m), p = (proj && pid ? proj(pid) : null) || projOf(pid);
  if (t && (s(t.kind) === 'epahud' || paperId(t))) {
    if (pid && !p && !rider({ label: s(t.label) })) return '';   /* the job is not on this computer (yet) */
    var x = paperOf(t, p); if (rider(x) || rider({ label: s(t.label) })) return 'never';
    if (p ? mustPaper(p, x) : /required by/i.test(s(t.label))) return '';
    return paperId(t) && paperId(t).esc ? 'never' : 'sug';
  }
  if (t && (/^(finish_photos|doc_unsorted|doc_needs_job)$/.test(s(t.kind)) || /^(FINISHPHOTO_|DOCU_|maint_offer_|checkup11_)/.test(id))) return 'sug';
  if (!t) for (var i = 0; i < OM.length; i++) if (OM[i][0].test(T)) return OM[i][1];
  if (/^contract\|/.test(thing)) { if (p && signed(p)) return 'has'; return isActive(p) || !p ? '' : 'over'; }
  if (/^info\|/.test(thing) && !(/phone/i.test(T) && /e-?mail/i.test(T))) return 'sug';
  if (isOver(p) && /^(jobs|setup)$/.test(s(r.cat)) && !(t && /^(ENVDOCS_|JOBDOCS_ENV_|portal_|cust_|warranty48_|JOBDONE_)/.test(id)) && !/^(bill|ar|draft|final)\|/.test(thing)) return 'over';
  return '';
}
function on(k){ try { return !!(W._gcTodoExtras && W._gcTodoExtras.on(k)); } catch (e) { return false; } }
/* what the list shows; "sug" ones come back for a person who turned them on, marked so they are not counted unless he asked for that too */
function filter(raw, proj){
  var yes = on('papers'), ring = on('papersme'), out = [], both = raw.some(function(r){ return r && r.rec && s(r.rec.id) === 'JOBCONTACT' && !r.rec.done; }), setup = {}, bill = raw.some(function(r){ return r && r.roll === 'submatch'; });
  raw.forEach(function(r){ var t = r && r.rec; if (t && t.setupTo && !t.done && !t.archived && !t.deleted && /signed contract/i.test(s(t.label))) setup[s(t.pid)] = 1; });
  raw.forEach(function(r){
    var w = why(r, proj); if (!w && /^contract\|/.test(s(r.thing)) && setup[s(r.thing).slice(9)]) w = 'twice';   /* "Finish job setup: … missing: signed contract" says it */
    if (!w && bill && !r.rec && /^Sub invoice has no job\b/i.test(s(r.title))) w = 'twice';   /* "Which job is this bill for?" says it */
    if (!w && both && /^info\|/.test(s(r.thing))) w = 'twice';
    if (!w) { out.push(r); return; }
    if (w === 'sug' && yes) { r.sug = true; r.ring = ring; out.push(r); }
  });
  /* one row per paper: the office's row and the PM's row for the same one */
  var esc = {}; out.forEach(function(r){ var m = r.rec && paperId(r.rec); if (m && m.esc) esc[m.rest] = 1; });
  return out.filter(function(r){ var m = r.rec && paperId(r.rec); return !(m && !m.esc && esc[m.rest]); });
}
/* saved rows of the kinds above: closed once (per page load) with the reason, kept in the archive */
var SHUT = {};
function closeOld(raw, proj, store){
  if (!arr(W._crm && W._crm.projects).length || !(W._gcDavis && W._gcDavis.on) || !W._gcEpaHudCore) return 0;   /* the rule's facts are not loaded yet */
  var by = {};
  raw.forEach(function(r){ if (!r || !r.store || !r.rec) return; var id = s(r.rec.id), w = SHUT[id] ? '' : why(r, proj); if (!w) return; SHUT[id] = 1; (by[r.store.n] = by[r.store.n] || {})[id] = w === 'over' ? OVER : WHY; });
  var n = 0;
  Object.keys(by).forEach(function(k){
    var l = store.list(k), at = new Date().toISOString(), hit = 0;
    l.forEach(function(t){ var y = t && by[k][s(t.id)]; if (!y || t.done || t.archived || t.deleted) return; t.done = true; t.archived = true; t.notNeeded = { by: 'CRM', at: at, why: y }; t.doneAt = t.updatedAt = at; t.doneBy = 'CRM'; t.autoDone = t.resolution = y; hit++; });
    if (hit) { store.save(k, l); n += hit; }
  });
  return n;
}
/* the suggested papers of the jobs this person runs — only when he turned them on; made on his own screen, nothing is saved */
function mine(){
  if (!on('papers')) return []; var P = W._gcPapers, ring = on('papersme'), out = []; if (!P || !P.suggested) return out;
  arr(P.suggested()).forEach(function(z){ out.push({ key: 'sug:' + s(z.p.id) + ':' + s(z.x.k), src: 'sug', thing: 'sug|' + s(z.p.id) + '|' + s(z.x.k), cat: 'jobs', pid: s(z.p.id), title: 'Paper you can send: ' + s(z.x.label).split(' — ')[0], sub: 'Suggested. The job does not wait for it.', who: [P.meName()], vis: 'who', prio: 'low', sug: true, ring: ring, act: { l: 'Open', f: function(){ if (W._gcOpenJobTab) W._gcOpenJobTab(s(z.p.id), 'docs'); else if (W._navToJobDocs) W._navToJobDocs(s(z.p.id)); } } }); });
  return out;
}
(W._gcTodoExt = Array.isArray(W._gcTodoExt) ? W._gcTodoExt : []).push(mine);
W._gcTodoLess = { why: why, filter: filter, closeOld: closeOld, mustPaper: mustPaper, fits: fits, side: side, rider: rider, publicJob: publicJob, isOver: isOver, isActive: isActive, WHY: WHY };
})();
