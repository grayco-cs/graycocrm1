#!/usr/bin/env python3
"""dailyreport.py — the evening problem report (owner 12/7: errors, delays, lags, buttons not saving / not working).

Read-only. It reads ONE local JSON file — a dump of gc_kv rows, a list of {"key", "value", "updated_at"} — and prints, per
person and role, for the last N hours:
  page errors (top messages + where), freezes >= 1 s and >= 3 s (with the screen), failed cloud calls, dead taps, slow taps,
  failed / unconfirmed saves (and what is still waiting), sign-in trouble (BOOTWATCH), and the 🆘 problem reports.
Rows it reads: gc_perfrep_<device> (PERFREP / PERFREP2 / PERFREP3), gc_bootrep_<device> (BOOTWATCH), gc_adm_dev_<device>
(device → staff name), gc_problem_reports (🆘). It holds no key, fetches nothing and writes nothing; anything that looks
like an e-mail address, a phone number, a dollar amount, a tax id or a bank / card number is removed before it is printed.

Usage:  python3 tools/dailyreport.py DUMP.json [--hours 24] [--now 2026-12-07T23:00:00Z]
        python3 tools/dailyreport.py --selftest
"""
import json, re, sys, argparse
from datetime import datetime, timedelta, timezone

# ── scrubbing: nothing personal is printed ──
_RX = [
    (re.compile(r'[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}'), '[email]'),
    (re.compile(r'\S+@\S+'), '[email]'),
    (re.compile(r'(?<![\w$])\$\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*\.\d{2}\s?(?:USD|dollars)\b', re.I), '[amount]'),
    (re.compile(r'\b\d{3}-\d{2}-\d{4}\b|\b\d{2}-\d{7}\b'), '[tax id]'),                    # SSN / EIN
    (re.compile(r'(?<!\d)\d(?:[ \-]?\d){11,18}(?!\d)'), '[number]'),                         # card / bank account
    (re.compile(r'(?:\+?1[\s.\-]?)?\(?\b\d{3}\)?[\s.\-]?\d{3}[\s.\-]?\d{4}\b'), '[phone]'),
    (re.compile(r'\b(?:routing|acct|account|aba|iban)\s*(?:no\.?|number|#)?\s*[:#]?\s*\d{4,}\b', re.I), '[bank]'),
    (re.compile(r'\b\d{9,}\b'), '[number]'),                                               # any other long number (routing, account)
    (re.compile(r'eyJ[\w\-]{6,}\.[\w\-]{6,}\.[\w\-]*'), '[token]'),
    (re.compile(r'\b(?:token|apikey|api_key|password|secret)\s*[:=]\s*\S+', re.I), '[removed]'),
]


def scrub(t, n=160):
    t = '' if t is None else str(t)
    for rx, rep in _RX:
        t = rx.sub(rep, t)
    t = re.sub(r'\s+', ' ', t).strip()
    return t[:n] + ('…' if len(t) > n else '')


def parse_time(v):
    if v is None or v == '':
        return None
    if isinstance(v, (int, float)):
        x = float(v)
        if x > 1e12:
            x /= 1000.0
        try:
            return datetime.fromtimestamp(x, tz=timezone.utc)
        except (OverflowError, OSError, ValueError):
            return None
    try:
        s = str(v).strip().replace('Z', '+00:00')
        d = datetime.fromisoformat(s)
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def val(row):
    v = row.get('value') if isinstance(row, dict) else None
    for _ in range(2):
        if isinstance(v, str):
            try:
                v = json.loads(v)
            except ValueError:
                break
    return v


class Person:
    def __init__(self, label):
        self.label = label
        self.roles, self.kinds, self.devs = set(), set(), set()
        self.err, self.err_where = {}, {}
        self.freeze1 = self.freeze3 = 0
        self.freeze_views = {}
        self.worst = 0
        self.net = {}
        self.dead, self.slow, self.slow_worst = {}, {}, {}
        self.saves = {}
        self.waits = {}
        self.signin = []
        self.sos = []

    def empty(self):
        return not (self.err or self.freeze1 or self.net or self.dead or self.slow or self.saves or self.waits or self.signin or self.sos)


def add(d, k, n=1):
    d[k] = d.get(k, 0) + n


