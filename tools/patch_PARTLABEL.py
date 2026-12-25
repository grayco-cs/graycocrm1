#!/usr/bin/env python3
"""patch PARTLABEL: owner asked "what does this even mean" about Edit Project → "Add a part".
Plain wording: "Split work to another company", "Billed to", "＋ New Mitigation job". Idempotent."""
import pathlib, sys
p = pathlib.Path(__file__).resolve().parent.parent / 'index.html'
s = p.read_text(encoding='utf-8')
if 'patch PARTLABEL' in s:
    print('already patched'); sys.exit(0)
reps = [
  ("placeholder: 'Bill the part to (contractor)', title: 'Who the new part is billed to',",
   "placeholder: 'Who pays for that work (usually GrayCo Construction)', title: 'Billed to: who the new job bills (patch PARTLABEL)',"),
  ("title: 'A new ' + c.short + ' job for its share of this work, billed to the contractor', style: btn,",
   "title: 'Makes a separate ' + c.short + ' job, linked to this one, for the ' + c.short.toLowerCase() + ' share of the work, so its money and books stay with ' + c.short, style: btn,"),
  ("children: '➕ ' + c.short + ' part' }));",
   "children: '＋ New ' + c.short + ' job' }));"),
  ("e.jsx(Re, { l: 'Add a part', children: e.jsx('div', { 'data-co-editparts': s(job.id),",
   "e.jsx(Re, { l: 'Split work to another company', children: e.jsx('div', { 'data-co-editparts': s(job.id),"),
]
for a, b in reps:
    assert s.count(a) == 1, 'anchor not unique: ' + a[:50]
    s = s.replace(a, b)
# help line + "Billed to" label in front of the input
a = "var kids = [e.jsx('input', { key: 'bill',"
assert s.count(a) == 1
s = s.replace(a, "var kids = [e.jsx('div', { key: 'help', style: { flex: '1 1 100%', font: '12px Inter,Arial,sans-serif', color: '#64748b' }, children: 'Part of this job is mitigation or environmental work? Make a linked job under that company so its money stays separate. Photos are shared.' }), e.jsx('span', { key: 'billl', style: { font: '700 12px Inter,Arial,sans-serif', color: '#334155' }, children: 'Billed to:' }), e.jsx('input', { key: 'bill',")
p.write_text(s, encoding='utf-8')
print('patched')
