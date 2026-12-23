/* __GC_PATCH_OWN1209__ — patch OWN1209 (owner answers 12/9). Titles only, gated by role, never by a name.   (tools/patch_OWN1209.py)
   1. 📋 PASTE A TEXT lives in the estimate builder (owner: "paste a text can be in the estimate build for when a pm texts a customer and
      they need to make an official estimate from it"). It is no longer a main button on the phone Home (HOME / QUICK lists, edited in
      place). The desktop 📐 Estimate Builder (and the builder on a phone) gets a "📋 Paste a text" card at the top of the Estimate tab;
      the PM's simple phone estimate (patch PHONEEST) on a job gets a "📋 Paste their text" box (a new customer's estimate already has
      FIELDSIMPLE's). 🔎 Read it = patch FIELDPASTE's reader (_gcFieldPaste.readFull) → only EMPTY boxes are filled: Customer / GC,
      📞 Customer phone, Job address, Job / Project name (the customer's name), the scope. Labor, lines, amounts and prices are NEVER
      filled — they stay blank for the PM. Anything the reader is unsure of stays blank.
   5. ONE-TIME CLEAN-UPS that ran on a button: "Leads → ↩ Restore priorities" (patch LEADKEEP _gcLeadKeep.restoreBackup — fills only
      EMPTY priorities / stages / assignees) and the Bid portal's "🧹 Clean up auto-added jobs" (bid-hub op cleanup — archives, never
      deletes). Each runs ONCE by itself, the first time an Owner / Executive (admin) or the office opens the desktop CRM after this
      release, through the same code path; the once-flags and a history live in gc_kv "gc_autorun_once"; a small note (not a pop-up)
      says what ran, with ↩ Undo for the clean-up (an admin: the bid portal's own restore, job by job). The buttons stay.
   API: window._gcOwn1209 = { fill(text, where), autorun(force), undoCleanup(), state() } */
