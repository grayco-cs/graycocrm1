<script id="gc-patch-staffphone">
/* __GC_PATCH_STAFFPHONE__ — ONE effective staff phone for every reader (owner 12/10: ⚙ Admin → Employees showed "—" for a Project
   Manager and an Estimator and the after-assignment note said "has no cell number": "I've put it in here before and it's in other
   places"). tools/patch_STAFFPHONE.py · tools/staffphone_block.js (this text, word for word).
     • The number a person has = the first non-empty 10-digit number in this order: the 🔔 "📱 Cell for texts" number (the text-alerts
       settings; owners / the office see it), then their people-list record: phone → cell → mobile → cellPhone → smsPhone →
       notifyPhone → textPhone → workPhone → phoneNumber → profile.phone; then another record of the same e-mail. The server uses
       the same order (netlify/functions/_lib/staffphone.js). Read by ⚙ Admin → Employees (the Phone column, the 👁 profile),
       My Profile, the job sheets / flyers (_gcPersonPhone), the PHONESAVE notes.
     • A number found in another field shows on the Employees list with where it came from ("cell for texts", "cell", …).
     • ✏️ EDIT and My Profile → ✏️ Edit My Info open with that number in the Phone box, and a Save never blanks a number it did
       not show: a Phone box that opened empty and is still empty sends no phone (a number saved meanwhile from the 🔔 box, another
       computer or the server stays), and an unchanged box sends nothing either (a newer number saved elsewhere is not put back to
       the old one). Clearing a number that was in the box still clears it.
   API: window._gcStaffPhone(u) → "(xxx) xxx-xxxx" | '' · _gcStaffPhoneSrc(u) → { phone, field } · _gcStaffPhoneCell(u) ·
        _gcStaffPhoneView(u) · _gcStaffPhoneOpen(u) · _gcStaffPhoneForm(rec, out) · _gcStaffPhoneTexts (the 🔔 cells, read once per page
   open for owners / the office — only when the Employees list, a 👁 profile or ✏️ EDIT is drawn; no timer) */
