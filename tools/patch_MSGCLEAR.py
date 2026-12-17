#!/usr/bin/env python3
"""Idempotent patch MSGCLEAR (owner 12/17, crm.grayco-cs.com → 💬 Messages, "For you (31)"):
  "I need to be able to clear messages by clicking a button where my pointer is" (the pointer at a card's right edge) ·
  "Also have a delete button and a clear button, both small buttons top right" · "make these pages bigger, all the way to the
  right" / "Whole screen" · on an Estimator's screen: "This is lagging, and why would he have these messages at all? And they
  don't even notify … those are messages for Owner 1."

1. For you: every card has ✓ Clear and 🗑 Delete in its top-right corner (they never open the thread), "✓ Clear all" in the
   header, an Undo toast (6 s) for each; "🗑 Deleted (n)" at the bottom of 💬 Messages lists deleted ones (↺ Restore).
   Per person, archive only: gc_job_messages is untouched — one record per person per message in the per-person read list that
   already syncs (gc_apx_decided_approvals, newest-wins per record — patch APPRSYNC). The block is tools/msgclear_block.js.
2. Owner 1 (Team roles; not set → an Admin) alone gets the robot / unfiled items (📥 Unsorted + Move; they now count in Owner 1's
   For you and 💬 badge). Anyone else: their own jobs / leads and what names them; a customer's text no longer goes to everyone.
   Bid-site threads: Owner 1 and the people who route them (patch MSGROUTE) see all, anyone else only items that name them.
3. Lag: Unsorted drew a <select> with every job and lead in EACH row (40 rows × ~500 options, rebuilt every 1.2 s, relabelled
   after every click). Now 30 rows a page ("Show more"), each picker empty until it is opened (filled on the first tap / focus).
4. Width: the Messages page (max-width 900 px) and the page box every staff screen sits in (max 1800 px from 1300 px wide) now
   use the whole width (the page's 22 px gutter); the thread view too on a desk. Phone layout unchanged.
"""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_MSGCLEAR__'
if MARK in t: print('MSGCLEAR: already patched'); sys.exit(0)
HERE = os.path.dirname(os.path.abspath(__file__))
BLOCK = open(os.path.join(HERE, 'msgclear_block.js'), encoding='utf-8').read().rstrip('\n')
def once(old, new):
    global t
    n = t.count(old); assert n == 1, ('MSGCLEAR anchor', n, old[:120]); t = t.replace(old, new)

# ── JOBMENTION: what is waiting for me ──
once("""  var me = meP(); if (!me) return [];
  var sig = raw.length + '|' + raw.slice(-60) + '|' + sraw.length + '|' + sraw.slice(-60) + '|' + me.id + me.e + me.n + '|' + users().length + '|' + projects().length + '|' + Math.floor(Date.now() / 30000);""",
"""  var me = meP(); if (!me) return [];
  var o1 = mcOwner1();   /* __GC_PATCH_MSGCLEAR__ */
  var sig = raw.length + '|' + raw.slice(-60) + '|' + sraw.length + '|' + sraw.slice(-60) + '|' + me.id + me.e + me.n + '|' + users().length + '|' + projects().length + '|' + Math.floor(Date.now() / 30000) + '|' + mcSig() + '|' + o1;""")
once("""  all.forEach(function(m){
    if (!m || !m.pid || m.deleted === true) return;
    if (s(m.at) <= s(seen[m.pid])) return;
    if (same(senderOf(m), me) || m.authorId === me.id) return;
    var r = recipients(m), mention = false;
    if (r === null) { if (s(m.authorId) === 'me') return; mention = arr(m.tags).indexOf(me.id) >= 0 || (me.e && arr(m.tags).indexOf(me.e) >= 0); }
    else { var mine = r.filter(function(x){ return same(x, me); }); if (!mine.length) return; mention = mine.some(function(x){ return x.why === 'mention'; }); }
    out.push({ m: m, mention: mention });
  });""",
"""  all.forEach(function(m){
    if (!m || m.deleted === true) return;
    if (mcHidden(m)) return;   /* patch MSGCLEAR: I cleared / deleted it (for me only) */
    if (same(senderOf(m), me) || m.authorId === me.id) return;
    if (!m.pid) {   /* patch MSGCLEAR: an item with no job — the people it names (@Office = the office role), else Owner 1's when it is a robot / unfiled item */
      var rn = null; try { rn = recipients(m); } catch (e) {}
      var mn = rn ? rn.filter(function(x){ return x.why === 'mention' && same(x, me); }) : [];   /* named (@me / @Office) — not the "no PM → the owners" fallback */
      if (mn.length) out.push({ m: m, mention: true, sys: true });
      else if (o1 && mcSys(m)) out.push({ m: m, mention: false, sys: true });
      return;
    }
    if (s(m.at) <= s(seen[m.pid])) return;
    var r = recipients(m), mention = false;
    if (r === null) { if (s(m.authorId) === 'me') return; if (!mcSmsOk(m, me)) return; mention = arr(m.tags).indexOf(me.id) >= 0 || (me.e && arr(m.tags).indexOf(me.e) >= 0); }   /* patch MSGCLEAR: a customer's text → its job's people / Owner 1 / who is tagged */
    else { var mine = r.filter(function(x){ return same(x, me); }); if (!mine.length) { if (o1 && mcSys(m)) out.push({ m: m, mention: false, sys: true }); return; } mention = mine.some(function(x){ return x.why === 'mention'; }); }
    out.push({ m: m, mention: mention });
  });""")
