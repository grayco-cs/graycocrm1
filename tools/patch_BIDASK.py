#!/usr/bin/env python3
"""patch_BIDASK.py [index.html] — __GC_PATCH_BIDASK__ — ✅ Approvals: Open · Clear · Delete on every card (owner 12/28).
Owner: "need to be able to get things off this", "clear, open and delete", "clear means come back in 24 hours".
 Part 1. Open = the thing itself; Clear = off my list, back by itself in 24 hours; Delete = off for the whole team, kept in "Deleted (n)" with
   "Put it back"; it decides, sends, pays and tells nothing. The other buttons are under "More". 3 or more of a kind: Clear all / Delete all.
   Rules: netlify/functions/_lib/apprclear.js; page: tools/apprclear_block.js (both inlined here word for word).
 Part 2. A sub's question / request on a bid is not an approval: off ✅ Approvals, a To-Do "Question from <sub> - <bid>" for the bid's estimator that
   opens that very question (server: netlify/functions/_lib/bidask.js; page: tools/bidask_block.js).
Also keeps tools/apprslim_block.js and tools/apprphonesec_block.js word for word with their blocks. A second run: "already patched".
Tests: tools/tests/test_BIDASK_fn.mjs, tools/tests/test_BIDASK.mjs."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read(); did = []
def read(*p): return open(os.path.join(ROOT, *p), encoding='utf-8').read()
def rep(old, new, n=1):
    global src
    assert src.count(old) == n, (src.count(old), old[:140])
    src = src.replace(old, new)
def block(sid, *p):
    """the script <script id=sid> carries that file word for word"""
    global src
    i = src.index('<script id="%s"' % sid); a = src.index('>', i) + 1; b = src.index('</script>', a)
    src = src[:a] + '\n' + read(*p).strip('\n') + '\n' + src[b:]

if '__GC_PATCH_BIDASK__' not in src:
    did.append('Open / Clear / Delete')
    # the saved records, next to the shared decisions
    rep('''/^jx:/.test(x.id) ? cutX : /^d:/.test(x.id) ? cutD : cutJ); })''', '''/^(jx|dx):/.test(x.id) ? cutX : /^(d|ax):/.test(x.id) ? cutD : cutJ); })''')
    rep('''return l.filter(function(x){ return !/^jx:/.test(x.id); }).slice(-3000).concat(''', '''return l.filter(function(x){ return !/^(jx|dx|ax):/.test(x.id); }).slice(-3000).concat(l.filter(function(x){ return /^(dx|ax):/.test(x.id); }).slice(-3000) /* BIDASK */, ''')
    rep('''W._gcApprShared = { key: K,''', '''/* __GC_PATCH_BIDASK__: ax: = Clear (one person, 24 hours), dx: = Delete (the team, a year) — _gcApprClear */
var AW = { raw: null, k: '', v: null };
function away(){ var L = list(), k = me(); if (AW.v && AW.raw === raw && AW.k === k) return AW.v; var o = { a: {}, d: {} }, pre = 'ax:' + k + ':'; vals(L).forEach(function(x){ if (x.st === 'del' && /^dx:/.test(x.id)) o.d[s(x.key)] = x; else if (k && x.st === 'clr' && x.id.indexOf(pre) === 0) o.a[s(x.key)] = x; }); AW = { raw: raw, k: k, v: o }; return o; }
function awayPut(l){ put((l || []).filter(function(x){ return x && /^(ax|dx):/.test(s(x.id)); })); }
W._gcApprShared = { away: away, awayPut: awayPut, key: K,''')
    i = src.index('<script id="gc-fix-apprset">')
    src = src[:i] + '<script id="gc-patch-apprclear-core">\n' + read('netlify', 'functions', '_lib', 'apprclear.js').strip('\n') + '\n</script>\n<script id="gc-patch-apprclear3">\n' + read('tools', 'apprclear_block.js').strip('\n') + '\n</script>\n' + src[i:]
    # the older pop-up on a computer
    rep('''window._gcApprPhoneSec.refresh(); return; }   /* patch APPRPHONESEC */
''', '''window._gcApprPhoneSec.refresh(); return; }   /* patch APPRPHONESEC */
      try { if (window._gcApprClear) window._gcApprClear.popup(card); } catch (e) {}   /* BIDASK */
''')
    # the queue: a deleted card
    rep('''s(x.scheduledBy) || s(ap.by) : s(ap.by);
  var at = st === 'sent' ?''', '''s(x.scheduledBy) || s(ap.by) : st === 'removed' ? s((x.removed || {}).by) /* BIDASK */ : s(ap.by);
  var at = st === 'removed' ? s((x.removed || {}).at) : st === 'sent' ?''')
    rep('''d.status === 'sent' ? 'approved' : d.status;   /* patch WELCOMEAPPR */''', '''d.status === 'sent' ? 'approved' : d.status === 'removed' ? 'deleted from the list, nothing was sent' : d.status;   /* patch WELCOMEAPPR + BIDASK */''')
    rep('''function take(item){ if(item && item.id){ list = merge(list, [item]); paint(); } }
''', '''function take(item){ if(item && item.id){ list = merge(list, [item]); paint(); } }
window._gcApprTake = take;   /* BIDASK */
''')
    # the set, the tab
    rep('''function isGone(k){
  k = bareKey(k); if (!k) return false;
''', '''function isGone(k, o){
  k = bareKey(k); if (!k) return false;
  try { if (W._gcApprClear && (W._gcApprClear.hidden(k, o) || (o && o.drop && W._gcApprClear.hidden(o.drop)))) return true; } catch (e) {}   /* BIDASK: cleared by me / deleted for the team */
''')
    rep('''(c.open[k] || isGone(k) || (W._gcCardSrc && W._gcCardSrc.coWaitKey''', '''(c.open[k] || isGone(k, x) || (W._gcCardSrc && W._gcCardSrc.coWaitKey''')
    rep('''(c.open[r.key.replace(/#\\d+$/, '')] || isGone(r.key))); })''', '''(c.open[r.key.replace(/#\\d+$/, '')] || isGone(r.key, r))); })''')
    rep('''W._gcApprCount = { state:''', '''W._gcApprCount = { bump: bump, state:''')
    rep('''function btns(r, where){
  r = adRow(r);   /* patch APPRDOC: Open … = the file */
''', '''/* BIDASK: "Open" on a card = the thing itself: the paper, the message, the question, else what it opens */
function openOf(r){
  if (!r) return null; r = adRow(r); var ok = function(o){ return o && typeof o.f === 'function' && !o.form && !/deny/i.test(s(o.l)); };
  var ks = r.src === 'bp' ? ['edit'] : r.src === 'queue' ? (r.edit && r.edit.od ? ['edit', 'doc', 'view', 'open'] : ['doc', 'view', 'open']) : ['view', 'doc', 'open', 'edit'];
  for (var i = 0; i < ks.length; i++) if (ok(r[ks[i]])) return { k: ks[i], f: r[ks[i]].f };
  return r.src === 'bp' && ok(r.approve) ? { k: 'openit', f: r.approve.f } : null;
}
function btns(r, where){
  r = adRow(r);   /* patch APPRDOC: Open … = the file */
  var AW = W._gcApprClear || null;   /* BIDASK */
''')
    a = src.index("  h += apLeadBox(r);   /* APPRLEAD */\n"); b = src.index("  return '<div class=\"apx-bs\">' + h + '</div>' + (apfX ?", a); old = src[a:b]
    new = old
    def sub(o, n):
        global new
        assert new.count(o) == 1, (new.count(o), o[:120]); new = new.replace(o, n)
    sub("  h += apLeadBox(r);   /* APPRLEAD */\n", """  h += apLeadBox(r);   /* APPRLEAD */
  if (AW && AW.asking(r)) return '<div class="apx-bs">' + AW.askHtml(r, 'apx-b') + '</div>';   /* BIDASK: the one question before a money card is deleted */
  var OP = openOf(r), hD = '', same = r.approve && !r.approve.mode && /^(✅\\s*)?(open|review|see)\\b/i.test(s(r.approve.l)) && (!OP || OP.k === 'open' || OP.k === 'openit'); if (same) OP = null;   /* its deciding button is the Open */
