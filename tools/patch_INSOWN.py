#!/usr/bin/env python3
"""patch INSOWN (owner 12/24: the Insurance Project Manager sees only his own claims, as his position says "own"): the Insurance role sees the claims and jobs with his name, and those
nobody has yet; the Senior Insurance PM (position or seat, Admin → Team roles) sees all of them. Narrows only. Idempotent."""
import os, sys
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html'); t = open(P, encoding='utf-8', newline='').read()
# 2. the list: a job whose claim belongs to somebody else is not "no claim yet" (it asked to open a second claim), and a job of somebody else is not offered
b = "&& isInsJob(p) && !/closed|complete|lost|cancel/i.test(s(p.status))"
if 'patch INSOWN: his jobs only' not in t:
    if t.count(b) != 1: sys.exit('INSOWN list: %d' % t.count(b))
    t = t.replace(b, b + " && !raw.some(function(c){ return c && !c.deleted && s(c.projectId) === s(p.id); }) && (!W._gcInsVisible || W._gcInsVisible({}, p)) /* patch INSOWN: his jobs only */"); open(P, 'w', encoding='utf-8', newline='').write(t); print('INSOWN list patched')
if 'patch INSOWN' in t: print('INSOWN already patched'); sys.exit(0)
a = """W._gcInsVisible = function(c, p){
  if (effRole() !== 'Project Manager') return true;
"""
if t.count(a) != 1: sys.exit('INSOWN: %d' % t.count(a))
t = t.replace(a, """/* patch INSOWN: the senior sees every claim; the others their own, and what nobody has */
function insSenior(){
  var m = vasPerson() || me() || {}, st = null; if (/^senior_insurance_pm$/.test(s(m.position)) || /senior/i.test(s(m.role))) return true;
  try { if (!viewAs()) st = W._gcPos && W._gcPos.state(); if (st && st.preset === 'senior_insurance_pm') return true; } catch (e) {}
  try { var h = W._gcLeadRoles && W._gcLeadRoles.holder && W._gcLeadRoles.holder('insurance'); return !!h && ((!!low(h.email) && low(h.email) === low(m.email)) || (!low(h.email) && !!low(h.name) && low(h.name) === low(m.name))); } catch (e) { return false; }
}
var INSS = { at: 0, v: false };
function insAll(){ if (Date.now() - INSS.at > 3000) INSS = { at: Date.now(), v: insSenior() }; return INSS.v; }
W._gcInsVisible = function(c, p){
  if (effRole() === 'Insurance' && !(viewAs() && !vasPerson())) {
    if (insAll()) return true; var own = low((vasPerson() || {}).name || myName()), jobs = p ? [p.pm, p.apm, p.insurancePm].map(low).filter(Boolean) : [];
    return low(c.pm) === own || low(c.owner) === own || jobs.indexOf(own) >= 0 || (!!p && samePM(p)) || (!low(c.pm) && !jobs.length);
  }
  if (effRole() !== 'Project Manager') return true;
""")
open(P, 'w', encoding='utf-8', newline='').write(t); print('INSOWN patched')
