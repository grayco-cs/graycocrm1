#!/usr/bin/env python3
"""patch APMCO (owner rule: an Assistant PM sees no customer price, so he types none either; by role):
 1. his change order form (phone, and "Add Change Order" on a computer) asks what changed, why, a photo, the date and notes: no amount, no status, no
    signatures. 📤 Send to the PM saves it once as a draft that is marked "price needed" and puts a To-Do on the job's PM (the office when the job
    has no other PM). A spoken change order does the same.
 2. the PM (or the office): the To-Do, Next up, the job's change orders on the phone and the COs tab on the computer say "Price needed" and open the same form, filled in: he types the
    amount and saves, and from there it goes the way every change order goes (✅ Approvals, then the customer signs). The To-Do is done then.
 3. until it has a price nothing goes to the customer. The Change order button on the phone's job page is there for an Assistant PM (not for a superintendent).
4. a note: 27.5k, 55,555 dollars, 27,311 is the contract and 32% margin read a dash for him too; a measure (1,250 sf) stays.
index.html, tools/fieldsimple.js, tools/pmfield2_tail.js, tools/pmpostall.js. Idempotent."""
import os, sys
T = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(T)
IDX, FS, PF, PP = os.path.join(R, 'index.html'), os.path.join(T, 'fieldsimple.js'), os.path.join(T, 'pmfield2_tail.js'), os.path.join(T, 'pmpostall.js')
E = []
def ed(tail, a, b): E.append((tail, a, b))
# the form
ed(FS, "function coSheet(p){\n  css2(); var pid = s(p.id);\n",
 """/* patch APMCO: who sees no money (by role) writes no amount: his change order waits for the PM's price */
function coNoMoney(){ return INSV().length < INS.length; }
function coStorePut(fn){
  return Promise.resolve(W.idbGet ? W.idbGet('cos') : null).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
    var next = fn(arr(v)); return Promise.resolve(W.idbSet ? W.idbSet('cos', next) : null).then(function(){
      if (W._gcSetCOs) W._gcSetCOs(function(l){ return fn(arr(l)); });
      try { if (W._gcManualNow) W._gcManualNow('change order'); } catch (e) {} try { if (W._gcLivePush) W._gcLivePush('cos'); else if (W._supaUpsert) W._supaUpsert('cos', next); } catch (e) { warn(e); }
    }); });
}
function coAskPut(p, f){
  var me = who(), at = new Date().toISOString(), pm = s(p.pm), to = pm && pm.toLowerCase() !== me.toLowerCase() ? pm : '';
  var r = { id: 'CO' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 4).toUpperCase(), pid: s(p.id), po: s(p.po || p.autoPO), client: s(p.client), pm: pm, projName: s(p.name), date: s(f.date) || ymdLocal(), amt: '',
    desc: s(f.desc), reason: s(f.reason), notes: s(f.notes), status: 'draft', needPrice: true, proofReason: s(f.reason), proofPhotos: arr(f.photos), by: me, askedBy: me, askedAt: at, created: ymdLocal(), createdAt: at, updatedAt: at };
  if (r.proofReason && r.proofPhotos.length) { r.proofBy = me; r.proofAt = at; }
  return coStorePut(function(l){ return l.some(function(c){ return c && c.id === r.id; }) ? l : l.concat([r]); }).then(function(){
    var t = { id: 'COPRICE_' + r.id, kind: 'co_price', coId: r.id, pid: r.pid, prio: 'high', label: 'Price needed: change order "' + r.desc.slice(0, 80) + '" — ' + (r.projName || r.client), note: (r.reason ? 'Why: ' + r.reason.slice(0, 200) + ' · ' : '') + 'from ' + me, assignees: to ? [to] : [], addedBy: me, addedAt: at, updatedAt: at, done: false };
    if (W._gcTD2 && W._gcTD2.addRec) W._gcTD2.addRec(t);
    B2.coAsked = (B2.coAsked || 0) + 1; return { co: r, to: to };
  });
}
/* the computer's "Add Change Order": true = he got this form instead */
W._gcCoAsk = function(pid){ if (!coNoMoney()) return false; var p = proj(s(pid)); if (!p) return false; coSheet(p); return true; };
W._gcCoAsk.on = coNoMoney; W._gcCoAsk.put = coAskPut;
function coTodoDone(id){ try { if (W._gcTD2) W._gcTD2.complete('st:gc_office_tasks:COPRICE_' + id, true); } catch (e) { warn(e); } }
W._gcCoPrice = function(id, cb){
  if (coNoMoney()) return null;
  var c = arr(C2().changeOrders).concat(arr(C2().cos)).filter(function(x){ return x && s(x.id) === s(id) && x.deleted !== true; })[0], p = c && proj(s(c.pid));
  if (!p) { toast('This change order is not on this device yet. Open the job again.'); return null; }
  if (!c.needPrice) { coTodoDone(s(c.id)); toast('This change order has its price.'); if (cb) cb(); return null; }
  var o = coSheet(p, c); o.__cb = cb; return o;
};
function coSheet(p, ed){
  css2(); var pid = s(p.id), ask = !ed && coNoMoney();
""")
ed(FS, "'</div>' +\n    '<label>Amount ($) — use − for a credit</label><input class=\"amt\"", "'</div>' + (ed ? '<div class=\"m\">Written by ' + esc(s(ed.askedBy || ed.by)) + '. Put in the price.</div>' : '') +   /* patch APMCO */\n    (ask ? '' : '<label>Amount ($) — use − for a credit</label><input class=\"amt\"")
ed(FS, "placeholder=\"0.00\" autocomplete=\"off\">' +\n    '<label>What changed</label>", "placeholder=\"0.00\" autocomplete=\"off\">') +\n    '<label>What changed</label>")
ed(FS, "'<div class=\"m\" style=\"margin-top:4px\">The customer gets it to sign once it has a photo. You can also save now and add one later.</div></div>' +\n    '<label>Status</label>",
       "'<div class=\"m\" style=\"margin-top:4px\">' + (ask ? 'The PM puts in the price and sends it to the customer.' : 'The customer gets it to sign once it has a photo. You can also save now and add one later.') + '</div></div>' +\n    (ask || ed ? '' : '<label>Status</label>")
