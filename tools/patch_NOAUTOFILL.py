#!/usr/bin/env python3
"""patch NOAUTOFILL (owner 12/23): Edge's "Saved info" list stays off the CRM's boxes. Block: tools/noautofill.js, after the last </script>."""
import os
HERE = os.path.dirname(os.path.abspath(__file__)); f = os.path.join(os.path.dirname(HERE), 'index.html')
t = o = open(f, encoding='utf-8').read(); TAG = '<script id="gc-patch-noautofill">'
new = TAG + '\n' + open(os.path.join(HERE, 'noautofill.js'), encoding='utf-8').read() + '</script>\n'
if TAG in t: a = t.index(TAG); b = t.index('</script>\n', a) + 10; t = t[:a] + new + t[b:]
else: b = t.rindex('</script>') + 9; b = t.index('\n', b) + 1; t = t[:b] + new + t[b:]
if t != o: open(f, 'w', encoding='utf-8').write(t); print('NOAUTOFILL: patched')
else: print('NOAUTOFILL: already patched')
