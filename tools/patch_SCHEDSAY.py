#!/usr/bin/env python3
"""patch SCHEDSAY: the empty Schedule tab of a job said the schedule "is built when the contract is signed", also on a job already signed.
What really happens: signing puts a "🗓 Draft schedule" card on ✅ Approvals; its tasks land here when it is approved. The line now says that. Idempotent."""
import pathlib
p = pathlib.Path(__file__).resolve().parent.parent / 'index.html'; s = p.read_text(encoding='utf-8')
OLD = "No schedule yet. It is built from the job type\\'s template when the contract is signed in the portal, or import one (📥 Import Excel/CSV) / add items."
NEW = "No schedule yet. When the customer signs, a “🗓 Draft schedule” card waits in ✅ Approvals; approve it and the job type\\'s usual tasks land here. Or import one (📥 Import Excel/CSV) / add items."
if NEW in s: print('already patched')
else:
    assert s.count(OLD) == 1; p.write_text(s.replace(OLD, NEW), encoding='utf-8'); print('patched')
