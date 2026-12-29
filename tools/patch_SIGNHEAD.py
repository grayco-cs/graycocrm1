#!/usr/bin/env python3
"""patch SIGNHEAD (night test 12/28): a customer signs (contract $6,987.64 on the job) while another page, or a slower save, still holds the job as it was and
notes "estimate saved with a new total" on it. That note was newer than the signature, so the copy WITHOUT the contract counted as the newest contract and the signed
contract went back to 0 in the cloud. A log line that only sets the estimate's total says nothing about the contract: it no longer decides which contract is newest.
index.html only (the merge and the dashboard's money tiles).   python3 tools/patch_SIGNHEAD.py [index.html]     a second run says "already patched" """
import sys, os
F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
E = "function estOnly(x){ var w = x && x.now; return !!(w && typeof w === 'object' && 'estValue' in w && !('contract' in w) && !('status' in w)); }   /* patch SIGNHEAD: this log line set the estimate's total, not the contract */\n"
P = [("function cHeadOf(p){ var t = '', n = 0; (Array.isArray(p.contractLog) ? p.contractLog : []).forEach(function(x){ n++;",
      E + "function cHeadOf(p){ var t = '', n = 0; (Array.isArray(p.contractLog) ? p.contractLog : []).forEach(function(x){ if (estOnly(x)) return; n++;"),
     ("function cHead(p){ var t = '', n = 0; arr(p.contractLog).forEach(function(x){ n++;",
      E + "function cHead(p){ var t = '', n = 0; arr(p.contractLog).forEach(function(x){ if (estOnly(x)) return; n++;")]
s = open(F, encoding='utf-8').read()
if 'patch SIGNHEAD' in s: print('already patched'); sys.exit()
for a, b in P:
    if s.count(a) != 1: sys.exit('SIGNHEAD: found ' + str(s.count(a)) + ' times: ' + a[:60])
    s = s.replace(a, b)
open(F, 'w', encoding='utf-8').write(s); print('patched')
