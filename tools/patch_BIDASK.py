#!/usr/bin/env python3
"""patch_BIDASK.py [index.html] — __GC_PATCH_BIDASK__ — ✅ Approvals: Open · Clear · Delete on every card (owner 12/28).
Owner: "need to be able to get things off this", "clear, open and delete", "clear means come back in 24 hours".
 Part 1. Open = the thing itself; Clear = off my list, back by itself in 24 hours; Delete = off for the whole team, kept in "Deleted (n)" with
   "Put it back"; it decides, sends, pays and tells nothing. The other buttons are under "More". 3 or more of a kind: Clear all / Delete all.
   Rules: netlify/functions/_lib/apprclear.js; page: tools/apprclear_block.js (both inlined here word for word).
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
block('gc-patch-apprclear-core', 'netlify', 'functions', '_lib', 'apprclear.js'); block('gc-patch-apprclear3', 'tools', 'apprclear_block.js')
block('gc-patch-apprslim', 'tools', 'apprslim_block.js'); block('gc-patch-apprphonesec', 'tools', 'apprphonesec_block.js')
now = open(path, encoding='utf-8').read()
if src == now: print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src); print('patched: ' + (', '.join(did) or 'blocks brought up to date'))
