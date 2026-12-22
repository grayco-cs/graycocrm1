#!/usr/bin/env python3
"""Idempotent patch OLDTABLE: the old cloud table app_data is blocked before the main program connects (see tools/oldtable_block.html).
Usage: python3 tools/patch_OLDTABLE.py [index.html]"""
import os, re, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
BLOCK = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'oldtable_block.html'), encoding='utf-8').read().rstrip('\n')
if BLOCK in src: print('already patched'); sys.exit(0)
src = re.sub(r'\n<script id="gc-patch-oldtable">.*?</script>', '', src, flags=re.S)
a = src.index('<script id="gc-patch-fieldguard">')
src = src[:a] + BLOCK + '\n' + src[a:]
open(path, 'w', encoding='utf-8').write(src); print('patched')