# the For-you HTML moves into the MSGCLEAR block (buttons on each card)
a = t.index("W._gcJobMsgForYouHtml = function(){\n  var l = forMeCo(); if (!l.length) return '';   /* patch COLEAK2 */\n  return '<div class=\"gcjm-fy\"")
b = t.index("}).join('') + '</div>';\n};\n", a) + len("}).join('') + '</div>';\n};\n")
assert t.count("W._gcJobMsgForYouHtml = function(){") == 1 and b - a < 3000
t = t[:a] + "/* patch MSGCLEAR: W._gcJobMsgForYouHtml (✓ Clear / 🗑 Delete on each card) is in the MSGCLEAR part below */\n" + t[b:]
# the toast takes an Undo
once("""function toast(msg){
  try { var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.className = 'gcjm-toast'; t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:100400;background:#14532d;color:#fff;padding:10px 16px;border-radius:10px;font:600 13px Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3);max-width:90vw;text-align:center';
    D.body.appendChild(t); later(function(){ try { t.remove(); } catch (e) {} }, 4500); } catch (e) {}
}""",
"""function toast(msg, undo){   /* patch MSGCLEAR: undo → an Undo button, 6 s */
  try { if (typeof undo === 'function') Array.prototype.forEach.call(D.querySelectorAll('.gcjm-toast'), function(x){ x.remove(); });
    var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.className = 'gcjm-toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:100400;background:#14532d;color:#fff;padding:10px 16px;border-radius:10px;font:600 13px Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3);max-width:90vw;text-align:center';
    if (typeof undo === 'function') {
      t.style.display = 'flex'; t.style.alignItems = 'center'; t.style.gap = '12px'; t.style.textAlign = 'left'; t.style.padding = '6px 6px 6px 16px';
      var u = D.createElement('button'); u.type = 'button'; u.setAttribute('data-mc', 'undo'); u.textContent = 'Undo';
      u.style.cssText = 'flex:0 0 auto;background:#fff;color:#14532d;border:0;border-radius:8px;padding:0 16px;min-height:36px;min-width:64px;font:800 13px Arial,sans-serif;cursor:pointer;touch-action:manipulation';
      u.onclick = function(ev){ ev.preventDefault(); ev.stopPropagation(); try { t.remove(); } catch (e) {} try { undo(); } catch (e) { warn(e); } };
      t.appendChild(u);
    }
    D.body.appendChild(t); later(function(){ try { t.remove(); } catch (e) {} }, typeof undo === 'function' ? 6000 : 4500); } catch (e) {}
}""")
once("\nW._gcJM = { stamp: stamp, recipients: recipients,", "\n" + BLOCK + "\n\nW._gcJM = { stamp: stamp, recipients: recipients,")

# ── APPRSYNC: the per-person clear / delete records (jx:<me>:<message id>) ──
once("""  return Object.keys(o).map(function(k){ return o[k]; }).filter(function(x){ return s(x.updatedAt) >= (/^d:/.test(x.id) ? cutD : cutJ); })
    .sort(function(a, b){ return s(a.updatedAt) < s(b.updatedAt) ? -1 : 1; }).slice(-3000);""",
"""  var cutX = new Date(Date.now() - 365 * 864e5).toISOString();   /* patch MSGCLEAR: a cleared message stays cleared a year, its own 4000 */
  var l = Object.keys(o).map(function(k){ return o[k]; }).filter(function(x){ return s(x.updatedAt) >= (/^jx:/.test(x.id) ? cutX : /^d:/.test(x.id) ? cutD : cutJ); })
    .sort(function(a, b){ return s(a.updatedAt) < s(b.updatedAt) ? -1 : 1; });
  return l.filter(function(x){ return !/^jx:/.test(x.id); }).slice(-3000).concat(l.filter(function(x){ return /^jx:/.test(x.id); }).slice(-4000));""")
