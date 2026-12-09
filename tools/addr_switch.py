#!/usr/bin/env python3
"""tools/addr_switch.py — patch ADDRDATE: switch the STATIC files to the new office address on the move day.

Owner 12/9: "we do NOT move until the END OF JANUARY 2027". Everything dynamic (the CRM, e-mail footers, the portal, the bid
site, papers, the public pages' address line, the website) switches by itself on the move day set in ⚙ Admin → 🏢 Company
address (default 2027-02-01, Central time). The print pack page (crm.grayco-cs.com/print/) links the new copies by itself too.
What cannot switch by itself is a file that is the same bytes for everyone:
  · the print pack PDFs and thumbnails at their direct links (print/*.pdf, print/thumbs/*.jpg) ← the copies in print/next/
  · the written programs in company-docs/ made with 5792 (tools/addr_next/company-docs/…, kept from before the restore) and the
    address inside every other company-docs Word file (.docx: the text is replaced in place)
  · the address written in the static pages for readers without JavaScript (coupon, giveaway, partner, roofcheck, portal,
    E-SIGN consent, portal terms, bid-site terms / privacy), the text inside legal2.js (3 copies) and the website's
    built-in content / Google address.
Run it ONCE on (or after) the move day, from the repository root, then commit and deploy:
    python3 tools/addr_switch.py            # does the switch (refuses before the move day; --force to run earlier)
    python3 tools/addr_switch.py --check    # only says what it would change
Running it again prints "already switched". Undo: git revert the commit it made you write."""
import datetime, filecmp, glob, io, os, re, shutil, subprocess, sys, zipfile

NOW = '4007 Broadway Rd, Bartlett, TN 38135'
NEW = '5792 Ferguson Rd, Bartlett, TN 38134'
MOVE_DAY = '2027-02-01'
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
HTML = ['coupon.html', 'giveaway.html', 'partner.html', 'roofcheck.html', 'portal.html', 'esign-consent.html', 'portal-terms.html', 'sub-terms.html', 'sub-privacy.html']
LEGAL2 = ['legal2.js', 'subportal/legal2.js', 'subportal-app/public/legal2.js']
WEB = 'website/index.html'
OLD_RX = re.compile(r'\b40(?:07|14)\s+Broadway\s+R(?:oa)?d\b\.?,?\s+Bartlett,?\s+TN\s+38135\b')


def central_today():
    try:
        from zoneinfo import ZoneInfo
        return datetime.datetime.now(ZoneInfo('America/Chicago')).date().isoformat()
    except Exception:
        return (datetime.datetime.utcnow() - datetime.timedelta(hours=6)).date().isoformat()


def rd(f):
    return open(os.path.join(ROOT, f), encoding='utf-8').read()


def docx_swap(path):
    """the .docx with the old office replaced in its Word XML (None when it does not name it)"""
    zin = zipfile.ZipFile(path)
    hit = False
    out = io.BytesIO()
    zout = zipfile.ZipFile(out, 'w')
    for it in zin.infolist():
        b = zin.read(it.filename)
        if it.filename.startswith('word/') and it.filename.endswith('.xml'):
            s, n = OLD_RX.subn(NEW, b.decode('utf-8'))   # "4007 Broadway Rd., Bartlett TN 38135" and the other ways it was written
            if n:
                b = s.encode('utf-8')
                hit = True
        zout.writestr(it, b)
    zout.close()
    return out.getvalue() if hit else None


def pdf_left(skip=()):
    """company-docs PDFs whose text still names the old office (they need a new copy by hand)"""
    left = []
    for f in sorted(glob.glob(os.path.join(ROOT, 'company-docs', '**', '*.pdf'), recursive=True)):
        if os.path.relpath(f, ROOT) in skip:
            continue
        try:
            txt = subprocess.run(['pdftotext', '-q', f, '-'], capture_output=True, timeout=60).stdout.decode('utf-8', 'replace')
        except Exception:
            return left
        if '4007 Broadway' in txt:
            left.append(os.path.relpath(f, ROOT))
    return left


