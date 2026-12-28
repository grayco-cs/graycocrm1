#!/usr/bin/env python3
"""patch PHONEMARK (12/28): a PM's phone sends only the lists a person changed on it (FIELDGUARD). When the upload of one receipt ended, the mark "changed by a person" was taken off,
also when he had saved a second receipt within a second of it, or while that upload was on its way on a weak signal: the second receipt stayed on the phone and never reached the office.
Now every save renews the mark, and an upload takes it off only when it carried everything this phone has written of that list. index.html and tools/fieldguard_block.html (the same words).
Idempotent. usage: python3 tools/patch_PHONEMARK.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [
 ("    var b = base(k); if (FG.dirty[b] && now() - FG.dirty[b] < 1000) return;\n",
  "    var b = base(k); if (FG.dirty[b] && win === POSTWIN) return;   /* patch PHONEMARK: an upload renews no mark, a save always does */\n    if (FG.dirty[b] && now() - FG.dirty[b] < 1000) { FG.dirty[b] = now(); saveDirty(); return; }\n"),
 ("  /* typing the e-mail and password on the sign-in screen",
  "  /* patch PHONEMARK: the list as this phone wrote it last. behind = the upload lacks one of its records, or carries an older copy of one (it began before the last save) */\n"
  "  var LAST = {}, stampOf = function(r){ return String(r.updatedAt || r.updated_at || r.savedAt || ''); };\n"
  "  var behind = function(b, rows){\n"
  "    var l = LAST[b], m = {}, any = false; if (!Array.isArray(l) || !rows) return false;\n"
  "    rows.forEach(function(x){ if (x && base(x.key) === b && Array.isArray(x.value)) { any = true; x.value.forEach(function(r){ var id = idOf(r); if (id != null) m[id] = r; }); } });\n"
  "    return any && l.some(function(r){ var id = idOf(r), x; if (id == null) return false; x = m[id]; if (x) return stampOf(r) > stampOf(x); try { return !(W._gcIsTombstoned && W._gcIsTombstoned(b, r)); } catch (e) { return true; } });\n"
  "  };\n  /* typing the e-mail and password on the sign-in screen"),
 ("if (this.name === 'kv' && typeof key === 'string') touchKey(key); } catch (e) {} return oPut.apply(this, arguments); };",
  "if (this.name === 'kv' && typeof key === 'string') { touchKey(key); if (FG.dirty[key]) LAST[key] = value; } } catch (e) {} return oPut.apply(this, arguments); };"),
 ("var sentOk = function(keys, at){", "var sentOk = function(keys, at, rows){"),
 ("if (FG.dirty[b] && FG.dirty[b] <= at) {", "if (FG.dirty[b] && FG.dirty[b] <= at && !behind(b, rows)) { delete LAST[b];"),
 ("note(k, 'same as cloud'); }); sentOk(keys, at); return", "note(k, 'same as cloud'); }); sentOk(keys, at, keep); return"),
 ("if (r && r.ok) { sentOk(keys, at); FG.personSent++;", "if (r && r.ok) { sentOk(keys, at, keep); FG.personSent++;")]
for name in ('tools/fieldguard_block.html', 'index.html'):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch PHONEMARK' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_PHONEMARK: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched PHONEMARK')
