#!/usr/bin/env python3
"""patch HELDREASSIGN (owner 12/15: "accidentally assigned Biffle and I meant me — if it's after 5 that won't text them right, and don't let
the text go through if so"). A "lead assigned to you" text held for staff quiet hours (6 PM–7 AM) goes at 7 AM ONLY if that person is
still on the lead (its PM / estimator / APM / second person) — a lead given to someone else overnight drops the held text (it is logged
as dropped, nothing is sent). A lead that cannot be found keeps the old behavior. Idempotent. netlify/functions/_lib/smsalert.js"""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = os.path.join(ROOT, 'netlify/functions/_lib/smsalert.js'); src = open(p, encoding='utf-8').read(); out = src
PAIRS = [
 ("from: (o.type === 'lead' || o.lsa) ? 'lead' : 'alert', sq: o.sqOnly ? true : undefined, ",
  "from: (o.type === 'lead' || o.lsa) ? 'lead' : 'alert', sq: o.sqOnly ? true : undefined, asgLead: o.type === 'assigned' && s(o.leadId) ? s(o.leadId) : undefined /* HELDREASSIGN */, ",
  'asgLead: o.type'),
 ("  for (const e of Object.keys(held)) {\n",
  "  for (const e of Object.keys(held)) {\n"
  "    /* HELDREASSIGN: a held \"assigned to you\" text goes only to someone still on that lead */\n"
  "    try { const keep = []; for (const x of arr(held[e])) { const lid = x && (x.asgLead || (x.kind === 'assigned' && x.lsa && x.lsa.staffEmail && s(x.lsa.leadId)) || ''); if (!lid || (await _D.onLead(lid, e, pp)) !== false) keep.push(x);   /* texts held before this release carry lsa.leadId */ else out.dropped = (out.dropped || 0) + 1; } held[e] = keep; } catch (er) {}\n"
  "    if (!arr(held[e]).length) continue;\n",
  'HELDREASSIGN: a held'),
 ("  inboxAll: async () => {",
  "  /* HELDREASSIGN: is this person still on the lead? true / false; null = the lead is not found (the text goes as before) */\n"
  "  onLead: async (id, email, pp) => { try { id = s(id); email = low(email); const crm = /^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id, ii = /^LEADIN-/.test(id) ? 'LI-' + id.slice(7) : id;\n"
  "    const d = await core().kvRead(['leads']); const l = arr(d && d.leads).find(x => x && (s(x.id) === crm || s(x.id) === id || (s(x.inboxId) && (s(x.inboxId) === id || s(x.inboxId) === ii))));\n"
  "    const y = l ? null : arr(await _D.kvGet('gc_lead_inbox')).find(x => x && (s(x.id) === ii || s(x.id) === id)); const r = l || y; if (!r) return null;\n"
  "    const byName = {}; staffList(pp || {}).forEach(x => { if (x && x.name) byName[low(x.name)] = low(x.email); });\n"
  "    const em = [r.pmEmail, r.estimatorEmail, r.apmEmail, r.assigneeEmail, r.assignedToEmail].map(low).filter(Boolean);\n"
  "    [r.pm, r.estimator, r.apm, r.assignee, r.assignedTo].forEach(n => { const e2 = byName[low(n)]; if (e2) em.push(e2); });\n"
  "    try { require('./lead-roles.js').coList(r).forEach(c => { if (c && c.email) em.push(low(c.email)); }); } catch (e) {}\n"
  "    return em.indexOf(email) > -1; } catch (e) { return null; } },\n"
  "  inboxAll: async () => {",
  'onLead: async (id, email, pp)'),
]
for a, b, mark in PAIRS:
    if mark in out: continue
    assert out.count(a) == 1, 'HELDREASSIGN anchor %r: %d' % (a[:50], out.count(a))
    out = out.replace(a, b, 1)
if out != src: open(p, 'w', encoding='utf-8').write(out); print('patched')
else: print('already patched')