def build(rows, hours, now):
    since = now - timedelta(hours=hours)
    by_key = {}
    for r in rows:
        if isinstance(r, dict) and isinstance(r.get('key'), str):
            by_key[r['key']] = r
    # device → staff name (gc_adm_dev_<device>), e-mail → staff name (never printed: only used to join)
    dev_name, mail_name = {}, {}
    for k, r in by_key.items():
        if k.startswith('gc_adm_dev_'):
            v = val(r) or {}
            if isinstance(v, dict):
                nm = str(v.get('name') or '').strip()
                if nm:
                    dev_name[k[len('gc_adm_dev_'):]] = nm
                    if v.get('email'):
                        mail_name[str(v['email']).lower()] = nm
    people = {}

    def who(dev, email, name=None):
        nm = name or dev_name.get(dev or '') or mail_name.get(str(email or '').lower())
        label = nm if nm else ('device ' + scrub(dev or '?', 24))
        if label not in people:
            people[label] = Person(label)
        p = people[label]
        if dev:
            p.devs.add(dev)
        return p

    def recent(t):
        d = parse_time(t)
        return d is not None and since <= d <= now + timedelta(minutes=5)

    for k, r in by_key.items():
        if k.startswith('gc_perfrep_'):
            v = val(r)
            if not isinstance(v, dict):
                continue
            at = v.get('at') or r.get('updated_at')
            if not recent(at) and not recent(r.get('updated_at')):
                continue
            dev = v.get('dev') or k[len('gc_perfrep_'):]
            p = who(dev, v.get('email'))
            if v.get('role'):
                p.roles.add(scrub(v['role'], 40))
            if v.get('kind'):
                p.kinds.add(scrub(v['kind'], 12))
            for msg, e in (v.get('err') or {}).items():
                if not isinstance(e, dict) or not recent(e.get('last') or at):
                    continue
                m = scrub(msg, 140)
                add(p.err, m, int(e.get('n') or 1))
                st = str(e.get('stack') or '')
                fn = re.search(r'at (\S+) \(?[^)]*?:(\d+):\d+', st)
                p.err_where[m] = scrub((fn.group(1) + ' line ' + fn.group(2)) if fn else (e.get('v') or ''), 80)
            for x in (v.get('lt') or []):
                if not isinstance(x, dict):
                    continue
                t = x.get('at')
                if t is not None and not recent(t):
                    continue
                ms = int(x.get('ms') or 0)
                if ms >= 1000:
                    p.freeze1 += 1
                    add(p.freeze_views, scrub(x.get('v') or '?', 30))
                if ms >= 3000:
                    p.freeze3 += 1
                p.worst = max(p.worst, ms)
            for path, e in (v.get('net') or {}).items():
                if isinstance(e, dict) and recent(e.get('last') or at) and not str(path).startswith('note:'):
                    add(p.net, scrub(path, 120), int(e.get('n') or 1))
            taps = v.get('taps') or {}
            for e in (taps.get('deadBy') or {}).values():
                if isinstance(e, dict) and recent(e.get('last') or at):
                    add(p.dead, scrub('%s — %s (%s)' % (e.get('t'), e.get('v') or '?', e.get('p') or ''), 140), int(e.get('n') or 1))
            for e in (taps.get('slowBy') or {}).values():
                if isinstance(e, dict) and recent(e.get('last') or at):
                    lb = scrub('%s — %s (%s)' % (e.get('t'), e.get('v') or '?', e.get('p') or ''), 140)
                    add(p.slow, lb, int(e.get('n') or 1))
                    p.slow_worst[lb] = max(p.slow_worst.get(lb, 0), int(e.get('worst') or 0))
            for kind, e in (v.get('saves') or {}).items():
                if not isinstance(e, dict) or not recent(e.get('last') or at):
                    continue
                s = p.saves.setdefault(scrub(kind, 40), {'fail': 0, 'unc': 0, 'late': 0, 'held': 0, 'st': {}})
                for f in ('fail', 'unc', 'late', 'held'):
                    s[f] += int(e.get(f) or 0)
                for st, n in (e.get('st') or {}).items():
                    add(s['st'], scrub(st, 20), int(n or 0))
            if recent(at):
                for kind, e in (v.get('waits') or {}).items():
                    if isinstance(e, dict):
                        w = p.waits.setdefault(scrub(kind, 40), {'n': 0, 'ageS': 0})
                        w['n'] = max(w['n'], int(e.get('n') or 0))
                        w['ageS'] = max(w['ageS'], int(e.get('ageS') or 0))
                        if e.get('refused'):
                            w['refused'] = e['refused']
                        if e.get('src'):
                            w['src'] = scrub(e['src'], 12)
        elif k.startswith('gc_bootrep_'):
            v = val(r)
            if not isinstance(v, dict):
                continue
            dev = v.get('dev') or k[len('gc_bootrep_'):]
            for b in (v.get('boots') or []):
                if not isinstance(b, dict) or not recent(b.get('at')):
                    continue
                probs = [str(x) for x in (b.get('p') or {}).keys() if not str(x).startswith('stuck_')]
                stuck = ['%s: %s' % (x.get('k'), x.get('why')) for x in (b.get('stuck') or []) if isinstance(x, dict)]
                errs = [x.get('m') for x in (b.get('errs') or []) if isinstance(x, dict)]
                sierr = [x.get('err') for x in (b.get('si') or []) if isinstance(x, dict) and x.get('err')]
                if not (probs or stuck or sierr):
                    continue
                p = who(dev, v.get('email'))
                if v.get('kind') or b.get('kind'):
                    p.kinds.add(scrub(b.get('kind') or v.get('kind'), 12))
                bits = probs + stuck + ['sign-in: %s' % e for e in sierr] + ['error: %s' % e for e in errs[:2]]
                p.signin.append(scrub('%s — %s' % (str(b.get('at'))[:16], '; '.join(str(x) for x in bits)), 200))
    probs = val(by_key.get('gc_problem_reports') or {})
    if isinstance(probs, list):
        for x in probs:
            if not isinstance(x, dict) or not recent(x.get('at')):
                continue
            by = x.get('by') or {}
            p = who(x.get('dev'), by.get('email'), str(by.get('name') or '').strip() or None)
            if by.get('role'):
                p.roles.add(scrub(by['role'], 40))
            p.sos.append(scrub('%s — %s [%s] %s: %s' % (str(x.get('at'))[:16], x.get('type') or 'report', x.get('status') or 'open',
                                                        x.get('view') or x.get('screen') or '', x.get('text') or ''), 220))
    return people


