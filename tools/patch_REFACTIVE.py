#!/usr/bin/env python3
"""Idempotent patch REFACTIVE (owner 12/24: "The Grayco credit happens once there is a signed contract and the job turns to active project"), the CRM page's
part. The rule itself: netlify/functions/_lib/referral.js. Runs after tools/patch_REFAUTO.py.
1. Admin → 🎁 Referral program: the words and the two choices (signed and active / never by itself).
2. The admins' line about a credit in another step has "Change it"; the referral list says "Hired us", not "Paid".
3. The Playbook sentence, and 📚 Company Documents → Referral Program Terms (still a DRAFT for the lawyer), rebuilt from tools/legal3_docs.py.
A second run prints "already patched". Usage: python3 tools/patch_REFACTIVE.py [repo dir]"""
import html, json, os, re, sys
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here); sys.dont_write_bytecode = True
root = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..')
p = os.path.join(root, 'index.html'); t = open(p, encoding='utf-8').read(); MARK = '/* patch REFACTIVE */'
if MARK in t: print('REFACTIVE: already patched'); sys.exit(0)
def once(a, b):
    global t
    assert t.count(a) == 1, ('REFACTIVE anchor count != 1', t.count(a), a[:90]); t = t.replace(a, b)
once("(the friend\\'s own job, one referrer, the contract amount and a real payment on file); anything else waits", "(the friend\\'s own job, one referrer, new to us, the contract amount on file); anything else waits")
i = t.index("    + '<label>Propose the credit when the referred job…</label><select data-ra=\"trigger\">"); j = t.index('\n', i)
t = t[:i] + "    + '<label>The credit is earned</label><select data-ra=\"trigger\"><option value=\"signed_active\"' + (st.trigger !== 'manual' ? ' selected' : '') + '>When the contract is signed and the job is active</option><option value=\"manual\"' + (st.trigger === 'manual' ? ' selected' : '') + '>Never by itself — admins add credit by hand</option></select>'   " + MARK + t[j:]
once("      else if (t.kind === 'ref_autocredit' && t.ledgerId) o.act =",
     "      else if (t.kind === 'ref_restep' && t.ledgerId) o.act = { l: 'Change it', f: function(){ if (W._gcRef && W._gcRef.restep) W._gcRef.restep(s(t.ledgerId), function(){ storeDone(n, id, true); dirty = true; }); } };\n"
     "      else if (t.kind === 'ref_autocredit' && t.ledgerId) o.act =")
once("W._gcRef = { takeBack: takeBack,",
     "function restep(id, done){ return api('?act=restep', { ledgerId: id }).then(function(j){ toast(j.message || 'Changed.'); if (done) done(); load(true); }, function(e){ toast(e.message, true); }); }\n"
     "W._gcRef = { takeBack: takeBack, restep: restep,")
once("paid: 'Paid — credit waiting for approval'", "paid: 'Hired us — credit waiting for approval'")
once("When the referred job takes its first payment the CRM puts <b>$100–$1,000 of GrayCo credit<\\/b> on ✅ Approvals; approved → it goes on the member's ONE balance.",
     "When the referred job has a signed contract and is an active project, <b>$100–$1,000 of GrayCo credit<\\/b> goes on the member's ONE balance by itself; when something is not certain it waits on ✅ Approvals with the reason.")
# the terms: the same renderer as tools/patch_LEGAL3.py
import legal3_docs as L3
src = open(os.path.join(here, 'patch_LEGAL3.py'), encoding='utf-8').read()
a = src.index('def inline(t):'); b = src.index('calls = []', a); ns = {'html': html, 're': re, 'json': json, 'L3': L3}; exec(src[a:b], ns)
d = next(x for x in L3.DOCS if x['id'] == 'referral_terms')
i = t.index('add({ id: "referral_terms",'); j = t.index('\n', i); old = t[i:j]
k = old.index(', flags: '); assert old.endswith(' });')
t = t[:i] + old[:k] + ', flags: ' + ns['esc_js'](d['flags']) + ', body: ' + ns['esc_js'](ns['render'](d)) + ' });' + t[j:]
open(p, 'w', encoding='utf-8').write(t); print('REFACTIVE: patched index.html')