ed(FS, "data-v=\"denied\" aria-pressed=\"false\">Denied</button></div>' +\n    '<label>Date</label>", "data-v=\"denied\" aria-pressed=\"false\">Denied</button></div>') +\n    '<label>Date</label>")
ed(FS, "    '<div class=\"sig\" data-fs-cosig hidden>", "    (ask ? '' : '<div class=\"sig\" data-fs-cosig hidden>")
ed(FS, "<input data-fs-co=\"sigcust\" autocomplete=\"off\"></div>' +", "<input data-fs-co=\"sigcust\" autocomplete=\"off\"></div>') +")
ed(FS, "data-fs-cosave>💾 Save</button>', 'gc-fs-sh');\n", "data-fs-cosave>' + (ask ? '📤 Send to the PM' : '💾 Save') + '</button>', 'gc-fs-sh');\n")
ed(FS, "o.__ph = []; o.__up = Promise.resolve();\n  o.addEventListener('change', function(e){   /* patch COSEND */",
 """o.__ph = []; o.__up = Promise.resolve();
  if (ed) {   /* patch APMCO: what he wrote, to price */
    o.__ed = ed; ['desc', 'notes', 'reason', 'date'].forEach(function(k){ var e = o.querySelector('[data-fs-co="' + k + '"]'); if (e && s(ed[k])) e.value = s(ed[k]); });
    o.__ph = arr(ed.proofPhotos).slice(); coThumbs(o);
  }
  o.addEventListener('change', function(e){   /* patch COSEND */""")
ed(FS, "o.__ph = o.__ph.concat(l); var b = o.querySelector('[data-fs-cophl]'); if (b) b.innerHTML = o.__ph.map(function(x){ return '<img alt=\"Photo\" src=\"' + esc(x._u) + '\" style=\"width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid #d1d5db\">'; }).join('');",
       "o.__ph = o.__ph.concat(l); coThumbs(o);")
