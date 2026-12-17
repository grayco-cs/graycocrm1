#!/usr/bin/env python3
"""patch PREBIDCAL — every open bid's pre-bid / site walk on the company Schedule (owner 12/17, a lead's 📐 Plan room details:
"Does this mandatory meeting show in our schedule? It should.").

  python3 tools/patch_PREBIDCAL.py [index.html]

Before: the Schedule's derived pre-bid rows (patch PREBIDSCHED) were Priority 10 only (P10SCHED), the personal lists (patch
SCHEDFREEZE, window._gcBidDates) only for the people on the lead, and the server's rows (_lib/prebid.js) only for the PM / estimator /
Owner 2 seat — so a mandatory pre-bid on a lead nobody is on yet (no auto-assignment any more) was on nobody's schedule.

After (DERIVED, never saved — the date moves → the row moves; the lead closes → gone; a real entry for the same lead + day → once):
  · 👁 Everything (the company view): every open lead's MANDATORY pre-bid, red with "⚠ MANDATORY" (below Priority 10 an optional
    pre-bid stays off, the owner's 12/14 rule — PREBIDCAL2);
  · 👤 My Schedule of an admin / owner (by role, never a name): + the MANDATORY pre-bids of leads nobody is on (P10SCHED otherwise:
    a below-10 optional pre-bid stays off the owners' own schedule);
  · the personal "My schedule" lists (_gcBidDates: Field, the Desk card, Home): the same for an admin; an estimator sees only the
    commercial leads he is on (never a residential one);
  · the 📅 Schedule to Phone feed: netlify/functions/_lib/prebidcal.js (same rules, server side).
No timer, no cloud call, no text / e-mail, no customer / sub. Every step has its own marker; a re-run prints "already patched".
The tools/*.js copies (prebidsched_tail.js, schedfreeze_bid.js) get the same edits where their text matches.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
M = '/*PREBIDCAL*/'

# ── PREBIDSCHED (the Schedule page's derived rows) ──
PS = [
  ('/* ── the derived rows ── */\nvar MEMO =',
   '/* ' + 'PREBIDCAL: the people on a lead; nobody on it → the owners (by role) get its MANDATORY pre-bid */\n'
   'function onLead(l){ return [l.pm, l.estimator, l.assignedTo, l.salesRep, l.owner].map(s).filter(Boolean); }\n'
   'function nobodyOn(l){ return !onLead(l).length && ![l.pmEmail, l.estimatorEmail, l.assignedToEmail].some(function(v){ return !!s(v); }); }\n'
   '/* ── the derived rows ── */\nvar MEMO =',
   'function nobodyOn(l)'),
  ('  if (p === 10) {\n    var dd = split(l.bidDue || l.bidDueDate);',
   '  if (m && m.at && !(p === 10 || answeredLead(l, m))) coRow(l, m, p, lid, name, out);   ' + M + '\n'
   '  if (p === 10) {\n    var dd = split(l.bidDue || l.bidDueDate);',
   'coRow(l, m, p, lid, name, out);'),
  ('function rowKey(r){',
   '/* ' + 'PREBIDCAL: below Priority 10 — the company row (👁 Everything; an owner\'s My Schedule when MANDATORY and nobody is on the lead) */\n'
   'function coRow(l, m, p, lid, name, out){\n'
   '  var d = split(m.at); if (!d) return;\n'
   '  var mand = m.mandatory === true, nob = nobodyOn(l);\n'
   '  if (!mand) return;   /' + '*PREBIDCAL2: below 10, MANDATORY only (owner 12/14 rule for the rest)*' + '/\n'
   '  out.push(base({ id: \'PBS_\' + lid + \'_prebid\', key: \'lead:\' + lid, leadId: s(l.id), bidJobId: \'\', date: d.date, time: d.time,\n'
   '    title: \'Pre-bid: \' + name, address: clip(s(m.where) || addrOf(l), 240), mandatory: mand, _gcMand: mand, _gcRecMand: mand, _gcPrio: p,\n'
   '    _gcMandState: s(m.mandState) || (mand ? \'mandatory\' : \'unknown\'), _gcSays: s(m.says), _gcSaysFrom: s(m.saysFrom),\n'
   '    notes: (mand ? \'⚠ MANDATORY pre-bid meeting\' : \'Pre-bid meeting\') + (s(m.where) ? \' — \' + clip(m.where, 160) : \'\') + (nob ? \' · nobody on the lead yet\' : \'\'),\n'
   '    _gcKind: \'prebid\', _gcCo: true, _gcNobody: nob, _gcOn: onLead(l).join(\', \'), _gcBoth: false,\n'
   '    _gcColor: mand ? \'#dc2626\' : \'#cbd5e1\', _gcBg: mand ? \'#fef2f2\' : \'#ffffff\' }));\n'
   '}\n'
   '/* the rows an owner\'s own schedule takes: everything but the optional / assigned company rows */\n'
   'function ownerSet(D){ return arr(D).filter(function(r){ return !r._gcCo || (r._gcMand && r._gcNobody); }); }\n'
   'function tabSet(U, who, sched){ var D = refresh(sched); return U === \'all\' ? D : (U === \'mine\' && isOwner(who)) ? ownerSet(D) : []; }\n'
   'function rowKey(r){',
   'function tabSet(U, who, sched)'),
  ("  return rows.map(function(r){ return Object.assign({}, r, { assignee: U === 'mine' ? s(who) : both, _gcOwners: both }); });",
   "  return rows.map(function(r){ return Object.assign({}, r, { assignee: U === 'mine' ? s(who) : (r._gcCo ? (s(r._gcOn) || 'Nobody yet — ' + both) : both), _gcOwners: both }); });   " + M,
   "(r._gcCo ? (s(r._gcOn) || 'Nobody yet"),
  ('  if (!show(U, who)) return list;\n  var D = refresh(sched), keys = {};',
   '  if (!show(U, who)) return list;\n  var D = tabSet(U, who, sched), keys = {};   ' + M,
   '  var D = tabSet(U, who, sched), keys = {};   ' + M),
  ('    var D = refresh(sched), keys = {};\n    D.forEach(function(r){ keys[r.key] = 1; });\n    var hid =',
   '    var D = tabSet(U, who, sched), keys = {};   ' + M + '\n    D.forEach(function(r){ keys[r.key] = 1; });\n    var hid =',
   '    var D = tabSet(U, who, sched), keys = {};   ' + M + '\n    D.forEach('),
  ('  rows: function(sched){ return refresh(sched === undefined ? MEMO.sched : sched).slice(); },',
   '  rows: function(sched){ return ownerSet(refresh(sched === undefined ? MEMO.sched : sched)); },   ' + M + ' // an owner\'s own set (Home)\n'
   '  allRows: function(sched){ return refresh(sched === undefined ? MEMO.sched : sched).slice(); },',
   '  allRows: function(sched)'),
  ('years: function(list){ var y = {}; arr(list).forEach(',
   'years: function(list){ var y = {}; arr(list).concat(MEMO.rows || []).forEach(',
   'arr(list).concat(MEMO.rows || []).forEach('),
  ("  kids.push(pill(e, 'both', '👥 Both owners',",
   "  if (r._gcCo) kids.push(pill(e, 'co', r._gcNobody ? '👤 Nobody on it yet' : '🏢 ' + clip(r._gcOn, 40), sty(PILL + ';background:#f8fafc;color:#475569;border:1px solid #e2e8f0'), r._gcNobody ? 'Nobody is on this lead yet — on the admins’ schedules' + (r._gcMand ? ' (mandatory)' : '') : 'On the lead: ' + r._gcOn));   " + M + "\n"
   "  else kids.push(pill(e, 'both', '👥 Both owners',",
   "if (r._gcCo) kids.push(pill(e, 'co',"),
  ("  var mand = m.mandatory === true, nob = nobodyOn(l);\n  out.push(base({",
   "  var mand = m.mandatory === true, nob = nobodyOn(l);\n  if (!mand) return;   /" + "*PREBIDCAL2: below 10, MANDATORY only (owner 12/14 rule for the rest)*" + "/\n  out.push(base({",
   'PREBIDCAL2: below 10'),
]

# ── SCHEDFREEZE (window._gcBidDates: the personal "My schedule" lists) ──
SF = [
  ("/* list({ name, all, from, to, sched })",
   "/* " + "PREBIDCAL: nobody on the lead → an admin's personal list gets its MANDATORY pre-bid (by role, never a name);\n"
   "   an estimator sees only the commercial leads he is on (never a residential one) */\n"
   "function userByName(n){ n = low(n); return arr(C().users).filter(function(u){ return u && u.active !== false && low(u.name) === n; })[0] || null; }\n"
   "function adminName(n){ try { var P = W._gcPrebidSched; if (P && P.isOwner) return !!P.isOwner(n); } catch (e) {} var u = userByName(n); return !!u && (/^(admin|owner)$/i.test(s(u.role)) || low(u.payType) === 'owner'); }\n"
   "function estOnly(n){ var u = userByName(n); return !!u && /estimat/i.test(s(u.role)) && !/admin|owner|manager/i.test(s(u.role)); }\n"
   "function commercialLead(l){ var k = s(l.leadKind) + ' ' + s(l.type) + ' ' + s(l.projectType); return /commercial|industrial|government|municipal/i.test(k) || (!/residential/i.test(k) && /buildingconnected|planhub|plan ?room|bid portal/i.test(s(l.source))); }\n"
   "function nobodyOn(l){ return ![l.pm, l.estimator, l.assignedTo, l.salesRep, l.owner, l.pmEmail, l.estimatorEmail].some(function(v){ return !!s(v); }); }\n"
   "/* list({ name, all, from, to, sched })",
   "function commercialLead(l)"),
  ("      if (!open(l) || !(o.all || mine(l, n)) ||",
   "      var fb = !o.all && !mine(l, n) && !!n && open(l) && nobodyOn(l) && adminName(n);   " + M + "\n"
   "      if (!o.all && !fb && estOnly(n) && !commercialLead(l)) return;   " + M + "\n"
   "      if (!open(l) || !(o.all || mine(l, n) || fb) ||",
   "mine(l, n) || fb) ||"),
  ("      datesOf(l).forEach(function(x){\n",
   "      datesOf(l).forEach(function(x){\n        if (fb && !(x.kind === 'prebid' && x.mand)) return;   " + M + "\n",
   "if (fb && !(x.kind === 'prebid' && x.mand)) return;"),
  ("out.push({ kind: 'prebid', w: pb, title:",
   "out.push({ kind: 'prebid', mand: mand, w: pb, title:",
   "kind: 'prebid', mand: mand,"),
]

def apply(seg, reps, label, strict=True):
    done = 0
    for old, new, mark in reps:
        if mark in seg:
            continue
        n = seg.count(old)
        if n != 1:
            if strict:
                raise SystemExit('PREBIDCAL: %s — %r found %d times' % (label, old[:70], n))
            continue
        seg = seg.replace(old, new); done += 1
    return seg, done

def section(src, tag):
    a = src.index(tag) + len(tag); b = src.index('\n</script>', a)
    return a, b

src = open(path, encoding='utf-8').read()
orig = src
for tag, reps, label in (('<script id="gc-patch-prebidsched">\n', PS, 'PREBIDSCHED'), ('<script id="gc-patch-schedfreeze">\n', SF, 'SCHEDFREEZE')):
    assert src.count(tag) == 1, (label, src.count(tag))
    a, b = section(src, tag)
    seg, _ = apply(src[a:b], reps, label)
    src = src[:a] + seg + src[b:]

# the tools copies: the same edits where their text matches
for fn, reps in (('prebidsched_tail.js', PS), ('schedfreeze_bid.js', SF)):
    p = os.path.join(HERE, fn)
    if not os.path.exists(p):
        continue
    t = open(p, encoding='utf-8').read()
    try:
        t2, n = apply(t, reps, fn)   # all or nothing: a copy that has drifted from the page is left as it is
    except SystemExit:
        print('  %s: text differs from the page — left as it is' % fn); continue
    if t2 != t:
        open(p, 'w', encoding='utf-8').write(t2)
        print('  %s: %d edit(s)' % (fn, n))

if src == orig:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src)
print('PREBIDCAL ok')
