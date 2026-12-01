# LEADMAKE (owner 11/30: "Well yes I want to send to pm but don't make it a lead unless he makes it one, yes good Google lsa until marked
# good or bad"): a lead the 5 PM rule / the hold expiry sent to a PM by itself is not a lead until a person makes it one; a Google LSA lead
# waits for 👍 / 👎 (never auto-assigned — the server sends one "not marked yet" reminder instead).
#   1. the lead-watch.js copy on the page (window._gcLeadWatchCore) is the new file, word for word (waitState / makeFields / notLeadFields)
#   2. Leads (patch LEADS scoped()): a waiting lead is off the list / board / stage counts / pipeline
#   3. GOODJOB goodLead: a waiting lead never becomes a job by itself
#   4. MKTMATH: a waiting lead is not a marketing lead
#   5. the Google LSA bar on the lead says it is waiting
#   6. the LEADMAKE block (tools/patch_LEADMAKE_block.html): the waiting box (✅ Make it a lead / ✕ Not a lead, 👍 / 👎), the 📨 Waiting strip
# Usage: python3 tools/patch_LEADMAKE.py   (from the repo root; each anchor must occur exactly once)
import os
HERE = os.path.dirname(os.path.abspath(__file__))
p = 'index.html'; s = open(p, encoding='utf-8').read()
assert '__GC_PATCH_LEADMAKE__' not in s, 'LEADMAKE is applied already'

def once(a, b):
    global s
    n = s.count(a)
    assert n == 1, (n, a[:90])
    s = s.replace(a, b)

# 1. the core, word for word
core = open(os.path.join(HERE, '..', 'netlify', 'functions', '_lib', 'lead-watch.js'), encoding='utf-8').read().rstrip('\n')
B = '/* __LEADWATCH_CORE_BEGIN__ netlify/functions/_lib/lead-watch.js, inlined word for word: */\n'
E = '\n/* __LEADWATCH_CORE_END__ */'
assert s.count(B) == 1 and s.count(E) == 1
i = s.index(B) + len(B); j = s.index(E)
assert i < j and 'lead-watch.js: EVERY CUSTOMER LEAD' in s[i:j]
s = s[:i] + core + s[j:]

# 2. Leads: a waiting lead is not on the list, the board, the stage counts or the pipeline
once("  return sc.kind === 'all' ? all : all.filter(function(l){ return inScopeFor(l, sc); }); }   /* the scope once per call (LEADPERF) */",
     "  if (W._gcLeadMake) all = all.filter(function(l){ return !W._gcLeadMake.waiting(l); });   /* patch LEADMAKE: sent to a PM by itself / a Google lead not marked — not a lead yet (the 📨 Waiting strip lists it) */\n"
     "  return sc.kind === 'all' ? all : all.filter(function(l){ return inScopeFor(l, sc); }); }   /* the scope once per call (LEADPERF) */")

# 3. GOODJOB: never a job while it waits
once("  if (notCustomer(l) || !custName(l)) return false;   /* patch FAKEJOB */",
     "  if (notCustomer(l) || !custName(l)) return false;   /* patch FAKEJOB */\n"
     "  if (typeof C.waitState === 'function' && C.waitState(l)) return false;   /* patch LEADMAKE: sent to a PM by itself / a Google lead not marked — not a lead (so no job) until a person makes it one */")

# 4. MKTMATH: not a marketing lead while it waits
once("    if (l.dismissed === true || /clean-?up/i.test(s(l.archivedWhy)) || s(l.mergedInto)) return exclude('cleanup'",
     "    var lmw = typeof D.waitState === 'function' ? D.waitState : (typeof window !== 'undefined' && window._gcLeadWatchCore && typeof window._gcLeadWatchCore.waitState === 'function' ? window._gcLeadWatchCore.waitState : null), lmk = '';\n"
     "    try { lmk = lmw ? lmw(l) : ''; } catch (e) { lmk = ''; }\n"
     "    if (lmk === 'pm') return exclude('waiting', 'sent to a PM by the 5 PM rule — not a lead until a person makes it one', l, 'lead');   /* patch LEADMAKE */\n"
     "    if (l.dismissed === true || /clean-?up/i.test(s(l.archivedWhy)) || s(l.mergedInto)) return exclude('cleanup'")

# 5. the Google LSA bar on the lead (and the 📞 Google calls list): "waiting — not marked yet"
once("+ rec + '</div>' : '') + intake",
     "+ rec + '</div>' : '') + intake + (l && W._gcLeadMake && W._gcLeadMake.lsaLine ? W._gcLeadMake.lsaLine(l) : '')   /* patch LEADMAKE */")
once("    var sig = JSON.stringify([x.id, x.check, x.pm, !!x.intake, S.pms.length]);",
     "    var sig = JSON.stringify([x.id, x.check, x.pm, !!x.intake, S.pms.length, W._gcLeadMake ? W._gcLeadMake.waiting(l) : '']);   /* patch LEADMAKE */")

# 6. the LEADMAKE block, before the LSALEADS block
blk = open(os.path.join(HERE, 'patch_LEADMAKE_block.html'), encoding='utf-8').read().rstrip('\n') + '\n'
once('<script id="gc-patch-lsaleads">', blk + '<script id="gc-patch-lsaleads">')

open(p, 'w', encoding='utf-8').write(s); print('LEADMAKE applied')
