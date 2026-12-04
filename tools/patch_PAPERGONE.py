#!/usr/bin/env python3
"""PAPERGONE (owner 12/4: "clicked Studio Res, clicked delete and this is still up here"): the 📄 Paperwork card leaves the page
when its job is deleted / archived / closed, when another job is open, or when no job page is showing."""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(P, encoding='utf-8').read()
if '/*PAPERGONE*/' in src: print('already patched'); sys.exit(0)
old = """function place(){
  try {
    var pid = openPid(), dash = D.getElementById('_gcJobDash');
    if (dash && dash.getAttribute('data-gcef-pid')) pid = dash.getAttribute('data-gcef-pid');
    if (!pid) return;
    var h = card(pid); if (!h) return;"""
assert src.count(old) == 1, src.count(old)
new = """function gone(pid){ var p = pid && proj(pid); return !p || p.deleted === true || p._deleted === true || p.archived === true || p.tombstoned === true; }
function sweepCards(keep){ /*PAPERGONE*/ try { Array.prototype.forEach.call(D.querySelectorAll('section.gcef[data-gcef]'), function(el){ if (el.getAttribute('data-gcef') !== keep) { if (el.parentNode) el.parentNode.removeChild(el); } }); } catch (x) {} }
function place(){
  try {
    var pid = openPid(), dash = D.getElementById('_gcJobDash');
    if (dash && dash.getAttribute('data-gcef-pid')) pid = dash.getAttribute('data-gcef-pid');
    var onJob = (dash && D.body.contains(dash)) || !!(D.querySelector('main .gc-jobhead') || D.querySelector('.gc-jobhead'));
    if (!pid || !onJob || gone(pid)) { if (pid && gone(pid)) delete HOST[pid]; sweepCards(''); return; }   /* PAPERGONE: no job page / a deleted job → no card */
    sweepCards(pid);
    var h = card(pid); if (!h) return;"""
src = src.replace(old, new)
open(P, 'w', encoding='utf-8').write(src); print('patched')
