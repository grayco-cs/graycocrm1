#!/usr/bin/env python3
# patch BILLROLE: the billing setup door knows the office and a PM by their position on the people list (the sign-in list says only "staff").
import sys, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
def once(f, old, new):
    p = R / f; t = p.read_text(encoding='utf-8')
    if new in t: print(f, 'already patched'); return
    if t.count(old) != 1: sys.exit(f + ': the place to patch was not found once')
    p.write_text(t.replace(old, new), encoding='utf-8'); print(f, 'patched')
L = 'netlify/functions/_lib/billmethods.js'
once(L, "function live(p){ return !!(p && p.id", """/* patch BILLROLE: the same people as mayBill, found by their position (people list); an inactive person, field roles, estimators and marketing stay out */
async function mayBillNow(who){
  if (mayBill(who)) return true;
  if (!who || who.ok === false || who.marketing === true) return false;
  try {
    const OA = require('./office-access.js');
    if (await OA.officeOrAdmin(who)) return true;
    const row = await OA.staffRow(who.email); if (!row || row.active === false || low(row.profile) === 'marketing' || row.mkt_active === true) return false;
    return require('./jobpm.js').pmRole({ email: who.email, role: row.role, prof: row.profile }, await OA.people());
  } catch (e) { return false; }
}
function live(p){ return !!(p && p.id""")
once(L, "async function suggest(body, who){\n  if (!mayBill(who))", "async function suggest(body, who){\n  if (!(await mayBillNow(who)))")
once(L, "module.exports = { D, mayBill, suggest,", "module.exports = { D, mayBill, mayBillNow, suggest,")
once('netlify/functions/billmethods.js', "if (a === 'detect') { if (!BM().mayBill(who))", "if (a === 'detect') { if (!(await BM().mayBillNow(who)))")
