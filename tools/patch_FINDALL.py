#!/usr/bin/env python3
"""patch FINDALL (owner 12/29: "everything should be able to be found in search"). The top search also finds: every GrayCo Systems tile, the
payroll, accounting and marketing pages, the training, estimates (admins and the office) and the left menu by its everyday words. Each list is
read from the screen that draws it, with that screen's own rule for who sees it. Reads only this computer; nothing new asks the cloud.
The search block and tools/featsearch_block.js change together. A second run says already patched."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
blk = os.path.join(HERE, 'featsearch_block.js')
SEARCH = [
("""  [/^phone notifications/, 'push""", """  [/^payroll settings/, 'paid through pay schedule paydays payday pay days last day paid'],   /* patch FINDALL */
  [/^phone notifications/, 'push"""),
("""var ACT = { away:""", """/* patch FINDALL: 6. the pages inside a page, read from the page's own list (its own rule says who sees them) */
function onMenu(re){ return navButtons().some(function(b){ return re.test(bare(b.textContent)); }); }
function partEntries(){
  var out = [], P = W.__GC_PAY, put = function(kind, part, t, d, where){ out.push({ kind: 'part', page: kind, part: part, ic: iconOf(t) || '▸', t: bare(t), d: d || '', where: where }); };
  try { if (onMenu(/^GrayCo Systems/i) && W._gcSys && W._gcSys.tileList) arr(W._gcSys.tileList()).forEach(function(x){ put('systems', x.k, x.ic + ' ' + x.b, x.d, '🧭 GrayCo Systems'); }); } catch (e) {}
  try { if (P && P.canSee && P.canSee() && W._gcOpenPayrollTab) [['adp', '🏦 ADP hand-off', 'payroll file for ADP, server payroll drafts'], ['subrun', '🧾 Sub check run', 'pay subs, sub checks, print checks'], ['run', '💵 Run Payroll', 'paychecks, hours'], ['approvals', '✅ Payroll approvals', 'approve payroll'],
    ['employees', '👥 Payroll employees', 'pay rate, salary, direct deposit'], ['withholding', '🏛 Withholding & Taxes', 'payroll tax, w-4'], ['settings', '⚙ Payroll settings', 'paid through, pay schedule, paydays']].concat(P.isAdmin && P.isAdmin() ? (W._gcF941Render ? [['f941', '🧾 Form 941', 'quarterly payroll tax']] : []).concat(W._gcMsTaxRender ? [['mstax', '🏛 MS contractor tax', 'Mississippi']] : []) : [])
      .forEach(function(x){ put('payroll', x[0], x[1], x[2], '💵 Payroll'); }); } catch (e) {}
  try { if (onMenu(/^Accounting/i) && W._gcAcctUI && W._gcAcctUI.nav) W._gcAcctUI.nav().forEach(function(n){ if (n[0] !== 'home') put('acct', n[0], n[0] === 'tools' ? '🧰 Accounting tools' : n[0] === 'match' ? '✅ Match (bank and bills)' : n[1], { pnl: 'P&L, income statement', in: 'deposits, customer payments', out: 'bills, checks', match: 'bank statement, duplicates, wrong job' }[n[0]] || '', '📊 Accounting'); }); } catch (e) {}
  try { if (onMenu(/^Marketing/i) && W._gcMkt && W._gcMkt.secs) W._gcMkt.secs().forEach(function(x){ put('mkt', x.id, x.ic + ' ' + (/^(dashboard|google|approvals)$/.test(x.id) ? 'Marketing: ' : '') + x.l, x.d, '📣 Marketing'); }); } catch (e) {}
  if (W._gcTrain && W._gcTrain.open) put('train', '', '🎓 Training', 'guides, videos, how to, certificates', '💎 menu');
  return out;
}
function openPart(x){
  if (x.page === 'systems') { W._gcSys.tileOpen(x.part); return; }
  if (x.page === 'payroll') { W._gcOpenPayrollTab(x.part); return; }
  if (x.page === 'mkt') { W._gcMkt.open(x.part); return; }
  if (x.page === 'train') { W._gcTrain.open(); return; }
  if (x.page === 'acct') { W._setView('taxcenter'); waitFor(function(){ return D.getElementById('gck-root') && W._gcAcctUI.go(x.part) ? 1 : 0; }, 10000, function(v){ if (!v) note(x.t + ' did not open.'); }); }
}
/* estimates: from this computer's own copy, read when the box is used (at most once in 5 minutes); admins and the office */
var EST = { at: 0, l: [] };
function readEst(){ if (!canAdmin() || Date.now() - EST.at < 3e5 || typeof W.idbGet !== 'function') return; EST.at = Date.now();
  try { Promise.resolve(W.idbGet('estimates')).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } EST.l = arr(v).filter(function(e){ return e && e.id && !e.deleted && !e.archived && !(W._gcIsTombstoned && W._gcIsTombstoned('estimates', e.id)); }); }, function(){}); } catch (e) {} }
D.addEventListener('focusin', function(e){ var t = e.target; if (t && t.closest && t.closest('#_masterSearch')) readEst(); });
function estHits(q){
  if (!canAdmin() || !EST.l.length || q.length < 3 || !W._gcHit) return [];
  var C0 = W._gcCo; return EST.l.filter(function(e){ try { if (C0 && C0.filter() !== 'all' && !C0.pass(e, 'est')) return false; } catch (x) {} return W._gcHit([e.name, e.title, e.projectName, e.client, e.customer, e.address, e.num, e.number, e.estNum].filter(function(v){ return typeof v === 'string' || typeof v === 'number'; }).join(' '), q); }).slice(0, 6)
    .map(function(e){ return { type: 'estimate', group: 'Estimates', icon: '📐', label: s(e.name || e.title || e.projectName || e.client || 'Estimate'), detail: [s(e.client), s(e.address), e.status ? 'Status: ' + s(e.status) : ''].filter(Boolean), feat: { kind: 'est', id: e.id, t: 'The estimate' } }; });
}
var ACT = { away:"""),
("""  [actEntries, hubEntries, cardEntries, tabEntries, hiddenEntries, diamondEntries]""", """  [actEntries, hubEntries, cardEntries, tabEntries, partEntries, hiddenEntries, diamondEntries]"""),
("""x.syn = synFor(x.t); out.push(x);""", """x.syn = synFor(x.t) + ' ' + aliasFor(x); out.push(x);"""),
("""function all(){
  var out""", """/* FINDALL: the words the left menu's own search knows for a tab ("billing" → Invoices) */
function aliasFor(x){ if (x.kind !== 'tab' && x.kind !== 'page') return ''; var t = low(bare(x.t)), h = arr(W._gcTabIndex).filter(function(i){ return low(i.label) === t || (i.id === 'todo' && /^to-?do/.test(t)); })[0]; return h ? arr(h.aliases).join(' ') : ''; }
function all(){
  var out"""),
("""  if (!f.length) return hits;
  f = f.slice(0, hits.length ? 6 : 12)""", """  var es = []; try { es = estHits(low(clean(q))); } catch (e) {}   /* FINDALL */
  if (es.length) { hits.forEach(function(h){ if (h && !h.group) h.group = 'Jobs, people & records'; }); hits = hits.concat(es); }
  if (!f.length) return hits;
  f = f.slice(0, hits.length ? 6 : 12)"""),
("""    if (x.kind === 'page') {""", """    if (x.kind === 'part') { try { openPart(x); } catch (e) { note('Could not open ' + x.t + ' right now.'); } return; }   /* FINDALL */
    if (x.kind === 'est') { try { if (W._gcEST3 && W._gcEST3.open) W._gcEST3.open(x.id); else W._gcOpenEstimateObj(x.id); } catch (e) { go('estimates'); } return; }
    if (x.kind === 'page') {"""),
("""var sc = T.indexOf(q) === 0 ? 120""", """var sc = T === q ? 160 /* FINDALL: its whole name */ : T.indexOf(q) === 0 ? 120"""),
("""sc += { act: 8, sec: 6,""", """sc += { act: 8, part: 5, sec: 6,"""),
]
PAGE = [
("""W._gcSys = { drawSys:""", """W._gcSys = { tileList: function(){ return TILES(); }, tileOpen: tile /* patch FINDALL */, drawSys:"""),
("""W._gcAcctUI = { go: go,""", """W._gcAcctUI = { nav: function(){ return NAV.slice(); } /* patch FINDALL */, go: go,"""),
("""W._gcMkt = { open: open,""", """W._gcMkt = { secs: function(){ return SECS.filter(function(x){ return allowed(x.id); }); } /* patch FINDALL */, open: open,"""),
("""var TAB_INDEX = [
""", """var TAB_INDEX = window._gcTabIndex = [   /* patch FINDALL: the top search knows these words too */
"""),
]
src = open(path, encoding='utf-8').read(); b = open(blk, encoding='utf-8').read()
def rep(t, o, n, what):
    if n in t: return t
    if t.count(o) != 1: sys.exit('FINDALL: %s found %d times' % (what, t.count(o)))
    return t.replace(o, n)
new, nb = src, b
for i, (o, n) in enumerate(SEARCH): new = rep(new, o, n, 'search %d' % i); nb = rep(nb, o, n, 'block %d' % i)
for i, (o, n) in enumerate(PAGE): new = rep(new, o, n, 'page %d' % i)
if new == src and nb == b: print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(new); open(blk, 'w', encoding='utf-8').write(nb); print('patched FINDALL')