def plan():
    """[(kind, path, new_text_or_source)] — everything that still shows the old office"""
    todo = []
    nxt = os.path.join(ROOT, 'print', 'next')
    for src in sorted(glob.glob(os.path.join(nxt, '*.pdf')) + glob.glob(os.path.join(nxt, 'thumbs', '*.jpg'))):
        dst = os.path.join(ROOT, 'print', os.path.relpath(src, nxt))
        if not os.path.exists(dst) or not filecmp.cmp(src, dst, shallow=False):
            todo.append(('copy', os.path.relpath(dst, ROOT), src))
    store = os.path.join(ROOT, 'tools', 'addr_next')
    for src in sorted(glob.glob(os.path.join(store, '**', '*'), recursive=True)):
        if os.path.isfile(src):
            dst = os.path.join(ROOT, os.path.relpath(src, store))
            if not os.path.exists(dst) or not filecmp.cmp(src, dst, shallow=False):
                todo.append(('copy', os.path.relpath(dst, ROOT), src))
    kept = set(os.path.relpath(s, store) for s in glob.glob(os.path.join(store, '**', '*'), recursive=True))
    for dst in sorted(glob.glob(os.path.join(ROOT, 'company-docs', '**', '*.docx'), recursive=True)):
        rel = os.path.relpath(dst, ROOT)
        if rel in kept:
            continue
        b = docx_swap(dst)
        if b is not None:
            todo.append(('bytes', rel, b))
    for f in HTML:
        t = rd(f)
        if NOW in t:
            todo.append(('text', f, t.replace(NOW, NEW)))
    for f in LEGAL2:
        t = rd(f)
        i = t.index('\nvar DATA = ')
        j = t.index('\n', i + 1)
        if NOW in t[i:j]:   # only the text; the built-in fallback rule below it stays as it is
            todo.append(('text', f, t[:i] + t[i:j].replace(NOW, NEW) + t[j:]))
    t = rd(WEB)
    w = t
    for a, b in [('"streetAddress": "4007 Broadway Road", "addressLocality": "Bartlett", "addressRegion": "TN", "postalCode": "38135"',
                  '"streetAddress": "5792 Ferguson Road", "addressLocality": "Bartlett", "addressRegion": "TN", "postalCode": "38134"')]:
        w = w.replace(a, b)
    for start, end in [('const DEFAULT_CONTENT = ', '\n'), ('const PAGE_DESC = {', '\n};')]:
        i = w.index(start)
        j = w.index(end, i + len(start))
        seg = w[i:j].replace('4007 Broadway Road, Bartlett, TN 38135', '5792 Ferguson Road, Bartlett, TN 38134').replace('headquartered on Broadway Road in Bartlett', 'headquartered on Ferguson Road in Bartlett')
        w = w[:i] + seg + w[j:]
    if w != t:
        todo.append(('text', WEB, w))
    return todo


def main(argv):
    check, force = '--check' in argv, '--force' in argv
    if not os.path.isdir(os.path.join(ROOT, 'print', 'next')):
        print('addr_switch: print/next/ is missing (run from the GrayCo CRM repository)'); return 2
    todo = plan()
    if not todo:
        print('addr_switch: already switched — every static file shows ' + NEW); return 0
    for kind, f, _ in todo:
        print(('  would ' if check else '  ') + ('copy  ' if kind == 'copy' else 'edit  ') + f)
    if check:
        for f in pdf_left(set(x[1] for x in todo)):
            print('  by hand: ' + f + ' names 4007 Broadway (not switched by this script)')
    if check:
        print('addr_switch: %d file(s) still show the old office (nothing changed: --check)' % len(todo)); return 0
    today = central_today()
    if today < MOVE_DAY and not force:
        print('addr_switch: today is %s (Central); the move day is %s. Nothing changed. Use --force only if the Owner moved the date earlier.' % (today, MOVE_DAY)); return 1
    for kind, f, x in todo:
        dst = os.path.join(ROOT, f)
        if kind == 'copy':
            shutil.copyfile(x, dst)
        elif kind == 'bytes':
            open(dst, 'wb').write(x)
        else:
            open(dst, 'w', encoding='utf-8').write(x)
    left = plan()
    if left:
        print('addr_switch: %d file(s) did not switch: %s' % (len(left), ', '.join(f for _, f, _ in left))); return 1
    print('addr_switch: switched %d file(s) to %s.' % (len(todo), NEW))
    for f in pdf_left():
        print('  by hand: ' + f + ' still names 4007 Broadway (a scanned / supplied PDF: make a new copy)')
    print('Next: git add -A print company-docs legal2.js subportal subportal-app/public website *.html && git commit -m "ADDRDATE: static files show 5792 Ferguson Rd" && deploy')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
