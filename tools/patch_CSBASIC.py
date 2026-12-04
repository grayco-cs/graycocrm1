#!/usr/bin/env python3
"""CSBASIC (owner 12/4: "right now it's kind of for insurance jobs only, make it fairly basic questions not specific to types of jobs").
The call script's standard questions become general for every kind of job (no water / fire / mold wording). The by-job-type
list stays as optional extras. The closing drops the water-valve line. Only the STANDARD text changes; an admin's own saved
edits (✏ Edit) are kept. Idempotent; each anchor asserted exactly once."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf-8').read()
if 'patch CSBASIC' in s:
    print('CSBASIC: already patched'); sys.exit(0)
E = [
 ("    o.need = 'What happened, or what do you need done? (please text photos to the GrayCo number)'; return o; })(),",
  "    o.need = 'What happened, or what do you need done? (please text photos to the GrayCo number)';\n"
  "    /* patch CSBASIC (owner 12/4): basic questions for every kind of job, not insurance- or damage-specific */\n"
  "    o.address = 'What is the address of the project?';\n"
  "    o.need = 'What do you need done? (you can text photos to the GrayCo number)';\n"
  "    o.emergency = 'Is this an emergency, or can it wait for a regular appointment?';\n"
  "    o.insurance = 'Is insurance involved? If yes: which company, and is there a claim number? (internal only, never say what insurance will cover)';\n"
  "    return o; })(),"),
 ("'<h3>2b. Ask these — by job type</h3>", "'<h3>2b. Extra questions if needed (optional)</h3>"),
 ("If water is coming in and it is safe, shut off the main water valve. Thank you for calling GrayCo!'\n};\n/* a saved script",
  "Thank you for calling GrayCo!'\n};\n/* a saved script"),
]
for a, b in E:
    c = s.count(a)
    assert c == 1, ('anchor count', c, a[:60])
    s = s.replace(a, b)
open(p, 'w', encoding='utf-8').write(s)
print('CSBASIC: patched')
