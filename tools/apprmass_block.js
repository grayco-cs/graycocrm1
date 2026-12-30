/* __GC_PATCH_APPRMASS__ — ✅ Approvals: "Select" → tick cards, or "Select all" in a section → Approve n · Clear n · Delete n, computer and phone
   (tools/patch_BIDASK.py; owner 12/29: "can mass approve things too, all in approvals").
   · One box in the page says first what will happen, in plain words, with the money in all. Then each card goes through its own normal
     approval, one after the other, with every check it has (pay check, limits, role, already decided). One that can't stays, with the reason.
   · Never here, no tick box (owner: never mass e-mail or text anyone): anything that goes to a customer or a sub, payroll, contracts and
     signatures, change orders, awards, bid posting, ads that cost money, marketing posts (each is read first). Those are decided one at a time.
   · Nothing is approved twice: one run at a time, and a card is looked up again right before its turn.
   No timer, no cloud call of its own. Console: _gcApprMass.state() */
(function(){
'use strict';
var W = window, D = document; if (W._gcApprMass) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC APPRMASS]', e && e.message || e); } catch (x) {} }
function money(n){ return (+n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' }); }
function A(){ return W._gcAPX || {}; }
var S = { on: false, sel: {}, sec: {}, ask: '', run: null, res: null, v: 0 };
var Q = { l: null, n: 0, m: {} };
function raw(id){ var c = null; try { c = W._gcCustApprovals ? W._gcCustApprovals() : null; } catch (e) {} var l = arr(c && c.all); if (Q.src !== (c && c.all) || Q.n !== l.length) { Q = { src: c && c.all, n: l.length, m: {} }; l.forEach(function(x){ Q.m[s(x.id)] = x; }); } return Q.m[s(id)] || null; }
var NEVER = /payroll|pay_?run|f941|contract|sign|award|bid|p10|spend|budget|campaign|boost|change_order|^co$|co_price|lien|waiver|agreement|refund|payout|invoice|portal|invite|offer_letter|golive|welcome/;
var NEVER_T = /payroll|contract|to sign|signature|change order|\baward|\bbid\b|lien waiver|refund/;
/* what this card is in the list of what will happen; '' = one at a time, no tick box */
function what(r){
  if (!r || !r.mine || !r.approve || (A().busy && A().busy(r.key))) return '';
  try { if (W._gcCardSrc && W._gcCardSrc.held(r)) return ''; } catch (e) {}
  if (r.src === 'sub') return 'sub';
  if (r.src === 'exp') return 'exp';
  if (A().asg && A().asg(r)) return 'lead';
  if (r.src !== 'queue') return '';
  var x = raw(r.id), k = low(x && x.kind); if (!x || x.status !== 'waiting') return '';
  if (k === 'dup_review') return 'dup';
  if (NEVER.test(k)) return '';
  if (/^(social_post|soc_\w+|mkt_\w+|review_reply|gbp_reply)$/.test(k)) return '';   /* patch MKTEITHER: nobody approves words he did not see: a post is decided on its own card */
  if (NEVER_T.test(low(x.title)) || !W._gcCrmOnly || W._gcCrmOnly(x) !== 'crm') return '';   /* only what changes the CRM and is sent to nobody */
  return 'crm';
}
var CAN = new WeakMap();
function can(r){ if (!r) return false; var h = CAN.get(r); if (h === undefined) { h = what(r); CAN.set(r, h); } return !!h; }   /* the page's rows are made new whenever anything changed */
function key(r){ return s(r && r.key); }
function btn(a, l, c, dis, k){ return '<button type="button" class="' + c + '" data-am="' + a + '"' + (k ? ' data-am-k="' + esc(k) + '"' : '') + (dis ? ' disabled' : '') + '>' + l + '</button>'; }
function tickHtml(r){ if (!S.on || !can(r)) return ''; return '<label class="gc-am-t"><input type="checkbox" data-am-t="' + esc(key(r)) + '"' + (S.sel[key(r)] ? ' checked' : '') + (S.run ? ' disabled' : '') + '> Select</label>'; }
function secHtml(id, rows, cls){
  var l = arr(rows).filter(can); S.sec[id] = l.map(key); css();
  if (!l.length) return '<span class="gc-am-one">one at a time</span>';
  var all = l.every(function(r){ return S.sel[key(r)]; });
  return '<span class="gc-aw-g">' + btn(all ? 'secno' : 'secall', all ? 'Unselect all' : 'Select all (' + l.length + ')', cls + ' gc-am-sa', !!S.run, id) + '</span>';
}
function rowOf(k){ try { return A().row ? A().row(k) : null; } catch (e) { warn(e); return null; } }
function picked(){ return Object.keys(S.sel).map(rowOf).filter(function(r){ return r && what(r); }); }
var N = { sub: ['sub bill', 'sub bills', 'on the pay list'], exp: ['expense', 'expenses', 'posted to the job'], lead: ['lead', 'leads', 'given to the usual person; where there is none you pick who'], dup: ['possible duplicate', 'possible duplicates', 'the older one stays, the copy is archived'], crm: ['record', 'records', 'saved in the CRM, nothing is sent to anyone'] };
function lines(rows, op){
  var by = {}; rows.forEach(function(r){ var w = what(r), lab = w === 'crm' ? s(r.kindL) : '', g = w + '|' + lab, o = by[g] || (by[g] = { w: w, lab: lab, n: 0, amt: 0 }); o.n++; o.amt += +r.amount || 0; });
  return Object.keys(by).map(function(g){ var o = by[g], T = N[o.w]; return '<li><b>' + o.n + ' ' + (o.lab ? esc(o.lab) : T[o.n === 1 ? 0 : 1]) + (o.amt ? ', ' + money(o.amt) + ' in all' : '') + '</b>' + (op === 'approve' ? '<span>' + T[2] + '</span>' : '') + '</li>'; }).join('');
}
function barHtml(cls){
  css(); var c = cls || 'gc-aw-b';
  if (!S.on) return (S.res ? resHtml(c) : '') + '<div class="gc-am-top">' + btn('on', 'Select', c + ' gc-am-sel') + '</div>';
  if (S.run) return '<div class="gc-am-bar" role="status"><b>' + S.run.word + ' ' + Math.min(S.run.i + 1, S.run.n) + ' of ' + S.run.n + '…</b></div>';
  var l = picked(), n = l.length;
  if (S.ask && n) return '<div class="gc-am-bar gc-am-ask" role="group"><b>' + (S.ask === 'approve' ? 'Approve these ' + n + '?' : 'Delete these ' + n + ' without deciding? They stay on their jobs, nothing is paid or sent.') + '</b><ul>' + lines(l, S.ask) + '</ul><div>' + btn(S.ask === 'approve' ? 'yes' : 'delyes', (S.ask === 'approve' ? 'Approve ' : 'Delete ') + n, c + (S.ask === 'approve' ? ' gc-am-go' : ' gc-am-x')) + btn('no', 'Cancel', c) + '</div></div>';
  return (S.res ? resHtml(c) : '') + '<div class="gc-am-bar"><div>' + btn('approve', 'Approve ' + n, c + ' gc-am-go', !n) + btn('clear', 'Clear ' + n, c, !n) + btn('delete', 'Delete ' + n, c + ' gc-am-d', !n) + btn('off', 'Done', c) + '</div><span>' + (n ? n + ' selected' + (sum(l) ? ', ' + money(sum(l)) + ' in all' : '') : 'Tick the cards, or Select all in a section. Cards without a box are decided one at a time.') + '</span></div>';
}
function sum(l){ return l.reduce(function(a, r){ return a + (+r.amount || 0); }, 0); }
function resHtml(c){ var R = S.res; return '<div class="gc-am-res' + (R.bad.length ? ' w' : '') + '" role="status"><div><b>' + esc(R.say) + '</b>' + (R.bad.length ? '<ul>' + R.bad.slice(0, 12).map(function(b){ return '<li>' + esc(b.t) + ': ' + esc(b.why) + '</li>'; }).join('') + (R.bad.length > 12 ? '<li>and ' + (R.bad.length - 12) + ' more</li>' : '') + '</ul>' : '') + '</div>' + btn('resx', 'OK', c) + '</div>'; }
/* only the bars and the section buttons: a tick never draws the cards again */
function bars(){ S.v++; Array.prototype.forEach.call(D.querySelectorAll('[data-am-bar]'), function(b){ b.innerHTML = barHtml(b.getAttribute('data-am-bar')); });
  Array.prototype.forEach.call(D.querySelectorAll('[data-am="secall"],[data-am="secno"]'), function(b){ var l = S.sec[b.getAttribute('data-am-k')] || [], all = l.length && l.every(function(k){ return S.sel[k]; }); b.setAttribute('data-am', all ? 'secno' : 'secall'); b.textContent = all ? 'Unselect all' : 'Select all (' + l.length + ')'; b.disabled = !!S.run; }); }
function boxes(){ Array.prototype.forEach.call(D.querySelectorAll('[data-am-t]'), function(i){ var v = !!S.sel[i.getAttribute('data-am-t')]; if (i.checked !== v) i.checked = v; i.disabled = !!S.run; }); }
function paint(){ S.v++; try { if (A().draw) A().draw(); } catch (e) { warn(e); } try { if (W._gcApprPhoneSec) W._gcApprPhoneSec.refresh(true); } catch (e) { warn(e); } }
/* ── the run ── */
function whyBill(id){
  var p = []; try { p = arr(W._gcSubPayFails && W._gcSubPayFails()).filter(function(x){ return s(x.id) === s(id); }).map(function(x){ return arr(x.problems).join(' '); }); } catch (e) { warn(e); }
  var t = p.join(' '); if (!t) return 'needs a look at the pay check';
  var i = /\bCOI\b|insurance/i.test(t), w = /W-9/i.test(t);
  return i && w ? 'needs its insurance paper and W-9' : i ? 'needs its insurance paper' : w ? 'needs its W-9' : /over by/i.test(t) ? 'is over the signed agreement' : t.slice(0, 120);
}
function bill(id){ try { return JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]').filter(function(a){ return a && (s(a.invId) === s(id) || s(a.id).replace(/^invId:/, '') === s(id)); })[0] || null; } catch (e) { return null; } }
function one(k){
  var r = rowOf(k), w = what(r); if (!r || !r.mine) return Promise.resolve({ al: 1 });
  if (!w) return Promise.resolve({ why: 'is decided one at a time' });
  if (w === 'sub') { try { if (W._gcSubPayBlocked && W._gcSubPayBlocked(r.id)) return Promise.resolve({ why: whyBill(r.id) }); } catch (e) { warn(e); } }
  try { if (A().needsDoc && A().needsDoc(r)) return Promise.resolve({ why: 'needs its document attached' }); } catch (e) { warn(e); }
  if (w === 'lead') { var to = A().asg(r); if (!to || to === true || !W._gcLeadsHub || !W._gcLeadsHub.assign) return Promise.resolve({ why: 'needs you to pick who' }); return Promise.resolve(W._gcLeadsHub.assign(s(r.key).replace(/^td:hot1:asg:/, '').replace(/#\d+$/, ''), to)).then(function(v){ return v === false ? { why: 'was not saved, try again' } : { ok: 1 }; }, function(){ return { why: 'was not saved, try again' }; }); }
  return A().commit(r).then(function(v){
    if (v === false || (v && v.ok === false)) return v && v.alreadySay ? { al: 1 } : { why: v && v.queuedSay ? 'is saved and goes through when the signal is back' : 'was not saved' + (v && v.error ? ' (' + s(v.error).slice(0, 80) + ')' : ', try again') };
    if (w === 'sub') { var b = bill(r.id); if (b && b.status === 'pending_pm') return { why: 'needs a look at the pay check' }; }
    return { ok: 1 };
  });
}
function say(ok, al, bad){
  var by = {}, p = [ok + ' approved']; bad.forEach(function(b){ by[b.why] = (by[b.why] || 0) + 1; });
  if (al) p.push(al + ' already decided');
  Object.keys(by).forEach(function(w){ p.push(by[w] + ' ' + (by[w] === 1 ? w : w.replace(/^needs /, 'need ').replace(/^is /, 'are ').replace(/^was /, 'were ').replace(/\bits\b/g, 'their'))); });
  return p.join(', ');
}
function run(){
  if (S.run) return Promise.resolve(); var l = picked().map(function(r){ return { k: key(r), t: s(r.title) }; }); S.ask = ''; if (!l.length) { bars(); return Promise.resolve(); }
  S.run = { i: 0, n: l.length, word: 'Approving' }; S.res = null; bars(); boxes(); var ok = 0, al = 0, bad = [];
  if (A().mass) A().mass(true);
  return l.reduce(function(p, x, i){ return p.then(function(){
    S.run.i = i; if (i % 5 === 0 || i === l.length - 1) bars();
    return new Promise(function(y){ ST.call(W, y, 0); }).then(function(){ return one(x.k); }).catch(function(e){ warn(e); return { why: 'was not saved, try again' }; }).then(function(z){ if (z.ok) ok++; else if (z.al) al++; else bad.push({ t: x.t, why: z.why, k: x.k }); delete S.sel[x.k]; });
  }); }, Promise.resolve()).then(function(){
    S.run = null; S.res = { say: say(ok, al, bad), bad: bad, ok: ok, al: al }; if (A().mass) A().mass(false);
    try { if (W._gcApprCount && W._gcApprCount.bump) W._gcApprCount.bump(); } catch (e) {} paint(); bars();
  });
}
function act(a, k){
  if (S.run) return;
  if (a === 'on') { S.on = true; S.sel = {}; S.res = null; return paint(); }
  if (a === 'off') { S.on = false; S.sel = {}; S.ask = ''; S.res = null; return paint(); }
  if (a === 'resx') { S.res = null; return bars(); }
  if (a === 'secall' || a === 'secno') { arr(S.sec[k]).forEach(function(x){ if (a === 'secall') S.sel[x] = 1; else delete S.sel[x]; }); S.ask = ''; bars(); return boxes(); }
  if (a === 'approve' || a === 'delete') { S.ask = a; S.res = null; return bars(); }
  if (a === 'no') { S.ask = ''; return bars(); }
  if (a === 'yes') return run();
  var l = picked(); if (!l.length || !W._gcApprClear) return;
  S.sel = {}; S.ask = ''; if (a === 'clear') W._gcApprClear.clear(l); else if (a === 'delyes') W._gcApprClear.del(l); else return;
  paint(); bars();
}
W.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest && ev.target.closest('[data-am]'); if (!b || b.disabled || b.closest('#_gcAmOv')) return; ev.preventDefault(); ev.stopPropagation(); try { act(b.getAttribute('data-am'), b.getAttribute('data-am-k')); } catch (e) { warn(e); } }, true);
W.addEventListener('change', function(ev){ var t = ev.target; if (!t || !t.hasAttribute || !t.hasAttribute('data-am-t')) return; ev.stopPropagation(); if (S.run) return; var k = t.getAttribute('data-am-t'); if (t.checked) S.sel[k] = 1; else delete S.sel[k]; S.ask = ''; bars(); }, true);
/* the phone card: the box above it */
function phoneTick(c, r){ var h = tickHtml(r), t = c.querySelector(':scope > .gc-am-pt'); if (!h) { if (t) t.remove(); return; } if (!t) { t = D.createElement('div'); t.className = 'gc-am-pt'; c.insertBefore(t, c.firstChild); } else if (t !== c.firstChild) c.insertBefore(t, c.firstChild); if (t.__h !== h) { t.__h = h; t.innerHTML = h; } }
function css(){
  if (D.getElementById('gc-am-css')) return; try { W._gcApprClear.css(); } catch (e) {} var t = D.createElement('style'); t.id = 'gc-am-css';
  t.textContent = '.gc-am-top{display:flex;justify-content:flex-end;margin:4px 0 8px}.gc-am-top .gc-am-sel{flex:none;min-height:44px;min-width:96px;font-size:14.5px;color:#1f2937}'
    + '[data-am-bar]{position:sticky;top:0;z-index:6}[data-am-bar]:has(>.gc-am-top){position:static}.gc-am-bar{background:#fff;border:1px solid #94a3b8;border-radius:12px;padding:10px;margin:4px 0 10px;box-shadow:0 4px 14px rgba(15,23,42,.14);font:14px/1.4 Inter,-apple-system,Arial,sans-serif;color:#1f2937}'
    + '.gc-am-bar>div{display:flex;flex-wrap:wrap;gap:8px}.gc-am-bar>span{display:block;margin-top:6px;font-size:13px;color:#475569}.gc-am-bar button{flex:1 1 auto;min-height:44px;font-size:14.5px;font-weight:700;color:#1f2937}.gc-am-bar button.gc-am-go{background:#15803d;border-color:#15803d;color:#fff}.gc-am-bar button.gc-am-d{color:#b91c1c;border-color:#fca5a5;background:#fff}.gc-am-bar button.gc-am-x{background:#b91c1c;border-color:#b91c1c;color:#fff}.gc-am-bar button:disabled{background:#f1f5f9;border-color:#e2e8f0;color:#64748b;cursor:default}'
    + '.gc-am-ask ul{margin:8px 0 12px;padding-left:20px}.gc-am-ask li{margin:4px 0}.gc-am-ask li span{display:block;font-size:13px;color:#475569}.gc-am-ask>b{font-size:16px}'
    + '.gc-am-res{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;background:#f0fdf4;border:1px solid #86efac;border-radius:12px;padding:10px 12px;margin:4px 0 8px;font:14px/1.4 Inter,-apple-system,Arial,sans-serif;color:#14532d}.gc-am-res.w{background:#fffbeb;border-color:#fcd34d;color:#78350f}.gc-am-res ul{margin:6px 0 0;padding-left:18px}.gc-am-res button{flex:none;min-height:40px;min-width:56px;color:#1f2937}'
    + '.gc-am-t{display:flex;align-items:center;gap:10px;min-height:40px;font:700 14px Inter,-apple-system,Arial,sans-serif;color:#1f2937;cursor:pointer}.gc-am-t input{width:22px;height:22px;accent-color:#15803d;margin:0}.gc-am-pt{padding:0 4px}'
    + '.gc-am-one{margin-left:auto;font:500 12.5px Inter,-apple-system,Arial,sans-serif;color:#475569}.gc-aw-g .gc-am-sa{color:#1f2937}';
  (D.head || D.documentElement).appendChild(t);
}
W._gcApprMass = { on: function(){ return S.on; }, can: can, what: what, tickHtml: tickHtml, secHtml: secHtml, barHtml: barHtml, phoneTick: phoneTick, ver: function(){ return (S.on ? 1 : 0) + ':' + S.v; }, off: function(){ S.on = false; S.sel = {}; S.ask = ''; S.res = null; },
  state: function(){ return { on: S.on, selected: Object.keys(S.sel), running: !!S.run, result: S.res }; } };
try { console.log('[GC] ✅ Approvals: Select, mass approve (patch APPRMASS): _gcApprMass.state()'); } catch (e) {}
})();
