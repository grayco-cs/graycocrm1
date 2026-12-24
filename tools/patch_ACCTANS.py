#!/usr/bin/env python3
"""patch ACCTANS — four accounting answers (owner 12/24).

  python3 tools/patch_ACCTANS.py [index.html]

  index.html:
    · loads /acctans-core.js (the rules, shared with the server) and /acctans-ui.js (Refund due, "Not shown to the customer until approved");
    · A  the approvals list also brings the invoices a customer already saw; an invoice marked sent from the Gmail draft keeps the time;
    · B  the payment ledger can record a refund (once per id); the Refund due card has its own second button in place of ✕ Deny;
    · C  a job marked signed with no contract amount takes the one labelled total of its contract paper, with where it came from and one history
         line; the last number on a page with no label is no longer taken as a contract;
    · D  a payment no invoice has gets its own paid invoice: the server's change, an online payment, 💵 Record a payment, 📥 Needs a job.
  The rest: acctans-core.js, acctans-ui.js, paidchecks.js, onesource.js, netlify/functions/_lib/invhold.js, srvjobs.js. A second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ipath = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.abspath(os.path.join(HERE, '..')), 'index.html')
src = open(ipath, encoding='utf-8').read()
if 'patch ACCTANS' in src:
    print('already patched'); sys.exit(0)

def rep(old, new, n=1):
    global src
    assert src.count(old) == n, 'anchor found %d times, not %d: %s' % (src.count(old), n, old[:90])
    src = src.replace(old, new)

# load the rules after onesource-core.js and the screen parts after onesource.js
rep('<script src="onesource-core.js"></script>\n', '<script src="onesource-core.js"></script>\n<script src="acctans-core.js"></script>   <!-- patch ACCTANS: the rules (netlify/functions/_lib/invhold.js and srvjobs.js use the same file) -->\n')
rep('<script src="onesource.js"></script>', '<script src="acctans-ui.js" id="gc-patch-acctans"></script>   <!-- patch ACCTANS (owner 12/24): refund due, a payment makes its paid invoice, "Not shown to the customer until approved" -->\n<script src="onesource.js"></script>')

# A
rep(",gc_apx_decided_approvals)&select=key,value,updated_at'", ",gc_apx_decided_approvals,gc_inv_seen)&select=key,value,updated_at'")
rep("      try{ if(r1 && window._gcApprShared) window._gcApprShared.take(r1.value); }catch(e){}\n",
    "      try{ if(r1 && window._gcApprShared) window._gcApprShared.take(r1.value); }catch(e){}\n      var r2 = norm((rows.filter(function(x){ return x && x.key === 'gc_inv_seen'; })[0] || {}).value); window._gcInvSeen = r2 && r2.some(function(x){ return x.id === '_start'; }) ? r2.map(function(x){ return s(x.id); }) : null;   /* patch ACCTANS: the invoices a customer already saw */\n")
rep("Object.assign({},iv,{status:'sent',sentDate:new Date().toLocaleDateString('en-CA',{timeZone:'America/Chicago'})}):iv; }); }); } }catch(e){}\n      }\n    }, 800);",
    "Object.assign({},iv,{status:'sent',sentDate:new Date().toLocaleDateString('en-CA',{timeZone:'America/Chicago'}),sentAt:iv.sentAt||new Date().toISOString(),sentHow:'Gmail'}):iv; }); }); } }catch(e){}   /* patch ACCTANS: + sentAt */\n      }\n    }, 800);")

# B
rep("  deletePayment: async function(payId){\n", """  /* patch ACCTANS (owner 12/24, "Refund due"): a refund somebody already sent back, written down once per id. Record only. */
  recordRefund: async function(invId, o){
    o = o || {}; var amt = Math.abs(parseFloat(o.amount) || 0), id = String(o.id || _gcPLUid());
    if(!(amt > 0) || !/^\\d{4}-\\d{2}-\\d{2}$/.test(String(o.date || ''))) return {ok:false, why:'The amount and the date are required.'};
    await loadPayments();
    var invs = await _gcPLInvs(), inv = invs.find(function(i){ return i && i.id===invId; });
    if(!inv) return {ok:false, why:'The invoice is not on this computer yet — try again in a moment.'};
    if((_allPayments[invId]||[]).concat(Array.isArray(inv.payments)?inv.payments:[]).some(function(p){ return p && String(p.id)===id; })) return {ok:true, already:true};
    if(amt > _gcPLRows(inv).reduce(function(s,p){return s+(parseFloat(p.amount)||0);},0)+0.005) return {ok:false, why:'A refund cannot be more than what was received on this invoice.'};
    var row = {id:id, type:'Refund', amount:-amt, date:String(o.date), method:String(o.method||''), note:String(o.note||''), by:String(o.by||''), recordedAt:new Date().toISOString()};
    _allPayments[invId] = (_allPayments[invId]||[]).concat([row]);
    await savePayments();
    invs = (await _gcPLInvs()).map(function(i){ return i && i.id===invId ? _gcPLFields(i, _allPayments[invId], null, row) || i : i; });
    var was = _currentInv; _currentInv = inv; var put = _gcPLPut(invs); _currentInv = was; await put;
    return {ok:true};
  },
  deletePayment: async function(payId){
""")
rep("&& r.src !== 'lien' /*LIENNOTICE nodeny: its own ✋ Not now */ &&", "&& r.src !== 'lien' /*LIENNOTICE nodeny: its own ✋ Not now */ && r.src !== 'refund' /* patch ACCTANS: its own 💳 Keep as credit */ &&")

# D
rep("  if (a.op === 'create_invoice') {\n", "  if (a.op === 'create_invoice' && (d.payment || (d.invoice && d.invoice.fromPayment))) return W._gcAcctAns ? W._gcAcctAns.serverMade(d) : null;   /* patch ACCTANS: a paid invoice made from a payment — no approval card, nothing to send */\n  if (a.op === 'create_invoice') {\n")
rep("/* patch CLOSEOUT2: a payment the server matched (or the office picked) → on its invoice:", "W._gcSrvApplyOne = srvApplyOne;   /* patch ACCTANS: for the tests */\n/* patch CLOSEOUT2: a payment the server matched (or the office picked) → on its invoice:")
rep("  var work = list.filter(function(e){ return e && e.status === 'paid' && e.id && e.invId && e.pid && !done[e.id]; });\n",
    "  var mk = []; try { mk = W._gcAcctAns ? W._gcAcctAns.online(list, done) : []; } catch (x) {}   /* patch ACCTANS: paid online with no invoice → its own paid invoice (or the open one it fits) */\n  if (mk.length) { jset(PAY_DONE, done); mk.reduce(function(pr, e){ return pr.then(function(){ return payDoc(e); }); }, Promise.resolve()).catch(function(){}); }\n  var work = list.filter(function(e){ return e && e.status === 'paid' && e.id && e.invId && e.pid && !done[e.id]; });\n")
rep("    if(!open.length){ alert('No open invoices with a balance.'); return; }\n", "    if(!open.length){ if(window._gcAcctAns) window._gcAcctAns.recordOn(presetPid); return; }   /* patch ACCTANS: no open invoice → the payment makes its own, already paid */\n")
rep("  out.sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); });\n  return out;\n}\nfunction jobOptions(sel, top){\n", "  if (W._gcAcctAns) out = out.concat(W._gcAcctAns.needs());   /* patch ACCTANS: customer payments with no job */\n  out.sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); });\n  return out;\n}\nfunction jobOptions(sel, top, noOh){\n")
rep("""'<option value="__oh"' + (sel === '__oh' ? ' selected' : '') + '>Overhead — no job</option>';   /* patch INBOXNEWJOB */""", """(noOh ? '' : '<option value="__oh"' + (sel === '__oh' ? ' selected' : '') + '>Overhead — no job</option>');   /* patch INBOXNEWJOB */""")
rep("jobOptions(sel, it.top) + '</select>' +", "jobOptions(sel, it.top, it.k === 'pay') + '</select>' +")
rep("  if (it.k === 'card') return setChargeJob(it.id, pid, overhead) ? 'ok' : '';\n", "  if (it.k === 'card') return setChargeJob(it.id, pid, overhead) ? 'ok' : '';\n  if (it.k === 'pay') return W._gcAcctAns ? W._gcAcctAns.place(it, pid) : '';   /* patch ACCTANS */\n")
rep("    if (a === 'skip') { markDone(it.id,", "    if (a === 'skip' && it.k === 'pay') { W._gcAcctAns.notOurs(it.id); row.remove(); return; }   /* patch ACCTANS */\n    if (a === 'skip') { markDone(it.id,")
rep("E-mailed invoices, receipts and card charges the CRM could not place by itself.", "E-mailed invoices, receipts, card charges and customer payments the CRM could not place by itself.")

rep("        // Payment IN is IMMEDIATE (money already received) \\u2014 no gate.\n", "        if(window._gcAcctAns){ var _aa=window._gcAcctAns.received(jobId,{amount:amt,ref:ref}); if(_aa){ if(isFinal && window._gcMarkJobPaid) window._gcMarkJobPaid(jobId, true); ov.remove(); window._gcAcctAns.say('Recorded '+'$'+amt.toLocaleString('en-US',{minimumFractionDigits:2})+' from '+(job?job.name:'the job')+': '+_aa+'.'); if(window._gcOpenOwnerFinancials && prefill && prefill._reopenFin) setTimeout(window._gcOpenOwnerFinancials, 300); return; } }   /* patch ACCTANS: the payment goes on its invoice (or makes its own) — a small check no longer marks every invoice paid */\n        // Payment IN is IMMEDIATE (money already received) \\u2014 no gate.\n")

# C
rep("/* the signed base papers of a job, newest first:", """/* patch ACCTANS (owner 12/24: "when a contract clearly shows amount don't ask use that amount"): the job is signed (its record, or its contract
   paper is on file) but the paper's own words / name do not say so → it is used when the job has no amount and the paper has one labelled total.
   The last number on a page with no label is never a contract amount. */
var FOOT = 'the amount on the last lines';
function guess(rd){ return !!rd && !rd.u && s(rd.l) === FOOT && !/^(post|typed)$/.test(s(rd.via)); }
function onFile(p, d){
  var n = nmz(docName(d)); if (UNSIGNED_NAME.test(n) || /\\b(template|proposal|estimate|quote|bid)\\b/.test(n) || !(/\\bcontract\\b|\\bagreement\\b/.test(n) || /^contracts?$/.test(low(d.cat)))) return false;
  if (curContract(p) > 0 && !(p.contractFrom && s(p.contractFrom.docId) === s(d.id))) return false;
  return !!s(p.contractSignedAt) || /^(signed|executed)$/.test(low(p.contractStatus)) || wide(p);
}
/* the signed base papers of a job, newest first:""")
rep("    if (!(docSignedMark(d) || (rd && rd.sig))) return;\n    out.push({ kind: 'doc', docId: s(d.id), file: docName(d), amount: rd && !rd.u && rd.a > 0 ? rd.a : null, unsure: !!(rd && rd.u), why: rd && rd.w,",
    "    if (!(docSignedMark(d) || (rd && rd.sig))) { if (onFile(p, d)) loose.push({ d: d, rd: rd }); return; }   /* patch ACCTANS */\n    var gs = guess(rd);\n    out.push({ kind: 'doc', docId: s(d.id), file: docName(d), label: s(rd && rd.l), amount: rd && !rd.u && !gs && rd.a > 0 ? rd.a : null, unsure: !!(rd && (rd.u || gs)), why: gs ? 'no labelled total in the file (the last number on it is ' + money(rd.a) + ')' : rd && rd.w,")
rep("function signedSources(p, docs, reads){\n  var out = [], pid = s(p.id);\n", "function signedSources(p, docs, reads){\n  var out = [], pid = s(p.id), loose = [];\n")
rep("  out = out.filter(function(x){ return !skipped(p, x); });\n  /* the same paper twice", """  /* patch ACCTANS: every contract paper is read, one amount in all of them, and no signed paper gave one */
  if (loose.length && !out.some(function(x){ return x.amount != null || x.unread; }) && !loose.some(function(x){ return (readable(x.d) && needRead(x.rd)) || (x.rd && x.rd.u && arr(x.rd.cs).length) || (x.rd && x.rd.u && /different amounts|words and in figures/.test(s(x.rd.w))); })) {
    var clr = loose.filter(function(x){ return x.rd && !x.rd.u && x.rd.a > 0 && !guess(x.rd); });
    if (clr.length && clr.every(function(x){ return Math.abs(x.rd.a - clr[0].rd.a) < 0.01; })) out.push({ kind: 'doc', docId: s(clr[0].d.id), file: docName(clr[0].d), label: s(clr[0].rd.l), amount: clr[0].rd.a, unsure: false, unread: false, at: docAt(clr[0].d), by: s(clr[0].d.by || clr[0].d.uploadedBy), via: '', rd: clr[0].rd });
  }
  out = out.filter(function(x){ return !skipped(p, x); });
  /* the same paper twice""")
rep("signedAt: s(t.at), signedBy: s(t.by), via: 'contractamt', others: arr(o.others)", "signedAt: s(t.at), signedBy: s(t.by), label: s(t.label), via: 'contractamt', others: arr(o.others)")
rep("    if (!s(p.contractSignedAt)) patch.contractSignedAt = s(t.at) || e.at;\n    return (await patchJob(pid, patch, 'Contract ' + money(t.amount) + ' from ' + t.file)) ? e : null;\n",
    "    if (!s(p.contractSignedAt)) patch.contractSignedAt = s(t.at) || e.at;\n    if (Math.abs(curContract(p) - t.amount) >= 0.01) patch.activity = arr(p.activity).concat([{ id: 'act_' + e.id, type: 'money', text: '📄 Contract amount ' + money(t.amount) + ' taken from “' + s(t.file) + '”' + (s(t.label) ? ' (its “' + s(t.label) + '” line)' : ''), by: s(by) || 'CRM', at: e.at }]).slice(-200);   /* patch ACCTANS: one line in the job's history */\n    return (await patchJob(pid, patch, 'Contract ' + money(t.amount) + ' from ' + t.file)) ? e : null;\n")

open(ipath, 'w', encoding='utf-8').write(src)
print('patched ACCTANS')
