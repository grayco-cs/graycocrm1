/* estloop.js — patch ESTLOOP (owner 12/14, live: the Projects counts flipped every few seconds, "🧾 1 estimate added to Pipeline"
   came back again and again, and a job the owner had undone kept reappearing and disappearing).
   WHAT WAS WRONG: ESTPIPE made a Pipeline job by itself from a priced estimate. When that job was deleted / tombstoned (or the
   cloud held a deleted copy), the fresh re-check ignored deleted rows, so the job was made again; the cloud sync then hid it
   again, and the estimate write that followed kicked ESTPIPE once more — a loop.
   NOW (the safest rule until the owner decides):
     · an estimate NEVER makes a Pipeline job by itself. It puts ONE card in ✅ Approvals: "Waiting — add to Pipeline?"
       (gc_appr_cards, key card:estpipe:<estimate id>; adding the same key again never makes a second card and never re-opens
       a decided one). Staff approve → the job is made once (status Bidding), with the existing duplicate checks.
     · Not approved, ↩ Undo (archived), deleted / tombstoned, or a deleted copy in the cloud → the estimate is remembered as
       DECLINED and never makes or suggests a job again.
     · each estimate's job is made at most once on this computer (gc_estloop_done) and the "added to Pipeline" toast shows
       at most once per job.
     · the person's own buttons ("📁 Create Project (Bidding)") still make the job right away — that is a person's choice.
   No timers: it runs when ESTPIPE runs (an estimate saved here, the CRM loaded) and when a card is decided in the inbox.
   window._gcEstLoop = { gate, suggest, declined, decline, keyOf, posted, state } */