ed(FS, "function who(){ try { return s(C2().user", "function who(){ var u = jmMe(); if (s(u.name)) return s(u.name); try { return s(C2().user")   # the real name, not "GrayCo"
ed(FS, "function noUrl(l){", "function coThumbs(o){   /* patch APMCO: also the photos that are saved already */\n  var b = o.querySelector('[data-fs-cophl]'); if (!b) return; b.innerHTML = o.__ph.map(function(x, i){ return '<img alt=\"Photo\" data-cph=\"' + i + '\" src=\"' + esc(s(x._u || x.thumb || x.url)) + '\" style=\"width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid #d1d5db;background:#EEF0F6\">'; }).join('');\n  o.__ph.forEach(function(x, i){ if (!(x._u || x.thumb || x.url) && x.ref && W._gcFileUrl) Promise.resolve(W._gcFileUrl(x.ref)).then(function(u){ var m = b.querySelector('[data-cph=\"' + i + '\"]'); if (m && u) m.src = u; }, function(){}); });\n}\nfunction noUrl(l){")
ed(FS, "  o.querySelector('[data-fs-co=\"amt\"]').addEventListener('input', sigPaint);", "  if (!ask) o.querySelector('[data-fs-co=\"amt\"]').addEventListener('input', sigPaint);")
ed(FS, "o.__up.then(function(){ return coSave(o, p, num(), V); })", "o.__up.then(function(){ return ask || coNoMoney() ? coAskSave(o, p, V) : coSave(o, p, num(), V); })")
ed(FS, "/* patch COSEND: after Save, what happens with it now */\n",
 """/* patch APMCO */
function coSavedForm(o, foot){ var ft = o.querySelector('.ft'); if (ft) ft.innerHTML = '<button type="button" data-fs-x>‹ Back to the job</button>' + (foot || ''); Array.prototype.forEach.call(o.querySelectorAll('.bd input,.bd textarea,.bd .seg button'), function(e){ e.disabled = true; }); }
function coAskSave(o, p, V){
  if (o.__co) return; if (!V('desc')) return stat(o, 'Say what changed.', 'warn'); if (!V('reason')) return stat(o, 'Say why.', 'warn');
  return coAskPut(p, { desc: V('desc'), reason: V('reason'), notes: V('notes'), date: V('date'), photos: noUrl(o.__ph) }).then(function(r){
    o.__co = { id: r.co.id, pid: s(p.id) }; var bx = o.querySelector('[data-fs-cophbox]'); if (bx) bx.hidden = true; coSavedForm(o);
    stat(o, '✅ Sent to ' + (r.to ? esc(r.to) : 'the office') + '. The price goes in there, then the customer gets it to sign.' + (o.__ph.length ? '' : ' There is no photo with it yet: the customer needs one.'), 'ok');
  }, function(e){ warn(e); stat(o, 'Not saved — try again.', 'warn'); });
}
function coPriceSave(o, p, amt, V){
  var id = s(o.__ed.id), at = new Date().toISOString(), ph = noUrl(o.__ph), f = { amt: amt, desc: V('desc'), reason: V('reason'), notes: V('notes'), date: V('date') || s(o.__ed.date), status: 'pending', needPrice: false, pricedBy: who(), pricedAt: at, updatedAt: at, proofReason: V('reason'), proofPhotos: ph,
    sigPM: V('sigpm') ? { name: V('sigpm'), at: at } : null, sigCustomer: V('sigcust') ? { name: V('sigcust'), at: at } : null };
  if (f.proofReason && ph.length) { f.proofBy = who(); f.proofAt = at; }
  return coStorePut(function(l){ return l.map(function(c){ return c && s(c.id) === id ? Object.assign({}, c, f) : c; }); }).then(function(){
    o.__co = Object.assign({}, o.__ed, f); coSavedForm(o, '<button type="button" class="pri" data-fs-codoc>📄 Make the document</button>');
    coTodoDone(id); var ready = !!(f.proofReason && ph.length); coSaid(o, ready);
    if (ready && W._gcCoProof) Promise.resolve(W._gcCoProof.flag(o.__co)).catch(warn);
    if (o.__cb) o.__cb();
  }, function(e){ warn(e); stat(o, 'Not saved — try again.', 'warn'); });
}
/* patch COSEND: after Save, what happens with it now */
""")
ed(FS, "yours and the customer\\'s.', 'warn');\n", "yours and the customer\\'s.', 'warn');\n  if (o.__ed) return coPriceSave(o, p, amt, V);   /* patch APMCO */\n")
# the computer's form, the spoken one, the To-Do's button, the COs tab
ed(None, "function open(pid, projName, po, client, pm){\n  _ctx = {pid:pid, projName:projName, po:po, client:client, pm:pm};\n", "function open(pid, projName, po, client, pm){\n  if(window._gcCoAsk && window._gcCoAsk(pid)) return;   /* patch APMCO: who sees no money gets the form without an amount */\n  _ctx = {pid:pid, projName:projName, po:po, client:client, pm:pm};\n")
ed(None, "      if (typeof W._gcSetCOs !== 'function') return Promise.resolve({ ok: false, error: 'Change orders are not ready on this screen.' });\n", "      if (W._gcCoAsk && W._gcCoAsk.on()) return W._gcCoAsk.put(p, { desc: s(a.scope) || t, reason: '', notes: tag + t }).then(function(r){ return { ok: true, where: 'Change order — ' + p.name + ' · ' + (r.to || 'the office') + ' puts in the price' }; });   /* patch APMCO */\n      if (typeof W._gcSetCOs !== 'function') return Promise.resolve({ ok: false, error: 'Change orders are not ready on this screen.' });\n")
ed(None, "      else if (t.kind === 'paid_before') o.act = {", "      else if (t.kind === 'co_price' && t.coId) o.act = { l: '💲 Put in the price', f: function(){ if (!call('_gcCoPrice', s(t.coId))) call('_navToJob', s(t.pid)); } };   /* patch APMCO */\n      else if (t.kind === 'paid_before') o.act = {")
ed(None, '{k:"amt",l:"Amount",r:G=>e.jsx("b",{children:ue(G.amt)})},{k:"status",l:"Status",r:G=>e.jsx(Wa,{s:G.status})},{k:"files"', '{k:"amt",l:"Amount",r:G=>G.needPrice?e.jsx("button",{type:"button","data-co-price":G.id,style:{minHeight:32,padding:"4px 10px",background:"#d4a017",color:"#000",border:"none",borderRadius:6,fontSize:12,fontWeight:700,cursor:"pointer"},onClick:function(ev){ev.stopPropagation();window._gcCoPrice&&window._gcCoPrice(G.id)},children:"Price needed"}):e.jsx("b",{children:ue(G.amt)})},{k:"status",l:"Status",r:G=>e.jsx(Wa,{s:G.status})},{k:"files"')
# the phone's job page
ed(PF, "function coWaiting(c){ return !CO_DONE.test(s(c.status)); }", "function coWaiting(c){ return !CO_DONE.test(s(c.status)) && !c.needPrice; }\nfunction coPriceless(c){ return !!c.needPrice && !CO_DONE.test(s(c.status)); }   /* patch APMCO */")
ed(PF, "    var cw = cosOf(pid).filter(coWaiting); if (cw.length)", "    var cn = cosOf(pid).filter(coPriceless); if (cn.length) add('coprice', '💲', cn.length + ' change order' + (cn.length === 1 ? ' needs' : 's need') + ' a price', s(cn[0].desc), 'r', cn.length === 1 ? 'coprice:' + s(cn[0].id) : 'sheet:co');   /* patch APMCO */\n    var cw = cosOf(pid).filter(coWaiting); if (cw.length)")
ed(PF, "var MONEY_K = /^(cc|co|inv|", "var MONEY_K = /^(cc|co|coprice|inv|")
ed(PF, "+ chip(st, statTone(st)) + (ph ?", "+ (coPriceless(c) ? chip('Price needed', 'r') : chip(st, statTone(st))) + (ph ?")
ed(PF, "          (coWaiting(c) ? '<button type=\"button\" class=\"gc-pj-sm pri\" data-pj=\"cosign\"", "          (coPriceless(c) && !noCo() ? '<button type=\"button\" class=\"gc-pj-sm pri\" data-pj=\"coprice:' + esc(c.id) + '\" data-pid=\"' + esc(pid) + '\">💲 Put in the price</button>' : '') +   /* patch APMCO */\n          (coWaiting(c) ? '<button type=\"button\" class=\"gc-pj-sm pri\" data-pj=\"cosign\"")
ed(PF, "  if (k === 'coproof') {", "  if (k === 'coprice') { if (W._gcCoPrice) W._gcCoPrice(arg, function(){ if (D.getElementById('gc-pj-sh')) SHEETS.co(p); repaintSoon(); }); return; }   /* patch APMCO */\n  if (k === 'coproof') {")
# the button on his phone
ed(PP, "    if (TILE_HIDE.test(t)) { var tile", "    if (/^change order$/i.test(t) && apmNow() && e.closest('[data-fs-j=\"co\"]')) continue;   /* patch APMCO: his form asks no amount */\n    if (TILE_HIDE.test(t)) { var tile")
ed(PP, "(?!20[23]\\d\\b)\\d[\\d,]{2,}(?:\\.\\d+)?[kKmM]?(?!\\s*[-\\/]\\s*\\d)/gi, NOTE_PCT", "(?!20[23]\\d\\b)\\d[\\d,]{2,}(?:\\.\\d+)?[kKmM]?(?![\\d,]|\\.\\d|\\s*[-\\/]\\s*\\d|\\s*(?:sf|sq|lf|ln|ft|feet|cfm|yds?|yards?|gal|btu|lbs?|pcs?)\\b)/gi, NOTE_K = /(?<![\\d.,])\\d[\\d,]*(?:\\.\\d+)?\\s?(?:dollars?|bucks|usd)\\b|(?<![\\d.,])\\d+(?:\\.\\d+)?k\\b(?!\\s*(?:gal|btu|lbs?|sf)\\b)/gi, NOTE_PRE = /(?<![\\d.,\\/-])(?!20[23]\\d\\b)(?<!\\b(?:unit|apt|suite|lot|code|po|no)\\W{0,3})\\d[\\d,]{2,}(?:\\.\\d+)?(?=\\s+(?:(?:is|was|as)\\s+)?(?:(?:the|a|our)\\s+)?(?:contract|price|bid|estimate|budget|total|deposit|balance)\\b)|\\d+(?:\\.\\d+)?\\s?%(?=\\s+(?:margin|profit|commission|markup|retainage)\\b)/gi, NOTE_PCT")
ed(PP, "replace(MONEY_G, '—').replace(NOTE_BARE,", "replace(MONEY_G, '—').replace(NOTE_K, '—').replace(NOTE_PRE, '—').replace(NOTE_BARE,")   # patch APMCO: 27.5k, 55,555 dollars, 27,311 is the contract; a measure stays
P = [IDX, FS, PF, PP]
done = 0; src = {p: open(p, encoding='utf-8', newline='').read() for p in P}
if 'patch APMCO' in src[IDX] and 'patch APMCO' in src[FS]: print('APMCO already patched'); sys.exit(0)
for tail, a, b in E:
    for p in ([IDX, tail] if tail else [IDX]):
        t = src[p]
        if t.count(a) != 1: sys.exit('APMCO: %d times in %s: %s' % (t.count(a), os.path.basename(p), a[:110]))
        src[p] = t.replace(a, b); done += 1
for p, t in src.items(): open(p, 'w', encoding='utf-8', newline='').write(t)
print('APMCO patched (%d)' % done)
