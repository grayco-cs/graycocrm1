#!/usr/bin/env python3
"""patch APMJOBSCREENS (owner rule: an Assistant PM / a superintendent sees no customer money):
 1. phone job page (patch PMFIELD2): "Next up" and "This job" leave out change orders, the next draw, estimates, "Get the contract signed", the budget
    lines and invoices for them; "Estimate & plans" is "Plans" with only the plans; the money screens do not open.
 2. patch PMPOSTALL's windows: "a window about subs keeps its amounts" went by the window's first words, the job's name among them: a job called
    "Sub floor repair" showed its estimate total. The names of jobs, customers and papers no longer count, a window whose title says estimate / invoice /
    contract … is never one, and the phone's job screens never are. The same for papers ("Proposal - Sub floor repair.pdf").
 3. an amount in a job's note reads a dash. The note itself is not touched: the box behind it keeps every word, what he adds goes under it.
 4. the job page's Subs tab on a computer: the sub's prices stay; what stands above the tabs (and Edit Project) is cleaned as on every other tab.
index.html, tools/pmfield2_tail.js, tools/pmpostall.js. Idempotent."""
import os, sys
T = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(T)
IDX, PJ, PP = os.path.join(R, 'index.html'), os.path.join(T, 'pmfield2_tail.js'), os.path.join(T, 'pmpostall.js')
E = []
def ed(tail, a, b): E.append((tail, a, b))

# ── 1. the phone job page ──
ed(PJ, "function nexts(p){\n  var pid = s(p.id), t = today(), out = [];\n",
       "function nexts(p){ var L = nextsAll(p); return noCo() ? L.filter(function(x){ return !MONEY_K.test(x.k); }) : L; }\nvar MONEY_K = /^(cc|co|inv|draw|est|send|sign)$/;   /* patch APMJOBSCREENS: not for an Assistant PM / superintendent */\nfunction noScreen(k){ return noCo() && /^(cc|inv)$/.test(k); }\nfunction nextsAll(p){\n  var pid = s(p.id), t = today(), out = [];\n")
ed(PJ, "function rows(p){\n  var pid = s(p.id), R = [];\n",
       "function rows(p){ var L = rowsAll(p); return noCo() ? L.filter(function(x){ return x.k === 'est' || !MONEY_K.test(x.k); }).map(function(x){ return x.k === 'est' ? { k: 'est', ic: '📐', l: 'Plans', sub: 'PlanBuilder plans of this job', tone: '' } : x; }) : L; }\nfunction rowsAll(p){\n  var pid = s(p.id), R = [];\n")
ed(PJ, "!!W._gcSubmittals, OPEN_ALL[s(p && p.id)] ? 1 : 0]; }", "!!W._gcSubmittals, OPEN_ALL[s(p && p.id)] ? 1 : 0, noCo()]; }")
ed(PJ, "var c = C(), R = [c.projects, c.changeOrders, c.invoices, c.punch, c.schedule, c.estimates, today()], ex = root", "var c = C(), R = [c.projects, c.changeOrders, c.invoices, c.punch, c.schedule, c.estimates, today(), noCo()], ex = root")
ed(PJ, "if (k === 'sheet') { if (SHEETS[arg]) {", "if (k === 'sheet' && noScreen(arg) || k === 'draw' && noCo()) { toast('The job\\'s PM has that screen.'); return; }\n  if (k === 'sheet') { if (SHEETS[arg]) {")
ed(PJ, "open: function(k, pid){ var p = proj(pid); return p && SHEETS[k] ?", "open: function(k, pid){ var p = proj(pid); return p && SHEETS[k] && !noScreen(k) ?")
ed(PJ, "  est: function(p){\n    var pid = s(p.id), E = estsOf(pid);\n",
       "  est: function(p){\n    var pid = s(p.id), E = estsOf(pid);\n    if (noCo()) { var o1 = frame('📐 Plans', p.name, '<div data-pj-plans=\"' + esc(pid) + '\"><div class=\"gc-pj-empty\">⏳ Looking for PlanBuilder plans…</div></div>'); plansInto(o1, pid); return o1; }\n")
ed(PJ, "(pl.est && pl.est.total != null ? '<span class=\"gc-pj-amt\">'", "(pl.est && pl.est.total != null && !noCo() ? '<span class=\"gc-pj-amt\">'")

