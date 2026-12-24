#!/usr/bin/env python3
"""patch PLANMARK (owner 12/23: "people on bid portal should be able to edit, measure download from portal and bid site"), the CRM side.
index.html: 📂 Manage → 📐 Plans & specs gets ✏️ Mark up on each PDF / picture (window._gcPlanMark, subtakeoff-ui.js): GrayCo's own marks on
the plan, saved apart from every sub's; the file itself never changes. The viewer is /planmeasure.js, the marks are saved by subportal.js
action 'takeoffs'. Idempotent: a second run prints "already patched"."""
import os, sys

PAGE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
MARK = 'patch PLANMARK'
OLD = """        + '<td><button type="button" class="b" data-a="current" data-ref="' + esc(p.fileRef) + '"'"""
NEW = """        + '<td>' + (W._gcPlanMark ? W._gcPlanMark.btn(M.jobId, p) + ' ' : '')   /* patch PLANMARK: GrayCo's own marks on this plan */ + '<button type="button" class="b" data-a="current" data-ref="' + esc(p.fileRef) + '"'"""


def main():
    s = open(PAGE, encoding='utf-8').read()
    if MARK in s:
        print('PLANMARK: already patched'); return
    if s.count(OLD) != 1:
        sys.exit('PLANMARK: the plan row of 📂 Manage was not found exactly once')
    open(PAGE, 'w', encoding='utf-8').write(s.replace(OLD, NEW, 1))
    print('PLANMARK: patched index.html')


if __name__ == '__main__':
    main()
