<script id="gc-patch-planhasjob">
/* __GC_PLANHASJOB__ patch PLANHASJOB: every plan drawn in PlanBuilder has its job (tools/patch_PLANHASJOB.py; the card is planbuilder/js/hasjob.js).
   findJob(facts)  the jobs and leads a plan may belong to, by the CRM's own customer keys (dupjob-core.js keysOf): ONE of them with the
                   same site address (house number and street) is sure, when the customer, claim number and PO do not say otherwise. Everything else (more than
                   one, only a claim number, PO, name or phone, no address on one side): a person picks. “Pending”, under 4 digits: no claim number.
   makeJob(form)   the lead or the job made from a plan: netlify/functions/planmake.js makes it once per plan, this page shows it at once. Nothing is sent.
   makeInfo()      who may, and whether this person picks the PM (office and admins). No timer, no cloud read. */
(function(W){
'use strict';
var PB = W._gcPBEST; if (!PB || PB.findJob) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function flat(v){ return low(v).replace(/[^a-z0-9]+/g, ' ').trim(); }
function ref(v){ return low(v).replace(/[^a-z0-9]+/g, ''); }
var GONE = /^(lost|dead|deleted|cancel|declin|void|merged|archiv|spam|dismiss|blocked|duplicate)/i, DONE = /^(complet|closed|paid)/i;
function live(r){ return !!s(r.id) && !r.deleted && !r._deleted && !r.archived && !r.mergedInto && !GONE.test(s(r.status)) && !GONE.test(s(r.stage)); }
function town(v){ var t = s(v), z = (/\b(\d{5})(?:-\d{4})?\s*$/.exec(t) || [])[1] || '', c = flat((t.split(',')[1] || '').replace(/\b[A-Z]{2}\b\.?|\d{5}(-\d{4})?/g, '')); return { zip: z, city: c }; }
function elsewhere(a, b){ var x = town(a), y = town(b); return !!(x.zip && y.zip && x.zip !== y.zip || !(x.zip && y.zip) && x.city && y.city && x.city !== y.city); }
PB.findJob = function(f, P, L){
  f = f || {}; var K = W.GCDupJob; if (!K) return { sure: null, list: [] }; P = arr(P || W._crm && W._crm.projects).filter(live); L = arr(L || W._crm && W._crm.leads).filter(live);
  var on = {}; P.forEach(function(p){ [p.leadId, p.fromLeadId, p.fromLead, p.convertedFrom].forEach(function(x){ if (typeof x !== 'object' && s(x)) on[s(x)] = 1; }); });   /* a lead that became a job is that job */
  L = L.filter(function(l){ return !on[s(l.id)] && ![l.pid, l.projectId, l.convertedTo, l.jobId].some(function(x){ return s(x) && P.some(function(p){ return s(p.id) === s(x); }); }); });
  var addr = K.addrKey(f.address), me = K.keysOf({ client: f.client, clientPhone: f.phone, clientEmail: f.email }), num = function(v){ var x = typeof v === 'object' ? '' : ref(v); return x.replace(/\D/g, '').length > 3 ? x : ''; }, claim = num(f.claim), names = flat(f.name).length > 4 && !/^(new|first|untitled)? ?plan( \d+)?$/.test(flat(f.name)) ? flat(f.name) : '', po = (/\bpo\s*[#:-]?\s*([a-z]{0,4}-?\d{3,})/i.exec(s(f.name)) || [])[1] || '', hits = [];
  function look(r, kind){
    var k = K.keysOf(r), a = s(r.jobAddress || r.siteAddress || r.address), by = [], sure = false, key = false, no = DONE.test(s(r.status)), cl = [r.claimNumber, r.claimNo, r.claim].map(num).filter(Boolean), ps = [r.autoPO, r.po, r.poNumber].map(ref).filter(Boolean), same = function(x){ return x === ref(po) || x === 'po' + ref(po); };
    if (claim && cl.length) { if (cl.indexOf(claim) >= 0) { by.push('claim number'); key = true; } else no = true; }   /* the claim number or the PO alone is never sure; another one says no */
    if (po && ps.length) { if (ps.some(same)) { by.push('PO'); key = true; } else no = true; }
    if (addr && k.addr === addr) { if (elsewhere(f.address, a)) return; by.push('address'); key = true; if (me.last && k.last && me.last !== k.last) no = true; else sure = true; }
    if (me.phones.concat(me.emails).some(function(x){ return k.phones.concat(k.emails).indexOf(x) >= 0; })) by.push('phone or e-mail');
    if (me.last && me.last === k.last) by.push('customer'); if (names && (flat(r.name) === names || flat(r.name) === flat(f.name))) by.push('job name');
    if (by.length) hits.push({ id: s(r.id), kind: kind, name: s(r.name) || s(r.client) || s(r.id), client: s(r.client) || s(r.contactName) || s(r.company), address: a, po: s(r.autoPO || r.po || r.poNumber), by: by, strong: key, sure: sure && !no });
  }
  P.forEach(function(r){ look(r, 'job'); }); L.forEach(function(r){ look(r, 'lead'); });
  var strong = hits.filter(function(h){ return h.strong; }), one = strong.length === 1 && strong[0].sure ? strong[0] : null;
  return { sure: one, list: hits.sort(function(a, b){ return (b.strong - a.strong) || b.by.length - a.by.length; }).slice(0, 5) };
};
function role(){ var m = PB.me(), u = arr(W._crm && W._crm.users).filter(function(x){ return low(x.email) === low(m.email); })[0] || {}; return low(u.role + ' ' + s(u.title)); }
PB.makeInfo = function(){
  var r = PB.role(), boss = r === 'admin' || r === 'office', me = PB.me(), PR = W._gcPickRoles, can = !!me.email && (boss || !/market/.test(role()));
  return { can: can, boss: boss, email: low(me.email), pms: boss && PR ? arr(W._crm && W._crm.users).filter(function(u){ return u.active !== false && !u.departed && !/disabled|inactive|terminated/i.test(s(u.status)) && PR.canPm(u); }).map(function(u){ return s(u.name); }).filter(Boolean) : [] };
};
PB.makeJob = function(f){
  var tok = ''; try { tok = (JSON.parse(W.localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) {}
  return W.fetch('/.netlify/functions/planmake', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify(f) }).then(function(r){ return r.json(); }).then(function(r){
    if (!r || !r.ok) return { ok: false, error: s(r && r.error) || 'It could not be saved just now. Your plan is safe. Try again.' };
    var rec = r.rec, lead = r.kind === 'lead', out = { ok: true, made: !!r.made, id: s(r.id), kind: r.kind, name: s(r.name), client: s(r.client), address: s(r.address), pm: s(r.pm) }; if (!rec) return out;   /* made before, maybe by somebody else: this page has it, or gets it the normal way */
    var set = lead ? '_setLeads' : '_setProjects', key = lead ? 'leads' : 'projects';
    try { if (r.made && rec.createdByKind === 'pm' && W._gcSelfStamp) rec = W._gcSelfStamp(rec, lead ? 'lead' : 'job', 'planbuilder'); } catch (e) {}   /* a PM's own: the same credit rules as when he types it in */
    /* it is in the cloud already: this page only shows it now instead of at the next look */
    try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('made from a plan'); if (typeof W[set] === 'function') W[set](function(prev){ prev = Array.isArray(prev) ? prev : []; return prev.some(function(x){ return x && s(x.id) === s(rec.id); }) ? prev : prev.concat([rec]); }); } catch (e) {}
    (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
    try { if (W._crm && Array.isArray(W._crm[key]) && !W._crm[key].some(function(x){ return x && s(x.id) === s(rec.id); })) W._crm[key] = W._crm[key].concat([rec]); } catch (e) {}
    return out;
  }, function(){ return { ok: false, error: 'No connection. Your plan is safe. Try again when the internet is back.' }; });
};
})(window);
</script>
