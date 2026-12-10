#!/usr/bin/env python3
"""Idempotent patch PORTALKIND (owner 12/10: "insurance claim tab is only on insurance jobs roofing jobs that are marked insurance
etc, some roofing in cash non insurance"). The CRM's "🛡 Claim step" bar and "👁 What the customer sees" (index.html block
gc-patch-claimhelp) use the SAME rule as the portal server (netlify/functions/_lib/claimhelp.js insuranceType):
a job is insurance only when it is MARKED that way — isInsurance set by a person (the automatic word-guess tag,
insuranceTaggedBy 'auto', alone is not), an insurance / restoration / mitigation job type, a claim number or the customer's
insurance company on the job, a claim record, or a GrayCo Mitigation job. Roofing alone, "storm", "hail" or "claim" words never.
Usage: python3 tools/patch_PORTALKIND.py [index.html]"""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(P, encoding='utf-8').read()
MARK = 'patch PORTALKIND'
if MARK in src:
    print('PORTALKIND: already patched'); sys.exit(0)
OLD_RULE = """var INS_TYPE = /insurance|restoration|mitigation|water\\s*damage|fire\\s*damage|smoke\\s*damage|storm\\s*damage|flood|mold\\s*remediation|\\bclaim\\b/i;
function hasClaim(p){ try { var l = W._gcClaims && typeof W._gcClaims.list === 'function' ? W._gcClaims.list() : []; return arr(l).some(function(c){ return c.deleted !== true && String(c.projectId) === String(p.id); }); } catch (e) { return false; } }
function insuranceType(p){
  if (!p) return false;
  if (p.isInsurance === true) return true;
  if (p.isInsurance === false) return false;
  if (INS_TYPE.test([p.type, p.jobType, p.jobTypeLabel].filter(function(v){ return typeof v === 'string'; }).join(' '))) return true;
  return hasClaim(p);   /* a bare claim number does not make an insurance job (patch INSP rule) */
}"""
NEW_RULE = """/* patch PORTALKIND (owner 12/10): the portal server's rule (_lib/claimhelp.js insuranceType) — insurance only when MARKED:
   isInsurance set by a person (not the automatic word-guess tag alone), an insurance / restoration / mitigation type, a claim number
   or the customer's insurance company on the job, a claim record, or a GrayCo Mitigation job. Roofing alone never. */
var INS_TYPE = /insurance|restoration|mitigation|water\\s*(damage|loss|extraction)|fire\\s*(damage|loss)|smoke\\s*damage|flood|mold\\s*remediation/i;
var INS_CLAIM_KEYS = ['claimNumber', 'claimNo', 'claimNum', 'claim_number', 'insClaimNumber', 'insuranceClaimNumber'];
var INS_CARRIER_KEYS = ['insCarrier', 'carrier', 'insurer', 'insuranceCompany', 'insuranceCarrier', 'insCompany', 'insuranceCo', 'carrierName'];
function hasClaim(p){ try { var l = W._gcClaims && typeof W._gcClaims.list === 'function' ? W._gcClaims.list() : []; return arr(l).some(function(c){ return c.deleted !== true && String(c.projectId) === String(p.id); }); } catch (e) { return false; } }
function insMarks(p){
  if (INS_TYPE.test([p.type, p.jobType, p.jobTypeLabel, p.jobKind].filter(function(v){ return typeof v === 'string'; }).join(' '))) return true;
  if (INS_CLAIM_KEYS.some(function(k){ return s(p[k]).length >= 2 && !/^(n\\/?a|none|tbd|-+|0+)$/i.test(s(p[k])); })) return true;
  if (INS_CARRIER_KEYS.some(function(k){ return s(p[k]).length >= 3 && !/^(n\\/?a|none|tbd|cash|self[\\s-]*pay|no insurance|-+)$/i.test(s(p[k])); })) return true;
  if (s(p.companyId) === 'mitigation') return true;
  return hasClaim(p);
}
function insuranceType(p){
  if (!p) return false;
  if (p.isInsurance === false) return false;
  if (p.isInsurance === true && s(p.insuranceTaggedBy) !== 'auto') return true;
  return insMarks(p);
}"""
OLD_PICK = "  var o = {}; ['type', 'jobType', 'isInsurance', 'claimNumber', 'dateOfLoss',"
NEW_PICK = "  var o = {}; ['type', 'jobType', 'isInsurance', 'insuranceTaggedBy', 'claimNo', 'insCarrier', 'carrier', 'insuranceCompany', 'companyId', 'claimNumber', 'dateOfLoss',"
R = [(OLD_RULE, NEW_RULE), (OLD_PICK, NEW_PICK)]
blk_at = src.find('<script id="gc-patch-claimhelp">')
assert blk_at > -1, 'PORTALKIND: the claimhelp block is missing'
blk_end = src.find('</script>', blk_at)
blk = src[blk_at:blk_end]
for old, new in R:
    assert blk.count(old) == 1, ('PORTALKIND anchor count', blk.count(old), old[:80])
for old, new in R:
    blk = blk.replace(old, new)
src = src[:blk_at] + blk + src[blk_end:]
open(P, 'w', encoding='utf-8').write(src)
print('PORTALKIND: patched')
