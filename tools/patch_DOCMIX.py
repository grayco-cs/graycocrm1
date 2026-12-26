#!/usr/bin/env python3
"""DOCMIX: the job files list never takes in another list's records.
The cloud pull goes through the changed lists in one loop. For the job files it hands the screen a function that runs a moment later
(when nothing is open). By then the loop's shared variables held the LAST list of that pull, so subs, customers or estimates were
joined into the job files and saved to the cloud. Each list now gets its own copy of those three values. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
s = open(p, encoding='utf-8', newline='').read()
if '/* patch DOCMIX' in s: print('already patched'); sys.exit(0)
A = """                  _s(function(prev){ try{ if(!Array.isArray(prev) || !prev.length) return _out; var _in2={};"""
B = """                  /* patch DOCMIX: this runs later, when the loop is already on another list: keep this list's own m / _out / key */
                  _s((function(m, _out, key){ return function(prev){ try{ if(!Array.isArray(prev) || !prev.length) return _out; var _in2={};"""
C = """return Array.isArray(_ex2) && _ex2.length ? m.concat(_ex2) : _out; }catch(_p){ return _out; } });"""
E_ = """return Array.isArray(_ex2) && _ex2.length ? m.concat(_ex2) : _out; }catch(_p){ return _out; } }; })(m, _out, key));"""
if s.count(A) != 1 or s.count(C) != 1: print('anchor not found', s.count(A), s.count(C)); sys.exit(1)
s = s.replace(A, B).replace(C, E_)
open(p, 'w', encoding='utf-8', newline='').write(s); print('patched')
