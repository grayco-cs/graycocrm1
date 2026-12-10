<script id="gc-patch-peoplekeep">
/* __GC_PATCH_PEOPLEKEEP__ — what is typed on a person is never lost or hidden by an older copy of the people list (owner 12/10:
   "I entered their numbers, they're gone. Why is any info I'm typing in ever deleting?" — ⚙ Admin → 👤 Employees showed "—" for
   the Estimator's and the Project Manager's cell while the cloud's people list had both numbers). tools/patch_PEOPLEKEEP.py ·
   tools/peoplekeep_block.js (this text, word for word).
   Causes (both reproduced in tools/tests/test_PEOPLEKEEP.mjs):
     1. the "—": a pulled people list is drawn only at a quiet moment (no focus in any box — the tab search box takes focus
        when the CRM opens), and "the screen follows the disk" redraws only on a name / e-mail / role / title change. The
        cloud and this computer's disk had the numbers; the Employees list kept the old copy ("—") for as long as a box had
        focus — and a save made from that screen sends its old copy on.
     2. the loss: two copies of one person were merged as whole records — the copy with the newer save stamp won with ALL its
        fields, so an older copy (a computer / tab that had not caught up, then saved anything on that person) blanked or
        rolled back what was typed elsewhere (title, e-mail, …; only the phone had a guard). ✏️ EDIT did not stamp the record.
     • _pfAt (per person, per typed field): when it was last typed — set by ✏️ EDIT and My Profile → ✏️ Edit My Info (and
       PHONESAVE's phoneAt for the phone). Fields: name, e-mail, phone / cell / mobile, title, role, aka, vehicle, plate, shirt
       size, certifications, hire date.
     • every merge of two copies of the people list (union merge — pull, push, the save queue — and the pull's last step)
       goes field by field after its usual rule: an empty field never replaces a non-empty one unless it was cleared on purpose
       later (its own newer stamp); a typed value wins that field over an older typed value and over a copy whose value was
       never typed with a stamp (name / role: over a copy whose whole record is older). A field kept this
       way stamps the record (updatedAt), so the next regular sync carries it to the cloud and the other computers.
     • the screen: a pulled people list fills the screen's empty typed fields at once, even while a box has focus (the held
       redraw kept "—" on the Employees list while the cloud and this computer's disk had the numbers).
   No timer, no new screen, no network call of its own. Console: __gcPeopleKeep */
