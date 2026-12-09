#!/usr/bin/env python3
"""Idempotent patch SUBSCOPE (owner 12/9): "when I'm assigning jobs to subs for their portal have where I can click entire job, their
trades, or single line items for their scopes by trades they will do" — and (same day): "Sometimes subs send invoices and I didn't mark
them on the job yet for their portal so it doesn't show on the portals. If that's the case that's a real invoice mark them on the job and
put in portal and receive the invoice match by address or po. If I add them in Schedule and take that invoice we got emailed or posted
from portal without a job and categorize it correctly in the right spot".

index.html (each anchor asserted once; a 2nd run prints "already patched"):
  1. 👷 ➕ Add a sub to this job: the scope picker (Entire job / Their trades / Pick line items) under the Trade box; Add saves it.
  2. the 👷 Subs & portal card of each tied sub: "📋 Portal scope: …" + ✎ Change scope (+ the waiting-invoice prompt for that sub).
  3. the sub's profile → ➕ Add to a job: the picker once a job is picked; 🏗 Jobs rows: 📋 Scope.
  4. the job's desk row (👷 Subs & portal messages): "<Sub> has N unplaced invoice(s) — attach to this job?" ✓ / ✗.
  5. the sub-portal invoice filing: the same invoice already booked from e-mail is not booked twice (a line on the job instead).
  6. tools/subscope_tail.js appended as <script id="gc-patch-subscope"> (a newer tail replaces the old one).
Functions: _lib/subscope.js (new: what the sub sees), portal-access.js p-job → job.assigned, _lib/subinv.js (exact PO / exact street
address while the sub is not on the job → booked + si.assignSub), _lib/shipto.js exports ours(). portal-app.js: the "📋 Your part of
this job" card. Usage: python3 tools/patch_SUBSCOPE.py [repo-root]"""
import sys, os
ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
HERE = os.path.join(ROOT, 'tools')

def patch(rel, pairs, marker):
    p = os.path.join(ROOT, rel); t = open(p, encoding='utf-8').read()
    if marker in t:
        print('SUBSCOPE:', rel, 'already patched'); return t, False
    for old, new in pairs:
        n = t.count(old); assert n == 1, ('SUBSCOPE anchor', rel, n, old[:120])
        t = t.replace(old, new)
    assert marker in t, ('SUBSCOPE marker missing after patch', rel)
    open(p, 'w', encoding='utf-8').write(t); print('SUBSCOPE:', rel, 'patched'); return t, True

