#!/usr/bin/env python3
"""Idempotent patch INS4NOTEMODAL — no browser prompt() on the staff screen (CLAUDE.md: no alert()/confirm()/prompt()).

🏥 Insurance claims board → "Note" for the selected claims (X.ins4bbnote, <script id="gc-patch-ins4b">) asked with W.prompt.
It now asks in the claims module's own in-app dialog (I().modal, the same one ⚡ New claim uses). Same behavior: an empty note or
Cancel / Escape does nothing; otherwise the note (staff only) goes on every selected claim, a toast says how many, the selection clears.
Usage: python3 tools/patch_INS4NOTEMODAL.py [index.html]
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
MARK = '/* patch INS4NOTEMODAL */'

OLD = """  X.ins4bbnote = function(A){ var ids = Object.keys(S4(A).sel).filter(function(k){ return S4(A).sel[k]; }); var tx = W.prompt('Note for the ' + ids.length + ' selected claim(s) (staff only):', ''); if (!s(tx)) return; return ids.reduce(function(p, id){ return p.then(function(){ return G().note(id, tx, { internal: true }); }); }, Promise.resolve()).then(function(){ I().toastA(A, 'Note added to ' + ids.length); S4(A).sel = {}; rr(A); }); };"""
NEW = """  X.ins4bbnote = function(A){ var ids = Object.keys(S4(A).sel).filter(function(k){ return S4(A).sel[k]; });   /* patch INS4NOTEMODAL */
    var save = function(tx){ if (!s(tx)) return; return ids.reduce(function(p, id){ return p.then(function(){ return G().note(id, tx, { internal: true }); }); }, Promise.resolve()).then(function(){ I().toastA(A, 'Note added to ' + ids.length); S4(A).sel = {}; rr(A); }); };
    try { I().ensureCss(); } catch (e) {}
    I().modal('<h3 style="margin:0 0 6px">📝 Note for ' + ids.length + ' selected claim' + (ids.length === 1 ? '' : 's') + '</h3><div style="font-size:12.5px;color:#475569;margin-bottom:8px">Staff only — it goes on every selected claim.</div>' +
      '<input data-i4note="1" value="" autocomplete="off">' +
      '<div class="ins4-row" style="justify-content:flex-end;margin-top:10px"><button class="ins4-btn" data-i4close="1">Cancel</button><button class="ins4-btn pri" data-i4notego="1">Add note</button></div>', function(ov){
      var inp = ov.querySelector('[data-i4note]'), go = function(){ var tx = inp.value; ov.remove(); return save(tx); };
      ov.querySelector('[data-i4notego]').onclick = go;
      ov.addEventListener('keydown', function(ev){ if (ev.key === 'Enter' && ev.target === inp) { ev.preventDefault(); go(); } if (ev.key === 'Escape') ov.remove(); });
      later(function(){ try { inp.focus(); } catch (e) {} }, 30);
    });
  };"""

src = open(path, encoding='utf-8').read()
if MARK in src:
    print('INS4NOTEMODAL already patched'); sys.exit(0)
n = src.count(OLD)
assert n == 1, 'INS4NOTEMODAL anchor: found %d times' % n
src = src.replace(OLD, NEW)
assert src.count(MARK) == 1
open(path, 'w', encoding='utf-8').write(src)
print('INS4NOTEMODAL patched')