(function(){
'use strict';
if (window.__GC_PATCH_STAFFPHONE__) return; window.__GC_PATCH_STAFFPHONE__ = true;
var W = window;
var FIELDS = ['phone', 'cell', 'mobile', 'cellPhone', 'smsPhone', 'notifyPhone', 'textPhone', 'workPhone', 'phoneNumber'];
var LABEL = { texts: 'cell for texts', cell: 'cell', mobile: 'mobile', cellPhone: 'cell', smsPhone: 'cell for texts', notifyPhone: 'cell for texts',
  textPhone: 'cell for texts', workPhone: 'work phone', phoneNumber: 'phone', 'profile.phone': 'profile', 'profile.cell': 'profile', 'profile.mobile': 'profile', other: 'other record' };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function d10(v){ var d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function tidy(v){ var d = d10(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }
function users(){ return arr(W._crm && W._crm.users); }
/* the 🔔 "📱 Cell for texts" numbers by e-mail (read once in a while for owners / the office; a person's own from their 🔔 box) */
var TX = W._gcStaffPhoneTexts = W._gcStaffPhoneTexts || {};
function own(u){
  if (!u || typeof u !== 'object') return { phone: '', field: '' };
  for (var i = 0; i < FIELDS.length; i++) { var d = d10(u[FIELDS[i]]); if (d.length === 10) return { phone: d, field: FIELDS[i] }; }
  var p = u.profile && typeof u.profile === 'object' ? u.profile : null;
  if (p) { var sub = ['phone', 'cell', 'mobile']; for (var j = 0; j < sub.length; j++) { var e = d10(p[sub[j]]); if (e.length === 10) return { phone: e, field: 'profile.' + sub[j] }; } }
  return { phone: '', field: '' };
}
function src(u){
  if (!u || typeof u !== 'object') return { phone: '', field: '' };
  var em = low(u.email), t = em ? d10(TX[em]) : '';
  if (t.length === 10) return { phone: t, field: own(u).phone === t ? own(u).field : 'texts' };
  var r = own(u); if (r.phone) return r;
  if (!em) return r;
  var o = users().filter(function(x){ return x && x !== u && low(x.email) === em && x.active !== false && own(x).phone; })[0];
  return o ? { phone: own(o).phone, field: own(o).field === 'phone' ? 'phone' : 'other' } : r;
}
W._gcStaffPhoneSrc = src;
W._gcStaffPhone = function(u){ var r = src(u); return r.phone ? tidy(r.phone) : ''; };
try { if (W._gcPhoneSave) W._gcPhoneSave.phone = W._gcStaffPhone; } catch (e) {}
/* the Employees list cell: the number, and where it came from when that is not the Phone field */
W._gcStaffPhoneCell = function(u){
  want(); var r = src(u); if (!r.phone) return '';
  return tidy(r.phone) + (r.field && r.field !== 'phone' ? ' (' + (LABEL[r.field] || r.field) + ')' : '');
};
/* the flyer / job-sheet lookup for a named person (patch FLY) */
(function(){
  var f = W._gcPersonPhone; if (typeof f !== 'function' || f.__gcStaffPhone) return;
  var g = function(who){
    var k = low(who), u = k ? users().filter(function(x){ return x && x.active !== false && (low(x.email) === k || low(x.name) === k); })[0] : null;
    var p = u ? W._gcStaffPhone(u) : ''; return p || f.apply(this, arguments);
  };
  g.__gcStaffPhone = true; W._gcPersonPhone = g;
})();

/* ── the edit forms: never a blank (or old) number over one the box did not show ── */
var OPENED = {};
function keyOf(u){ return u ? (low(u.email) || ('id:' + s(u.id))) : ''; }
W._gcStaffPhoneOpen = function(u){ want(); var p = W._gcStaffPhone(u), k = keyOf(u); if (k) OPENED[k] = d10(p); return p; };
function latest(rec){
  if (!rec) return rec; var id = s(rec.id), em = low(rec.email);
  return users().filter(function(x){ return x && ((id && s(x.id) === id) || (!id && em && low(x.email) === em)); })[0] || rec;
}
/* out: the fields the form is about to save (changed in place). rec: the record the form was opened for. */
W._gcStaffPhoneForm = function(rec, out){
  try {
    if (!out || typeof out !== 'object' || !('phone' in out)) return out;
    var k = keyOf(rec), was = k && (k in OPENED) ? OPENED[k] : d10(W._gcStaffPhone(rec)), v = d10(out.phone), cur = latest(rec), now = d10(cur && cur.phone);
    W.__gcStaffPhoneForms = (W.__gcStaffPhoneForms || 0) + 1;
    if (!v) { if (!was) delete out.phone; return out; }                     /* opened empty, still empty: never a clear */
    if (v === was) {                                                       /* the box was not changed */
      if (now && now !== v) delete out.phone;                              /* a newer number was saved meanwhile: it stays */
      else if (now === v) delete out.phone;                                /* already there: nothing to write */
      else out.phone = tidy(v);                                            /* shown from another field: now in the Phone field too */
      return out;
    }
    return out;                                                            /* typed: a real change */
  } catch (e) { return out; }
};

/* the 👁 profile: the same number (and the one-time read below) */
W._gcStaffPhoneView = function(u){ want(); return W._gcStaffPhone(u); };

/* ── the 🔔 "📱 Cell for texts" numbers (owners / the office): read ONCE per page open, only when ⚙ Admin → Employees, a 👁 profile
   or the ✏️ EDIT form is drawn; kept for this page session. No timer, nothing read in the background. ── */
var done = false;
function boss(){ try { return !!(W._gcPhoneSave && W._gcPhoneSave.boss && W._gcPhoneSave.boss()); } catch (e) { return false; } }
function want(){
  if (done || !boss() || typeof W.fetch !== 'function') return;
  done = true;
  try {
    W.fetch('/.netlify/functions/texts?alerts=1', { credentials: 'same-origin' }).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){
      var ppl = j && j.settings && j.settings.people; if (!ppl || typeof ppl !== 'object') return;
      Object.keys(ppl).forEach(function(e){ var d = d10(ppl[e] && ppl[e].phone); if (/@/.test(e) && d.length === 10) TX[low(e)] = d; });
      W.__gcStaffPhoneTextsRead = (W.__gcStaffPhoneTextsRead || 0) + 1;
    }, function(){});
  } catch (e) {}
}
try { console.log('[GC] 📞 One effective staff phone: Cell for texts → phone → cell / mobile → … (patch STAFFPHONE)'); } catch (e) {}
})();
</script>
