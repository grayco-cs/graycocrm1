#!/usr/bin/env python3
"""patch PAYAPPINV (owner 12/28: "some commercial jobs we have to do application for payments, those are technically the invoices for those jobs, be able to accept
those as our invoices" and "only commercial jobs will have the pay app option, dont even show that button for insurance or residential jobs").
The rule, the reader and the checks are payapp-core.js (page and server), the windows are payapps.js. In the page:
  1. both files are loaded after everything else.
  2. every place that offered pay applications asks window._gcPayApps first: job tools, the phone's job tiles and its Invoices screen, close-out, the job's papers,
     the document library, 🧭 Steps, the GC portal panel, the payment schedule. A job that is not commercial keeps what it already has, to read.
  3. the pay app list says how its invoice stands, and "Mark paid" records the payment on that invoice. The GC portal panel does the same.
  4. a new version of a pay application that was voided gets its own approval card.
Copies kept in step: tools/payterms_tail.js, tools/payterms2_tail.js, tools/pmfield2_tail.js, tools/closeout.js, tools/theirpo.js.
Tests: tools/tests/test_PAYAPPINV_fn.mjs, test_PAYAPPINV.mjs. Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
MARK = '<!-- patch PAYAPPINV -->'
def die(m): sys.exit('PAYAPPINV: ' + m)
def rd(f): return open(f, encoding='utf-8', errors='surrogateescape', newline='').read()
def wr(f, t): open(f, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
T5, T52, PF, CL, TP = 'payterms_tail.js', 'payterms2_tail.js', 'pmfield2_tail.js', 'closeout.js', 'theirpo.js'
OK = "(W._gcPayApps && W._gcPayApps.show(%s))"
WAYB = """'<button type="button" ' + b + ' onclick="window._gcPayApps.setWay(\\'' + esc(p.id) + '\\',\\'schedule\\')">Use the payment schedule</button>'"""
R = [   # (what, old, new, tools copy or '')
 # ── the pay app window ──
 ('the pay app window', "function openPayApps(pid){\n", "function openPayApps(pid){\n  if (W._gcPayApps && !W._gcPayApps.openAny(pid)) return null;   /* patch PAYAPPINV: only a commercial job makes one; another job shows what it has */\n", ''),
 ('a draft of its own', "var ex = apps.filter(function(a){ return a.status === 'draft'; })[0];", "var ex = apps.filter(function(a){ return a.status === 'draft' && a.source !== 'upload'; })[0]; apps = apps.filter(function(a){ return a.status !== 'draft' || a === ex; }); last = apps[apps.length - 1] === ex ? apps[apps.length - 2] : apps[apps.length - 1];", ''),
 ('its status words', "esc(a.status === 'paid' ? '✓ paid' : a.status === 'queued' ? 'waiting on ✅ Approvals / sent' : a.status) + '</td>' +\n        '<td>' + (a.ref ? '<button type=\"button\" data-a8=\"pdf\" data-ref=\"' + esc(a.ref) + '\">PDF</button>' : '') + (a.status !== 'paid' ?",
  "esc(W._gcPayApps ? W._gcPayApps.stand(p, a).t : a.status) + '</td>' +\n        '<td>' + (a.ref ? '<button type=\"button\" data-a8=\"pdf\" data-ref=\"' + esc(a.ref) + '\">PDF</button>' : '') + ((W._gcPayApps ? W._gcPayApps.stand(p, a).k : a.status) !== 'paid' ?", ''),
 ('Mark paid', "if (k === 'paid') { var id = b.getAttribute('data-app'), _ybA = W._gcYB ? W._gcYB.paidAt() : nowIso(); save(pid,", "if (k === 'paid') { var id = b.getAttribute('data-app'), _ybA = W._gcYB ? W._gcYB.paidAt() : nowIso(); if (W._gcPayApps) { W._gcPayApps.payApp(pid, id, function(){ p = proj(pid) || p; paint(); }); return; } save(pid,", ''),
 ('its file', "{ id: 'payapp_' + pid + '_' + draft.n, portal: false, source: 'pay-app' }", "{ id: 'payapp_' + pid + '_' + draft.n + (verOf() ? '_r' + verOf() : ''), portal: false, source: 'pay-app' }", ''),
 ('its version', "  function readInputs(){\n    var sov = sovOf(p), edited = false;", "  function verOf(){ return W._gcPayApps ? W._gcPayApps.rev(proj(pid) || p, draft.n) : 0; }   /* patch PAYAPPINV: made again after a void = a card of its own */\n  function readInputs(){\n    var sov = sovOf(p), edited = false;", ''),
 ('its card', "var body = { action: 'queue_doc', kind: 'pay_app', projectId: pid, number: draft.n, amount: c.l8,", "var body = { action: 'queue_doc', kind: 'pay_app', projectId: pid, number: draft.n, rev: verOf(), amount: c.l8,", ''),
 ('its record', "var done = { format: payAppFmtOf(p, draft), status: 'queued',", "var done = { v: 1, rev: verOf(), previous: c.l7, contract: c.l1, changeOrders: c.l2, fileName: name, format: payAppFmtOf(p, draft), status: 'queued',", ''),
 # ── the job tools ──
 ('the job tools button', "  if (jobGroup(p) === 'commercial' || appsOf(p).length || (W._gcBillMethods && W._gcBillMethods.usesPayApps(p))) { var held",
  "  var _pab = W._gcPayApps ? W._gcPayApps.bar(p) : '';   /* patch PAYAPPINV: only a commercial job has pay apps; another one shows what is there already */\n  if (_pab === 'rec') h += '<button type=\"button\" data-a8b=\"payapps\">Earlier pay apps (' + appsOf(p).filter(function(a){ return a.status !== 'draft'; }).length + ')' + (retainageHeld(p) > 0 ? ' · ret. ' + money0(retainageHeld(p)) : '') + '</button>';\n  if (_pab === 'make') { var held", ''),
 ('when it is drawn again', "function sigOf(p, field){ return JSON.stringify([field, p.payApps,", "function sigOf(p, field){ return JSON.stringify([W._gcPayApps ? W._gcPayApps.bar(p) : '', field, p.payApps,", ''),
 ('the walkthrough to-do', "'🏁 Walkthrough signed — bill the final pay app + retainage — ' + poTag(p), s(r.name) + ' signed the final walkthrough. This job bills by pay application: make the final pay app (100%) and bill the retainage (job → 🏗 Pay apps).'",
  "(" + OK % 'p' + " ? '🏁 Walkthrough signed — bill the final pay app + retainage — ' : '🏁 Walkthrough signed — bill what is left — ') + poTag(p), s(r.name) + (" + OK % 'p' + " ? ' signed the final walkthrough. This job bills by pay application: make the final pay app (100%) and bill the retainage (job → 🏗 Pay apps).' : ' signed the final walkthrough. Bill what is left on this job, with the retainage still held.')", ''),
 ('the retainage list', "data-ret=\"' + esc(p.id) + '\">Open pay apps</button>", "data-ret=\"' + esc(p.id) + '\">' + (" + OK % 'p' + " ? 'Open pay apps' : 'Open') + '</button>", ''),
 # ── the phone ──
 ('the phone tile', "function(k, r){ return k === 'com' && !!(W._gcA8 && W._gcA8.payApp && W._gcA8.payApp.open) && MONEY_RK.indexOf(r) >= 0; }", "function(k, r, T, p){ return " + OK % 'p' + " && !!(W._gcA8 && W._gcA8.payApp && W._gcA8.payApp.open) && MONEY_RK.indexOf(r) >= 0; }", ''),
 ('the phone list', "(pa.length || W._gcA8 && /commercial|gc|general contractor/i.test(s(p.type || p.jobType)) ? '<div class=\"gc-pj-sec\">Pay applications (' + pa.length + ')</div>' + pa.map(function(a){",
  "'<div data-pap-host=\"' + esc(pid) + '\"></div>' + (pa.length || " + OK % 'p' + " ? '<div class=\"gc-pj-sec\">Pay applications (' + pa.length + ')</div>' + pa.map(function(a){ var sd = W._gcPayApps ? W._gcPayApps.stand(p, a) : { t: s(a.status) || 'draft', k: a.status };", PF),
 ('the phone status', "chip(s(a.status) || 'draft', statTone(a.status)) + '</div></div>'; }).join('') +\n        '<button type=\"button\" class=\"gc-pj-sm\" data-pj=\"payapp\" data-pid=\"' + esc(pid) + '\">🏗 Pay app builder (easier on a tablet)</button>' : '') +",
  "chip(sd.t, statTone(sd.k)) + '</div></div>'; }).join('') +\n        (" + OK % 'p' + " ? '<button type=\"button\" class=\"gc-pj-sm\" data-pj=\"payapp\" data-pid=\"' + esc(pid) + '\">🏗 Pay app builder (easier on a tablet)</button>' : '') : '') +", PF),
 # ── close-out ──
 ('close-out: which job', "function commercial(p){ return group(p) === 'commercial'", "function payOk(p){ try { return !!(W._gcPayApps && W._gcPayApps.show(p)); } catch (e) { return false; } }   /* patch PAYAPPINV */\nfunction lab(r, p){ return r.k === 'final_bill' && !payOk(p) ? 'Final invoice' : r.l; }\nfunction commercial(p){ return group(p) === 'commercial'", CL),
 ('close-out: the row', "' + r.ic + '</span><b>' + esc(r.l) + '</b>' + chip", "' + r.ic + '</span><b>' + esc(lab(r, p)) + '</b>' + chip", CL),
 ('close-out: the row hint', "'<div class=\"gccl-hint\">' + esc(r.hint) + '</div>'", "'<div class=\"gccl-hint\">' + esc(lab(r, p) === r.l ? r.hint : 'The final invoice.') + '</div>'", CL),
 ('close-out: the cover page', "put((i + 1) + '. ' + (rowOf(it.row) || {}).l + ' - '", "put((i + 1) + '. ' + lab(rowOf(it.row) || {}, p) + ' - '", CL),
 ('close-out: the zip', "' ' + r.l.replace(/[\\\\/:*?\"<>|]+/g, '-')", "' ' + lab(r, p).replace(/[\\\\/:*?\"<>|]+/g, '-')", CL),
 ('close-out: the button', "(r.k === 'final_bill' && commercial(p) && W._gcA8", "(r.k === 'final_bill' && payOk(p) && W._gcA8", CL),
 ('close-out: the note', "' made (🏗 Pay apps)';", "' made' + (payOk(p) ? ' (🏗 Pay apps)' : '');", CL),
 # ── the job's papers ──
 ('the papers of a job', "      if (!x || !s(x.label) || !arr(x.only).every(function(c){ return cond(p, c); })) return;\n      if (x.fromXr", "      if (!x || !s(x.label) || !arr(x.only).every(function(c){ return cond(p, c); })) return;\n      if (W._gcPayApps && !W._gcPayApps.paper(p, x.doc)) return;   /* patch PAYAPPINV */\n      if (x.fromXr", ''),
 ('the pay app paper', "function payRoute(pid){\n  var PA =", "function payRoute(pid){\n  if (W._gcPayApps && !W._gcPayApps.show(pid)) { W._gcPayApps.records(pid); return Promise.resolve({ ok: false, routed: '' }); }   /* patch PAYAPPINV */\n  var PA =", ''),
 ('the document library', "return jt.length === 0 || jt.indexOf('all') >= 0 || jt.indexOf(key) >= 0; });\n    var b = D.getElementById('_jdpBody')", "return (jt.length === 0 || jt.indexOf('all') >= 0 || jt.indexOf(key) >= 0) && !(W._gcPayApps && !W._gcPayApps.paper(pj, d.id));   /* patch PAYAPPINV */ });\n    var b = D.getElementById('_jdpBody')", ''),
 ('the empty invoice list', "the deposit draft when the contract is signed, pay apps, and QuickBooks", "the deposit draft when the contract is signed, ' + (" + OK.replace('W.', 'window.') % 'job' + " ? 'pay apps, ' : '') + 'and QuickBooks", ''),
 ('their PO', "It prints on pay apps (G702 / G703), invoices", "It prints on ' + (" + OK % 'p' + " ? 'pay apps (G702 / G703), ' : '') + 'invoices", TP),
 # ── approvals ──
 ('Approvals: the list', "function mine(){ var m = list.filter(waitingOnMe)", "function papOk(x){ return !(x && x.kind === 'gcp_sov' && window._gcPayApps && !window._gcPayApps.card(x)); }   /* patch PAYAPPINV: no schedule of values is asked on a job that is not commercial */\nfunction mine(){ var m = list.filter(papOk).filter(waitingOnMe)", ''),
 ('Approvals: all', "return { all: list.slice(), mine: CAM.mine.slice(), count:", "return { all: list.filter(papOk), mine: CAM.mine.slice(), count:", ''),
 # ── the GC portal panel ──
 ('the GC bar', "|| 'a GC') + ' — pay apps, change orders", "|| 'a GC') + ' — ' + (papOk(p) ? 'pay apps, ' : '') + 'change orders", ''),
 ('the GC rule', "function barHtml(p){ var gc = isGc(p); return '<span><b>🏗 GC portal", "function papOk(p){ try { return !!(window._gcPayApps && window._gcPayApps.show(p)); } catch (e) { return false; } }   /* patch PAYAPPINV */\nfunction barHtml(p){ var gc = isGc(p); return '<span><b>🏗 GC portal", ''),
 ('the GC panel words', "(portal.grayco-cs.com) and every pay app, change order", "(portal.grayco-cs.com) and every ' + (papOk(p) ? 'pay app, ' : '') + 'change order", ''),
 ('the GC contacts words', "<div class=\"w\">Billing gets pay apps; the PM", "<div class=\"w\">' + (papOk(p) ? 'Billing gets pay apps; the' : 'The') + ' PM", ''),
 ('the GC tabs', "[['pay', '💵 Pay apps (' + pays.filter(function(x){ return x.status !== 'void'; }).length + ')'], ['co',", "(papOk(p) || pays.length ? [['pay', (papOk(p) ? '💵 Pay apps (' : 'Earlier pay apps (') + pays.filter(function(x){ return x.status !== 'void'; }).length + ')']] : []).concat([['co',", ''),
 ('the GC tabs, their end', "['log', '🕑 What happened']].map(function(t){ return '<button type=\"button\" class=\"' + (P.tab === t[0] ? '' : 'g')", "['log', '🕑 What happened']]).map(function(t){ return '<button type=\"button\" class=\"' + (P.tab === t[0] ? '' : 'g')", ''),
 ('the first GC tab', "  if (P.tab === 'pay') {\n    var ret = Math.round(", "  if (P.tab === 'pay' && !papOk(p) && !pays.length) P.tab = 'co';\n  if (P.tab === 'pay') {\n    var ret = Math.round(", ''),
 ('the GC form', "    h += '<div class=\"box\"><b>＋ Send a pay app</b><div class=\"w\">Build it with <b>🧰 Job tools → 🏗 Pay apps</b> (AIA G702/G703 — on a GC job it comes here by itself), or upload your own PDF here. It goes on",
  "    if (papOk(p)) h += '<div class=\"box\"><b>＋ Send a pay app</b><div class=\"w\">Build it with <b>🧰 Job tools → 🏗 Pay apps</b> (AIA G702/G703 — on a GC job it comes here by itself), or upload your own here (PDF, picture or Excel): the figures are read and you check them. It is the invoice for this job. It goes on", ''),
 ('the GC file', "<label>PDF<input type=\"file\" id=\"gcgp-pf\" accept=\"application/pdf\"></label></div>'\n", "<label>Our pay app<input type=\"file\" id=\"gcgp-pf\" accept=\".pdf,.xls,.xlsx,image/*\"></label></div>'\n", ''),
 ('the GC upload', "      var body = { action: 'gcp-payapp-add', projectId: P.pid, number: v('gcgp-pn'),", """      if (window._gcPayApps) {   /* patch PAYAPPINV: the uploaded pay app is read, checked by a person and becomes the invoice */
        if (!file) return toast('Pick our pay app first (PDF, picture or Excel).', true);
        window._gcPayApps.take(P.pid, file, { typed: { n: v('gcgp-pn'), due: v('gcgp-pa'), retainage: v('gcgp-ph') }, note: v('gcgp-pnote'), done: function(){ load(); } }); return; }
      var body = { action: 'gcp-payapp-add', projectId: P.pid, number: v('gcgp-pn'),""", ''),
 ('the GC payment', "    if (a === 'ppaid') { var amt = W.prompt(", "    if (a === 'ppaid' && window._gcPayApps && window._gcPayApps.payGc(P.pid, arr((P.st.state || {}).payapps).filter(function(x){ return x.id === id; })[0] || { id: id }, function(){ load(); })) return;   /* patch PAYAPPINV: one payment, on the invoice */\n    if (a === 'ppaid') { var amt = W.prompt(", ''),
 # ── the payment schedule ──
 ('who bills the job', "function contractWins(p){\n  if (!p) return false;\n", "function contractWins(p){\n  if (!p) return false;\n  var by = s(p.billBy); if (by === 'schedule') return false; if (by === 'payapps') return 'pay applications';   /* patch PAYAPPINV: a person said which one bills this job */\n", T5),
 ('a payment reached', "return { ok: false, why: 'This job is billed by its contract (' + cw + ') — use its pay application.' };", "return { ok: false, why: " + OK % 'p' + " ? 'This job is billed by its contract (' + cw + ') — use its pay application.' : 'This job’s payment schedule makes no invoices now. Press Use the payment schedule first.' };", T5),
 ('the schedule card', "  if (cw) h += '<div class=\"gcpj-n\" data-pj-contract>📑", "  var pk = " + OK % 'p' + ", pn = arr(p.payApps).some(function(a){ return a && !a.removed && a.status !== 'draft'; });   /* patch PAYAPPINV */\n  if (cw && /pay ?app/i.test(cw) && !pk) h += '<div class=\"gcpj-n\" data-pj-contract>This payment schedule makes no invoices now.' + (can && W._gcPayApps ? ' <button type=\"button\" class=\"bt\" onclick=\"window._gcPayApps.setWay(\\'' + esc(p.id) + '\\',\\'schedule\\')\">Use the payment schedule</button>' : '') + '</div>';\n  else if (cw) h += '<div class=\"gcpj-n\" data-pj-contract>📑", T5),
 ('the schedule card, its button', "no milestone invoices are made from it.</div>';", "no milestone invoices are made from it.' + (can && !pn && W._gcPayApps && /pay ?app/i.test(cw) ? ' <button type=\"button\" class=\"bt\" onclick=\"window._gcPayApps.setWay(\\'' + esc(p.id) + '\\',\\'schedule\\')\">Use the payment schedule</button>' : '') + '</div>';", T5),
 ('the tracker', "    if (app && !s(p.drawSchedule)) return h1 +", "    if (app && !" + OK % 'p' + ") return h1 + (canEdit() && W._gcPayApps ? " + WAYB + " : '') + '</div><div style=\"font-size:12.5px;color:#44403c\">This job’s payment schedule makes no invoices now.</div>';   /* patch PAYAPPINV */\n    if (app && !s(p.drawSchedule)) return h1 +", T5),
 ('a drag on the board', "  if (arr(p.payApps).some(function(a){ return a && !a.removed; }) || arr(p.sov).length) return 'skip';   /* pay applications: the contract wins */", "  if (s(p.billBy) === 'payapps' || (s(p.billBy) !== 'schedule' && (arr(p.payApps).some(function(a){ return a && !a.removed; }) || arr(p.sov).length))) return 'skip';   /* pay applications: the contract wins (patch PAYAPPINV: unless a person said the schedule bills) */", T52),
 ('the invoice form note', "&& /pay app/.test(window._gcPayTerms.appsWin(proj)||'')){", "&& /pay app/.test(window._gcPayTerms.appsWin(proj)||'') && window._gcPayApps && window._gcPayApps.show(proj)){", ''),
 # ── an uploaded paper ──
 ('what a paper is called', "function invLabel(kind, iv){ return kind === 'pay_app' || (iv.payApp && !iv.num) ? 'Pay App' +", "function invLabel(kind, iv, p){ return (kind === 'pay_app' || (iv.payApp && !iv.num)) && !(W._gcPayApps && !W._gcPayApps.show(p)) ? 'Pay App' +", ''),
 ('what this paper is called', "var lab = invLabel(m.kind, iv),", "var pq = !W._gcPayApps || W._gcPayApps.show(p); if (!pq) iv = Object.assign({}, iv, { payApp: '', num: iv.num || (iv.payApp ? 'No. ' + iv.payApp : '') });   /* patch PAYAPPINV: a pay application only on a commercial job; on another job it is an invoice */\n  var lab = invLabel(m.kind, iv, p),", ''),
 ('a paper of a pay app that is here', "  if (!hit) {\n    if (!(amt > 0)) L.push(line('p', 'data-gcdu-noamt',", "  var pd = !hit && amt > 0 && W._gcPayApps ? W._gcPayApps.fromDoc(pid, iv, s(it.ref), file) : null;   /* patch PAYAPPINV: one pay application, one invoice */\n  if (pd && pd.has) L.push(line('p', 'data-gcdu-pahas', 'Pay application ' + s(pd.has.n) + ' is already on this job (' + pd.t + '). No second invoice was made.'));\n  else if (!hit) {\n    if (!(amt > 0)) L.push(line('p', 'data-gcdu-noamt',", ''),
 ('a paper that is a pay app', "      if (setInvs(function(l){ return l.some(function(x){ return x && x.id === id; }) ? l : [inv].concat(l); })) {\n        S.made = id;", "      if (pd && pd.id && st === 'sent') { inv.payAppId = pd.id; inv.payApp = s(iv.payApp); }\n      if (setInvs(function(l){ return l.some(function(x){ return x && x.id === id; }) ? l : [inv].concat(l); })) {\n        S.made = id; if (inv.payAppId) { S.pa = inv.payAppId; pd.keep(); }", ''),
 ('check its figures', "  host.innerHTML = L.join('');\n  if (!host.innerHTML) host.remove();\n  wire(host, S, file, src);", "  if (S.pa) L.push('<div class=\"gcdf-q\"><span>Check what was read. The rest can be typed in.</span><button type=\"button\" data-gcdu-pa>Check the figures</button></div>');\n  host.innerHTML = L.join('');\n  if (!host.innerHTML) host.remove();\n  var pb = host.querySelector('[data-gcdu-pa]'); if (pb) pb.onclick = function(){ if (!S.undone) W._gcPayApps.edit(pid, S.pa); };\n  wire(host, S, file, src);", ''),
 # ── the invoice pages ──
 ('the preview says pay app', '    var iv = f.inv, l = invLabel(m.kind, iv), h = findInv(p.id, iv, r.ref)', '    var iv = f.inv, l = invLabel(m.kind, iv, p) /* patch PAYAPPINV */, h = findInv(p.id, iv, r.ref)', ''),
 ('the phone: no draw from the schedule on a job billed with pay applications', '      (ni && !drafts.length ? \'<div class="gc-pj-card"><b>Next draw: \'', '      (ni && !drafts.length && !payAppWins(p) ? \'<div class="gc-pj-card"><b>Next draw: \'', 'pmfield2_tail.js'),
 ('the same, the button below', "btn('draw', '💵 Ask for a draw', pid, 'pri full')", "payAppWins(p) ? '' : btn('draw', '💵 Ask for a draw', pid, 'pri full')", 'pmfield2_tail.js'),
 ('who bills this job', "function closeSheet(){ var o = D.getElementById('gc-pj-sh'); if (o) o.remove(); }\n", "function closeSheet(){ var o = D.getElementById('gc-pj-sh'); if (o) o.remove(); }\nfunction payAppWins(p){ try { return !!(W._gcPayApps && W._gcPayTerms && /pay app/.test(s(W._gcPayTerms.contractWins(p)))); } catch (e) { return false; } }   /* patch PAYAPPINV: billed with pay applications: the schedule never bills it a second time */\n", 'pmfield2_tail.js'),
 ('the line on the job\'s invoices, drawn with the page', '\n  mount._gcProj = proj;\n', '\n  mount._gcProj = proj;\n  if (window._gcPayApps) { try { window._gcPayApps.paint(); } catch (e) {} }   /* patch PAYAPPINV: with the page, not at the next change */\n', ''),
 ('the same on the phone', "  if (o.querySelector('[data-pmco-pid]')) try { W._gcPmCloseout.paint(false); } catch (e) { warn(e); }   /* patch CLOSENOW", "  if (o.querySelector('[data-pap-host]') && W._gcPayApps) try { W._gcPayApps.paint(); } catch (e) { warn(e); }   /* patch PAYAPPINV */\n  if (o.querySelector('[data-pmco-pid]')) try { W._gcPmCloseout.paint(false); } catch (e) { warn(e); }   /* patch CLOSENOW", 'pmfield2_tail.js'),
 ('the mark on the list', 'e.jsx("td",{style:{padding:"6px 10px",color:u.tx2},children:W.desc||"—"})', 'e.jsxs("td",{style:{padding:"6px 10px",color:u.tx2},children:[W.desc||"—",window._gcPayApps&&window._gcPayApps.isPA(W)?e.jsx("span",{className:"gc-pap-m","data-pa-mark":"",children:"Pay app"}):null]})', ''),
 ('the New Client Invoice window', 'title:L.type==="sub"?"New Sub Invoice":"New Client Invoice",children:[e.jsxs("div",{"data-gc-fgrid":"invoice",style:{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8},children:[',
  'title:L.type==="sub"?"New Sub Invoice":"New Client Invoice",children:[L.type==="client"&&L.pid&&window._gcPayApps&&window._gcPayApps.choiceFor(L.pid)?e.jsxs("div",{className:"gc-pap-s","data-pa-choice":window._gcPayApps.offer(L.pid).first?"first":"also",children:[e.jsx("div",{className:"l",children:[e.jsx("span",{children:window._gcPayApps.offer(L.pid).first?"Bill this job with a pay application. It is the invoice.":"Does this customer want an application for payment?"},"t"),e.jsx("button",{type:"button",className:window._gcPayApps.offer(L.pid).first?"go":"",onClick:()=>{const _p=L.pid;te(!1),window._gcPayApps.start(_p)},children:"Use a pay application"},"b")]})]},"pap"):null,e.jsxs("div",{"data-gc-fgrid":"invoice",style:{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8},children:[', ''),
]
BLOCK = MARK + '\n<script src="payapp-core.js"></script>\n<script src="payapps.js"></script>\n'
t = rd(p)
if MARK in t: print('already patched'); sys.exit(0)
tools = {}
for what, old, new, cp in R:
    if t.count(old) != 1: die('%s: %d places' % (what, t.count(old)))
    t = t.replace(old, new)
    if cp:
        f = os.path.join(root, 'tools', cp); c = tools.get(f) or rd(f)
        if c.count(old) != 1: die('%s: %d places in tools/%s' % (what, c.count(old), cp))
        tools[f] = c.replace(old, new)
i = t.rfind('</script>'); i = t.index('\n', i) + 1 if '\n' in t[i:] else i + len('</script>')
t = t[:i] + BLOCK + t[i:]
for f, c in tools.items(): wr(f, c)
wr(p, t); print('patched')