once("W._gcApprShared = { key: K, has: has, mark: mark, take: take, seen: seen, push: push, list: function(){ return vals(list()); } };",
"""/* patch MSGCLEAR: 💬 For you ✓ Clear / 🗑 Delete, per person per message: { id: 'jx:<me>:<message id>', mid, pid, at, st: 'clr' | 'del' | '' } */
var CL = { raw: null, k: '', m: {} };
function clrList(k){ var L = list(); if (CL.raw === raw && CL.k === k) return CL.m; var pre = 'jx:' + k + ':', m = {}; vals(L).forEach(function(x){ if (x.id.indexOf(pre) === 0) m[s(x.mid) || x.id.slice(pre.length)] = x; }); CL = { raw: raw, k: k, m: m }; return m; }
function clr(recs){ put((recs || []).filter(function(x){ return x && /^jx:/.test(s(x.id)); })); }
W._gcApprShared = { key: K, has: has, mark: mark, take: take, seen: seen, push: push, list: function(){ return vals(list()); }, clr: clr, clrList: clrList };""")

# ── 💬 Messages tab: the whole width, 🗑 Deleted, Owner-1 lead threads, a redraw hook ──
once("'#gc-rp-msg{font:14px/1.4 Inter,Segoe UI,sans-serif;color:#0f172a;max-width:900px}",
     "'#gc-rp-msg{font:14px/1.4 Inter,Segoe UI,sans-serif;color:#0f172a;max-width:none}#gc-rp-msg .gc-qa-unsorted>div>div{max-width:110ch}")   # patch MSGCLEAR: the whole width
once("  if (W._gcBidDate && W._gcBidDate.leadThreadsHtml && !q) { try { html = W._gcBidDate.leadThreadsHtml() + html; } catch (e) {} }",
     "  if (W._gcBidDate && W._gcBidDate.leadThreadsHtml && !q) { try { html = W._gcBidDate.leadThreadsHtml(!W._gcMsgOwn ? function(){ return false; } : W._gcMsgOwn.owner1() ? null : W._gcMsgOwn.leadKeep) + html; } catch (e) {} }   /* patch MSGCLEAR: a lead's thread — Owner 1, or its own people */")
once("  if (W._gcJobMsgForYouHtml && !q) html = W._gcJobMsgForYouHtml() + html;   /* patch JOBMENTION: 🔔 For you */\n",
     "  if (W._gcJobMsgForYouHtml && !q) html = W._gcJobMsgForYouHtml() + html;   /* patch JOBMENTION: 🔔 For you */\n  if (W._gcMsgClr && !q) { try { html += W._gcMsgClr.deletedHtml(); } catch (e) {} }   /* patch MSGCLEAR: 🗑 Deleted (n) */\n")
once("\n/* ══ HOME DASHBOARDS ═══", "\nW._gcRpMsgDraw = function(){ try { if (view() === 'messages') drawMessages(); } catch (e) { warn(e); } };   /* patch MSGCLEAR: redraw at once after a clear */\n\n/* ══ HOME DASHBOARDS ═══")

# ── the top bar's 💬 count: the For-you count when there is one (0 included — it fell back to a stale job-screen badge) ──
once("num:function(){ var n=0; try{ n=window._gcJobMsgForMeCount?window._gcJobMsgForMeCount():0; }catch(e){} return n||badgeOf('#_gcJobMsgFabBadge', $('_gcJobMsgFab')); },   /* patch JOBMENTION */",
     "num:function(){ var n=0; try{ n=window._gcJobMsgForMeCount?window._gcJobMsgForMeCount():0; }catch(e){} if(window._gcJobMsgForMeCount) return n;   /* patch MSGCLEAR: 0 after a clear is 0 */ return n||badgeOf('#_gcJobMsgFabBadge', $('_gcJobMsgFab')); },   /* patch JOBMENTION */")

# ── every staff page: the page box uses the whole width on a desk (was max 1800 px from 1300 px wide) ──
once("<style id=\"gc-widedesk\">/* patch WIDEDESK */@media (min-width:1300px){.gc-main-in{max-width:min(1800px,100%)!important}}</style>",
     "<style id=\"gc-widedesk\">/* patch WIDEDESK; MSGCLEAR: the whole screen */@media (min-width:1300px){.gc-main-in{max-width:100%!important}}@media (min-width:1024px){html.gc-tb-on.gc-fab-gutter:not(._fieldmode) main{padding-right:22px!important}}</style>")   # the top bar holds the floating buttons now (they are hidden), so SWEEP's 84 px gutter for them is not needed

