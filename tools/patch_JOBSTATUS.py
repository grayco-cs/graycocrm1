#!/usr/bin/env python3
# patch JOBSTATUS (code check 12/26, faults 33 + 34): the phone saved display words as the job's status ("Punch List", "On Hold",
# "In Progress", "Bidding"), and the accounting, PM pay, report and bid lists only know the CRM's own codes (active, on_hold,
# bidding …), so those jobs dropped out of them. Now:
#   • the phone's Update job saves the code; the stage on site (In Progress / Waiting on materials / Punch List) is fieldStage;
#   • Add job on the phone, a pasted job and a split work order save "bidding";
#   • every list reads the status through one function, window._gcLiveSt(job), so jobs already saved with those words are back.
#     Nothing already saved is rewritten (an out-of-date phone could undo a newer status).
import sys, re
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(P, encoding='utf-8').read()
if 'patch JOBSTATUS' in s: print('JOBSTATUS: already patched'); sys.exit(0)
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:90])
    s = s.replace(a, b)
# 1. the one reader, before everything that draws a list
old = [l for l in s.split('\n') if l.startswith('window._gcLiveSt = function(p){')]; assert len(old) == 1
rep(old[0] + '\n', '/* patch JOBSTATUS: window._gcLiveSt is defined at the top of the page (gc-patch-jobstatus) */\n')
i = s.index('if (window._gcSchedVisible) return;'); i = s.rindex('<script', 0, i)
s = s[:i] + '''<script id="gc-patch-jobstatus">
/* patch JOBSTATUS: the job's status as the CRM's own code (active, approved, on_hold, completed, bidding, estimating, lost), whatever word it was
   saved with. An imported customer ("Active" in QuickBooks) is no working job and stays as it is (patches ACTIVELOW, JOBACTIVE). */
(function(){
var CODE = { active: 'active', 'in progress': 'active', inprogress: 'active', 'waiting on materials': 'active', 'punch list': 'active', approved: 'approved', 'on hold': 'on_hold', onhold: 'on_hold', completed: 'completed', bidding: 'bidding', estimating: 'estimating', lost: 'lost' };
window._gcStCode = function(v){ var k = String(v == null ? '' : v).toLowerCase().trim().replace(/[\\s_-]+/g, ' '); return Object.prototype.hasOwnProperty.call(CODE, k) ? CODE[k] : String(v == null ? '' : v); };
window._gcLiveSt = function(p){ var v = String((p && p.status) || ''); if (v === 'Active' && (String(p.source || '').toLowerCase() === 'quickbooks' || p.qbId || p.qbCustomerId)) return v; return window._gcStCode(v); };
})();
</script>
''' + s[i:]
# 2. the lists that read p.status themselves
L = s.split('\n'); N = {'arr': 0, 'chain': 0, 'one': 0}
JOB = re.compile(r'(\[(?:["\'][a-z_]+["\'],\s*)*["\'](?:active|bidding)["\'](?:,\s*["\'][a-z_]+["\'])*\]\.(?:includes|indexOf)\()([A-Za-z_]\w*)\.status\)')
CH = re.compile(r'([A-Za-z_]\w*)\.status ?=== ?(["\'])(?:active|bidding)\2(?: ?\|\| ?\1\.status ?=== ?\2[a-z_]+\2)+')
for k, l in enumerate(L):
    if '.status' not in l or '_gcLiveSt = ' in l: continue
    def a(m): N['arr'] += 1; return m.group(1) + 'window._gcLiveSt(' + m.group(2) + '))'
    def c(m):
        N['chain'] += 1; return '[' + ','.join('"' + w + '"' for w in re.findall(r'=== ?["\']([a-z_]+)["\']', m.group(0))) + '].includes(window._gcLiveSt(' + m.group(1) + '))'
    L[k] = CH.sub(c, JOB.sub(a, l))
s = '\n'.join(L)
rep("p.filter(function(x){return x.status==='active';})", "p.filter(function(x){return window._gcLiveSt(x)==='active';})")
rep("p.filter(function(x){return x.status==='bidding';})", "p.filter(function(x){return window._gcLiveSt(x)==='bidding';})")
rep("if (p.status === 'bidding') open[p.pm]", "if (window._gcLiveSt(p) === 'bidding') open[p.pm]")
rep("if (p && p.status === 'bidding' && p.bidDue)", "if (p && window._gcLiveSt(p) === 'bidding' && p.bidDue)")
rep('{l:"Active",v:De.filter(N=>N.status==="active").length', '{l:"Active",v:De.filter(N=>window._gcLiveSt(N)==="active").length')
rep("|on hold|onhold|started|underway|production|working|scheduled|signed)$/.test(st)) return 'active';", "|on hold|onhold|started|underway|production|working|scheduled|signed|waiting on materials|punch list)$/.test(st)) return 'active';")
print('   lists:', N)
assert N['arr'] >= 20 and N['chain'] >= 8, N
# 3. new bids from the phone, a pasted job, a split work order
rep("status: 'Bidding', stage: 'Bidding', contract: 0,", "status: 'bidding', stage: 'Bidding', contract: 0,")
rep("status: 'Bidding', stage: 'Bidding', contract: s(w.price)", "status: 'bidding', stage: 'Bidding', contract: s(w.price)")
# 4. the phone's Update job
rep("var STAGES = ['Active', 'In Progress', 'Waiting on materials', 'On Hold', 'Punch List'];\n", """var STAGES = ['Active', 'In Progress', 'Waiting on materials', 'On Hold', 'Punch List'];
/* patch JOBSTATUS: what the sheet shows for a job (the stage on site while it is active, else its status in words), and the code a word is saved as */
function stageOf(p){ var c = W._gcLiveSt(p), f = s(p && p.fieldStage); if (c === 'active') return f || (STAGES.indexOf(s(p.status)) > 0 ? s(p.status) : 'Active'); return c === 'on_hold' ? 'On Hold' : s(p && p.status); }
function siteStage(v){ return W._gcStCode(v) === 'active' && low(v) !== 'active' && STAGES.indexOf(v) > 0 ? v : ''; }
""")
rep("var st = s(p.status), opts = STAGES.slice(); arr(C().projects).forEach(function(q){ var v = s(q && q.status); if (v && openJob(q)", "var st = stageOf(p), opts = STAGES.slice(); arr(C().projects).forEach(function(q){ var v = s(q && q.status); if (v && !/^(active|on_hold)$/.test(W._gcStCode(v)) && openJob(q)")
rep("var ch = stage !== s(p.status) || !!note", "var was = stageOf(p), ch = stage !== was || !!note")
rep("if (hz.length && stage !== s(p.status) && /active|progress", "if (hz.length && stage !== was && /active|progress")
rep("if (stage && stage !== s(q.status)) { q.statusHistory = arr(q.statusHistory).concat([{ from: s(q.status), to: stage, at: at, by: me, via: 'GrayCo Field' }]).slice(-40); q.status = stage; }",
    "if (stage && stage !== was) { q.statusHistory = arr(q.statusHistory).concat([{ from: was, to: stage, at: at, by: me, via: 'GrayCo Field' }]).slice(-40); q.status = W._gcStCode(stage); q.fieldStage = siteStage(stage); }")
open(P, 'w', encoding='utf-8').write(s); print('JOBSTATUS: patched')