(function(W, D){
'use strict';
if (W.__GC_PATCH_OWN1209__) return; W.__GC_PATCH_OWN1209__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC OWN1209]', e && e.message || e); } catch (x) {} }
var S = { reads: 0, fills: [], auto: [], note: null };
function FP(){ return W._gcFieldPaste || null; }
function fire(el){ try { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {} }

/* ═════ 1. 📋 Paste a text — the reader fills only empty boxes; never labor / prices ═════ */
function readIt(text){
  var P = FP(); if (!P) return Promise.reject(new Error('The text reader is not on this device yet — reload.'));
  S.reads++;
  return Promise.resolve(P.readFull ? P.readFull(text) : P.read(text));
}
function putVal(el, v){ if (!el || !s(v) || s(el.value)) return false; el.value = s(v); fire(el); return true; }
/* the builder's own scope (top-level `scope` / `openSlots` / `activeSlot` of the Estimate Builder script) */
function syncBuilderScope(){
  try { var el = D.getElementById('scope-text'); if (!el || typeof scope !== 'object' || !scope) return; scope.text = el.value;   /* eslint-disable-line no-undef */
    if (typeof openSlots !== 'undefined' && typeof activeSlot !== 'undefined' && openSlots && openSlots[activeSlot]) openSlots[activeSlot].scope = Object.assign({}, scope); } catch (e) {}   /* eslint-disable-line no-undef */
}
function fillBuilder(f){
  var got = [], kept = [], none = [];
  var one = function(id, v, label){ var el = D.getElementById(id); if (!el) return; if (!s(v)) { none.push(label); return; } if (s(el.value)) { kept.push(label); return; } if (putVal(el, v)) got.push(label); };
  one('ej-gc', f.name, 'Customer');
  one('ej-cphone', f.phone, 'Phone');
  one('ej-address', f.address, 'Job address');
  one('ej-name', f.name || s(f.address).split(',')[0], 'Job name');
  one('scope-text', f.scope, 'Scope');
  if (got.indexOf('Scope') >= 0) syncBuilderScope();
  return { got: got, kept: kept, none: none };
}
function fillPhone(o, f){
  var got = [], kept = [], none = [];
  var sc = o.querySelector('[data-pe-f="scope"]');
  if (sc) { if (!s(f.scope)) none.push('Scope'); else if (s(sc.value)) kept.push('Scope'); else if (putVal(sc, f.scope)) got.push('Scope'); }
  return { got: got, kept: kept, none: none };
}
function sayFill(r, f){
  var t = r.got.length ? '✓ Filled: ' + r.got.join(', ') + '.' : 'Nothing new to fill.';
  if (r.kept.length) t += ' Kept what was typed: ' + r.kept.join(', ') + '.';
  if (r.none.length) t += ' Not in the text (left blank): ' + r.none.join(', ') + '.';
  if (f && s(f.email)) t += ' E-mail in the text: ' + s(f.email) + '.';
  return t + ' Labor and prices are yours to fill.';
}
/* the desktop / builder card */
var CARD_CSS = '#gc-own-paste{margin-bottom:.875rem}#gc-own-paste summary{cursor:pointer;font-weight:700;font-size:13px;color:#334155;list-style:revert}' +
  '#gc-own-paste textarea{width:100%;min-height:90px;box-sizing:border-box;margin-top:8px;font:13px/1.4 inherit;padding:8px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#1f2937}' +
  '#gc-own-paste .op-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px}#gc-own-paste .op-m{font-size:12px;color:#475569;margin-top:4px}' +
  '#gc-own-paste .op-st{font-size:12px;color:#334155;overflow-wrap:anywhere}#gc-own-paste .op-st.ok{color:#166534}#gc-own-paste .op-st.bad{color:#b45309}';
function cardCss(){ if (D.getElementById('gc-own-paste-css')) return; var st = D.createElement('style'); st.id = 'gc-own-paste-css'; st.textContent = CARD_CSS; (D.head || D.documentElement).appendChild(st); }
function addCard(){
  var tab = D.getElementById('tab-est'); if (!tab || D.getElementById('gc-own-paste')) return !!tab;
  cardCss();
  var c = D.createElement('details'); c.id = 'gc-own-paste'; c.className = 'card';
  c.innerHTML = '<summary>📋 Paste a text — make this estimate from a customer\'s text</summary>' +
    '<div class="op-m">Paste the text thread with the customer. 🔎 Read it fills the empty boxes it can: customer, phone, job address, job name and the scope (📋 Scope tab). Labor, lines and prices are never filled. Nothing is sent to anyone.</div>' +
    '<textarea id="gc-own-paste-text" data-op="text" placeholder="Paste the customer\'s text thread here"></textarea>' +
    '<div class="op-row"><button type="button" class="btn pri" data-op-a="read">🔎 Read it</button><button type="button" class="btn" data-op-a="clip">📋 Paste</button><span class="op-st" data-op-st role="status" aria-live="polite"></span></div>';
  var first = tab.querySelector('.card'); if (first) tab.insertBefore(c, first); else tab.appendChild(c);
  var st = function(t, cls){ var e = c.querySelector('[data-op-st]'); if (e) { e.className = 'op-st' + (cls ? ' ' + cls : ''); e.textContent = t; } };
  var go = function(){
    var text = s(c.querySelector('[data-op="text"]').value); if (!text) { st('Paste the text in the box first.', 'bad'); return; }
    st('Reading…');
    readIt(text).then(function(f){ var r = fillBuilder(f || {}); S.fills.push({ where: 'builder', got: r.got }); st(sayFill(r, f), r.got.length ? 'ok' : ''); }, function(e){ st(s(e && e.message) || 'Could not read it — type the boxes.', 'bad'); });
  };
  c.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('[data-op-a]') : null; if (!b) return;
    e.preventDefault(); var a = b.getAttribute('data-op-a');
    if (a === 'read') return go();
    if (a === 'clip') {
      var ta = c.querySelector('[data-op="text"]');
      try { navigator.clipboard.readText().then(function(t){ if (!s(t)) { st('The clipboard is empty — paste into the box (Ctrl+V).', 'bad'); return; } ta.value = t; go(); }, function(){ st('This browser did not let the CRM read the clipboard — paste into the box (Ctrl+V).', 'bad'); }); }
      catch (x) { st('Paste into the box (Ctrl+V).', 'bad'); }
    }
  });
  return true;
}
(function wrapBuilder(n){
  var B = W.gcEstBuilder; if (!B || typeof B.open !== 'function') { if ((n || 0) < 60) later(function(){ wrapBuilder((n || 0) + 1); }, 500); return; }
  if (B.open.__own1209) return;
  var orig = B.open;
  B.open = function(){ var r = orig.apply(this, arguments); var k = 0; (function tryAdd(){ try { if (addCard()) return; } catch (e) { warn(e); } if (k++ < 40) later(tryAdd, 100); })(); return r; };
  B.open.__own1209 = true;
  try { addCard(); } catch (e) {}
})();
/* the PM's simple phone estimate (patch PHONEEST) on a job: a 📋 box above the scope (a new customer's estimate has FIELDSIMPLE's) */
function addPhoneBox(o){
  if (!o || !o.isConnected || o.querySelector('[data-own-pe]') || o.querySelector('[data-fs-new]')) return;
  var sc = o.querySelector('[data-pe-f="scope"]'); var sec = sc && sc.closest('.sec'); if (!sec) return;
  var box = D.createElement('div'); box.className = 'sec'; box.setAttribute('data-own-pe', '1');
  box.innerHTML = '<label for="gcown-pe-text">📋 Paste their text</label><textarea id="gcown-pe-text" data-own-pe-text rows="3" placeholder="Paste the customer\'s text — the scope fills in"></textarea>' +
    '<div class="m">Only the scope is filled. Lines and prices stay for you.</div><button type="button" class="save" data-own-pe-read style="width:100%;margin-top:6px">🔎 Read it</button><div class="st" data-own-pe-st role="status"></div>';
  sec.parentNode.insertBefore(box, sec);
  var st = function(t, cls){ var e = box.querySelector('[data-own-pe-st]'); if (e) { e.className = 'st on ' + (cls || ''); e.textContent = t; } };
  box.querySelector('[data-own-pe-read]').addEventListener('click', function(e){
    e.preventDefault();
    var text = s(box.querySelector('[data-own-pe-text]').value); if (!text) { st('Paste the text in the box first.', 'warn'); return; }
    st('Reading…');
    readIt(text).then(function(f){ var r = fillPhone(o, f || {}); S.fills.push({ where: 'phone', got: r.got }); st(sayFill(r, null), r.got.length ? 'ok' : 'warn'); }, function(x){ st(s(x && x.message) || 'Could not read it — type the scope.', 'warn'); });
  });
}
(function wrapPhone(n){
  var PE = W._gcPhoneEst; if (!PE || typeof PE.open !== 'function') { if ((n || 0) < 60) later(function(){ wrapPhone((n || 0) + 1); }, 500); return; }
  if (PE.open.__own1209) return;   /* FIELDSIMPLE's wrap (before or after ours) adds its own box first; ours looks a moment later */
  var orig = PE.open;
  PE.open = function(){ var o = orig.apply(this, arguments); try { var el = o && o.nodeType ? o : D.getElementById('gc-phest'); later(function(){ try { addPhoneBox(el && el.isConnected ? el : D.getElementById('gc-phest')); } catch (e) { warn(e); } }, 0); } catch (e) { warn(e); } return o; };
  Object.keys(orig).forEach(function(k){ PE.open[k] = orig[k]; }); PE.open.__own1209 = true;
})();

