#!/usr/bin/env python3
"""patch USSPELL (owner 12/9: "It's labor not labour"): American spelling in every English word GrayCo shows or writes — the bid site,
the CRM, the sub / customer portal and the e-mails (and their code comments): labour → labor, colour → color, centre → center,
organise → organize, licence (noun) → license, cheque → check. Spanish stays as it is (an Ls('…', '…cheque…') second argument).
Kept on purpose (data, not wording): the words that RECOGNIZE a British spelling someone types (an address "Centre" → "ctr", a
"labor|labour" pattern, a pricebook alias 'labour'), and proper names ("… Town Centre", "Centre Oak Way").
Used by tools/patch_USSPELL.py (index.html, idempotent) and tools/tests/test_USSPELL.mjs (the check).
usage: python3 tools/usspell.py [repo root] [--check]"""
import os, re, sys

WORDS = [('labour', 'labor'), ('recoloured', 'recolored'), ('coloured', 'colored'), ('colours', 'colors'), ('colour', 'color'),
         ('centred', 'centered'), ('centres', 'centers'), ('centre', 'center'), ('organisation', 'organization'), ('organised', 'organized'),
         ('organises', 'organizes'), ('organising', 'organizing'), ('organise', 'organize'), ('licences', 'licenses'), ('licence', 'license'),
         ('cheques', 'checks'), ('cheque', 'check')]
RX = re.compile(r'(?i)\b(labour\w*|recoloured|coloured|colours?\w*|centred|centres?|organis(?:e|ed|es|ing|ation)|licences?|cheques?)\b')
KEEP_LINE = [re.compile(p) for p in [
    r"labor\|labour|labour\|labor|'labour'",                    # recognizing a typed "labour"
    r"centre:\s*'|\|centres?\||'centre'|\bcentre\b(?=[^'\n]*'\))|words\('[^']*\bcentre\b",   # address / name word lists
    r"Ls\([^()]*,\s*'[^']*\b[Cc]heque",                        # Spanish
    r"\b(?:un|con|de) cheque\b|'?Cheque a nombre de|' con ' \+ \([^()]*'cheque'\)",   # Spanish (portal.html's own es words)
    r"CHK\|CHEQUE|license\|licence|center\|centre",             # reading a scanned paper / a typed job name: both spellings
    r"Centre Oak|Town Centre",                                  # proper names
]]
FILES_GLOBS = ['index.html', 'audit.html', 'portal.html', 'greetname.js', 'portal-app.js', 'portal-signup.js']
DIRS = ['subportal-app/src', 'netlify/functions', 'planbuilder/js']
SKIP = {'netlify/functions/_lib/outreach-seed.json'}

def files(root):
    out = [f for f in FILES_GLOBS if os.path.exists(os.path.join(root, f))]
    for d in DIRS:
        for dp, dn, fn in os.walk(os.path.join(root, d)):
            if 'node_modules' in dp: continue
            for f in fn:
                if f.endswith(('.js', '.jsx', '.html')):
                    p = os.path.relpath(os.path.join(dp, f), root)
                    if p not in SKIP: out.append(p)
    return sorted(set(out))

def fix_word(m):
    w = m.group(0); lo = w.lower()
    for a, b in WORDS:
        if lo.startswith(a):
            r = b + w[len(a):]
            if w.isupper(): return r.upper()
            if w[0].isupper(): return r[0].upper() + r[1:]
            return r
    return w

def fix_text(src):
    out, n = [], 0
    for line in src.split('\n'):
        if RX.search(line) and not any(k.search(line) for k in KEEP_LINE):
            new = RX.sub(fix_word, line)
            if new != line: n += 1
            line = new
        out.append(line)
    return '\n'.join(out), n

def hits(src):
    return [(i + 1, l.strip()[:140]) for i, l in enumerate(src.split('\n')) if RX.search(l) and not any(k.search(l) for k in KEEP_LINE)]

if __name__ == '__main__':
    root = next((a for a in sys.argv[1:] if not a.startswith('--')), '.')
    check = '--check' in sys.argv
    bad = 0
    for p in files(root):
        fp = os.path.join(root, p)
        s = open(fp, encoding='utf-8').read()
        if check:
            for ln, l in hits(s): print('%s:%d: %s' % (p, ln, l)); bad += 1
        elif p != 'index.html':
            t, n = fix_text(s)
            if n: open(fp, 'w', encoding='utf-8').write(t); print('USSPELL %s: %d line(s)' % (p, n))
    if check: print('USSPELL check: %d British spelling(s)' % bad); sys.exit(1 if bad else 0)