""")
    sub("  h += b('note', { l:", """  if (OP) h += b(OP.k, { l: 'Open', f: OP.f }, 'gc-aw-opn');
  if (AW) h += AW.pair(r, 'apx-b');
  var h0 = h; h = '';   /* BIDASK: from here under "More" */
  h += b('note', { l:""")
    sub("h += b('deny', {", "hD += b('deny', {")
    sub("  h += b('coideny', r.coiDeny, 'dn');", "  hD += b('coideny', r.coiDeny, 'dn');")
    sub("else if (r.edit) { h += b('edit', r.edit.form ?", "else if (r.edit) { if (!OP || OP.k !== 'edit') h += b('edit', r.edit.form ?")
    sub("  else h += b('open', r.open, 'op');\n", "  else if (!same && (!OP || OP.k !== 'open')) h += b('open', r.open, 'op');\n")
    sub("  h += b('view', r.view, 'dc');", "  if (!OP || OP.k !== 'view') h += b('view', r.view, 'dc');")
    sub("  h += b('doc', r.doc, 'dc');\n", "  if (!OP || OP.k !== 'doc') h += b('doc', r.doc, 'dc');\n  if (W._gcApprDetails) h += b('dets', { l: W._gcApprDetails.isOpen(r.key) ? '▾ Hide details' : '🔍 Details', f: function(){ W._gcApprDetails.open(r.key, !W._gcApprDetails.isOpen(r.key)); } }, 'op');\n")
    new += """  /* BIDASK: "Deny" stays next to the others where no is a normal answer (a bill, an expense, time off, a sub's paper), else under More */
  if (/^(sub|exp|inv|coi)$/.test(s(r.src)) || /^(?:td:)?(?:to|pmpick):/.test(s(r.key)) || r.coiDeny) h0 += hD; else h = hD + h;
  h = h0 + (h ? '<details class="gc-aw-more" data-aw-more="' + esc(where + '|' + r.key) + '"' + (AW && AW.more(where + '|' + r.key) ? ' open' : '') + '><summary class="apx-b op">More</summary><div>' + h + '</div></details>' : '');
"""
    src = src[:a] + new + src[b:]
    rep('''  var rec = recent(sc, now), rh = '';''', '''  h += W._gcApprClear ? W._gcApprClear.deletedHtml('apx-b') : '';   /* BIDASK: Deleted (n) · Put it back */
  var rec = recent(sc, now), rh = '';''')
    rep('''  parts.push(Object.keys(GONE).join(','), Object.keys(DPEND).join(','));
''', '''  parts.push(Object.keys(GONE).join(','), Object.keys(DPEND).join(','), W._gcApprClear ? W._gcApprClear.ver() : '');   /* BIDASK */
''')
    rep('''  draw: function(){ fresh(); tick(true); }, recent:''', '''  openOf: openOf, row: function(id){ var N = W._gcApprClearCore.norm, k = N(id), l = build().rows; for (var i = 0; i < l.length; i++) if (N(l[i].key) === k || (l[i].drop && N(l[i].drop) === k)) return l[i]; return null; },   /* BIDASK */
  draw: function(){ fresh(); tick(true); }, recent:''')
    # the history's words
    rep('''closed: ['✔', 'Closed — already done'] };   /* APPRDONE */''', '''closed: ['✔', 'Closed — already done'], removed: ['🗑', 'Deleted — not decided'], putback: ['↩', 'Put back on the list'] };   /* APPRDONE + BIDASK */''')
    # a new sub's sign-up: one mark for its two rows
    rep('''key: 'bp:su:' + s(b.id), id: s(b.id),''', '''key: 'bp:su:' + s(b.id), asig: suSig(b) /* BIDASK */, id: s(b.id),''')
    rep('''if (!s(b.id) || have[id] || have['td:' + id]) return; have[id] = 1; n++;''', '''if (!s(b.id) || have[id] || have['td:' + id]) return; if (W._gcApprClear && W._gcApprClear.hidden(id, { asig: suSig(b) })) return;   /* BIDASK */ have[id] = 1; n++;''')
    rep('''function setAdd(r){
  try {
    if (!r || !r.groups || !staffOk()) return r;''', '''function suSig(b){ return s(b.at || b.createdAt) + '|' + (b.resubmitted ? s(b.resubmitted.at) || arr(b.resubmitted.reasons).join(',') : ''); }   /* BIDASK: signed up again = new */
function setAdd(r){
  try {
    if (!r || !r.groups || !staffOk()) return r;''')
if '__GC_PATCH_BIDASK2__' not in src:
    did.append('questions to the estimator')
    a = src.index("  arr(JOBS).forEach(function(j){\n    if (!j || j.deleted || !(j.openReq > 0) || !j.reqSince || bizDaysSince(j.reqSince) < 1) return;"); b = src.index('  return out;\n}\n', a)
    src = src[:a] + '  /* __GC_PATCH_BIDASK2__: a plan / info request is a question for the estimator (_gcBidAsk), not an approval */\n' + src[b:]
    rep("if (j && Array.isArray(j.requests)) { var was", "if (j && Array.isArray(j.requests)) { j.requests = j.requests.filter(function(x){ return x && x.awarded === true; });   /* BIDASK2: a bidder who asks is the estimator's */ var was")
    a = src.index("  if (Date.now() - QA.at < 20000) return QA.v;\n  var me = myEmail(), big = isAdmin() || isEst(), out = [], t0 = window._gcDay();"); b = src.index('\n}\nW._gcTodoExt = ', a)
    src = src[:a] + "  return [];   /* BIDASK2: one row per question, for the bid's estimator (gc_office_tasks kind 'bidask'), not one per job for the PM / poster / every admin */" + src[b:]
    rep("function qaHtml(){\n  var qs = arr(M.data.questions);\n  if (!qs.length) return reqHtml()", "function qaHtml(){\n  var qs = arr(M.data.questions), AK = W._gcBidAsk ? W._gcBidAsk.html(M.data.asks) : '';   /* BIDASK2 */\n  if (!qs.length) return AK + reqHtml()")
    rep("  return reqHtml() + qs.map(", "  return AK + reqHtml() + qs.map(")
    rep("  if (a === 'answer' || a === 'answerall') { var id", "  if (/^ask(reply|yes|no)$/.test(a) && W._gcBidAsk) return W._gcBidAsk.click(a, t, M, val, post, toast);   /* BIDASK2 */\n  if (a === 'answer' || a === 'answerall') { var id")
    rep("publish: a === 'answerall' }, t, function(){ toast(", "publish: a === 'answerall' }, t, function(){ try { W._gcBidAsk.answered('question', id); } catch (e) {} toast(")
    rep("/* PRQUICK */ toast(a === 'prreply'", "/* PRQUICK */ try { W._gcBidAsk.answered('planreq', pid); } catch (e) {} toast(a === 'prreply'")
    rep("""(j.openReq > 0 ? '<div><span class="pill draft" data-sys-req="' + esc(j.id) + '" title="Subs asked for plans / more info — answer in 📂 Manage → 💬 Q&amp;A" style="background:#fef3c7;color:#92400e">📩 ' + j.openReq + ' request' + (j.openReq === 1 ? '' : 's') + '</span></div>' : '')""",
        """((j.openAsk || j.openReq) > 0 ? '<div><button type="button" class="pill draft" data-sys="m:qa" data-job="' + esc(j.id) + '" data-sys-req="' + esc(j.id) + '" title="Subs asked — open 📂 Manage → 💬 Q&amp;A" style="background:#fef3c7;color:#92400e;border:0;cursor:pointer">❓ ' + (j.openAsk || j.openReq) + ' question' + ((j.openAsk || j.openReq) === 1 ? '' : 's') + '</button></div>' : '')""")
    rep("'❓ Answer questions' + (j.openReq ? ' · 📩 ' + j.openReq : '')", "'❓ Answer questions' + ((j.openAsk || j.openReq) ? ' · ' + (j.openAsk || j.openReq) : '')")
    rep("🧱 Approve or decline it in ✅ Approvals</div>'", "' + (m.sf && m.sf.ask ? '🧱 Answer it in 🏗 Bid portal → 📂 Manage → 💬 Q&amp;A' : '🧱 Approve or decline it in ✅ Approvals') + '</div>'")
    rep("(k.sfKind === 'matreq' ? '🧱 Approve", "(k.sfKind === 'matreq' && m.sf && m.sf.ask ? '🧱 Answer it in 🏗 Bid portal → 📂 Manage → 💬 Q&amp;A' : k.sfKind === 'matreq' ? '🧱 Approve")
    i = src.index('<script id="gc-patch-qa">')
    src = src[:i] + '<script id="gc-patch-bidask2">\n' + read('tools', 'bidask_block.js').strip('\n') + '\n</script>\n' + src[i:]
if '__GC_PATCH_APPRIMP__' not in src:
    did.append('important / routine, mass approve')
    # the count: Important only (badge, menus, To-Do, page), the groups stay whole
    rep("""memo = window._gcApprovalSet(); return memo; }""", """memo = window._gcApprovalSet(); if (window._gcApprSlim && window._gcApprSlim.split) memo = window._gcApprSlim.split(memo);   /* __GC_PATCH_APPRIMP__: total = Important only */ return memo; }""")
    rep("""var _set = W._gcApprovalSet ? W._gcApprovalSet(st) : null; if (_set)""", """var _set = W._gcApprovalSet ? W._gcApprovalSet(st) : null; if (_set && W._gcApprSlim && W._gcApprSlim.split) _set = W._gcApprSlim.split(_set);   /* APPRIMP */ if (_set)""")
    rep("""var set = window._gcApprovalSet(); var d = set.total - (c.appr || 0);""", """var set = window._gcApprovalSet(); if (window._gcApprSlim && window._gcApprSlim.split) set = window._gcApprSlim.split(set);   /* APPRIMP */ var d = set.total - (c.appr || 0);""")
    rep("""try { v = W._gcApprovalSet ? W._gcApprovalSet() : null; } catch (e) { warn(e); } setMemo""", """try { v = W._gcApprovalSet ? W._gcApprovalSet() : null; if (v && W._gcApprSlim && W._gcApprSlim.split) v = W._gcApprSlim.split(v);   /* APPRIMP */ } catch (e) { warn(e); } setMemo""")
    rep("""  if (set && set.groups) Object.keys(set.groups).forEach(function(g){ arr(set.groups[g]).forEach(function(x){ var t = s(x.title) || g;""", """  if (set && W._gcApprSlim && W._gcApprSlim.split) set = W._gcApprSlim.split(set);
  if (set && set.groups) Object.keys(set.groups).forEach(function(g){ arr(set.groups[g]).forEach(function(x){ if (set.split && !W._gcApprSlim.impId(x.id)) return;   /* APPRIMP: this short list shows what is counted */ var t = s(x.title) || g;""")
    # the chip: a routine card is never red, whatever its age
    rep("""  r = r || {}; var now = Date.now(), x = rawFor(r) || {}, m = x.meta || {}, kind = low(r.kind || x.kind), title = s(r.title || x.title);
""", """  r = r || {}; var now = Date.now(), x = rawFor(r) || {}, m = x.meta || {}, kind = low(r.kind || x.kind), title = s(r.title || x.title);
  if (window._gcApprSlim && window._gcApprSlim.imp && !window._gcApprSlim.imp(r, x)) return { t: 2, why: '' };   /* APPRIMP: routine by its kind; its age never makes it red */
""")
    rep("""  return { t: 2, why: '' };
}
function sortRows(l){""", """  return { t: window._gcApprSlim && window._gcApprSlim.imp ? 1 : 2, why: '' };
}
function sortRows(l){""")
    rep("""  return '<div class="gcao-line"><span class="gcao-chip ' + T[0] + '">'""", """  if (t.t === 2) return isNew(r) ? '<div class="gcao-line"><span class="gcao-new">🆕 new</span></div>' : '';   /* APPRIMP: the section says it is routine */
  return '<div class="gcao-line"><span class="gcao-chip ' + T[0] + '">'""")
    # the page: Select, the box per card, the bar
    rep("""function rowHtml(r, now, where){
""", """function isImp(r){ return !(W._gcApprSlim && W._gcApprSlim.imp) || W._gcApprSlim.imp(r); }   /* APPRIMP */
function rowHtml(r, now, where){
  if (r.escalated && !isImp(r)) r = Object.assign({}, r, { escalated: false, clock: '', step: 'me', waits: 'the owners or the office' });   /* APPRIMP: a routine card is not raised for its age */
""")
    a = src.index("    + (where === 'tab' && afTick(r) ? '<label class=\"apx-sel\">"); b = src.index('\n', a)
    src = src[:a] + "    + (where === 'tab' && W._gcApprMass ? W._gcApprMass.tickHtml(r) : '')   /* APPRIMP */" + src[b:]
    a = src.index("  if (list.some(afTick)) h += '<div class=\"apx-bulk\">'"); b = src.index("  var lim = UI.lim || 25;", a)
    src = src[:a] + "  if (W._gcApprMass && list.length) h += '<div data-am-bar=\"apx-b\">' + W._gcApprMass.barHtml('apx-b') + '</div>';   /* APPRIMP: Select → Approve n · Clear n · Delete n */\n" + src[b:]
    rep("""  var me = rows.filter(function(r){ return r.mine && !PEND[r.key]; }).length;""", """  var me = rows.filter(function(r){ return r.mine && !PEND[r.key] && isImp(r); }).length;""")
    rep("""  if (sc.preview) n = B.rows.filter(function(r){ return r.mine; }).length;
  var mine = sortRows(B.rows.filter(function(r){ return r.mine && (withQueue || r.src !== 'queue'); }));""", """  if (sc.preview) n = B.rows.filter(function(r){ return r.mine && isImp(r); }).length;
  var mine = sortRows(B.rows.filter(function(r){ return r.mine && isImp(r) && (withQueue || r.src !== 'queue'); }));   /* APPRIMP */""")
    rep("""function pendCount(){ return Object.keys(PEND).length; }""", """function pendCount(){ return Object.keys(PEND).filter(function(k){ return isImp(PEND[k].r); }).length; }   /* APPRIMP: only what is in the count */""")
    rep("""function toast(msg){ try { var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.className = 'apx-toast';""", """var MASS = false;   /* APPRIMP: a mass approve says it once, at the end */
function toast(msg){ if (MASS) return; try { var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.className = 'apx-toast';""")
    rep("""  DONE[r.key] = { r: r, ok: ok || !!al, al: al, at: Date.now() };
  if (ok || al) goneNow(r.key);   /* patch APPRCOUNT */""", """  if (!MASS) DONE[r.key] = { r: r, ok: ok || !!al, al: al, at: Date.now() };
  if (ok || al) goneNow(r.key);   /* patch APPRCOUNT */""")
    rep("""  later(function(){ delete DONE[r.key]; paintSoon(); }, 3500);
  fresh(); paintSoon();
""", """  if (MASS) { fresh(); return; }   /* APPRIMP */
  later(function(){ delete DONE[r.key]; paintSoon(); }, 3500);
  fresh(); paintSoon();
""")
    rep("""l = build().rows; for (var i = 0; i < l.length; i++) if (N(l[i].key) === k || (l[i].drop && N(l[i].drop) === k)) return l[i]; return null; },   /* BIDASK */""", """l = build().rows; if (RIX.l !== l) { RIX = { l: l, m: {} }; for (var i = l.length - 1; i >= 0; i--) { if (l[i].drop) RIX.m[N(l[i].drop)] = l[i]; RIX.m[N(l[i].key)] = l[i]; } } return RIX.m[k] || null; },   /* BIDASK · APPRIMP: an index, 300 cards */
  busy: function(k){ return !!(PEND[k] || DONE[k]); }, asg: function(r){ return afAsg(r) ? afDefault(r) || true : ''; }, needsDoc: adBlock, mass: function(on){ MASS = !!on; if (!MASS) { fresh(); paintSoon(); try { if (W.__GC_REFRESH_UI__) later(W.__GC_REFRESH_UI__, 150); } catch (e) {} } },
  commit: function(r){ var v; if (!r || !r.approve || PEND[r.key] || DONE[r.key]) return Promise.resolve(false); try { v = r.approve.f(); } catch (e) { warn(e); v = false; } return Promise.resolve(v).then(function(x){ finish(r, x); return x; }, function(){ finish(r, false); return false; }); },   /* APPRIMP: the card's own approve, its answer given back */""")
    rep("""function build(){
  if (buildMemo""", """var RIX = { l: null, m: {} };
function build(){
  if (buildMemo""")
    rep("""Object.keys(DPEND).join(','), W._gcApprClear ? W._gcApprClear.ver() : '');   /* BIDASK */""", """Object.keys(DPEND).join(','), W._gcApprClear ? W._gcApprClear.ver() : '', W._gcApprMass ? W._gcApprMass.ver() : '');   /* BIDASK · APPRIMP */""")
    # "Approve all routine": reminders to customers and waiver requests to subs in one tap. Owner: never mass e-mail or text anyone.
    a = src.index("function routine(){ return mine().filter(function(x){ return x && ROUTINE[x.kind]"); b = src.index('\n', a)
    src = src[:a] + "function routine(){ return []; }   /* APPRIMP (owner 12/29): these go to customers and subs; never in one tap. One at a time on Approvals. */" + src[b:]
    i = src.index('<script id="gc-patch-apprslim">')
    src = src[:i] + '<script id="gc-patch-apprmass">\n' + read('tools', 'apprmass_block.js').strip('\n') + '\n</script>\n' + src[i:]
if '__GC_PATCH_APPRONE__' not in src:   # part 4: one card's row without building every card (the phone, 400 waiting)
    rep("""var RIX = { l: null, m: {} };
""", """var RIX = { l: null, m: {} };
/* __GC_PATCH_APPRONE__ : one card's row, made from its own record. Building all of them for one card took seconds on a phone with 400 waiting. */
var ONEC = null;
function rowOne(id, e){
  var N = W._gcApprClearCore.norm, k = N(id), now = Date.now(), m = /^(ap2|sub|inv|exp|eq):(.+)$/.exec(k), c = ONEC;
  if (!e || (buildMemo && now - buildMemo.at < 500)) return rowAll(id);   /* e = its line in the set, given when a list is drawn. A decision always reads the full list: is it still yours, was it just decided */
  if (!c || now - c.at > 1000) {
    c = ONEC = { at: now, x: {}, ap2: {}, sub: {}, inv: {}, exp: {}, eq: {} }; var put = function(o, i, v){ i = s(i).replace(/^(invId|expId):/, ''); if (i && !o[i]) o[i] = v; }, sc = scope();
    if (!sc.preview) arr(W._gcApxExtra).forEach(function(f){ try { arr(f(sc, now)).forEach(function(r){ if (!r) return; if (r.drop) c.x[N(r.drop)] = r; c.x[N(r.key)] = r; }); } catch (er) { warn(er); } });
    queue().forEach(function(x){ if (x) put(c.ap2, x.id, x); }); ap2Mine().forEach(function(x){ if (x) put(c.ap2, x.id, x); });
    subs().forEach(function(x){ if (x && x.status === 'pending_pm') { put(c.sub, x.invId, x); put(c.sub, x.id, x); } }); invSignList().forEach(function(x){ put(c.inv, x.id, x); }); emailQ().forEach(function(x){ if (x) put(c.eq, x.id, x); });
    expenses().concat(lsList('gc_expense_approvals').filter(function(x){ return x && /^(pending_pm|escalated)$/.test(x.status); })).forEach(function(x){ if (x) { put(c.exp, x.expId, x); put(c.exp, x.id, x); } });
  }
  if (c.x[k]) return c.x[k];
  if (m) { var x = c[m[1]][m[2]], F = { ap2: rowQueue, sub: rowSub, inv: rowInv, exp: rowExp, eq: rowEq }[m[1]]; return x ? F(x, true, now) : null; }
  return e.id ? rowOther(e, true, now) : rowAll(id);
}
function rowAll(id){ var N = W._gcApprClearCore.norm, k = N(id), l = build().rows; if (RIX.l !== l) { RIX = { l: l, m: {} }; for (var i = l.length - 1; i >= 0; i--) { if (l[i].drop) RIX.m[N(l[i].drop)] = l[i]; RIX.m[N(l[i].key)] = l[i]; } } return RIX.m[k] || null; }
""")
    a = src.index("row: function(id){ var N = W._gcApprClearCore.norm, k = N(id), l = build().rows;"); b = src.index('/* BIDASK · APPRIMP: an index, 300 cards */', a)
    src = src[:a] + 'row: rowOne,   ' + src[b:]
    rep("function fresh(){ setMemo = null; buildMemo = null; QMEMO = null; }", "function fresh(){ setMemo = null; buildMemo = null; QMEMO = null; ONEC = null; }")
block('gc-patch-apprmass', 'tools', 'apprmass_block.js')
block('gc-patch-bidask2', 'tools', 'bidask_block.js')
block('gc-patch-apprclear-core', 'netlify', 'functions', '_lib', 'apprclear.js'); block('gc-patch-apprclear3', 'tools', 'apprclear_block.js')
block('gc-patch-apprslim', 'tools', 'apprslim_block.js'); block('gc-patch-apprphonesec', 'tools', 'apprphonesec_block.js')
now = open(path, encoding='utf-8').read()
if src == now: print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src); print('patched: ' + (', '.join(did) or 'blocks brought up to date'))
