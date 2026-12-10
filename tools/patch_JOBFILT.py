#!/usr/bin/env python3
"""patch JOBFILT (owner: "have private public and open closed jobs filter") — the CRM's 🏗 Bid portal tab job list.

Two filter groups on the list, each chip with its count: Who sees it (All · 🔒 Private · 🌐 Public) and Status
(All · Open · Closed). Closed = past the sub due date, ⏸ bidding closed, closed / won / lost / awarded, or archived.
The pick is kept on this device (localStorage, try/catch); default All + Open. Only the jobs the tab already loaded —
no new cloud reads, no timers. 📝 Drafts, 🗄 Archived and 🗑 Deleted stay as their own views (click again → back).
Replaces the single row Open / ⏰ Past due / 🔒 Private / 🌐 Public / All.

Idempotent: each anchor must appear exactly once; a rerun prints "already patched".
Usage: python3 tools/patch_JOBFILT.py [index.html]
"""
import sys

MARK = '/* patch JOBFILT */'
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
if MARK in src:
    print('already patched')
    sys.exit(0)

EDITS = [
    # 1. state: the two picks, read from this device
    ("var BP = { jobs: null, me: null, err: '', busy: false, f: 'open', q: '', at: 0, swept: false };",
     "var BP = { jobs: null, me: null, err: '', busy: false, f: '', q: '', at: 0, swept: false, vis: jfLoad('vis'), st: jfLoad('st') };   " + MARK + "\n"
     "/* patch JOBFILT: Who sees it (all / private / public) and Status (all / open / closed), kept per device; BP.f = '' (the list) or a\n"
     "   special view (draft / archived / deleted) */\n"
     "function jfLoad(k){ var v = ''; try { v = localStorage.getItem(k === 'vis' ? 'gc_jobfilt_vis' : 'gc_jobfilt_st') || ''; } catch (e) {}\n"
     "  return k === 'vis' ? (/^(private|public)$/.test(v) ? v : 'all') : (/^(all|closed)$/.test(v) ? v : 'open'); }\n"
     "function jfSave(k, v){ try { localStorage.setItem(k === 'vis' ? 'gc_jobfilt_vis' : 'gc_jobfilt_st', v); } catch (e) {} }\n"
     "function jfClosed(j){ return !!j.deleted || /^(closed|won|lost|awarded|archived)$/i.test(s(j.status)) || !!j.biddingClosed || pastDue(j); }\n"
     "function jfVisOk(j, v){ return v === 'all' || j.visibility === v; }\n"
     "function jfStOk(j, v){ return v === 'all' || (v === 'closed') === jfClosed(j); }"),
    # 2. the filter
    ("""    else if (j.deleted) return false;
    if (BP.f === 'open' && /^(closed|won|lost|awarded)$/i.test(j.status)) return false;
    if (BP.f === 'open' && pastDue(j)) return false;   /* patch LATEBID: past the sub due date → off the default list */
    if (BP.f === 'pastdue' && (!pastDue(j) || j.visibility === 'draft' || /^(closed|won|lost|awarded)$/i.test(j.status))) return false;
    if (BP.f === 'private' && j.visibility !== 'private') return false;
    if (BP.f === 'public' && j.visibility !== 'public') return false;
    if (BP.f === 'draft' && j.visibility !== 'draft') return false;
""",
     """    else if (j.deleted && (BP.f || !j.archived)) return false;   /* patch JOBFILT: an archived job is Closed on the list */
    if (BP.f === 'draft' && j.visibility !== 'draft') return false;
    if (!BP.f && !(jfVisOk(j, BP.vis) && jfStOk(j, BP.st))) return false;   /* patch JOBFILT */
"""),
    # 3. the chips
    ("""  var all = arr(BP.jobs), cnt = function(f){ var o = BP.f; BP.f = f; var n = shown().length; BP.f = o; return n; };
  var q0 = BP.q; BP.q = '';
  fbar.innerHTML = [['open', 'Open'], ['pastdue', '⏰ Past due'], ['private', '🔒 Private'], ['public', '🌐 Public'], ['draft', '📝 Drafts'], ['all', 'All'], ['archived', '🗄 Archived'], ['deleted', '🗑 Deleted']].map(function(x){ return '<button type="button" class="b' + (BP.f === x[0] ? ' on' : '') + '" data-sys="f" data-f="' + x[0] + '">' + x[1] + (BP.jobs ? ' (' + cnt(x[0]) + ')' : '') + '</button>'; }).join('');
  BP.q = q0;
""",
     """  var all = arr(BP.jobs), cnt = function(f){ var o = BP.f; BP.f = f; var n = shown().length; BP.f = o; return n; };
  var q0 = BP.q; BP.q = '';
  /* patch JOBFILT: Who sees it · Status (counts: the other group's pick applied) · the special views */
  var cntG = function(k, v){ var o = BP[k], of = BP.f; BP[k] = v; BP.f = ''; var n = shown().length; BP[k] = o; BP.f = of; return n; };
  var chip = function(on, attrs, label, n){ return '<button type="button" class="b jf' + (on ? ' on' : '') + '" data-sys="f" ' + attrs + ' aria-pressed="' + (on ? 'true' : 'false') + '">' + label + (BP.jobs ? ' (' + n + ')' : '') + '</button>'; };
  if (!D.getElementById('gcjf-css')) { var jst = D.createElement('style'); jst.id = 'gcjf-css'; jst.setAttribute('data-gc-keep', '1'); jst.textContent = '.gcsys .b.jf.on{background:#fffbeb;border-color:#d4a017;color:#1b1640}.gcsys .jfl{font-size:12px;font-weight:700;color:#6b6787;margin-left:4px}.gcsys .jfsep{width:1px;align-self:stretch;background:#e7e3f2;margin:0 4px}'; D.head.appendChild(jst); }
  fbar.setAttribute('data-jobfilt', '1');
  fbar.innerHTML = '<span class="jfl">Who sees it</span>' + [['anyvis', 'all', 'All'], ['private', 'private', '🔒 Private'], ['public', 'public', '🌐 Public']].map(function(x){ return chip(!BP.f && BP.vis === x[1], 'data-f="' + x[0] + '" data-jf-vis="' + x[1] + '"', x[2], cntG('vis', x[1])); }).join('')
    + '<span class="jfsep"></span><span class="jfl">Status</span>' + [['all', 'all', 'All'], ['open', 'open', 'Open'], ['closed', 'closed', 'Closed']].map(function(x){ return chip(!BP.f && BP.st === x[1], 'data-f="' + x[0] + '" data-jf-st="' + x[1] + '"', x[2], cntG('st', x[1])); }).join('')
    + '<span class="jfsep"></span>' + [['draft', '📝 Drafts'], ['archived', '🗄 Archived'], ['deleted', '🗑 Deleted']].map(function(x){ return chip(BP.f === x[0], 'data-f="' + x[0] + '"', x[1], cnt(x[0])); }).join('');
  BP.q = q0;
"""),
    # 4. the click
    ("  if (a === 'f') { BP.f = t.getAttribute('data-f'); return drawRows(); }",
     "  if (a === 'f') { var fv = t.getAttribute('data-jf-vis'), fs = t.getAttribute('data-jf-st'), ff = t.getAttribute('data-f');   /* patch JOBFILT */\n"
     "    if (fv) { BP.vis = fv; jfSave('vis', fv); BP.f = ''; } else if (fs) { BP.st = fs; jfSave('st', fs); BP.f = ''; } else BP.f = BP.f === ff ? '' : ff;\n"
     "    return drawRows(); }"),
]

for old, _ in EDITS:
    n = src.count(old)
    assert n == 1, 'anchor found %d times: %r' % (n, old[:90])
for old, new in EDITS:
    src = src.replace(old, new, 1)
open(path, 'w', encoding='utf-8').write(src)
print('patched JOBFILT (%d edits)' % len(EDITS))
