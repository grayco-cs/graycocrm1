#!/usr/bin/env python3
"""Idempotent patch MAINTMONEY (24 Dec) — the page half: 🛠 Maintenance shows what the server sends this person (netlify/functions/_lib/maint-tab.js decides,
by role). Assistant PM, superintendent, field ("work"): Active plans, Schedule, Priority list; no price, invoice, commission, quote, report or "end the plan".
A PM who makes a new maintenance job is its PM (the server lets him quote only on his own jobs). The same lines in tools/mainttab.js (the tab's copy).
Usage: python3 tools/patch_MAINTMONEY.py [index.html]"""
import os, sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
MARK = '/* patch MAINTMONEY'
TAB = [
    ("function settings(){ return (S.d && S.d.settings) ||", MARK + ": the server says what this person sees */\nfunction work(){ return !!(S.d && S.d.see === 'work'); }\nfunction secs(){ return work() ? SECS.filter(function(x){ return /^(active|sched|pri)$/.test(x[0]); }) : SECS; }\nfunction settings(){ return (S.d && S.d.settings) ||"),
    ("+ signed().length + '</span><span class=\"kpi\">Open prospects: '", "+ signed().length + '</span><span class=\"kpi\"' + (work() ? ' style=\"display:none\"' : '') + '>Open prospects: '"),
    ("  h += '<div class=\"nav\">' + SECS.map(", "  if (!secs().some(function(x){ return x[0] === S.sec; })) S.sec = 'active';\n  h += '<div class=\"nav\">' + secs().map("),
    ("'<span>' + esc(usd(c.price)) + ' / year</span></div>' +", "'<span>' + (work() ? '' : esc(usd(c.price)) + ' / year') + '</span></div>' +"),
    ("'</span><span>Invoice: ' + (inv ? 'period ' + esc(inv.year) + ' ' + esc(usd(inv.amount)) + ' — ' + esc(inv.status) : '—') + '</span>'", "'</span>' + (work() ? '' : '<span>Invoice: ' + (inv ? 'period ' + esc(inv.year) + ' ' + esc(usd(inv.amount)) + ' — ' + esc(inv.status) : '—') + '</span>')"),
    ("🚨 Emergency Ready</button><button class=\"btn\" data-a=\"pcr\">📋 Condition report</button><button class=\"btn\" data-a=\"letter\">📄 Letter</button></div></div>'", "🚨 Emergency Ready</button>' + (work() ? '' : '<button class=\"btn\" data-a=\"pcr\">📋 Condition report</button><button class=\"btn\" data-a=\"letter\">📄 Letter</button>') + '</div></div>'"),
    ("'<div data-reps=\"1\"></div><button class=\"btn\" data-addrep=\"1\" type=\"button\">＋ Add repair found</button><div class=\"mut\">Repairs become a quote to the customer (their ' + tierName(c.tier) + ' discount applied) on ✅ Approvals.</div>'",
     "(work() ? '<div class=\"mut\">Found something to repair? Write it in the update: the PM prices it.</div>' : '<div data-reps=\"1\"></div><button class=\"btn\" data-addrep=\"1\" type=\"button\">＋ Add repair found</button><div class=\"mut\">Repairs become a quote to the customer (their ' + tierName(c.tier) + ' discount applied) on ✅ Approvals.</div>')"),
    ("source: 'Maintenance' }, o);\n", "source: 'Maintenance' }, o);\n  if (!s(p.pm) && S.d && S.d.see === 'own') { var me = W._gcMeNow || {}; if (s(me.name)) { p.pm = s(me.name); if (s(me.email)) p.pmEmail = low(me.email); } }   " + MARK + ": his own job */\n"),
]
X9 = [
    ("  build: function(pid, o){ if (W._gcPlanBuilder)", "  see: function(){ return s(S.d && S.d.see); },   " + MARK + " */\n  build: function(pid, o){ if (W._gcPlanBuilder)"),
    ("MT.contracts = arr(j.contracts); MT.settings = j.settings;", MARK + " */ MT.see = j.see || 'all'; MT.contracts = arr(j.contracts); MT.settings = j.settings;"),
    ("sg.map(function(c){ return c.planName + ' ' + usd(c.price) + '/yr'; })", "sg.map(function(c){ return c.planName + (c.price != null ? ' ' + usd(c.price) + '/yr' : ''); })"),
    ("    if (PBX()) plans = plans.filter(", "    if (PBX() || MT.see === 'work') plans = plans.filter("),
    ("esc(day(c.signedAt)) + ' · ' + esc(usd(c.price)) + ' / year</span>'", "esc(day(c.signedAt)) + (c.price != null ? ' · ' + esc(usd(c.price)) + ' / year' : '') + '</span>'"),
    ("✓ Visit done</button><button type=\"button\" class=\"gcx9-btn l\" data-cancel=\"' + esc(c.id) + '\">End the plan</button></div>'", "✓ Visit done</button>' + (MT.see === 'work' ? '' : '<button type=\"button\" class=\"gcx9-btn l\" data-cancel=\"' + esc(c.id) + '\">End the plan</button>') + '</div>'"),
    ("paint = function(){ paint0(); if (!PBX()) return;", "paint = function(){ paint0(); if (MT.see === 'work') { ['[data-allplans]', '[data-sendq]'].forEach(function(q){ var b = O.body.querySelector(q), r = b && b.closest('.gcx9-row'); if (r) r.remove(); }); if (O.body.parentNode && !O.body.querySelector('.gcx9-plan') && MT.settings) O.body.innerHTML = '<div class=\"gcx9-mut\" style=\"margin:12px 0\">No signed maintenance plan on this job.</div>'; return; } if (!PBX()) return;"),
]


def apply(f, pairs):
    t = open(f, encoding='utf-8').read(); done = 0
    for old, new in pairs:
        if new in t: continue
        n = t.count(old); assert n == 1, ('MAINTMONEY anchor count != 1', f, n, old[:90])
        t = t.replace(old, new); done += 1
    if done: open(f, 'w', encoding='utf-8').write(t)
    print('MAINTMONEY:', os.path.basename(f), 'patched (%d)' % done if done else 'already patched')


apply(p, TAB + X9)
apply(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mainttab.js'), TAB)