# ── 📥 Unsorted: Owner 1 only, 30 a page, the job / lead picker filled when it is opened ──
a = t.index("W._gcMsgUnsortedHtml = function(){\n  var u = W._gcMsgUnsorted(); if (!u.length) return '';")
b = t.index("        + leadBtns(m) + '</div>';\n    }).join('') + '</div>';\n};\n", a) + len("        + leadBtns(m) + '</div>';\n    }).join('') + '</div>';\n};\n")
assert b - a < 3000
t = t[:a] + """/* patch MSGCLEAR: the picker's options are built once per job / lead list and put into a row's <select> only when it is opened */
var UNS = { key: '', opts: '' };
function unsOpts(){
  var P = projects(), L = []; try { L = allLeads(); } catch (e) {}
  var key = P.length + '|' + (P[0] && P[0].id) + '|' + (P.length && P[P.length - 1].id) + '|' + L.length + '|' + (L[0] && L[0].id);
  if (UNS.key === key && UNS.opts) return UNS.opts;
  UNS.key = key;
  UNS.opts = '<optgroup label="Jobs">' + P.slice().sort(function(a, b){ return W._gcJobTag(a).localeCompare(W._gcJobTag(b)); })
    .map(function(p){ return '<option value="' + esc(p.id) + '">' + esc(W._gcJobTag(p) + (p.client ? ' — ' + p.client : '')) + '</option>'; }).join('') + '</optgroup>'
    + (W._gcBidDate && W._gcBidDate.leadOpts ? W._gcBidDate.leadOpts() : '');   /* BIDDATE: leads too */
  return UNS.opts;
}
function unsFill(sel){ if (!sel || sel.__qaFilled || !sel.hasAttribute('data-qa-lazy')) return; sel.__qaFilled = true; sel.insertAdjacentHTML('beforeend', unsOpts()); sel.removeAttribute('data-qa-lazy'); }
['pointerdown', 'mousedown', 'touchstart', 'focusin', 'keydown'].forEach(function(n){ W.addEventListener(n, function(ev){ var x = ev.target; if (x && x.nodeName === 'SELECT' && x.hasAttribute('data-qa-lazy')) { try { unsFill(x); } catch (e) {} } }, { capture: true, passive: true }); });
W._gcMsgPickFill = unsFill;
var UNS_N = 30;
D.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest && ev.target.closest('[data-qa-more]'); if (!b) return; ev.preventDefault(); ev.stopPropagation(); UNS_N += 30; try { if (W._gcRpMsgDraw) W._gcRpMsgDraw(); } catch (e) {} }, true);
W._gcMsgUnsortedHtml = function(){
  if (!W._gcMsgOwn || !W._gcMsgOwn.owner1()) return '';   /* patch MSGCLEAR: robot / unfiled items are Owner 1's — not drawn for anyone else */
  var u = W._gcMsgUnsorted(); if (!u.length) return '';
  return '<div class="gc-qa-unsorted" style="background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;padding:10px 12px;margin:0 0 10px">'
    + '<b style="color:#9a3412">📥 Unsorted — pick a job or lead (' + u.length + ')</b><div style="font-size:12px;color:#7c2d12;margin:2px 0 8px">These messages were saved without a job (or their job was deleted). Pick the right job (or lead) so they show on its thread.</div>'
    + u.slice(0, UNS_N).map(function(m){
      return '<div class="gc-qa-urow" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:6px 0;border-top:1px solid #fde7d0">'
        + '<div style="flex:1 1 220px;min-width:0;font-size:13px"><b>' + esc(W._gcMsgWho ? W._gcMsgWho(m) : (m.authorName || 'Message')) + '</b> <span style="color:#64748b;font-size:11px">' + esc(s(m.at).slice(0, 10)) + '</span><div style="overflow-wrap:anywhere">' + esc(s(m.text).slice(0, 240)) + '</div></div>'
        + '<select data-qa-pick="' + esc(m.id) + '" data-qa-lazy="1" style="max-width:100%;padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;min-height:36px"><option value="">Pick a job or lead…</option></select>'
        + '<button type="button" data-qa-move="' + esc(m.id) + '" style="padding:6px 10px;border:0;border-radius:6px;background:#c2410c;color:#fff;font-weight:700;cursor:pointer;min-height:36px">Move</button>'
        + leadBtns(m) + '</div>';
    }).join('')
    + (u.length > UNS_N ? '<button type="button" data-qa-more="1" style="margin-top:8px;padding:8px 14px;border:1px solid #fed7aa;border-radius:8px;background:#fff;color:#9a3412;font-weight:700;cursor:pointer;min-height:36px">Show more (' + (u.length - UNS_N) + ' more)</button>' : '')
    + '</div>';
};
""" + t[b:]

# ── MSGROUTE: 🏗 Bid jobs — Owner 1 and the routers see all, anyone else only what names them ──
once("function groupsHtml(){\n  var g = groups(); if (!g.length) return '';",
     "function groupsHtml(){\n  var g = groups(); try { g = W._gcMsgOwn ? W._gcMsgOwn.bidGroups(g, canRoute()) : []; } catch (e) { g = []; }   /* patch MSGCLEAR */\n  if (!g.length) return '';")

open(p, 'w', encoding='utf-8').write(t)
print('MSGCLEAR: patched')
