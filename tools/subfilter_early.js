/* __GC_PATCH_SUBFILTER__ patch SUBFILTER (owner 12/16, a voice note showed "Knockout …": "those should never be going to any sub and
   they aren't approved, I should've never seen them ever anywhere").
   ONE rule for every staff sub picker, matcher, suggestion and send list: a sub that is blocked (⛔ SUBBLOCK / ⛔ Do not use), not
   approved (a bid-portal sign-up GrayCo has not approved: portalHold, portal.status pending / denied / suspended …), archived,
   deleted, merged away or inactive is never offered, matched, suggested or sent anything. It stays in the ⚑ Subs admin list with its
   status (that list does not use this filter).
   window._gcSubOk(rec) → true / false · _gcSubOk.why(rec) → '' | 'blocked' | 'not approved' | 'archived' | 'inactive' | 'deleted'
   window._gcSubsOk(list) → the usable ones · _gcSubOk.hiddenName(name) → true when that name is only a hidden sub's (never an approved one's) */
(function(W){
'use strict';
if (W._gcSubOk) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
var NOT_OK_STATUS = /\b(pending|blocked|suspend(ed)?|denied|declined?|rejected?|unapproved|not approved|awaiting approval|on hold|banned|do not use)\b/i;
function why(r){
  if (!r || typeof r !== 'object') return 'deleted';
  if (r.deleted === true || r._deleted === true || s(r.mergedInto)) return 'deleted';
  if (r.subBlocked && typeof r.subBlocked === 'object' && !r.subBlocked.unblockedAt) return 'blocked';
  if (low(r.subFlag) === 'dnu') return 'blocked';
  try { var B = W._gcSubBlock; if (B && typeof B.recHit === 'function' && B.recHit(r)) return 'blocked'; } catch (e) {}
  if (r.portalHold === true) return 'not approved';
  var ps = low(r.portal && typeof r.portal === 'object' ? r.portal.status : '');
  if (ps && ps !== 'approved') return 'not approved';
  if (r.approved === false) return 'not approved';
  var st = low(r.status);
  if (st && /archiv/.test(st)) return 'archived';
  if (r.archived === true || (r.archived && typeof r.archived === 'object')) return 'archived';
  if (st && NOT_OK_STATUS.test(st)) return 'not approved';
  if (r.active === false || (st && /\binactive\b/.test(st))) return 'inactive';
  return '';
}
function ok(r){ return why(r) === ''; }
function nameKeys(r){ return [r && r.name, r && r.company, r && r.dba, r && r.contact].map(function(x){ return low(x).replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim(); }).filter(function(x){ return x.length >= 3; }); }
function allRecs(){ var c = W._crm || {}, seen = {}, out = []; arr(c.subs).concat(arr(c.vendors)).forEach(function(r){ var k = r && r.id != null ? s(r.id) : ''; if (!r || (k && seen[k])) return; if (k) seen[k] = 1; out.push(r); }); return out; }
/* a typed / spoken name that belongs only to hidden subs (a blocked or unapproved one's name, a word of it, or its contact) */
function hiddenName(name, list){
  var n = low(name).replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim(); if (n.length < 3) return false;
  var L = list ? arr(list) : allRecs(), hit = false, good = false;
  L.forEach(function(r){
    var ks = nameKeys(r); if (!ks.length) return;
    var m = ks.some(function(k){ return k === n || (' ' + k + ' ').indexOf(' ' + n + ' ') > -1 || (n.length >= 5 && (' ' + n + ' ').indexOf(' ' + k + ' ') > -1); });
    if (!m) return; if (ok(r)) good = true; else hit = true;
  });
  return hit && !good;
}
function list(L){ return arr(L).filter(ok); }
ok.why = why; ok.hiddenName = hiddenName; ok.list = list;
W._gcSubOk = ok;
W._gcSubsOk = list;
})(window);