def top(d, n=5):
    return sorted(d.items(), key=lambda kv: (-kv[1], kv[0]))[:n]


def render(people, hours, now):
    out = ['GrayCo CRM — problems in the last %d h (to %s UTC)' % (hours, now.strftime('%Y-%m-%d %H:%M')), '']
    shown = [p for p in people.values() if not p.empty()]
    if not shown:
        out.append('Nothing reported. 🎉')
        return '\n'.join(out)
    shown.sort(key=lambda p: (-(sum(p.err.values()) + p.freeze1 + sum(p.dead.values()) + sum(s['fail'] + s['unc'] for s in p.saves.values()) + len(p.signin) + len(p.sos)), p.label))
    for p in shown:
        head = '%s — %s, %s' % (p.label, ', '.join(sorted(p.roles)) or 'role ?', ', '.join(sorted(p.kinds)) or 'device ?')
        out.append('▶ ' + scrub(head, 120))
        if p.err:
            out.append('  page errors: %d' % sum(p.err.values()))
            for m, n in top(p.err):
                out.append('    %3d× %s%s' % (n, m, ('  @ ' + p.err_where[m]) if p.err_where.get(m) else ''))
        if p.freeze1:
            out.append('  freezes: %d ≥ 1 s, %d ≥ 3 s (worst %.1f s) — screens: %s' % (p.freeze1, p.freeze3, p.worst / 1000.0,
                       ', '.join('%s ×%d' % kv for kv in top(p.freeze_views, 4))))
        if p.net:
            out.append('  failed cloud calls: %d' % sum(p.net.values()))
            for m, n in top(p.net):
                out.append('    %3d× %s' % (n, m))
        if p.dead:
            out.append('  dead taps (nothing happened): %d' % sum(p.dead.values()))
            for m, n in top(p.dead):
                out.append('    %3d× %s' % (n, m))
        if p.slow:
            out.append('  slow taps (> 2 s): %d' % sum(p.slow.values()))
            for m, n in top(p.slow):
                out.append('    %3d× %s — worst %.1f s' % (n, m, p.slow_worst.get(m, 0) / 1000.0))
        bad = {k: s for k, s in p.saves.items() if s['fail'] or s['unc']}
        if bad or p.waits:
            out.append('  saves not confirmed:')
            for k, s in sorted(bad.items()):
                st = ', '.join('%s ×%d' % kv for kv in top(s['st'], 3))
                out.append('    %-18s failed %d%s, no answer in 20 s %d (landed later %d)' % (k, s['fail'], (' [' + st + ']') if st else '', s['unc'], s['late']))
            for k, w in sorted(p.waits.items()):
                out.append('    %-18s still waiting at the last report: %d, oldest %d min%s%s' % (k, w['n'], w['ageS'] // 60, (' (refused %s)' % w['refused']) if w.get('refused') else '',
                                                                                         {'guard': ' — kept on the phone (not taken as the person\'s change)', 'held': ' — held until the estimates load'}.get(w.get('src'), '')))
        if p.signin:
            out.append('  sign-in / start-up trouble: %d' % len(p.signin))
            for m in p.signin[:5]:
                out.append('    ' + m)
        if p.sos:
            out.append('  🆘 reports: %d' % len(p.sos))
            for m in p.sos[:8]:
                out.append('    ' + m)
        out.append('')
    return '\n'.join((line[:len(line) - len(line.lstrip())] + scrub(line, 400)) if line.strip() else line for line in out)