(function(){
'use strict';
if (window.__GC_PATCH_PEOPLEKEEP__) return; window.__GC_PATCH_PEOPLEKEEP__ = true;
var W = window;
var FIELDS = ['name', 'email', 'phone', 'cell', 'mobile', 'cellPhone', 'title', 'role', 'role2', 'aka', 'vehicle', 'vehiclePlate', 'shirtSize', 'certs', 'hireDate'];
/* typed only in ✏️ EDIT / Edit My Info (stamped) or by the phone writers (phoneAt): a typed value beats a copy whose value carries
   no stamp of its own, however new that copy's save stamp (a sweep re-stamps records nobody changed). name / role / aka are
   also changed by screens that do not stamp (rename, 👥 Team roles): there the newer save stamp still decides. */
var TYPED = { email: 1, phone: 1, cell: 1, mobile: 1, cellPhone: 1, title: 1, vehicle: 1, vehiclePlate: 1, shirtSize: 1, certs: 1, hireDate: 1 };
var S = W.__gcPeopleKeep = { kept: 0, newer: 0, stamped: 0, fields: FIELDS.slice() };
function s(v){ return v == null ? '' : typeof v === 'string' ? v.trim() : typeof v === 'object' ? JSON.stringify(v) : String(v); }
function empty(v){ return s(v) === ''; }
function nowIso(){ return new Date().toISOString(); }
function stampOf(r){ return s(r && (r.updatedAt || r.updated_at || r.savedAt)); }
/* when this field was typed (explicit stamps only) */
function fat(r, f){
  var m = r && r._pfAt && typeof r._pfAt === 'object' ? r._pfAt : null, t = m ? s(m[f]) : '';
  if (f === 'phone') { var p = s(r && r.phoneAt); if (p > t) t = p; }
  return t;
}
function eff(r, f){ return fat(r, f) || stampOf(r); }
function byId(l){ var m = {}; (Array.isArray(l) ? l : []).forEach(function(r){ if (r && typeof r === 'object' && r.id != null && r.id !== '') m[String(r.id)] = r; }); return m; }
function take(o, f, src){
  o[f] = src[f];
  var t = eff(src, f);
  o._pfAt = Object.assign({}, o._pfAt && typeof o._pfAt === 'object' ? o._pfAt : {});
  if (t) o._pfAt[f] = t; else delete o._pfAt[f];
  if (f === 'phone' && s(src.phoneAt)) o.phoneAt = src.phoneAt;
}
/* one person: r = what the usual merge made of the copies cs */
function keepRec(r, cs){
  var o = null;
  FIELDS.forEach(function(f){
    var cur = (o || r)[f];
    if (empty(cur)) {
      /* never blank: unless a copy cleared it on purpose later than the value was typed / saved */
      var clr = '';   /* the copies' own stamps (a merged record can carry one copy's stamps and the other's fields) */
      cs.forEach(function(c){ if (empty(c[f])) { var t = fat(c, f); if (t > clr) clr = t; } });
      var best = null, bt = '';
      cs.forEach(function(c){ if (empty(c[f])) return; var t = eff(c, f); if (!best || t > bt) { best = c; bt = t; } });
      if (best && (!clr || bt > clr)) { o = o || Object.assign({}, r); take(o, f, best); S.kept++; }
      return;
    }
    /* a typed value (or a clear on purpose) newer than everything the kept copy knows wins this field */
    var rt = '', win = null, wt = '';
    cs.forEach(function(c){ if (s(c[f]) === s(cur)) { var t = TYPED[f] ? fat(c, f) : eff(c, f); if (t > rt) rt = t; } });
    if (!rt && !TYPED[f]) rt = stampOf(r);
    cs.forEach(function(c){ var t = fat(c, f); if (!t || s(c[f]) === s(cur)) return; if (t > rt && t > wt) { win = c; wt = t; } });
    if (win) { o = o || Object.assign({}, r); take(o, f, win); S.newer++; }
  });
  if (!o) return r;
  var t = nowIso(); if (stampOf(o) < t) o.updatedAt = t;   /* kept → stamped: the next regular sync sends it on */
  return o;
}
function keepList(out, a, b){
  if (!Array.isArray(out)) return out;
  var A = byId(a), B = byId(b), ch = false;
  var res = out.map(function(r){
    if (!r || typeof r !== 'object' || r.id == null || r.id === '') return r;
    var id = String(r.id), cs = [A[id], B[id]].filter(function(c){ return c && typeof c === 'object'; });
    if (!cs.length) return r;
    var o = keepRec(r, cs); if (o !== r) ch = true; return o;
  });
  return ch ? res : out;
}
W._gcPeopleKeep = keepList;
/* a person's edit (✏️ EDIT, Edit My Info): the typed fields that changed get their stamp; the record its save stamp.
   The first stamped edit of a record also notes when its other filled-in fields were last saved (the record's stamp then). */
W._gcPeopleStamp = function(prev, next){
  try {
    if (!next || typeof next !== 'object') return null;
    var ch = FIELDS.filter(function(f){ return (f in next) && s(next[f]) !== s(prev && prev[f]); });
    if (!ch.length) return null;
    var t = nowIso(), base = stampOf(prev), m = Object.assign({}, prev && prev._pfAt && typeof prev._pfAt === 'object' ? prev._pfAt : {});
    if (base) FIELDS.forEach(function(f){ if (!(f in m) && prev && !empty(prev[f])) m[f] = base; });
    ch.forEach(function(f){ m[f] = t; });
    S.stamped++;
    return { _pfAt: m, updatedAt: t };
  } catch (e) { return null; }
};
(function wrapMerge(){
  var f = W._gcxFieldMerge; if (typeof f === 'function' && f.__gcPeopleKeep) return;
  var w = function(key, out, a, b){ var r = typeof f === 'function' ? f.apply(this, arguments) : out; if (String(key) === 'users') { try { r = keepList(r, a, b); } catch (e) {} } return r; };
  w.__gcPeopleKeep = true; W._gcxFieldMerge = w;
})();
/* the screen: a pulled people list waits for a quiet moment before it is drawn (focus in ANY box — the tab search box takes it
   when the CRM opens — holds it), and "the screen follows the disk" redraws only on a name / e-mail / role / title change.
   Measured: the cloud and this computer's disk had both numbers, the Employees list kept "—" as long as a box had focus.
   A pulled copy now fills the screen's EMPTY typed fields at once (never one a person here cleared later; nothing typed is
   replaced; not while the estimate builder or a form / dialog is open). */
function fillRec(u, c){
  var o = null;
  FIELDS.forEach(function(f){
    if (!empty(u[f]) || empty(c[f])) return;
    var clr = fat(u, f); if (clr && clr >= eff(c, f)) return;
    o = o || Object.assign({}, u); take(o, f, c);
  });
  return o || u;
}
function fillScreen(list){
  try {
    if (!Array.isArray(list) || typeof W._setUsers !== 'function' || W.__GC_EST_BUILDER_OPEN__) return;
    var ae = W.document && W.document.activeElement;
    if (ae && ae.closest && ae.closest('form,[role="dialog"],[contenteditable="true"]')) return;
    var L = byId(list), cur = Array.isArray(W._crm && W._crm.users) ? W._crm.users : [];
    var one = function(u){ var c = u && typeof u === 'object' && u.id != null ? L[String(u.id)] : null; return c && c !== u ? fillRec(u, c) : u; };
    if (!cur.some(function(u){ return one(u) !== u; })) return;
    W._setUsers(function(p){ if (!Array.isArray(p)) return p; var ch = false, n = p.map(function(u){ var o = one(u); if (o !== u) ch = true; return o; }); return ch ? n : p; });
    S.screen = (S.screen || 0) + 1;
  } catch (e) {}
}
W._gcPeopleFill = fillScreen;
(function wrapPull(){
  var f = W._gcPullMerge; if (typeof f !== 'function' || f.__gcPeopleKeep) return;
  var w = function(key, inc, idbLocal){
    var p = f.apply(this, arguments);
    if (String(key) !== 'users') return p;
    return Promise.resolve(p).then(function(out){ try { out = keepList(out, idbLocal, inc); } catch (e) {} fillScreen(out); return out; });
  };
  w.__gcPeopleKeep = true;
  try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
  W._gcPullMerge = w;
})();
try { console.log('[GC] 👤 People list: typed fields kept field by field through every merge (patch PEOPLEKEEP)'); } catch (e) {}
})();
</script>
