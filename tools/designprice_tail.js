/* GrayCo — DESIGN PRICING (patch DESIGNPRICE).   tools/designprice_tail.js = index.html #gc-patch-designprice, word for word
   Owner 12/24: "we probably need to have rendering pricing in admin one of those buttons too so we can make sure $ $$ $$$ is right on items and give good
   budgetary rough estimates". Only the doors are here: Admin → Design pricing, the January To-Do, "Rough budget" on a website design lead and for the plan
   builder. The page itself (designprice-ui.js) and its lists load when somebody opens it. Admins by role; the office only when an Admin turned it on; the
   server checks again. No price is in the page, no timer calls the cloud.                                                                                */
(function(W, D){
'use strict';
if (W._gcDesignPrice) return;
var FN = '/.netlify/functions/design-prices', TD = null, TDAY = '', ASK = 0, OFF = null, LOAD = null, V = '1';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function viewAs(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
function isAdmin(){ try { return !viewAs() && !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function isOffice(){ try { if (viewAs() || (W.__GC_AUTH__ && W.__GC_AUTH__.marketing && W.__GC_AUTH__.marketing())) return false; var u = W._gcMeNow || (typeof W._gcMeUser === 'function' ? W._gcMeUser() : null) || {}; return /^office/i.test(s(u.role)); } catch (e) { return false; } }
function F(){ return typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch; }
function call(b){ return Promise.resolve(F().call(W, FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b), cache: 'no-store' })).then(function(r){ return r.json(); }).catch(function(){ return { ok: false }; }); }
/* the office finds out once per visit, when it opens the Admin page or a design, whether an Admin turned it on */
function can(){ if (isAdmin()) return true; if (!isOffice()) return false; if (OFF === null) { OFF = false; call({ op: 'todo' }).then(function(j){ OFF = !!(j && j.ok && j.office); }); } return OFF; }
function one(src){ return new Promise(function(res, rej){ var e = D.createElement('script'); e.charset = 'utf-8'; e.src = '/' + src + '?v=' + V; e.onload = res; e.onerror = function(){ e.remove(); rej(new Error('The price list could not be opened. Check the connection and try again.')); }; D.head.appendChild(e); }); }
function load(){ if (W.GCDesignPricing) return Promise.resolve(W.GCDesignPricing); if (!LOAD) LOAD = ['designprice-rows.js', 'designprice-pics.js', 'designprice-draw.js', 'designprice-styles.js', 'designprice-core.js', 'designprice-known.js', 'designprice-ui.js'].reduce(function(p, f){ return p.then(function(){ return one(f); }); }, Promise.resolve()).then(function(){ return W.GCDesignPricing; }, function(e){ LOAD = null; throw e; }); return LOAD; }
function say(box, t){ box.textContent = t; }
function open(tab){ if (!can()) return; load().then(function(G){ G.open(tab); }).catch(function(e){ try { W._gcToast ? W._gcToast(e.message) : console.warn(e); } catch (x) {} }); }
/* 1. Admin → Design pricing */
var SEC = { id: 'designprice', after: 'pricechg', ic: '🏷', t: 'Design pricing', d: 'What we charge, low to high, for everything in the design tools', count: function(){ return TD ? TD.n + ' priced' : ''; },
  render: function(box){ if (!can()) { say(box, 'Design prices are for Admins.'); return; } say(box, 'Opening the price list…'); load().then(function(G){ G.mount(box); }).catch(function(e){ say(box, e.message); }); } };
(function(){ var n = 0; function add(){ if (typeof W._gcAdmAddSection !== 'function') return false; W._gcAdmAddSection(SEC); return true; } if (!add()) { var iv = setInterval(function(){ if (add() || ++n > 120) clearInterval(iv); }, 500); } })();
/* 2. the To-Do: one line, about ten minutes, the same for every Admin, from Monday January 4, 2027 until the first room is answered or an Admin closes it */
function dayNow(){ var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
W._gcDesignTodo = function(t){ TD = t; TDAY = dayNow(); };
W._gcTodoExt = arr(W._gcTodoExt); W._gcTodoExt.push(function(){
  try {
    var day = dayNow(); if (day < '2027-01-04' || !isAdmin()) return [];
    /* a page left open over night: yesterday's "not yet" is asked again, with the next look at the To-Do list */
    if ((!TD || !TD.on && TDAY !== day) && Date.now() - ASK > 600000) { ASK = Date.now(); call({ op: 'todo' }).then(function(j){ if (j && j.ok) W._gcDesignTodo(j.todo); }); } if (!TD || !TD.on) return [];
    return [{ key: 'designprice:go', thing: 'designprice|go', cat: 'money', prio: 'med', vis: 'company', due: '2027-01-04', title: 'Go over design prices (about 10 minutes)', sub: TD.first && TD.first.n ? TD.first.n + ' of ' + TD.first.of + ' short questions answered. Skip any.' : TD.first ? TD.first.of + ' short questions, low and high for Good, Better and Best. Skip any.' : '', act: { l: 'Go', f: function(){ open('start'); } } }];
  } catch (e) { return []; }
});
/* 3. a design somewhere in the CRM → its rough budget */
function sheet(title, ctx){ var o = D.getElementById('gcdp-ro'); if (o) o.remove(); o = D.createElement('div'); o.id = 'gcdp-ro'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Rough budget'); o.setAttribute('data-gc-keep', '1'); o.style.cssText = 'position:fixed;inset:0;z-index:100200;background:rgba(20,18,30,.5);overflow:auto;padding:12px'; o.innerHTML = '<div style="max-width:860px;margin:0 auto;background:#f6f5f1;border-radius:14px;overflow:hidden;font:15px/1.4 Inter,Arial,sans-serif"><div style="display:flex;align-items:center;gap:10px;padding:12px 16px;background:#fff;border-bottom:1px solid #dcded8"><b style="flex:1;font-size:17px"></b><button type="button" style="min-height:44px;padding:8px 14px;border:1px solid #c9cbc3;border-radius:9px;background:#fff;font:inherit;font-weight:650;cursor:pointer">Close</button></div><div data-b style="padding:4px"></div></div>'; o.querySelector('b').textContent = title; var x = function(){ o.remove(); D.removeEventListener('keydown', k); }, k = function(e){ if (e.key === 'Escape') x(); }; o.querySelector('button').onclick = x; o.onclick = function(e){ if (e.target === o) x(); }; D.addEventListener('keydown', k); D.body.appendChild(o); o.querySelector('button').focus(); var b = o.querySelector('[data-b]'); say(b, 'Adding up the rough budget…'); load().then(function(G){ G.drop(b, ctx); }).catch(function(e){ say(b, e.message); }); return o; }
W._gcDesignRough = function(plan, ctx){ if (!can()) return; ctx = ctx || {}; sheet('Rough budget' + (s(ctx.name) ? ': ' + s(ctx.name) : ''), { plan: plan, pid: s(ctx.pid), leadId: s(ctx.leadId) }); }; W._gcDesignRough.can = can;
/* its lines go into a new estimate; the budget stands beside it for comparison and is not part of it */
W._gcDesignEstimate = function(x){ var o = D.getElementById('gcdp-ro'); if (o) o.remove(); try { if (W.GCDesignPricing && D.getElementById('gcdp-ov')) W.GCDesignPricing.close(); } catch (e) {} if (W._gcQuickEst) W._gcQuickEst.open({ pid: s(x.pid), leadId: s(x.leadId), sections: x.sections, rough: s(x.rough) }); };
/* 4. a website design lead: one line under its design card, with how many prices the design still needs. Looked for after a tap or a page change; asked once
   per lead, when an Admin opens it */
var NEED = {}, ASKED = {};
function needIt(id, j){ if (!j || !j.ok) return; var u = {}; arr(j.rooms).forEach(function(r){ arr(r.lines).forEach(function(l){ if (l.no === 'price' && !l.skip) u[l.row + '|' + l.lv] = 1; }); }); NEED[id] = Object.keys(u).length; needSay(id); }
function needSay(id){ var h = D.getElementById('gcdp-lead'), n = NEED[id], b = h && h.getAttribute('data-id') === id && h.querySelector('button'); if (b) b.textContent = 'Rough budget for this design' + (n ? '. Price needed: ' + n + (n === 1 ? ' item' : ' items') : ''); }
function leadNow(){ try { var H = W._gcLeadsHub, id = H && H.ui && H.ui().open; if (!id) return null; return arr((W._crm || {}).leads).filter(function(x){ return x && s(x.id) === s(id); })[0] || (H.lead ? H.lead(id) : null); } catch (e) { return null; } }
function look(){
  var d = D.getElementById('gcl-drawer'), have = D.getElementById('gcdp-lead'); if (!d) return;
  /* the lead page redraws itself often: put the button back right after */
  if (!d.__gcdpMo && typeof W.MutationObserver === 'function') { d.__gcdpMo = 1; try { var MO = W.MutationObserver, g0 = new MO(function(){}), N0 = g0._n && g0._n.constructor; /* the page's shared watcher waits for a quiet moment; this is one small element, so the browser's own */ new (typeof N0 === 'function' ? N0 : MO)(function(){ if (!D.getElementById('gcdp-lead')) look(); }).observe(d, { childList: true }); } catch (e) {} }
  var l = leadNow(), z = l && ((l.design && l.design.key ? l.design : null) || (l.leadExtra && l.leadExtra.design)) || (d.querySelector('#gc-design-card') ? { key: 1 } : null); if (!l || !z || !can()) { if (have) have.remove(); return; }
  if (have && have.parentNode === d && have.getAttribute('data-id') === s(l.id)) return; if (have) have.remove(); have = D.createElement('div'); have.id = 'gcdp-lead'; have.setAttribute('data-id', s(l.id)); have.setAttribute('data-gc-keep', '1'); have.style.cssText = 'display:block!important;order:2!important;flex:0 0 auto;padding:10px 16px';   /* the lead page puts parts it does not know under "More on this lead", closed: this one stays in view */ have.innerHTML = '<button type="button" class="b" style="min-height:44px;width:100%">Rough budget for this design</button>'; have.querySelector('button').onclick = function(){ sheet('Rough budget: ' + (s(l.name || l.client) || 'website design'), { lead: s(l.id) }); }; var c = d.querySelector('#gc-design-card'); if (c && c.parentNode === d) c.after(have); else d.appendChild(have);
  var id = s(l.id); if (NEED[id] != null) needSay(id); else if (!ASKED[id]) { ASKED[id] = 1; call({ op: 'lead', lead: id }).then(function(j){ needIt(id, j); }); }
}
/* 5. the phone: ☰ More → Money (the Admin page itself is not in the phone's menu) */
function more(){
  D.querySelectorAll('.gc-fh-sheet[data-ra-more] .pick').forEach(function(pk){ if (!can() || pk.querySelector('[data-dzp]')) return; var b = D.createElement('button'); b.type = 'button'; b.className = 'gc-fm-r'; b.setAttribute('data-dzp', '1'); b.innerHTML = '<span class="e">🏷</span><span>Design pricing<small>What we charge, low to high</small></span>'; (pk.querySelector('[data-fs-grp="money"]') || pk).appendChild(b); });
}
function soon(){ [120, 400, 1200, 3000].forEach(function(ms){ setTimeout(function(){ look(); more(); }, ms); }); }
/* on the window, before the phone page's own handler (it stops every tap it does not know) */
W.addEventListener('click', function(e){ var b = e.target && e.target.closest && e.target.closest('[data-dzp]'); if (b) { e.preventDefault(); e.stopImmediatePropagation(); var o = b.closest('.gc-fh-sheet'); if (o) o.remove(); open('start'); return; } soon(); }, true); W.addEventListener('hashchange', soon);
W.addEventListener('hashchange', function(){ if (/^#designpricing\b/.test(location.hash)) open('start'); });
W._gcDesignPrice = { open: open, load: load, can: can, look: look, need: function(id, j){ needIt(s(id), j); }, todo: function(){ return TD; } };
})(window, document);
