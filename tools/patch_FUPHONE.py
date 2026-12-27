#!/usr/bin/env python3
"""patch FUPHONE (12/27): somebody gives a PM a 📌 Follow-up or a To-Do. On the computer a card says so (Open / Got it). On the phone that card is kept off the
app on purpose (patch TYPECALM), and nothing took its place: Home said nothing, so a person who works on the phone only had the text message. ⚡ Needs you on the
phone's Home now has one row for each new one a person gave him (three at most, follow-ups first; the system's own To-Dos stay on the list); a tap opens the job or the lead it is about, and it counts as seen, as on the card. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
t = open(P, encoding='utf-8', newline='').read()
if 'patch FUPHONE' in t: print('FUPHONE: already patched'); sys.exit(0)
R = [
("""  errs: function(){ return ERRS.slice(); }, records: function(){ return index().all.map(function(r){ return JSON.parse(JSON.stringify(r)); }); } };
try { console.log('[GC] 👉 Nudge + """,
"""  /* patch FUPHONE: the new ones for the phone's Home, and its tap */
  fresh: function(){ return authEmail() ? forMe().filter(function(r){ return r.kind === 'nudge' || (s(r.addedBy) && !/^(GrayCo|CRM|System|Automat|QuickBooks|Sub portal|Admin \\(|added$|\\W)/i.test(s(r.addedBy))); }).sort(function(a, b){ return (b.kind === 'nudge') - (a.kind === 'nudge'); }).slice(0, 3).map(function(r){ var L = r.kind === 'nudge' ? lastOf(r) : { by: r.addedBy, at: r.addedAt }; return { id: s(r.id), t: s(r.label).replace(/^\\W*Follow-up from [^:]{1,40}:\\s*/, ''), f: r.kind === 'nudge', by: first(L.by), sub: [ago(L.at), r.due ? 'due ' + dueTxt(r.due) : '', s(L.note || r.givenNote).slice(0, 90)].filter(Boolean).join(' · ') }; }) : []; },
  openId: function(id){ var r = index().all.filter(function(y){ return s(y.id) === s(id); })[0]; if (r) openRec(r); return !!r; },
  errs: function(){ return ERRS.slice(); }, records: function(){ return index().all.map(function(r){ return JSON.parse(JSON.stringify(r)); }); } };
D.addEventListener('click', function(e){ var b = e.target && e.target.closest ? e.target.closest('[data-gcn-ph]') : null; if (!b) return; e.preventDefault(); e.stopPropagation(); W._gcNudge.openId(b.getAttribute('data-gcn-ph')); }, true);
try { console.log('[GC] 👉 Nudge + """),
("""  var key = [a, t, C().schedule, C().projects, C().leads, C().users, k.apprCount(), vasOn(),""",
 """  var NW = []; try { NW = W._gcNudge && W._gcNudge.fresh ? W._gcNudge.fresh() : []; } catch (e) {}   /* patch FUPHONE */
  var key = [a, t, NW.map(function(x){ return x.id + x.t; }).join('|'), C().schedule, C().projects, C().leads, C().users, k.apprCount(), vasOn(),"""),
("""  h += '<div class="fh-sec"><span>⚡ Needs you</span></div><div class="gc-pmf-need">' +
""",
"""  h += '<div class="fh-sec"><span>⚡ Needs you</span></div><div class="gc-pmf-need">' +
    NW.map(function(x){ var w = x.t; try { w = W._gcJobUpdates.words(w); } catch (e) {} return '<button type="button" class="gc-pmf-nd hot" data-gcn-ph="' + esc(x.id) + '"><span class="e">' + (x.f ? '📌' : '📋') + '</span><span class="tx"><b>' + esc(w) + '</b><small>' + (x.f ? 'Follow-up' : 'New To-Do') + ' from ' + esc(x.by) + (x.sub ? ' · ' + esc(x.sub) : '') + '</small></span><span class="go">›</span></button>'; }).join('') +   /* patch FUPHONE */
"""),
]
for a, b in R:
    if t.count(a) != 1: sys.exit('FUPHONE: %d times: %s' % (t.count(a), a[:90]))
    t = t.replace(a, b)
open(P, 'w', encoding='utf-8', newline='').write(t); print('FUPHONE: patched')