/* ═════ 5. the one-time clean-ups (Owner / Executive / office, the desktop CRM) ═════ */
var KV = 'gc_autorun_once', LS = 'gc_autorun_once_local';
function lsGet(k){ try { return W.localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v){ try { W.localStorage.setItem(k, v); } catch (e) {} }
function sbBase(){ return s(lsGet('grayco_sb_url') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function hdr(k){ var h = { apikey: k }; try { var t = W.__GC_AUTH__ && W.__GC_AUTH__.token && W.__GC_AUTH__.token(); if (t) h.Authorization = 'Bearer ' + t; } catch (e) {} return h; }
function kvGet(){
  var k = s(lsGet('grayco_sb_key')); if (!k || !W.fetch) return Promise.resolve(undefined);
  return W.fetch(sbBase() + '/rest/v1/gc_kv?key=eq.' + KV + '&select=value', { headers: hdr(k), cache: 'no-store' })
    .then(function(r){ return r && r.ok ? r.json() : undefined; }).then(function(rows){ if (!Array.isArray(rows)) return undefined; var v = rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' ? v : {}; }, function(){ return undefined; });
}
function kvPut(v){
  var k = s(lsGet('grayco_sb_key')); if (!k || !W.fetch) return Promise.resolve(false);
  var was = W.__GC_MANUAL_SAVE__; try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {}
  var at = new Date().toISOString();
  return W.fetch(sbBase() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: Object.assign(hdr(k), { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ key: KV, value: v, updated_at: at }) })
    .then(function(r){ return !!(r && r.ok); }, function(){ return false; }).then(function(ok){ try { W.__GC_MANUAL_SAVE__ = was; } catch (e) {} return ok; });
}
/* record a task's outcome + a history line (read the newest copy first so two computers never undo each other) */
function record(task, entry, line){
  return kvGet().then(function(v){
    v = v && typeof v === 'object' ? v : {};
    if (task) v[task] = entry;
    v.log = arr(v.log).concat([line]).slice(-50); v.v = 1;
    return kvPut(v);
  });
}
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function office(){ try { return typeof W._gcIsOfficeFull === 'function' && !!W._gcIsOfficeFull(); } catch (e) { return false; } }
function viewingAs(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
function desk(){ try { if (W._gcDevice && typeof W._gcDevice.fieldDevice === 'function') return !W._gcDevice.fieldDevice(); } catch (e) {} return (W.innerWidth || 0) > 760; }
function eligible(){ return !!myEmail() && !viewingAs() && desk() && (realAdmin() || office()); }
function fn(path, body){
  return W.fetch('/.netlify/functions/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) { var e = new Error(j.error || ('The server answered ' + r.status)); e.status = r.status; throw e; } return j; }); });
}
/* a transport / permission failure is tried again next time; any other answer counts as the one run */
function retryable(e){ return !!e && (e.status === 401 || e.status === 403 || e.status >= 500 || /fetch|network|HTTP 5|admins only|401|403|timed? ?out/i.test(s(e.message))); }
var TASKS = [
  { id: 'restoreprio', label: '↩ Restore priorities',
    ready: function(){ return !!(W._gcLeadKeep && typeof W._gcLeadKeep.restoreBackup === 'function' && typeof W._setLeads === 'function'); },
    run: function(){ return W._gcLeadKeep.restoreBackup().then(function(c){ return { prio: c.prio || 0, other: c.other || 0, leads: c.leads || 0, from: s(c.at) }; }); },
    say: function(r){ return '↩ Restored ' + r.prio + ' lead priorit' + (r.prio === 1 ? 'y' : 'ies') + (r.other ? ' (+ ' + r.other + ' stage / assignee)' : '') + ' from the nightly backup — only empty ones were filled.'; } },
  { id: 'bidcleanup', label: '🧹 Clean up auto-added jobs',
    ready: function(){ return true; },
    run: function(){ return fn('bid-hub', { op: 'cleanup', dry: true }).then(function(d){ if (!d || !d.count) return { archived: 0, ids: [] };
      return fn('bid-hub', { op: 'cleanup' }).then(function(x){ try { if (W._gcBidPost && W._gcBidPost.jobs) W._gcBidPost.jobs(true); } catch (e) {} return { archived: +x.archived || 0, ids: arr(x.ids).map(s).filter(Boolean) }; }); }); },
    say: function(r){ return '🧹 ' + r.archived + ' auto-added bid job' + (r.archived === 1 ? '' : 's') + ' archived (never deleted — 🗄 Archived on the Bid portal).'; } }
];
var RUN = { busy: false, done: false };
function localDone(){ try { return JSON.parse(lsGet(LS) || '{}') || {}; } catch (e) { return {}; } }
function markLocal(id){ var m = localDone(); m[id] = new Date().toISOString(); lsSet(LS, JSON.stringify(m)); }
function autorun(force){
  if (RUN.busy || (RUN.done && !force)) return Promise.resolve(S.auto);
  if (!eligible()) return Promise.resolve(null);
  RUN.busy = true;
  return kvGet().then(function(v){
    if (v === undefined) { RUN.busy = false; return null; }   /* the flags could not be read: never guess, try on the next open */
    var loc = localDone(), todo = TASKS.filter(function(t){ return !(v[t.id] && v[t.id].at) && !loc[t.id]; });
    var by = myEmail(), chain = Promise.resolve(), ran = [];
    todo.forEach(function(t){
      chain = chain.then(function(){
        if (!t.ready()) return null;
        markLocal(t.id);
        var at = new Date().toISOString();
        return t.run().then(function(r){
          var line = { at: at, by: by, what: t.id, text: 'Ran by itself (once): ' + t.label + ' — ' + t.say(r) };
          var e = { at: at, by: by, ok: true, result: r }; ran.push({ id: t.id, ok: true, r: r, text: t.say(r) }); S.auto.push(line);
          return record(t.id, e, line);
        }, function(err){
          if (retryable(err)) { var m = localDone(); delete m[t.id]; lsSet(LS, JSON.stringify(m)); S.auto.push({ at: at, what: t.id, retry: s(err && err.message) }); return null; }
          var line = { at: at, by: by, what: t.id, text: 'Ran by itself (once): ' + t.label + ' — ' + s(err && err.message) };
          ran.push({ id: t.id, ok: false, text: t.label + ': ' + s(err && err.message) }); S.auto.push(line);
          return record(t.id, { at: at, by: by, ok: false, error: s(err && err.message) }, line);
        });
      });
    });
    return chain.then(function(){ RUN.busy = false; RUN.done = true;
      /* the note only when something changed: a run that found nothing, or could not run, is in the history only (patch QUIETPAGES) */
      var shown = ran.filter(function(x){ return x.ok && (x.r && ((+x.r.prio || 0) + (+x.r.other || 0) + (+x.r.archived || 0)) > 0); });
      if (shown.length) note(shown); return ran; });
  }, function(e){ RUN.busy = false; warn(e); return null; });
}
/* the small note (not a pop-up): what ran, ↩ Undo for the clean-up (an admin: the bid portal's own restore) */
function note(ran){
  var old = D.getElementById('gc-own-autonote'); if (old) old.remove();
  var n = D.createElement('div'); n.id = 'gc-own-autonote'; n.setAttribute('role', 'status'); n.setAttribute('data-gc-keep', '1');
  n.style.cssText = 'position:fixed;right:16px;top:64px;z-index:2147483000;max-width:min(420px,calc(100vw - 32px));box-sizing:border-box;background:#fff;color:#1f2937;border:1px solid #bbf7d0;border-left:4px solid #16a34a;border-radius:10px;padding:10px 12px;font:13px/1.4 system-ui,Arial,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.08)';
  var cl = ran.filter(function(x){ return x.id === 'bidcleanup' && x.ok && x.r && arr(x.r.ids).length; })[0];
  S.note = { ran: ran, undo: cl ? arr(cl.r.ids) : [] };
  n.innerHTML = '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><b>Done by itself, once</b><button type="button" data-own-an="x" aria-label="Close" style="border:0;background:none;font-size:16px;cursor:pointer;color:#475569">✕</button></div>' +
    ran.map(function(x){ return '<div data-own-an-line="' + esc(x.id) + '">' + esc(x.text) + '</div>'; }).join('') +
    (cl && realAdmin() ? '<div style="margin-top:6px"><button type="button" data-own-an="undo" style="border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:6px;padding:4px 10px;cursor:pointer;font:600 12px system-ui">↩ Undo the clean-up</button> <span data-own-an-st></span></div>'
      : cl ? '<div style="margin-top:4px;color:#475569">An Owner can bring any of them back from 🗄 Archived.</div>' : '');
  n.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('[data-own-an]') : null; if (!b) return;
    var a = b.getAttribute('data-own-an');
    if (a === 'x') { n.remove(); return; }
    if (a === 'undo') { b.disabled = true; undoCleanup().then(function(r){ var t = n.querySelector('[data-own-an-st]'); if (t) t.textContent = '↩ ' + r.restored + ' put back' + (r.failed ? ' · ' + r.failed + ' could not be' : '') + '.'; }); }
  });
  (D.body || D.documentElement).appendChild(n);
}
function undoCleanup(){
  var ids = S.note ? S.note.undo.slice() : [], ok = 0, bad = 0, chain = Promise.resolve();
  if (!realAdmin()) return Promise.resolve({ restored: 0, failed: ids.length });
  ids.forEach(function(id){ chain = chain.then(function(){ return fn('bid-hub', { op: 'restore', jobId: id }).then(function(){ ok++; }, function(){ bad++; }); }); });
  return chain.then(function(){
    var at = new Date().toISOString();
    if (S.note) S.note.undo = [];
    try { if (W._gcBidPost && W._gcBidPost.jobs) W._gcBidPost.jobs(true); } catch (e) {}
    return record('', null, { at: at, by: myEmail(), what: 'bidcleanup-undo', text: '↩ Undo of the one-time clean-up: ' + ok + ' bid job' + (ok === 1 ? '' : 's') + ' restored' + (bad ? ', ' + bad + ' not' : '') }).then(function(){ return { restored: ok, failed: bad }; });
  });
}
/* when: once the data is in (the leads list ready), a few seconds after the desktop opens; never on a timer after that */
(function waitBoot(n){
  n = n || 0;
  var ready = false; try { ready = !!W._crm && (typeof W._gcDataLoaded !== 'function' || !!W._gcDataLoaded()) && !!myEmail(); } catch (e) {}
  if (!ready || (n < 40 && !TASKS[0].ready())) { if (n < 60) later(function(){ waitBoot(n + 1); }, 2000); return; }
  later(function(){ autorun(false); }, 1500);
})();

W._gcOwn1209 = { fill: function(text, where){ return readIt(text).then(function(f){ return where === 'phone' ? fillPhone(D.getElementById('gc-phest'), f) : fillBuilder(f); }); },
  addCard: addCard, autorun: autorun, undoCleanup: undoCleanup, eligible: eligible, tasks: TASKS.map(function(t){ return t.id; }),
  state: function(){ return { reads: S.reads, fills: S.fills.slice(-10), auto: S.auto.slice(-10), run: Object.assign({}, RUN), note: S.note }; } };
try { console.log('[GC] 📋 Paste a text in the estimate builder · one-time clean-ups run by themselves (patch OWN1209) — _gcOwn1209.state()'); } catch (e) {}
})(window, document);
