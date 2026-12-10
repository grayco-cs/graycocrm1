<script id="gc-patch-phonegone">
/* __GC_PATCH_PHONEGONE__ — the ⚙ Admin card "<a PM> (Project Manager) has no phone number" is raised only when the number is really
   missing (owner 12/10, after PEOPLEKEEP: the card came back for the Project Manager — "again wtf" — while the cloud's people list
   had his number, typed and stamped). tools/patch_PHONEGONE.py · tools/phonegone_block.js (this text, word for word).
   Cause (reproduced in tools/tests/test_PHONEGONE.mjs): the card was worked out from this computer's own copy of the people list
   the moment ⚙ Admin was drawn, and from the Phone field only.
     • a computer that opens with an older copy (one that was closed or asleep when the number was typed elsewhere) shows that
       copy until its first pull of the people list gets through — the start-up sweeps even re-stamp every row of it "now".
       The number was never gone from the cloud: the next pull put it back on the screen (PEOPLEKEEP keeps it), but the card was
       already up, and it was up again at every open of that computer until the pull came in.
     • the 👤 Employees list shows the person's number from the same sources everywhere else uses (STAFFPHONE: the 🔔 Cell for
       texts number, Phone, cell, mobile, …, another record of the same e-mail); the card looked at Phone alone, so it could say
       "no phone number" next to a row that shows one.
   Now the card (window._gcPmPhoneMissing):
     • waits until this page has checked its people list against the cloud (a pull got through — __gcPulledOkAt);
     • reads the number the Employees list shows (window._gcStaffPhone), then the record's own number fields;
     • and the cloud's copy as last read by a pull (presence only, nothing kept but "has a number" per person): a screen that has
       not taken the pulled copy yet (a form open) does not raise it either.
   A PM with no number anywhere still gets the card, right after the first pull. Gated by role (the card's own role rule), never by
   name. No timer, no network call of its own, nothing written. Console: __gcPhoneGone */
(function(){
'use strict';
if (window.__GC_PATCH_PHONEGONE__) return; window.__GC_PATCH_PHONEGONE__ = true;
var W = window;
var FIELDS = ['phone', 'cell', 'mobile', 'cellPhone', 'smsPhone', 'notifyPhone', 'textPhone', 'workPhone', 'phoneNumber'];
var S = W.__gcPhoneGone = { cloudReads: 0, cloudAt: 0, held: 0, raised: 0 };
var CLOUD = null;   /* the cloud's people list as last read by a pull: 'id:<id>' / 'em:<e-mail>' → 1 when it has a number */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function d10(v){ var d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function has(u){
  if (!u || typeof u !== 'object') return false;
  for (var i = 0; i < FIELDS.length; i++) { if (d10(u[FIELDS[i]]).length === 10) return true; }
  var p = u.profile && typeof u.profile === 'object' ? u.profile : null;
  return !!(p && (d10(p.phone).length === 10 || d10(p.cell).length === 10 || d10(p.mobile).length === 10));
}
function noteCloud(v){
  var L = v; if (typeof L === 'string') { try { L = JSON.parse(L); } catch (e) { return; } }
  if (!Array.isArray(L)) return;
  var m = {};
  L.forEach(function(r){ if (!r || typeof r !== 'object' || !has(r)) return; if (r.id != null && r.id !== '') m['id:' + String(r.id)] = 1; var e = low(r.email); if (e) m['em:' + e] = 1; });
  CLOUD = m; S.cloudReads++; S.cloudAt = Date.now();
}
(function wrapSeen(){
  var f = W._gcCloudSeen; if (typeof f === 'function' && f.__gcPhoneGone) return;
  var w = function(k, v){ var r; if (typeof f === 'function') r = f.apply(this, arguments); if (k === 'users') { try { noteCloud(v); } catch (e) {} } return r; };
  w.__gcPhoneGone = true;
  try { Object.keys(f || {}).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
  W._gcCloudSeen = w;
})();
/* this page's people list has been checked against the cloud (a pull got through) */
function checked(){ return !!(+W.__gcPulledOkAt || S.cloudAt); }
/* true only when the person really has no number: checked against the cloud, none on the screen's record (the Employees list's
   sources), none in the cloud's copy */
W._gcPmPhoneMissing = function(u){
  try {
    if (!u || typeof u !== 'object') return false;
    if (!checked()) { S.held++; return false; }
    if (typeof W._gcStaffPhone === 'function' && d10(W._gcStaffPhone(u)).length === 10) return false;
    if (has(u)) return false;
    if (CLOUD && ((u.id != null && CLOUD['id:' + String(u.id)]) || (low(u.email) && CLOUD['em:' + low(u.email)]))) return false;
    S.raised++;
    return true;
  } catch (e) { return !s(u && u.phone); }
};
/* what the card depends on besides the people list: ⚙ Admin draws it again when this changes */
W._gcPmPhoneSig = function(){ return (checked() ? 'c' : '-') + S.cloudAt + '|' + (+W.__gcStaffPhoneTextsRead || 0); };
try { console.log('[GC] ⚠️ "has no phone number" only when the number is missing everywhere (patch PHONEGONE)'); } catch (e) {}
})();
</script>