(function(W){
'use strict';
if (W._gcEstLoop) return;
var FN = '/.netlify/functions/appr-inbox';
var K_DECL = 'gc_estloop_declined', K_SUGG = 'gc_estloop_sugg', K_DONE = 'gc_estloop_done', K_TOAST = 'gc_estloop_toast';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function get(k){ try { var v = JSON.parse(localStorage.getItem(k) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
function put(k, o){ try { var ks = Object.keys(o); while (ks.length > 2000) delete o[ks.shift()]; localStorage.setItem(k, JSON.stringify(o)); } catch (e) {} }
function warn(e){ try { console.warn('[GC ESTLOOP]', e && e.message || e); } catch (x) {} }
var ST = { suggested: 0, declined: 0, approved: 0, skipped: 0, statusReads: 0, err: '' };

/* one card per estimate: the group's first (sorted) estimate id — the same on every computer */
function estKey(g){ var ids = arr(g && g.ids).map(s).filter(Boolean).slice().sort(); return ids[0] || ''; }
function keyOf(g){ var id = estKey(g); return id ? 'card:estpipe:' + id.replace(/[^A-Za-z0-9_.:|@-]/g, '_').slice(0, 140) : ''; }

/* DECLINED: by estimate id (any version of the group) */
function declined(g){ var D = get(K_DECL); return arr(g && g.ids).some(function(id){ return !!D[s(id)]; }); }
function decline(ids, why){
  var D = get(K_DECL), at = new Date().toISOString(), n = 0;
  arr(ids).forEach(function(id){ id = s(id); if (id && !D[id]) { D[id] = { at: at, why: s(why).slice(0, 120) }; n++; } });
  if (n) { put(K_DECL, D); ST.declined += n; }
  return n;
}
function done(g){ var M = get(K_DONE); return arr(g && g.ids).some(function(id){ return !!M[s(id)]; }); }
function markDone(g, pid){ var M = get(K_DONE), at = new Date().toISOString(); arr(g && g.ids).forEach(function(id){ if (s(id)) M[s(id)] = { at: at, pid: s(pid) }; }); put(K_DONE, M); }
/* the "added to Pipeline" toast: once per job id */
function toastOnce(pids){ var T = get(K_TOAST), fresh = arr(pids).filter(function(p){ return p && !T[p]; }); fresh.forEach(function(p){ T[p] = Date.now(); }); if (fresh.length) put(K_TOAST, T); return fresh; }

/* an estimate POSTED in the CRM (sent, submitted, posted to the portal, signed, final) — owner 12/14: Bidding until then */
function postedEst(e){
  if (!e || typeof e !== 'object') return false;
  if (/lost|declin|reject|cancel|void/i.test(s(e.status))) return false;
  if (/sent|submit|posted|final|accept|sign|won|award|approv/i.test(s(e.status))) return true;
  return !!(e.sentPdf || arr(e.sentPdfs).length || s(e.sentDate) || s(e.sentAt) || s(e._sentAt) || s(e.portalPostedAt) || s(e.postedAt) || s(e.signedAt));
}
function posted(ests){ return arr(ests).some(postedEst); }

function call(body){
  if (typeof W.fetch !== 'function') return Promise.resolve(null);
  return Promise.resolve().then(function(){ return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' }); })
    .then(function(r){ return r && r.ok ? r.json() : null; }).catch(function(){ return null; });
}
/* the card (once per key on this computer; the server never makes a second one for the same key) */
function suggest(g){
  var key = keyOf(g); if (!key || declined(g) || done(g)) return Promise.resolve(false);
  var S = get(K_SUGG); if (S[key]) return Promise.resolve(false);
  S[key] = Date.now(); put(K_SUGG, S); ST.suggested++;
  var e = g.priced || g.latest || {};
  var sub = [s(g.client), s(g.address)].filter(Boolean).join(' · ').slice(0, 120);
  return call({ op: 'add', card: { key: key, kind: 'estpipe_job', title: 'Waiting — add to Pipeline? ' + (s(g.name) || s(g.client) || 'an estimate').slice(0, 120), sub: sub,
    roles: ['admin', 'office', 'estsup'], onApprove: 'Makes ONE Pipeline job (Bidding) for this estimate', where: 'Projects → Pipeline', risk: 'medium',
    meta: { estId: estKey(g), estIds: arr(g.ids).slice(0, 20), estName: s(e.name || e.num || e.id).slice(0, 80) } } })
    .then(function(j){ if (!j || !j.ok) { var S2 = get(K_SUGG); delete S2[key]; put(K_SUGG, S2); return false; } return true; });
}
/* the card decisions for these keys (one read; only when ESTPIPE has something it would have made) */
function statuses(keys){
  if (!keys.length) return Promise.resolve({});
  ST.statusReads++;
  return call({ op: 'card_status', keys: keys.slice(0, 100) }).then(function(j){ return j && j.ok && j.statuses && typeof j.statuses === 'object' ? j.statuses : null; });
}
/* ESTPIPE's queue of groups it would have made: approved → make (once), not approved → declined, nothing yet → the card.
   make(list) is ESTPIPE's fresh re-check + make; returns its promise. opt.suggest false (the backfill) → no cards. */
function gate(Q, make, opt){
  opt = opt || {};
  var SG = get(K_SUGG);
  var live = arr(Q).filter(function(g){ if (declined(g) || done(g) || SG[keyOf(g)]) { ST.skipped++; return false; } return !!keyOf(g); });   /* suggested from here already: the inbox decision acts on this page (event) */
  if (!live.length) return Promise.resolve(null);
  return Promise.resolve(opt.check ? opt.check(live) : live).then(function(L){
    live = arr(L); if (!L || !live.length) return null;
    return statuses(live.map(keyOf));
  }).then(function(M){
    if (!M) return null;   /* the cloud could not be read: nothing made, nothing suggested (tried again on the next save) */
    var go = [];
    live.forEach(function(g){
      var st = s(M[keyOf(g)]);
      if (st === 'approved') go.push(g);
      else if (st === 'rejected' || st === 'done' || st === 'stale') decline(g.ids, 'Approvals: ' + st);
      else if (!st && opt.suggest !== false) suggest(g);
    });
    if (!go.length) return null;
    ST.approved += go.length;
    return make(go);
  }).catch(function(e){ ST.err = s(e && e.message || e); warn(e); return null; });
}
/* a card decided in the inbox on this page */
W.addEventListener('gc-inbox-decided', function(ev){
  try {
    var d = ev && ev.detail || {}, key = s(d.key); if (key.indexOf('card:estpipe:') !== 0) return;
    if (d.op === 'reject') { var g0 = W._gcEstPipe && W._gcEstPipe.groupByKey ? W._gcEstPipe.groupByKey(key) : null; decline(g0 ? g0.ids : [key.slice(13)], 'Approvals: not approved'); return; }
    if (d.op === 'approve' && W._gcEstPipe && W._gcEstPipe.approve) W._gcEstPipe.approve(key);
  } catch (e) { warn(e); }
});
W._gcEstLoop = { gate: gate, suggest: suggest, declined: declined, decline: decline, done: done, markDone: markDone, toastOnce: toastOnce, keyOf: keyOf, posted: posted, postedEst: postedEst,
  state: function(){ return Object.assign({ declined: Object.keys(get(K_DECL)).length, suggestedKeys: Object.keys(get(K_SUGG)).length }, ST); } };
try { console.log('[GC] 🧾 An estimate suggests its Pipeline job in ✅ Approvals (no job made by itself; undone / deleted never come back) — patch ESTLOOP, _gcEstLoop.state()'); } catch (e) {}
})(window);
