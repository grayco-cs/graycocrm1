#!/usr/bin/env python3
"""patch FIELDHELP (owner 12/1: "let's just expand on it and that can be the ask a question to do something in CRM button for new
people using it on field views") — GrayCo Field's red ❓ opens "❓ How do I…?" (tools/fieldhelp.js; see its header).
Edits (each anchor asserted exactly once):
  1. REPORTPROB fieldQ(): the ❓ button's click handler opens window._gcFieldHelp (the old 🆘 form when it is not there); the sheet
     has 🆘 Report a problem + My questions & answers at its foot, so nothing the old button did is lost.
  2. REPORTPROB API: window._gcReportProb.ask(text) — a ❓ Question into 🆘 Problem reports (the admins and the office), the same
     submit() as the form (offline: kept on this phone and sent later).
  3. <script id="gc-patch-fieldhelp"> = tools/fieldhelp.js, right after REPORTPROB's script (replaced when it changes).
Usage: python3 tools/patch_FIELDHELP.py [index.html]"""
import os, sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
s = open(p, encoding='utf-8').read()

def once(a, b, done_marker):
    global s
    if done_marker in s:
        return
    n = s.count(a)
    assert n == 1, (n, a[:90])
    s = s.replace(a, b)

# 1. the ❓ button's click handler
once("  b.onclick = function(e){ e.stopPropagation(); open(); };\n  top.appendChild(b);",
     "  b.onclick = function(e){ e.stopPropagation(); if (W._gcFieldHelp && W._gcFieldHelp.open) W._gcFieldHelp.open(); else open(); }; b.title = 'How do I…? — ask how to do something'; b.setAttribute('aria-label', 'How do I… — ask how to do something');   /* patch FIELDHELP */\n  top.appendChild(b);",
     "W._gcFieldHelp.open(); else open(); };")

# 2. _gcReportProb.ask(text)
once("W._gcReportProb = { open: function(){ return open(); }, list: list,",
     "W._gcReportProb = { open: function(){ return open(); }, list: list,\n"
     "  ask: function(text, where){ if (!signedIn()) return Promise.resolve({ ok: false, error: 'Sign in first.' }); var t = s(text).slice(0, 1500); if (t.length < 3) return Promise.resolve({ ok: false, error: 'Write a few words.' });   /* patch FIELDHELP: ❓ How do I… → a Question for the office */\n"
     "    var c = capture(); c.screen = (s(where) || '❓ How do I… (no answer found)') + (c.screen ? ' — ' + c.screen : ''); return submit({ type: 'question', text: t, ctx: c, shot: '' }); },",
     "patch FIELDHELP: ❓ How do I… → a Question")

# 3. the script
js = open(os.path.join(here, 'fieldhelp.js'), encoding='utf-8').read().strip() + '\n'
assert '</script' not in js
tag = '<script id="gc-patch-fieldhelp">'
if tag in s:
    i = s.index(tag); j = s.index('</script>', i) + len('</script>\n')
    s = s[:i] + tag + '\n' + js + '</script>\n' + s[j:]
else:
    a = '<script id="gc-patch-teamact">'
    assert s.count(a) == 1, s.count(a)
    s = s.replace(a, tag + '\n' + js + '</script>\n' + a)
assert s.count(tag) == 1
open(p, 'w', encoding='utf-8').write(s)
print('FIELDHELP applied to', p)
