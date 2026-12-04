#!/usr/bin/env python3
"""MSLINE (owner 12/4: "MS tax line governs"): on a Mississippi job whose estimate carries the 3.5% contractor's tax line,
the contract's tax section says the 3.5% is included — also on residential / under-$10,000 jobs — so the paper never
contradicts the proposal. Without the line, the existing wording stays."""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(P, encoding='utf-8').read()
if '/*MSLINE*/' in src: print('already patched'); sys.exit(0)
old = "        if(_isMS){\n          if(!_isResidential && _amt>10000){"
assert src.count(old) == 1, src.count(old)
new = ("        if(_isMS){\n"
       "          var _msLine=false; /*MSLINE*/ try{ var _es=(Array.isArray(window._gcEstimatesState)&&window._gcEstimatesState.length)?window._gcEstimatesState:((window._crm&&window._crm.estimates)||[]); _msLine=_es.some(function(e){ return e&&!e.deleted&&String(e.pid||e.projectId||e.jobId||'')===String(j.id)&&typeof window._gcProposalMs==='function'&&window._gcProposalMs(e,1).ms===true; }); }catch(_e){}\n"
       "          if(_msLine || (!_isResidential && _amt>10000)){")
src = src.replace(old, new)
old2 = "This tax is included above and remitted by GrayCo as prime contractor.</p>';"
assert src.count(old2) == 1
src = src.replace(old2, "This tax is included above and remitted by GrayCo as prime contractor.'+(_msLine&&(_isResidential||_amt<=10000)?' It is shown as its own line on the proposal and is part of the contract price.':'')+'</p>';")
open(P, 'w', encoding='utf-8').write(src); print('patched')
