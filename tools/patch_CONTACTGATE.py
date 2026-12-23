#!/usr/bin/env python3
"""patch CONTACTGATE (owner 12/23): "job cannot progress if there is no customer phone or email, needs one or the other."

A person moving a job forward with neither gets the small "Add the customer's phone or e-mail first" box; one saved → the move is made.
Lost / on hold / archived / backward stay free; a signed paper or a payment is never held. The rules are at the top of tools/contactgate_tail.js.
Changes index.html (the new block after the last script; progress / schedule → Active), tools/jobinfo_block.html and tools/autostage_block.js (the same words). Idempotent.
"""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(r): return open(os.path.join(ROOT, r), encoding='utf-8', newline='').read()
def wr(r, t): open(os.path.join(ROOT, r), 'w', encoding='utf-8', newline='').write(t)
A = "    setStatus(pid, 'active', 'progress ' + pct + '%'"
B = """    /* patch CONTACTGATE: no customer phone or e-mail → the job does not go Active; add one from the note */
    if (W._gcContactGate && W._gcContactGate.need(p, 'active')) { toast('Not marked Active yet — add the customer\\'s phone or e-mail first.', 'Add it', function(){ W._gcContactGate.ask(pid, function(){ afterPct(pid, pctOf(proj(pid)), st0, person); }); }); return; }
"""
# the automatic "work is scheduled / progress above 0 % → Active" (AUTOSTAGE) waits too; a signature still makes it Approved
A2 = "    if (to === 'active' && hazBlocked(p)) { to = null; why = ''; }"
B2 = "    if (to === 'active' && W._gcContactGate && W._gcContactGate.need(p, 'active')) { to = null; why = ''; }   /* patch CONTACTGATE: no customer phone or e-mail */\n"
def main():
    n = 0
    for r, a, b in (('index.html', A, B), ('index.html', A2, B2), ('tools/jobinfo_block.html', A, B), ('tools/autostage_block.js', A2, B2)):
        t = t0 = rd(r)
        if b not in t:
            assert t.count(a) == 1, (r, t.count(a)); t = t.replace(a, b + a)
        if r == 'index.html':
            blk = rd('tools/contactgate_tail.js').rstrip('\n') + '\n'; i = t.find('<script id="gc-patch-contactgate">')
            if blk not in t:
                if i >= 0: j = t.index('</script>', i) + len('</script>'); t = t[:i] + blk.rstrip('\n') + t[j:]
                else: k = t.rindex('</script>') + len('</script>'); t = t[:k] + '\n' + blk.rstrip('\n') + t[k:]
        if t != t0: wr(r, t); n += 1
    print('CONTACTGATE:', 'patched, %d changes' % n if n else 'already patched')
main()