# ── index.html ──
IDX = [
 # 1. the add sheet: the picker host + mount
 ("""<label class="gcsub-fld">Trade<input class="gcsub-inp" id="as-trade"></label><button type="button" class="gcsub-btn g" id="as-go">Add</button>';""",
  """<label class="gcsub-fld">Trade<input class="gcsub-inp" id="as-trade"></label><div id="gcss-add-host"></div><button type="button" class="gcsub-btn g" id="as-go">Add</button>';
  try { if (window._gcSubScope) window._gcSubScope.mountAdd(sh.body, pid); } catch (e) {}   /* patch SUBSCOPE: their scope on this job */"""),
 ("""res0 = window._gcSubJobs.applyAdd(q, sb, tr0, { via: 'job subs sheet', by: me() }); try { if (window._gcSubCo) window._gcSubCo.rowContact(q, sb, sh.body); } catch (e) {} return; }""",
  """res0 = window._gcSubJobs.applyAdd(q, sb, tr0, { via: 'job subs sheet', by: me() }); try { if (window._gcSubCo) window._gcSubCo.rowContact(q, sb, sh.body); } catch (e) {} try { if (window._gcSubScope) window._gcSubScope.applyFromHost(q, sb, sh.body); } catch (e) {} /* patch SUBSCOPE */ return; }"""),
 # 2. the hub card
 ("""      h += '<label class="gcsub-chk"><input type="checkbox" data-act="custok"'""",
  """      try { if (window._gcSubScope) h += window._gcSubScope.cardHtml(pid, r, sb); } catch (e) {}   /* patch SUBSCOPE: 📋 Portal scope */
      h += '<label class="gcsub-chk"><input type="checkbox" data-act="custok"'"""),
 # 3. the sub's profile
 ("""res = applyAdd(q, sb, trade, o); })""",
  """res = applyAdd(q, sb, trade, o); try { if (o.scope && W._gcSubScope) W._gcSubScope.apply(q, sb, o.scope, o.by); } catch (e) {} /* patch SUBSCOPE */ })"""),
 ("""<div id="gcsj-list"></div><div class="gcsj-cta">""", """<div id="gcsj-list"></div><div id="gcss-host"></div><div class="gcsj-cta">"""),
 ("""list.addEventListener('click', function(e){ var b = e.target.closest('[data-pid]'); if (!b || b.disabled) return; chosen = b.getAttribute('data-pid'); paint(); });""",
  """list.addEventListener('click', function(e){ var b = e.target.closest('[data-pid]'); if (!b || b.disabled) return; chosen = b.getAttribute('data-pid'); paint(); try { if (W._gcSubScope) W._gcSubScope.mountPick(sh.body, chosen, subId); } catch (x) {} /* patch SUBSCOPE */ });"""),
 ("""addToJob(chosen, subId, sh.body.querySelector('#gcsj-trade').value, { via: 'sub profile' })""",
  """addToJob(chosen, subId, sh.body.querySelector('#gcsj-trade').value, { via: 'sub profile', scope: W._gcSubScope ? W._gcSubScope.pickValue(sh.body) : null })"""),
 ("""(staff ? '<button type="button" class="gcsj-btn r" data-gcsj="remove" data-pid="' + esc(j.pid) + '">Remove from job</button>' : '') + '</div>';""",
  """(staff && W._gcSubScope ? W._gcSubScope.profileBtn(j.pid, id) : '') + (staff ? '<button type="button" class="gcsj-btn r" data-gcsj="remove" data-pid="' + esc(j.pid) + '">Remove from job</button>' : '') + '</div>';   /* patch SUBSCOPE: 📋 Scope */"""),
 # 4. the job's desk row
 ("""(noContact ? '<span class="gcsub-warn">Add an e-mail or mobile number to give this customer a portal login</span>' : '');""",
  """(noContact ? '<span class="gcsub-warn">Add an e-mail or mobile number to give this customer a portal login</span>' : '') + (window._gcSubScope ? window._gcSubScope.promptHtml(p.id) : '');   /* patch SUBSCOPE: waiting sub invoices */"""),
 # 5. portal invoice = an e-mailed one already booked → not twice
 ("""    if (invs.length) await addToList('invs', invs, '_setInvoices');""",
  """    try { if (invs.length && window._gcSubScope && window._gcSubScope.dropDupInvs) invs = window._gcSubScope.dropDupInvs(invs, onProj, activity); } catch (_dd) {}   /* patch SUBSCOPE: never booked twice */
    if (invs.length) await addToList('invs', invs, '_setInvoices');"""),
]
TAIL = open(os.path.join(HERE, 'subscope_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in TAIL.lower() and '__GC_PATCH_SUBSCOPE__' in TAIL
OPEN = '<script id="gc-patch-subscope">\n'
ip = os.path.join(ROOT, 'index.html'); src = open(ip, encoding='utf-8').read()
if '/* patch SUBSCOPE' not in src.split(OPEN)[0]:
    for old, new in IDX:
        n = src.count(old); assert n == 1, ('SUBSCOPE index anchor', n, old[:120])
        src = src.replace(old, new)
    changed = True
else:
    changed = False
if OPEN in src:
    a = src.index(OPEN) + len(OPEN); b = src.index('\n</script>', a)
    if src[a:b] != TAIL: src = src[:a] + TAIL + src[b:]; changed = True
else:
    src = src.rstrip('\n') + '\n' + OPEN + TAIL + '\n</script>\n'; changed = True
if changed:
    open(ip, 'w', encoding='utf-8').write(src); print('SUBSCOPE: index.html patched')
else:
    print('SUBSCOPE: index.html already patched')

# ── functions ──
BLK = open(os.path.join(HERE, 'subscope_subinv_block.js'), encoding='utf-8').read().rstrip('\n')
FNB = open(os.path.join(HERE, 'subscope_subinv_fn.js'), encoding='utf-8').read().rstrip('\n')
patch('netlify/functions/_lib/subinv.js', [
    ("  return { v: 1, route: route, why: why, src: src,", BLK + "\n  return { v: 1, assignSub: assignSub, route: route, why: why, src: src,"),
    ("function AJ(){ return require('./acctjob.js'); }   /* patch ACCTJOB */", FNB + "\nfunction AJ(){ return require('./acctjob.js'); }   /* patch ACCTJOB */"),
    ("ownInvoice, clientDup, sameSub, normName, pmJob };", "ownInvoice, clientDup, sameSub, normName, pmJob, exactJob };   /* patch SUBSCOPE: + exactJob */"),
], 'patch SUBSCOPE')
patch('netlify/functions/_lib/shipto.js', [
    ("module.exports = { candidates, bestJob, template, vendorKey, zipOf, labelsIn };", "module.exports = { candidates, bestJob, template, vendorKey, zipOf, labelsIn, ours };   /* patch SUBSCOPE: + ours (GrayCo's own addresses) */"),
], 'patch SUBSCOPE')
patch('netlify/functions/portal-access.js', [
    ("    lien: { required: sub.lien === true || p.lienRequired === true },",
     "    assigned: SSC().view(arr(p.subs).filter(function(x){ return rowIsSub(x, sub); }), p),   /* patch SUBSCOPE: the sub's OWN scope lines (no GrayCo prices) or null */\n    lien: { required: sub.lien === true || p.lienRequired === true },"),
    ("function SS(){ return require('./_lib/subsafe.js'); }", "function SS(){ return require('./_lib/subsafe.js'); }\nfunction SSC(){ return require('./_lib/subscope.js'); }   /* patch SUBSCOPE */"),
], 'patch SUBSCOPE')
CARD = r"""/* patch SUBSCOPE (owner 12/9): what GrayCo assigned this sub on the job — Entire job, or their lines grouped by trade (words, qty, unit;
   never GrayCo's prices; the only amount is the sub's own agreed bid when there is one) */
function assignedCard(a){
  var kids = [h('div', { class: 'row' }, [h('h2', { text: '📋 ' + t('asTitle') }), pill(a.mode === 'job' ? t('asJob') : t('asPart'), 'ok')]),
    h('div', { class: 'muted', text: (a.mode === 'job' ? t('asJobTxt') : t('asPartTxt', { n: a.count, t: a.groups.length })) + (a.updated ? ' · ' + dt(a.updated) : '') })];
  (a.groups || []).forEach(function(g){ kids.push(h('div', { class: 'box', 'data-as-trade': g.trade }, [h('b', { text: g.trade })].concat(g.lines.map(function(l){ var q = [l.qty === '' || l.qty == null ? '' : String(l.qty), l.unit].filter(Boolean).join(' '); return h('div', { class: 'as-line' }, [h('span', { text: '• ' + l.desc }), q ? h('span', { class: 'muted', text: ' — ' + q }) : null]); })))); });
  if (a.price) kids.push(h('div', { class: 'row total' }, [h('span', { class: 'muted', text: t('asPrice') }), h('b', { text: usd(a.price) })]));
  var c = card(null, kids, 'scope'); c.setAttribute('data-assigned', a.mode); return c;
}
function scopePane(wide){"""
patch('portal-app.js', [
    ("function scopePane(wide){", CARD),
    ("  var out = JOB.scopes.length ? JOB.scopes.map(scopeCard) : [card(t('scope'), [h('div', { class: 'empty', text: t('noScope') })])];",
     "  var out = JOB.scopes.length ? JOB.scopes.map(scopeCard) : [card(t('scope'), [h('div', { class: 'empty', text: t('noScope') })])];\n  if (JOB.assigned) out.unshift(assignedCard(JOB.assigned));   /* patch SUBSCOPE */"),
    ("chChanged: 'Changed',", "chChanged: 'Changed', asTitle: 'Your part of this job', asJob: 'Entire job', asPart: 'Your scope', asJobTxt: 'GrayCo assigned you the entire job.', asPartTxt: '{n} line items in {t} trade(s) — only these are yours on this job.', asPrice: 'Your agreed price (your bid)',"),
    ("chChanged: 'Cambiado',", "chChanged: 'Cambiado', asTitle: 'Su parte de este trabajo', asJob: 'Trabajo completo', asPart: 'Su alcance', asJobTxt: 'GrayCo le asignó el trabajo completo.', asPartTxt: '{n} partidas en {t} oficio(s) — solo estas son suyas en este trabajo.', asPrice: 'Su precio acordado (su oferta)',"),
], 'patch SUBSCOPE')
