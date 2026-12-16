#!/usr/bin/env python3
"""Idempotent patch TEXTDIET (owner 12/16): "I don't want notifications in texts unless it really is [urgent] ... it's just part of
business." Staff texts only for urgent things; the rest is in the 🔔 bell.

This page: ⚙ Admin → 📱 Texts & e-mails opens with "Texts only for urgent things; the rest is in the 🔔 bell." — the same words
in tools/quiettext_tail.js (the QUIETTEXT block's word-for-word copy; patch_QUIETTEXT.py says "already patched" after this).
Server (not this script): netlify/functions/_lib/stafftext.js KINDS defaults, URGENT (the urgent case of a 🔔 kind still texts),
DEFV 3 / REDEF (a stored old-default 'text' → bell; an admin's choice from now on is kept); _lib/smsalert.js, appr-away.js
(modeFor); _lib/welcome.js (a customer answering an appointment = a_direct). Docs: docs/STAFF-TEXTS.md.
Tests: tools/tests/test_TEXTDIET_fn.mjs.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()

OLD = "<div class=\"gc-qt\" data-qt-box=\"1\"><p>Every automated text and e-mail the CRM sends. <b>As today</b>"
NEW = "<div class=\"gc-qt\" data-qt-box=\"1\"><p><b>Texts only for urgent things; the rest is in the 🔔 bell.</b> Every automated text and e-mail the CRM sends. <b>As today</b>"

if NEW in src:
    print('already patched'); sys.exit(0)
assert src.count(OLD) == 1, ('anchor count != 1', src.count(OLD))
src = src.replace(OLD, NEW)
open(path, 'w', encoding='utf-8').write(src)
print('patched TEXTDIET')
