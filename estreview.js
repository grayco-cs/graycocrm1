/* estreview.js — patch ESTREVIEW (owner decisions on the estimating review, 12/13). Loaded once at the end of index.html, after
   estshape-core.js (the rules shared with the server: netlify/functions/_lib/estshape.js).

   1. ONE MARGIN SOURCE OF TRUTH by job type — window._gcMarginCfg: Commercial 25 % (20 % over $500,000), Residential 40 %,
      Insurance 40 %, Roofing 50 %, New construction 25 %. Admins change them in 📐 Estimates → ⚙ Settings → "Estimate types"
      (stored with the builder settings). window._gcDefaultMargin (the builder's "default margin for a new estimate") reads it, so do
      the claims page's insurance target and Job Profit's goal defaults (index.html patch ESTREVIEW). Saved estimates keep theirs.
   2. The builder's "Job default margin" row: the first button is the JOB TYPE's default ("Residential default — 40% margin (1.67×)");
      every multiplier reads "20% margin (1.25×)" (index.html patch ESTREVIEW relabels them; window._gcJMActive marks the active one).
   3. ONE ESTIMATE SHAPE: every estimate record written to the cloud list (window._supaUpsert / _supaUpsertNow 'estimates') that was
      first saved from this build on gets jobType / marginTarget / lines filled when they are missing (estshape.shape — never
      overwrites a field, never changes a price). All seven ways to start an estimate end in that one list.
   4. The signature kickoff runs on the server (portal-sign.js → _lib/estkickoff.js): the page's own AUT3 kickoff stands down for the
      deposit and the welcome (kickoffOnServer), so a job never gets two.
   No timers that reach the cloud: the builder settings are read once from this computer's own store (IndexedDB).
   API: window._gcEstReview = { cfg, pct, shapeList, state, kickoffOnServer } */