# ── 2. a name is not what a window or a paper is about ──
ed(PP, "function docRows(root){\n  folders(root);\n",
"""/* patch APMJOBSCREENS: a job called "Sub floor repair" or "Bid package", a customer called "Vendor Row": the name says nothing about what a window or a paper
   is about, it is left out before the words are looked at */
var NAMES = { k: [], re: null };
function nameRe(){
  var c = W._crm || {}, k = [c.projects, c.customers, c.leads, c.estimates, c.changeOrders, W._gcEstimatesState]; if (NAMES.k.length && k.every(function(x, i){ return x === NAMES.k[i]; })) return NAMES.re;
  var seen = {}, L = []; k.forEach(function(l){ (Array.isArray(l) ? l : []).forEach(function(x){ if (x) ['name', 'client', 'customer', 'company', 'address', 'title', 'desc'].forEach(function(f){ var v = typeof x[f] === 'string' ? s(x[f]) : ''; if (v.length > 3 && v.length < 160 && !seen[v] && (WIN_OK.test(v) || DOC_OK.test(v) || /sub/i.test(v))) { seen[v] = 1; L.push(v); } }); }); });
  L.sort(function(a, b){ return b.length - a.length; }); NAMES.k = k;
  NAMES.re = L.length ? new RegExp('(^|[^a-z0-9])(?:' + L.map(function(v){ return v.split(/[\\s_\\-]+/).map(function(w){ return w.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&'); }).join('[\\\\s_\\\\-]+'); }).join('|') + ')(?![a-z0-9])', 'gi') : null;
  return NAMES.re;
}
function unname(t){ var re = null; try { re = nameRe(); } catch (e) { warn(e); } return re ? String(t || '').replace(re, '$1') : String(t || ''); }
function docRows(root){
  folders(root);
""")
ed(PP, "    if (DOC_PRICED.test(t) && !DOC_OK.test(t)) hide(r, 'doc');\n", "    if (DOC_PRICED.test(t) && !DOC_OK.test(unname(t))) hide(r, 'doc');\n")
ed(PP, "return DOC_PRICED.test(t) && !DOC_OK.test(t); }", "return DOC_PRICED.test(t) && !DOC_OK.test(unname(t)); }, unname: unname, mask: mask")
ed(PP, "/^(customer portal|financials, invoices & cos|💰)/i.test(t)) && !/sub/i.test(t)) hide(b, 'btn'); }); scrubText(o); } }); }",
       "/^(customer portal|financials, invoices & cos|💰)/i.test(t)) && !/sub/i.test(unname(t))) hide(b, 'btn'); }); scrubText(o); [].forEach.call(o.querySelectorAll('[data-fs-v=\"notes\"]'), function(e){ var t = e.textContent, x = mask(t); if (x !== t) e.textContent = x; }); noteBoxes(o); } }); }")
ed(PP, "function windows(m){ [].forEach.call(D.body.children, function(o){\n", """var TITLE_CUST = /estimate|proposal|invoice|contract\\b|change order|\\bdraws?\\b|payment|budget|customer portal/i;
function aboutSubs(o){   /* patch APMJOBSCREENS */
  if (o.id === 'gc-pj-sh') return false;   /* the phone's job screens */
  var x = unname(s(o.innerText || o.textContent).slice(0, 400)), h = s(x).slice(0, 90), t = x.split('\\n').filter(function(l){ return /[a-z]{3}/i.test(l) && !/^\\W*(back|close|cancel|done)\\W*$/i.test(l); })[0] || '';
  return WIN_OK.test(h) && !/^\\W*search|proposal|invoice|contract\\b/i.test(h) && !/^_?gc.?(univ|search)/i.test(o.id) && !(TITLE_CUST.test(t.slice(0, 90)) && !WIN_OK.test(t.slice(0, 90)));
}
/* an amount in a note: he reads a dash, the note keeps every word. The page's own box is put out of sight with what is in it; under the words he reads is a line to
   add something, and that goes under the note */
var NOTE_BARE = /\\b(contract|price|bid|estimate|budget|total|deposit|profit|balance|draws?|paid|owes?|deductible)\\b([^\\d\\n$%#—]{0,14})(?!20[23]\\d\\b)\\d[\\d,]{2,}(?:\\.\\d+)?[kKmM]?(?!\\s*[-\\/]\\s*\\d)/gi, NOTE_PCT = /\\b(margin|profit|commission|retainage|markup)\\b([^\\d\\n—]{0,14})\\d+(?:\\.\\d+)?\\s?%/gi;
function mask(t){ return String(t || '').replace(MONEY_G, '—').replace(NOTE_BARE, '$1$2—').replace(NOTE_PCT, '$1$2—'); }
var TYPED = typeof WeakSet === 'function' ? new WeakSet() : { add: function(){}, has: function(){ return false; } };
D.addEventListener('input', function(e){ if (e.isTrusted && e.target && e.target.tagName === 'TEXTAREA') TYPED.add(e.target); }, true);
function noteLike(e){ var l = e.id && D.querySelector('label[for="' + e.id.replace(/["\\\\]/g, '') + '"]'), p = e.previousElementSibling; return /note|comment|memo|descri|scope/i.test([e.id, e.name, e.placeholder, e.getAttribute('aria-label'), l && l.textContent, p && txt(p).slice(0, 60), e.parentElement && txt(e.parentElement).slice(0, 60)].join(' ')); }
function noteBoxes(root, stop){
  [].forEach.call(root.querySelectorAll('textarea'), function(e){
    var n = e.__gcNote; if (n && n.sent !== e.value) { n.el.remove(); e.removeAttribute('data-gc-nm'); e.style.removeProperty('display'); e.__gcNote = n = null; }
    if (n) { hide(e, 'note'); if (!n.el.isConnected && e.parentNode) e.parentNode.insertBefore(n.el, e.nextSibling); return; }
    if (e === D.activeElement || TYPED.has(e) || past(stop, e) || mask(e.value) === e.value || !noteLike(e)) return;
    var d = D.createElement('div'), t = D.createElement('div'), i = D.createElement('input'), base = e.value; d.setAttribute('data-gc-nm-note', '1'); d.style.cssText = 'margin:0 0 8px;font-size:14px;line-height:1.45;color:#111827';
    t.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:8px 10px;margin:0 0 6px;max-height:240px;overflow:auto'; t.textContent = mask(base);
    i.type = 'text'; i.placeholder = 'Add to this note'; i.setAttribute('aria-label', 'Add to this note'); i.style.cssText = 'width:100%;box-sizing:border-box;min-height:40px;border:1px solid #d1d5db;border-radius:8px;padding:8px 10px;font:inherit;background:#fff;color:#111827';
    d.appendChild(t); d.appendChild(i); e.__gcNote = { el: d, sent: base }; hide(e, 'note'); e.parentNode.insertBefore(d, e.nextSibling);
    var put = function(){ var a = s(i.value), v = a ? base.replace(/\\s+$/, '') + '\\n' + a : base; if (v === e.value) return; e.__gcNote.sent = v; Object.getOwnPropertyDescriptor(W.HTMLTextAreaElement.prototype, 'value').set.call(e, v); e.__gcNote.sent = e.value; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
    i.addEventListener('input', function(ev){ ev.stopPropagation(); put(); }); i.addEventListener('blur', function(){ e.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
  });
}
/* is this node past the point where the job page's own sub tab starts? */
function past(stop, e){ return !!stop && !!(stop.compareDocumentPosition(e) & 4) && !stop.contains(e) && !(e.parentElement || e).closest('#gc-job-widgets'); }
function windows(m){ [].forEach.call(D.body.children, function(o){
""")
ed(PP, """ || !MONEY_RE.test(o.textContent || '')) return;
  if (o.querySelector('main')) return; var h = s(o.innerText || o.textContent).slice(0, 90); if (WIN_OK.test(h) && !/^\\W*search|proposal|invoice|contract\\b/i.test(h) && !/^_?gc.?(univ|search)/i.test(o.id)) return; scrubText(o); }); }""",
""") return;
  var mo = MONEY_RE.test(o.textContent || ''), ta = !!o.querySelector('textarea'); if (!mo && !ta || o.querySelector('main') || aboutSubs(o)) return; if (mo) scrubText(o); if (ta) noteBoxes(o); }); }""")
