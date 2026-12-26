#!/usr/bin/env python3
# patch PAPERAMT (code check 12/26, fault 16): superintendents, Assistant PMs and field people read the customer's contract amount in the
# job's own papers — the Construction Agreement, Schedule of Values and lien notice were in their list and opened filled in. The papers
# that carry the contract amount are now left out of their lists by the paper itself (its template has the amount, or its id is a
# priced paper), and whatever still opens for them has a blank line there (view, print, save and send use the same filler).
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(P, encoding='utf-8').read()
if 'patch PAPERAMT' in s: print('PAPERAMT: already patched'); sys.exit(0)
def rep(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:90])
    s = s.replace(a, b)
rep("Object.keys(x).forEach(function(k){ if (f[k] == null || f[k] === '') f[k] = x[k]; }); } } catch (e) {} return f; }\n",
"""Object.keys(x).forEach(function(k){ if (f[k] == null || f[k] === '') f[k] = x[k]; }); } } catch (e) {} return noAmt(f); }
/* patch PAPERAMT: roles that see no customer money get a blank line for the amount, and no priced papers in their lists */
function noMoneyNow(){ try { return !!(W._gcNoCustMoney && W._gcNoCustMoney()); } catch (e) { return false; } }
function noAmt(f){ if (noMoneyNow()) f.contract_amount = ''; return f; }
W._gcPricedPaper = function(id){
  if (!noMoneyNow()) return false;
  if (/^(gcb_)?(contract|sov|payment_terms|change_order|pay_app|lien_notice\\w*)$/.test(s(id))) return true;
  var t = byId(id); return !!(t && s(t.html).indexOf('{contract_amount}') >= 0);
};
""")
rep("if (FIELDS.indexOf(k) >= 0 && s(opts.fields[k])) f[k] = s(opts.fields[k]); });   /* HRDOCS-patch */\n",
    "if (FIELDS.indexOf(k) >= 0 && s(opts.fields[k])) f[k] = s(opts.fields[k]); });   /* HRDOCS-patch */\n    noAmt(f);   /* patch PAPERAMT */\n")
rep("(s(x.id) === s(id) || s(x.file) === s(id)); })[0]; if (!tpl) return;\n",
    "(s(x.id) === s(id) || s(x.file) === s(id)); })[0]; if (!tpl) return;\n      if (W._gcPricedPaper && W._gcPricedPaper(tpl.id)) return;   /* patch PAPERAMT */\n")
A = "    var idx = a[0] || [], set = a[1], admin = isAdmin();\n    var b = D.getElementById('_jdpBody'); if (!b) return;\n"
rep(A, A + """    /* patch PAPERAMT: the priced papers are not listed for a role that sees no money; saving the set keeps them on the job */
    var pricedId = function(id){ return !!(W._gcPricedPaper && W._gcPricedPaper(id)); };
    W._jdpHidden = set.ids.filter(pricedId); idx = idx.filter(function(d){ return !pricedId(d.id); });
""")
rep("  save(W._jdpPid, ids).then(function(r){ if (msg) msg.textContent = r.ok ?", "  save(W._jdpPid, ids.concat(W._jdpHidden || [])).then(function(r){ if (msg) msg.textContent = r.ok ?")
open(P, 'w', encoding='utf-8').write(s); print('PAPERAMT: patched')