(function(W, D){
'use strict';
if (W.__GC_ESTREVIEW__) return; W.__GC_ESTREVIEW__ = true;
var ES = W._gcEstShape;
if (!ES) { try { console.warn('[GC ESTREVIEW] estshape-core.js is missing'); } catch (e) {} return; }
var BOOT = '2026-12-14';
var S = { snap: null, shaped: 0, wraps: 0, log: [] };
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }

/* ── the builder settings: the live object once the builder loaded them, else this computer's stored copy ── */
function live(){ try { if (typeof settings !== 'undefined' && settings && typeof settings === 'object') return settings; } catch (e) {} return null; }   // eslint-disable-line no-undef
function bset(){
  var L = live();
  if (L && (L.marginDefaultV || L.estTypes)) return L;   /* the builder's init ran (or an admin edited the types here) */
  return S.snap || L || null;
}
function loadSnap(){
  try {
    if (!W.storage || typeof W.storage.get !== 'function') return Promise.resolve(null);
    return Promise.resolve(W.storage.get('gc_settings_v1', true)).then(function(r){
      var v = r && r.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
      if (v && typeof v === 'object') S.snap = v; return S.snap;
    }, function(){ return null; });
  } catch (e) { return Promise.resolve(null); }
}
function cfg(){ return ES.cfgFrom(bset()); }
function pct(type, total){ return ES.pctFor(type, total, cfg()); }
W._gcMarginCfg = { get: cfg, pct: pct, mult: function(type, total){ return ES.multOf(pct(type, total)); }, label: ES.label, refresh: loadSnap, ORDER: ES.ORDER.slice() };
/* the builder's one default-margin question (MARGIN500 / ESTTYPES call it) */
var defM = function(type, total){ return pct(type, total) / 100; };
defM.__et = true; defM.__er = true;
W._gcDefaultMargin = defM;

/* ── the builder's job-margin row ── */
function G(n){ try { switch (n) {
  case 'jobMult': return typeof jobMult !== 'undefined' ? jobMult : null;            // eslint-disable-line no-undef
  case 'lines': return typeof lines !== 'undefined' ? lines : null;                    // eslint-disable-line no-undef
  case 'useOvr': return typeof useOvr !== 'undefined' ? useOvr : false;                // eslint-disable-line no-undef
  case 'slot': return (typeof openSlots !== 'undefined' && typeof activeSlot !== 'undefined') ? openSlots[activeSlot] : null;   // eslint-disable-line no-undef
} } catch (e) {} return null; }
function curType(){ try { if (W._gcEstTypes && W._gcEstTypes.cur) return W._gcEstTypes.cur(); } catch (e) {} var el = D.getElementById('ej-type'); return ES.keyOf(el ? el.value : '') || 'Residential'; }
function typeMult(k){
  if (k === 'Commercial') { try { if (typeof _gcComMult === 'function') return _gcComMult(); } catch (e) {} }   // eslint-disable-line no-undef
  return ES.multOf(pct(k, 0));
}
W._gcSetTypeDefault = function(el){
  var k = curType(), m = typeMult(k);
  try { var sl = G('slot'); if (sl) { sl.jobMult = m; sl._priceByHand = false; } } catch (e) {}
  try { if (typeof setJM === 'function') setJM(m, null); } catch (e) {}   // eslint-disable-line no-undef
  W._gcJMActive();
  return m;
};
var jmBusy = false;
/* a NEW, still-empty estimate starts at its job type's default margin (an auto-draft too: with no lines there is no price to change).
   A margin picked by hand, a saved / loaded estimate, an override or a pinned saved price is never touched. */
function freshDefault(){
  if (jmBusy) return;
  var sl = G('slot'), ls = G('lines');
  if (!sl || sl._savedEstId || sl._priceByHand || sl._pinned || G('useOvr') || G('jobMult') !== 'mat' || (ls && ls.length)) return;
  jmBusy = true;
  try { var m = typeMult(curType()); sl.jobMult = m; if (typeof setJM === 'function') setJM(m, null); } catch (e) {}   // eslint-disable-line no-undef
  finally { jmBusy = false; }
}
W._gcJMActive = function(){
  var bs = D.querySelectorAll('#job-mb .mb'); if (!bs.length) return;
  freshDefault();
  var jm = G('jobMult'), k = curType(), def = typeMult(k), n = parseFloat(jm), onDef = isFinite(n) && Math.abs(n - def) < 1e-4;
  [].forEach.call(bs, function(b){
    var d = b.getAttribute('data-m'), on = false;
    if (d === 'typedef') { on = onDef; var t = k + ' default — ' + ES.label(def); if (b.textContent !== t) b.textContent = t; b.title = 'The job type’s default margin (📐 Estimates → ⚙ Settings → Estimate types): price = cost ÷ (1 − margin)'; }
    else if (d === 'mat' || d === 'custom') on = jm === d;
    else if (d != null) on = !onDef && isFinite(n) && Math.abs(parseFloat(d) - n) < 1e-9;
    else { var bm = parseFloat(b.textContent); on = String(bm) === String(jm); }
    b.classList.toggle('active', on);
  });
};
/* the job type is changed on an estimate that is not saved yet and still sits on a type default → it moves to the new type's default */
function followType(){
  var sl = G('slot'); if (!sl || sl._savedEstId || sl._priceByHand || sl._pinned || G('useOvr')) return;
  var n = parseFloat(G('jobMult')); if (!isFinite(n)) return;
  var onSome = ES.ORDER.some(function(k){ return Math.abs(typeMult(k) - n) < 1e-4; }) || Math.abs(ES.multOf(pct('Commercial', 1e9)) - n) < 1e-4;
  if (!onSome) return;
  var m = typeMult(curType()); if (Math.abs(m - n) < 1e-9) return;
  jmBusy = true; try { sl.jobMult = m; if (typeof setJM === 'function') setJM(m, null); if (typeof renderLines === 'function') renderLines(); } catch (e) {} finally { jmBusy = false; }   // eslint-disable-line no-undef
}
D.addEventListener('change', function(ev){ if (ev.target && ev.target.id === 'ej-type') setTimeout(function(){ try { followType(); W._gcJMActive(); } catch (e) {} }, 0); }, true);

/* ── one estimate shape at the cloud write ── */
function crm(){ return W._crm || {}; }
function byId(list, id){ id = s(id); if (!id) return null; return arr(list).filter(function(x){ return x && s(x.id) === id; })[0] || null; }
function shapeList(list){
  if (!Array.isArray(list)) return 0;
  var n = 0, c = cfg();
  list.forEach(function(e){
    if (!e || typeof e !== 'object' || e.shapeV || e.deleted) return;
    var at = s(e.firstSavedAt || e.createdAt || e.savedAt); if (!at || at.slice(0, 10) < BOOT) return;   /* estimates from before this build keep their own shape */
    var job = byId(crm().projects, e.pid || e.projectId || e.jobId), lead = byId(crm().leads, e.leadId || (e.fields && e.fields.leadId));
    try { ES.shape(e, { job: job, lead: lead, cfg: c }); n++; } catch (x) {}
  });
  S.shaped += n; return n;
}
function wrap(name){
  var f = W[name]; if (typeof f !== 'function' || f.__er) return;
  var w = function(key, value){ try { if (key === 'estimates') shapeList(value); } catch (e) {} return f.apply(this, arguments); };
  w.__er = true; W[name] = w; S.wraps++;
}
function wrapAll(){ wrap('_supaUpsert'); wrap('_supaUpsertNow'); }
wrapAll(); setTimeout(wrapAll, 4000);   /* once more after the page's own late wrappers (no polling) */

W._gcEstReview = { cfg: cfg, pct: pct, shapeList: shapeList, kickoffOnServer: true,
  state: function(){ var c = cfg(); return { cfg: c, shaped: S.shaped, wraps: S.wraps, snap: !!S.snap, label125: ES.label(1.25) }; } };
loadSnap();
try { console.log('[GC] 📐 Estimating review: one margin config by job type, "20% margin (1.25×)" labels, one estimate shape (patch ESTREVIEW) — _gcEstReview.state()'); } catch (e) {}
})(window, document);
