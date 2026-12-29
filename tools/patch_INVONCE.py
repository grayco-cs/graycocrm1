#!/usr/bin/env python3
"""patch INVONCE — one bid invite per sub per job, approved subs only, "Who to invite" reach, strict trade lists (the CRM page).

  python3 tools/patch_INVONCE.py [index.html]

  ✉️ Invite subs (block gc-patch-sys):
   · an already-invited sub stays tickable when the picked trades add one: "Already invited (Framing) — Drywall will be added, no new message"
   · Send → a dry run of op invite first (nothing written) → the notes in the inline "Send N?" box; the picked trades go with the send
     (tradeNames) and the pasted e-mails are marked manual (hand-added)
   · "Who to invite": within X miles (default 100) / these states / everyone — "N subs match"; "📍 Location unknown" last, never ticked
   · the trade filter is strict (the sub's listed trade IS the trade); the loose old hits go under "Maybe (not listed as …)", never ticked
   · a company tick = its main contact only
  + <script src="invonce-ui.js" defer>.
Each replacement must match exactly once; a second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '<script src="invonce-ui.js" defer></script>'
if MARK in src:
    print('already patched'); sys.exit(0)
O = W = 'W._gcInvOnce'
R = [
 ('<script src="subreview.js" defer></script>   <!-- patch SUBREVIEW: sub & bid portal decisions (owner 12/14) -->',   # r232: the whole line (its comment stays on it)
  '<script src="subreview.js" defer></script>   <!-- patch SUBREVIEW: sub & bid portal decisions (owner 12/14) -->\n' + MARK + '   <!-- patch INVONCE: one invite per sub per job · Who to invite · approved subs only -->'),
 # the job's place for "Within X miles" (both loads of the picker list)
 ("fn('bid-hub?subs=1&job=' + encodeURIComponent(jobId)).then(function(r){ INV.all = arr(r.subs);",
  "fn('bid-hub?subs=1&job=' + encodeURIComponent(jobId)).then(function(r){ INV.jobReach = r.reach || null; /* patch INVONCE */ INV.all = arr(r.subs);"),
 ("return fn('bid-hub?subs=1&job=' + encodeURIComponent(INV.jobId)).then(function(x){ INV.all = arr(x.subs);",
  "return fn('bid-hub?subs=1&job=' + encodeURIComponent(INV.jobId)).then(function(x){ INV.jobReach = x.reach || INV.jobReach || null; /* patch INVONCE */ INV.all = arr(x.subs);"),
 # strict trades + Maybe + reach
 ("""function invShown(){
  var ts = Object.keys(INV.trades);
  return INV.subs.filter(function(x){ return !INV.fav || x.flag === 'preferred'; }).filter(function(x){ return !ts.length || tradesOf(x).some(function(t){ t = low(t); return ts.some(function(w){ return t.indexOf(w) > -1 || w.indexOf(t) > -1; }); }); });
}""",
  """function invShown(){
  var ts = Object.keys(INV.trades);
  var base = INV.subs.filter(function(x){ return !INV.fav || x.flag === 'preferred'; });
  /* patch INVONCE (owner 12/14: "some of these aren't roofing subs"): strict — the sub's listed trade IS a picked trade (/invite-fit.js strictHit);
     the old loose hits (a word in common) only under "Maybe (not listed as …)", never ticked */
  var F = W._gcInviteFit, names = W._gcInvOnce ? W._gcInvOnce.tradeNames(INV) : ts;
  var strict = function(x){ return F && F.strictHit ? F.strictHit(tradesOf(x), names) : tradesOf(x).some(function(t){ t = low(t); return ts.some(function(w){ return t === w; }); }); };
  var loose = function(x){ return tradesOf(x).some(function(t){ t = low(t); return ts.some(function(w){ return t.indexOf(w) > -1 || w.indexOf(t) > -1; }); }) || ts.some(function(w){ return low(x.company).indexOf(w.replace(/ing$/, '')) > -1; }); };
  var inT = !ts.length ? base : base.filter(strict);
  inT.forEach(function(x){ x._maybe = undefined; });
  var maybe = !ts.length ? [] : base.filter(function(x){ return !strict(x) && loose(x); });
  maybe.forEach(function(x){ x._maybe = true; x._unk = undefined; });
  INV.maybeN = maybe.length;
  var kept = W._gcInvOnce ? W._gcInvOnce.keep(inT, INV) : inT;
  return INV.showMaybe ? kept.concat(maybe) : kept;
}"""),
 # the reach bar on top
 ("""  var list = invShown(), n = Object.keys(INV.pick).filter(function(e){ return INV.pick[e]; }).length;
  b.innerHTML = (INV.subs.some(""",
  """  var list = invShown(), n = Object.keys(INV.pick).filter(function(e){ return INV.pick[e]; }).length;
  b.innerHTML = (W._gcInvOnce ? W._gcInvOnce.bar(INV, list) + (INV.maybeN ? '<div style="margin:0 0 6px"><button type="button" class="b" data-sys="inv1maybe" aria-expanded="' + (INV.showMaybe ? 'true' : 'false') + '">' + (INV.showMaybe ? '▾' : '▸') + ' Maybe (not listed as ' + esc(W._gcInvOnce.tradeNames(INV).join(' / ')) + ') (' + INV.maybeN + ')</button></div>' : '') : '') /* patch INVONCE */ + (INV.subs.some("""),
 # the row: tickable when a trade is added; the notes
 ("""(INV.pick[x.email] ? ' checked' : '') + (x.invited ? ' disabled' : '') + '>'""",
  """(INV.pick[x.email] ? ' checked' : '') + (x.invited && !(W._gcInvOnce && W._gcInvOnce.canAdd(x, INV)) ? ' disabled' : '') + '>'"""),
 ("""        + (x.invited ? '<span class="pill priv">Invited</span>' : '') + (W._gcInvHold ? W._gcInvHold.chip(x, INV.jobId) : '') + '</label>';""",
  """        + (x.invited ? '<span class="pill priv">Invited</span>' : '') + (W._gcInvHold ? W._gcInvHold.chip(x, INV.jobId) : '') + (x._maybe ? '<span class="pill" style="background:#F1F5F9;color:#475569;border:1px dashed #94A3B8">Maybe — not listed as ' + esc(W._gcInvOnce ? W._gcInvOnce.tradeNames(INV).join(' / ') : '') + '</span>' : '') + (W._gcInvOnce ? W._gcInvOnce.rowNote(x, INV) : '') + '</label>';   /* patch INVONCE */"""),
 ("""    + (list.filter(function(x){ return !x.invited; }).length ? '<div class="bar" style="margin:6px 0"><button type="button" class="b" data-sys="pickall">☑ Select all shown (' + list.filter(function(x){ return !x.invited; }).length + ')</button>'""",
  """    + (list.filter(function(x){ return !x.invited && !x._unk && !x._maybe; }).length ? '<div class="bar" style="margin:6px 0"><button type="button" class="b" data-sys="pickall">☑ Select all shown (' + list.filter(function(x){ return !x.invited && !x._unk && !x._maybe; }).length + ')</button>'"""),
 ("""    + (Object.keys(INV.trades).length ? '<button type="button" class="b" data-sys="sendtrades">Invite all subs in these trades (' + list.filter(function(x){ return !x.invited; }).length + ')</button>' : '')""",
  """    + (Object.keys(INV.trades).length ? '<button type="button" class="b" data-sys="sendtrades">Invite all subs in these trades (' + (W._gcInvOnce ? W._gcInvOnce.count(INV, list.filter(function(x){ return !x._maybe; })) : list.filter(function(x){ return !x.invited; }).length) + ')</button>' : '')"""),
 # the ask box: the notes
 ("""+ esc(INV.ask.q) + '</span><button type="button" class="b pri" data-sys="invgo">Send</button>""",
  """+ esc(INV.ask.q) + (W._gcInvOnce ? W._gcInvOnce.askNotes() : '') + '</span><button type="button" class="b pri" data-sys="invgo">Send</button>"""),
 # the result
 ("""    if (r.licSkippedMsg || r.licWarnMsg) m += ' · ' + [r.licSkippedMsg, r.licWarnMsg].filter(Boolean).join(' ');   /* patch TRADELIC */""",
  """    if (r.licSkippedMsg || r.licWarnMsg) m += ' · ' + [r.licSkippedMsg, r.licWarnMsg].filter(Boolean).join(' ');   /* patch TRADELIC */
    if (W._gcInvOnce && W._gcInvOnce.resultMsg(r)) { m = (r.invited ? m + ' · ' : '') + W._gcInvOnce.resultMsg(r); if (r.added || r.merged) { INV.pick = {}; INV.paste = ''; } }   /* patch INVONCE: trades added, no new message */"""),
 # clicks
 ("""  if (a === 'favonly') { INV.fav = !INV.fav; return drawInvite(); }   /* patch SUGGESTINV: ⭐ Favorites */""",
  """  if (a === 'favonly') { INV.fav = !INV.fav; return drawInvite(); }   /* patch SUGGESTINV: ⭐ Favorites */
  if (/^inv1(mode|mi|misave|st)$/.test(a) && W._gcInvOnce) { INV.ask = null; W._gcInvOnce.click(a, t, INV); return drawInvite(); }   /* patch INVONCE: Who to invite */
  if (a === 'inv1maybe') { INV.showMaybe = !INV.showMaybe; return drawInvite(); }"""),
 ("""  if (a === 'pickco') { if (W._gcSubCo) W._gcSubCo.invPickCo(INV, s(t.getAttribute('data-keys')).split('|').filter(Boolean)); return drawInvite(); }""",
  """  if (a === 'pickco') { if (W._gcInvOnce) W._gcInvOnce.pickCo(INV, s(t.getAttribute('data-keys')).split('|').filter(Boolean)); else if (W._gcSubCo) W._gcSubCo.invPickCo(INV, s(t.getAttribute('data-keys')).split('|').filter(Boolean)); return drawInvite(); }   /* patch INVONCE: the main contact only */"""),
 ("""  if (a === 'pickall') { invShown().forEach(function(x){ if (!x.invited && x.email) INV.pick[x.email] = true; }); return drawInvite(); }""",
  """  if (a === 'pickall') { invShown().forEach(function(x){ if (!x.invited && x.email && !x._unk && !x._maybe) INV.pick[x.email] = true; }); return drawInvite(); }   /* patch INVONCE: never "Location unknown" / Maybe */"""),
 ("""    return invAsk('Send ' + em.length + ' invite e-mail' + (em.length === 1 ? '' : 's') + (pasted.length ? ' (' + pasted.length + ' pasted)' : '') + '? Each sub gets their own.', { emails: em });   /* PORTFORM: inline, no confirm() */""",
  """    var q1 = 'Send ' + em.length + ' invite e-mail' + (em.length === 1 ? '' : 's') + (pasted.length ? ' (' + pasted.length + ' pasted)' : '') + '? Each sub gets their own.', b1 = { emails: em, trades: Object.keys(INV.trades), tradeNames: W._gcInvOnce ? W._gcInvOnce.tradeNames(INV) : [], manual: pasted };   /* patch INVONCE: + the trades, the hand-added e-mails */
    if (W._gcInvOnce) return W._gcInvOnce.preflight(fn, INV, b1, q1, invAsk);   /* patch INVONCE: "before sending" — a dry run, its notes in the ask */
    return invAsk(q1, b1);   /* PORTFORM: inline, no confirm() */"""),
 ("""return invAsk('Send ' + nt + ' invite e-mail' + (nt === 1 ? '' : 's') + ' — every sub in ' + ts.join(', ') + ' not invited yet? Each gets their own.', { all: true, trades: ts }); }   /* PORTFORM */""",
  """var bt0 = { all: true, trades: ts, tradeNames: W._gcInvOnce ? W._gcInvOnce.tradeNames(INV) : ts, reach: INV.reach }, qt = 'Send ' + nt + ' invite e-mail' + (nt === 1 ? '' : 's') + ' — every sub in ' + ts.join(', ') + (INV.reach && INV.reach.mode === 'miles' ? ' within ' + INV.reach.miles + ' miles' : INV.reach && INV.reach.mode === 'states' ? ' in ' + INV.reach.states.join(', ') : '') + ' not invited yet? Each gets their own.'; if (W._gcInvOnce) return W._gcInvOnce.preflight(fn, INV, bt0, qt, invAsk); return invAsk(qt, bt0); }   /* PORTFORM */   /* patch INVONCE: the strict trade list + Who to invite, one message per sub */"""),
]
for a, b in R:
    n = src.count(a)
    if n != 1:
        print('NOT FOUND exactly once (%d): %s' % (n, a[:120])); sys.exit(1)
    src = src.replace(a, b)
open(path, 'w', encoding='utf-8').write(src)
print('patched INVONCE: %d replacements' % len(R))
