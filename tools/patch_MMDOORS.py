#!/usr/bin/env python3
"""MMDOORS: the page turned back four calls of the Marketing Manager that the server answers (Connect with its Google row, Monthly plan, Jobs & LSA leads, Trends & timing), so those pages
said "Not part of the Marketing Manager profile". The page's list has them now; the server still decides. A second run changes nothing."""
import sys, os
OLD = "'claude-proxy': 1, bootwatch: 1, 'site-edit': 1 };   /* patch BOOTWATCH; patch WEBEDIT: + site-edit */"
NEW = "'claude-proxy': 1, bootwatch: 1, 'site-edit': 1, 'mkt-connect': 1, 'gcal-oauth': 1, 'mkt-plan': 1, 'mkt-trends': 1 };   /* patch BOOTWATCH; patch WEBEDIT: + site-edit; patch MMDOORS: + the Connect, Monthly plan and Trends pages */"
f = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html'); t = open(f, encoding='utf-8', newline='').read()
if 'patch MMDOORS' in t: print('already patched'); sys.exit(0)
assert t.count(OLD) == 1, 'anchor not found'
open(f, 'w', encoding='utf-8', newline='').write(t.replace(OLD, NEW)); print('patched')