def run(path, hours, now):
    with open(path, encoding='utf-8') as f:
        rows = json.load(f)
    if isinstance(rows, dict):
        rows = rows.get('rows') or rows.get('data') or []
    return render(build(rows if isinstance(rows, list) else [], hours, now), hours, now)


def selftest():
    now = datetime(2026, 12, 7, 23, 0, tzinfo=timezone.utc)
    t = lambda h: (now - timedelta(hours=h)).isoformat().replace('+00:00', 'Z')
    ms = lambda h: int((now - timedelta(hours=h)).timestamp() * 1000)
    rows = [
        {'key': 'gc_adm_dev_Pdesk1', 'value': {'id': 'Pdesk1', 'email': 'est@demo.test', 'name': 'Demo Estimator'}, 'updated_at': t(1)},
        {'key': 'gc_perfrep_Pdesk1', 'updated_at': t(1), 'value': json.dumps({
            'dev': 'Pdesk1', 'at': t(1), 'email': 'est@demo.test', 'role': 'Estimator', 'kind': 'desktop',
            'lt': [{'ms': 1400, 'v': 'estimates', 'at': ms(2)}, {'ms': 3600, 'v': 'estimates', 'at': ms(3)}, {'ms': 5000, 'v': 'leads', 'at': ms(40)}],
            'err': {"Cannot read properties of undefined (reading 'x') @1:2": {'n': 3, 'last': t(2), 'stack': 'TypeError: x\n    at openEst (https://crm/index.html:4321:9)'},
                    'promise: call Pat at 901-555-0122 or pat@demo.test': {'n': 1, 'last': t(2)}},
            'net': {'POST /rest/v1/gc_kv key=leads → 503': {'n': 2, 'last': t(2)}},
            'taps': {'dead': 2, 'slow': 1, 'deadBy': {'a': {'t': 'Send to office', 'v': 'leads', 'p': 'div>button', 'n': 2, 'last': t(2)}},
                     'slowBy': {'b': {'t': 'Open list', 'v': 'estimates', 'p': 'button', 'n': 1, 'worst': 4200, 'last': t(2)}}},
            'saves': {'leads': {'fail': 2, 'unc': 1, 'late': 1, 'held': 0, 'st': {'503': 2}, 'last': t(2)}},
            'waits': {'projects': {'n': 1, 'ageS': 600, 'refused': 413}}})},
        {'key': 'gc_perfrep_Pold', 'updated_at': t(50), 'value': {'dev': 'Pold', 'at': t(50), 'role': 'Crew', 'err': {'old error': {'n': 9, 'last': t(50)}}}},
        {'key': 'gc_bootrep_Pphone2', 'updated_at': t(3), 'value': {'dev': 'Pphone2', 'kind': 'phone', 'boots': [
            {'at': t(3), 'kind': 'phone', 'p': {'stuck': 1}, 'stuck': [{'k': 'paint', 'why': 'spinner'}], 'si': [{'err': 'Invalid login for pm@demo.test'}], 'errs': []}]}},
        {'key': 'gc_adm_dev_Pphone2', 'value': {'name': 'Demo PM', 'email': 'pm@demo.test'}},
        {'key': 'gc_problem_reports', 'updated_at': t(1), 'value': json.dumps([
            {'at': t(4), 'type': 'bug', 'status': 'open', 'view': 'invoices', 'text': 'Invoice $4,111.00 for 123-45-6789 acct 000123456789 will not save, call 9015550122',
             'by': {'name': 'Demo PM', 'email': 'pm@demo.test', 'role': 'Project Manager'}, 'dev': 'Pphone2'},
            {'at': t(30), 'type': 'bug', 'text': 'old', 'by': {'name': 'Demo PM'}}])},
    ]
    people = build(rows, 24, now)
    txt = render(people, 24, now)
    fails = []

    def check(c, m):
        print(('  ✓ ' if c else '  ✗ FAIL ') + m)
        if not c:
            fails.append(m)
    check('Demo Estimator — Estimator, desktop' in txt, 'a person: staff name (gc_adm_dev_), role, device kind')
    check('page errors: 4' in txt and 'openEst line 4321' in txt, 'page errors counted, with where')
    check('freezes: 2 ≥ 1 s, 1 ≥ 3 s' in txt and 'estimates ×2' in txt, 'freezes ≥ 1 s / ≥ 3 s in the window, with the screen (an older one left out)')
    check('POST /rest/v1/gc_kv key=leads → 503' in txt, 'failed cloud calls')
    check('2× Send to office — leads' in txt and 'Open list — estimates (button) — worst 4.2 s' in txt, 'dead taps and slow taps')
    check(re.search(r'leads\s+failed 2 \[503 ×2\], no answer in 20 s 1 \(landed later 1\)', txt) is not None and 'still waiting' in txt, 'failed / unconfirmed saves and what still waits')
    check('Demo PM — Project Manager, phone' in txt and 'sign-in / start-up trouble: 1' in txt and 'paint: spinner' in txt, 'sign-in trouble (BOOTWATCH) joined to the person')
    check('🆘 reports: 1' in txt, '🆘 reports in the window only')
    check('old error' not in txt and 'Crew' not in txt, 'rows older than the window are left out')
    leaks = [x for x in ('@demo.test', '901-555-0122', '9015550122', '$4,111', '123-45-6789', '000123456789') if x in txt]
    check(not leaks, 'no e-mail, phone, amount, tax id or bank number printed %s' % (leaks or ''))
    check(scrub('acct 12345678 routing 021000021') .count('[') >= 2 and scrub('4111 1111 1111 1111') == '[number]', 'the scrubber: bank / card numbers')
    check('Nothing reported' in render(build([], 24, now), 24, now), 'an empty dump: "Nothing reported"')
    print(txt if '-v' in sys.argv else '')
    print('selftest: %d failed' % len(fails))
    return 1 if fails else 0


def main():
    ap = argparse.ArgumentParser(description='Read-only evening problem report from a gc_kv JSON dump.')
    ap.add_argument('dump', nargs='?', help='JSON file: a list of gc_kv rows {key, value, updated_at}')
    ap.add_argument('--hours', type=float, default=24, help='look back this many hours (default 24)')
    ap.add_argument('--now', help='the end of the window (ISO time; default now)')
    ap.add_argument('--selftest', action='store_true', help='run the built-in fixture test')
    a, _ = ap.parse_known_args()
    if a.selftest:
        return selftest()
    if not a.dump:
        ap.print_usage()
        return 2
    now = parse_time(a.now) if a.now else datetime.now(timezone.utc)
    print(run(a.dump, int(a.hours) if a.hours == int(a.hours) else a.hours, now))
    return 0


if __name__ == '__main__':
    sys.exit(main())
