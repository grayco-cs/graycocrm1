/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   patch DUPFIX — the Projects list: "⚠ Duplicate of B196" (a job that shares an estimate with an older live job) with
   "🗄 Archive this duplicate" (archive only, ↩ Undo), and "⚠ Customer looks wrong — fix" (a client / customer that is a bid /
   RFP title, not the job) that opens 🔎 Client check on that job. Owners / admins and the office only; nothing changes until
   a person taps. No timer, no cloud read.
   API: window._gcDupFix = { chip, archive, unarchive, custRows, stats }
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(W){
'use strict';
if (W.__GC_DUPFIX_UI__) return; W.__GC_DUPFIX_UI__ = true;
var D = W.document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function nowIso(){ return new Date().toISOString(); }
function warn(e){ try { console.warn('[GC DUPFIX]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function K(){ return W._gcDupFixCore || null; }
var STATS = { archived: 0, undone: 0, custRows: 0 };

/* ── who: the Owners / admins and the office ── */
var WHO = { at: 0, v: null };
function me(){
  if (WHO.v && Date.now() - WHO.at < 5000) return WHO.v;
  var email = ''; try { email = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {}
  var u = (email && arr(crm().users).filter(function(x){ return low(x.email) === email; })[0]) || null;
  try { if (!u && typeof W._gcMeUser === 'function') u = W._gcMeUser(); } catch (e) {}
  u = u || {};
  var admin = false; try { admin = !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) {}
  var role = low(u.role) + ' ' + low(u.profile);
  if (!admin) admin = /\badmin|owner/.test(role) || low(u.payType) === 'owner';
  var office = /office/.test(role) || /^office@/.test(email);
  WHO = { at: Date.now(), v: { email: email, name: s(u.name) || email, may: !!email && (admin || office) } };
  return WHO.v;
}

/* ── one index per projects list (the rows read it in O(1)) ── */
var IX = { ref: null, len: -1, ix: null, cref: null, clen: -1, cust: {}, lref: null, llen: -1, leads: {} };
function ix(){
  var P = crm().projects, k = K(); if (!k) return null;
  if (IX.ref !== P || IX.len !== arr(P).length || !IX.ix) { IX.ref = P; IX.len = arr(P).length; IX.ix = k.index(P); }
  return IX.ix;
}
function custs(){ var c = W._graycoCustomers; if (!Array.isArray(c) || !c.length) c = crm().customers; return Array.isArray(c) ? c : []; }
function custById(id){
  var C = custs(); if (IX.cref !== C || IX.clen !== C.length) { IX.cref = C; IX.clen = C.length; IX.cust = {}; arr(C).forEach(function(c){ if (s(c.id) && !IX.cust[s(c.id)]) IX.cust[s(c.id)] = c; }); }
  return IX.cust[s(id)] || null;
}
function leadsById(){
  var L = crm().leads; if (IX.lref !== L || IX.llen !== arr(L).length) { IX.lref = L; IX.llen = arr(L).length; IX.leads = {}; arr(L).forEach(function(l){ if (s(l.id)) IX.leads[s(l.id)] = l; }); }
  return IX.leads;
}
function job(pid){ var I = ix(); return I ? I.byId[s(pid)] || null : null; }
function dupOf(p){ var I = ix(), k = K(); if (!I || !k || !p) return null; var cur = I.byId[s(p.id)] || p; return k.dupOf(cur, I); }
function custWrong(p){ var k = K(); if (!k || !p) return ''; try { return k.custLooksWrong(p, custById(p.customerId || p.custId), leadsById()); } catch (e) { return ''; } }

/* ── 🗄 Archive this duplicate (a person's tap; archive only, never deleted) + ↩ Undo ── */
function patchJob(pid, patch, why){ if (typeof W._gcxPatchJob !== 'function') return Promise.resolve(false); return Promise.resolve(W._gcxPatchJob(String(pid), patch, why)).catch(function(e){ warn(e); return false; }); }
function act(p, at, by, text){ return arr(p.activity).concat([{ at: at, by: by, type: 'note', text: text }]).slice(-200); }
function archive(pid){
  var w = me(); if (!w.may) return Promise.resolve(false);
  var p = job(pid), o = p && dupOf(p); if (!p || !o) return Promise.resolve(false);
  var at = nowIso(), lab = K().label(o), why = 'duplicate of ' + lab + ' (the same estimate)';
  var patch = { status: 'archived', archived: true, archivedAt: at, archivedBy: w.name, archivedWhy: why, statusBeforeArchive: s(p.status),
    dupOf: { pid: s(o.id), label: lab, at: at, by: w.name },
    statusLog: arr(p.statusLog).concat([{ from: s(p.status), to: 'archived', at: at, why: why, by: w.name }]).slice(-50),
    activity: act(p, at, w.name, '🗄 Archived as a duplicate of ' + lab + ' (' + w.name + ') — not deleted') };
  STATS.archived++;
  return patchJob(pid, patch, '🗄 Archived: duplicate of ' + lab).then(function(ok){
    if (ok) toast('🗄 ' + (s(p.name) || 'Job') + ' archived as a duplicate of ' + lab + ' — not deleted', function(){ unarchive(pid); });
    return ok;
  });
}
function unarchive(pid){
  var w = me(); if (!w.may) return Promise.resolve(false);
  var p = job(pid); if (!p || !p.dupOf) return Promise.resolve(false);
  var at = nowIso(), back = s(p.statusBeforeArchive) || 'estimating';
  var patch = { status: back, archived: false, archivedAt: '', archivedBy: '', archivedWhy: '', dupOf: null, dupUndo: { at: at, by: w.name, was: p.dupOf },
    statusLog: arr(p.statusLog).concat([{ from: 'archived', to: back, at: at, why: '↩ Undo: archive as a duplicate', by: w.name }]).slice(-50),
    activity: act(p, at, w.name, '↩ Undo: put back from the archive (' + w.name + ')') };
  STATS.undone++;
  return patchJob(pid, patch, '↩ Undo: archived duplicate');
}
function toast(msg, onUndo){
  try {
    if (!D || !D.body) return;
    var old = D.getElementById('gc-dupfix-toast'); if (old) old.remove();
    var t = D.createElement('div'); t.id = 'gc-dupfix-toast'; t.setAttribute('data-gc-keep', '1'); t.setAttribute('role', 'status');
    t.style.cssText = 'position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147482500;background:#fff;color:#1f2937;border:1px solid #cbd5e1;padding:8px 12px;border-radius:10px;font:600 13px Inter,-apple-system,Segoe UI,Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.18);display:flex;gap:10px;align-items:center;max-width:calc(100vw - 32px)';
    var sp = D.createElement('span'); sp.textContent = msg; t.appendChild(sp);
    var b = D.createElement('button'); b.type = 'button'; b.textContent = '↩ Undo';
    b.style.cssText = 'border:1px solid #cbd5e1;background:#f8fafc;color:#1f2937;border-radius:7px;padding:4px 10px;font:700 12px inherit;cursor:pointer;min-height:28px';
    b.onclick = function(){ try { t.remove(); } catch (e) {} onUndo(); };
    t.appendChild(b); D.body.appendChild(t);
    later(function(){ try { t.remove(); } catch (e) {} }, 12000);
  } catch (e) { warn(e); }
}

/* ── the Projects row ── */
var PILL = { fontSize: 9.5, fontWeight: 700, borderRadius: 999, padding: '1px 7px', marginLeft: 5, whiteSpace: 'nowrap', display: 'inline-block', lineHeight: '15px', verticalAlign: 'middle', fontFamily: 'inherit' };
function chip(jt, e){
  try {
    if (!jt || !e || jt.archived === true || jt.deleted === true || !K()) return null;
    if (!me().may) return null;
    var kids = [], stop = function(ev){ try { ev.stopPropagation(); } catch (x) {} };
    var o = dupOf(jt);
    if (o) {
      var lab = K().label(o);
      kids.push(e.jsx('span', { key: 'dup', 'data-gc-dup-of': s(o.id), title: 'Shares an estimate with the older job ' + lab + (s(o.name) ? ' (' + s(o.name) + ')' : ''), style: Object.assign({}, PILL, { background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d' }), children: '⚠ Duplicate of ' + lab }));
      kids.push(e.jsx('button', { key: 'dupa', type: 'button', 'data-gc-dup-archive': s(jt.id), title: 'Archive this job (not deleted) — ↩ Undo right after',
        onClick: function(ev){ stop(ev); archive(s(jt.id)); }, style: Object.assign({}, PILL, { cursor: 'pointer', background: '#fff', color: '#7c2d12', border: '1px solid #fdba74' }), children: '🗄 Archive this duplicate' }));
    }
    var cw = custWrong(jt);
    if (cw) kids.push(e.jsx('button', { key: 'cw', type: 'button', 'data-gc-cust-wrong': s(jt.id), title: cw,
      onClick: function(ev){ stop(ev); try { if (W._gcClientFix && W._gcClientFix.panel) W._gcClientFix.panel(s(jt.id)); } catch (x) { warn(x); } },
      style: Object.assign({}, PILL, { cursor: 'pointer', background: '#fff7ed', color: '#9a3412', border: '1px solid #fdba74' }), children: '⚠ Customer looks wrong — fix' }));
    if (!kids.length) return null;
    return e.jsx('span', { 'data-gc-dupfix': s(jt.id), onClick: stop, style: { display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap' }, children: kids });
  } catch (x) { warn(x); return null; }
}

/* ── 🔎 Client check: the jobs whose customer looks wrong are listed there too (the existing picker; nothing automatic) ── */
function custRows(I, R, CF){
  try {
    var have = {}; arr(R).forEach(function(r){ have[s(r.pid)] = 1; });
    arr(I && I.jobs).forEach(function(p){
      if (have[s(p.id)] || p.deleted === true || p.archived === true) return;
      var why = custWrong(p); if (!why) return;
      var sug = []; try { sug = CF && CF.suggest ? CF.suggest(I, p) : []; } catch (e) {}
      R.push({ pid: s(p.id), name: s(p.name), client: s(p.client), po: s(p.autoPO || p.po), status: s(p.status), why: '⚠ Customer looks wrong: ' + why, open: false, suggest: sug, clearContact: false });
      STATS.custRows++;
    });
  } catch (e) { warn(e); }
  return R;
}

W._gcDupFix = { chip: chip, archive: archive, unarchive: unarchive, custRows: custRows, dupOf: function(pid){ return dupOf(job(pid)); }, custWrong: function(pid){ return custWrong(job(pid)); }, stats: function(){ return Object.assign({}, STATS); } };
try { console.log('[GC] ⚠ Duplicate jobs (same estimate) and wrong customers are flagged on Projects; archive only on a tap (patch DUPFIX) — _gcDupFix.stats()'); } catch (e) {}
})(window);