ed(PP, "v !== 'bidportal') scrubText(m);\n    }\n", "v !== 'bidportal') { scrubText(m); noteBoxes(m); }\n    }\n")
ed(PP, "function scrubText(root){\n  var tw = D.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, hit = [];\n  while ((n = tw.nextNode())) { if (MONEY_RE.test(n.nodeValue || '')) hit.push(n); }\n",
       "function scrubText(root, stop){\n  var tw = D.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, hit = [];\n  while ((n = tw.nextNode())) { if (MONEY_RE.test(n.nodeValue || '') && !past(stop, n)) hit.push(n); }\n")
ed(PP, "  halves(root, hit);\n", "  if (!stop) halves(root, hit);\n")
ed(PP, "if (TAB_HIDE.test(t) && !TAB_SUB.test(t)) hide(b, 'tab'); else if (BTN_HIDE.test(t) && !/sub/i.test(t)) hide(b, 'btn'); });\n      var at = activeTab(m);",
       "var u = unname(t); if (TAB_HIDE.test(t) && !TAB_SUB.test(u)) hide(b, 'tab'); else if (BTN_HIDE.test(t) && !/sub/i.test(u)) hide(b, 'btn'); });\n      var at = unname(activeTab(m));")
ed(PP, "      if (!(at && TAB_SUB.test(at))) scrubText(m);\n",
       "      var st = at && TAB_SUB.test(at) ? (tabs.filter(function(b){ return /^overview$/i.test(bare(txt(b))); })[0] || {}).parentElement : null;   /* patch APMJOBSCREENS: a sub tab: what stands above the tabs */\n      if (st || !(at && TAB_SUB.test(at))) { scrubText(m, st); noteBoxes(m, st); }\n")

if 'patch APMCO' in open(IDX, encoding='utf-8').read(): print('APMJOBSCREENS already patched (patch APMCO is on top of it)'); sys.exit(0)
done = 0; src = {p: open(p, encoding='utf-8', newline='').read() for p in (IDX, PJ, PP)}
for tail, a, b in E:
    for p in (IDX, tail):
        t = src[p]
        if b in t: continue
        if t.count(a) != 1: sys.exit('APMJOBSCREENS: %d times in %s: %s' % (t.count(a), os.path.basename(p), a[:90]))
        src[p] = t.replace(a, b); done += 1
if done:
    for p, t in src.items(): open(p, 'w', encoding='utf-8', newline='').write(t)
print('APMJOBSCREENS patched (%d)' % done if done else 'APMJOBSCREENS already patched')
