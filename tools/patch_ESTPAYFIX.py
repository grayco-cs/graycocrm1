#!/usr/bin/env python3
"""Idempotent patch ESTPAYFIX (owner 12/10, iPhone): the 📐 New estimate's Payment section on a phone, and the PM's job page.
  "The button paid upon completion won't click" · "The add didn't work preview" · the "when" dropdowns cut off ("Milestone (staff marl…")
  · "I kinda like his smaller amount of buttons for PMs so it's easier".
  1. "Final payment due on completion" (the quick form): the checkbox took the form's text-box styles (padding 10px 12px, a round 12px
     border, a white background) squeezed to 24 px — on an iPhone a styled checkbox draws the author's box, and its tick had no room,
     so a tap changed nothing you could see. It is now a big switch: the whole row (56 px) is the tap target, the switch is drawn by the
     page (on / off colours, a knob), the words say On / Off. The choice is saved with the estimate (payTerms.final, quick.pay.final).
  2. What it does with a payment schedule: the LAST payment of the schedule is due on completion — the "Net 30 after completion" of
     commercial's last 10% is dropped while it is on (the amounts never change; only the due words / due date). Off again → the
     template's Net days come back. The same rule for the proposal paper, the Estimate Builder and the job made from the estimate
     (patch PROPTERMS' planOf), so the paper no longer says "10% due Net 30 after completion" next to "Final payment is due on completion".
  3. The form's messages (Save / Preview / Send: "Add a scope line first", "Payment schedule: …") went into the FIRST TEMPLATE CHIP at
     the top of the form (the chips share the status line's data-qe-st attribute): a blocked 👁 Preview / 💾 Save looked like nothing.
     The status line is now found by its own attribute (data-qe-msg), right above the buttons.
  4. The schedule's "when" dropdown has its own full-width row (the % / $ boxes below it), so "Milestone (staff mark it)" reads whole.
  5. The PM's simple phone job page (patch FIELDSIMPLE: 8 buttons by stage, 🌐 Customer portal · ⚙️ Automations, the rest under
     ➕ More for this job) is the standard for every PM-type ROLE: Project Manager, Assistant Project Manager / APM and any "… PM" role
     (Roofing PM, Senior PM). By role, never by name; admins / owners / the office keep their full grid. Nothing is removed.
  6. A NEW estimate's first schedule (owner 12/10): under $10,000 "Deposit $100 at signing + Balance at completion" (the balance is
     the rest of the contract); a home at $10,000 or more 10% / 40% at 50% complete / 50% at completion; commercial at $10,000+ keeps
     its template default; insurance (any total) $100 deposit / "Insurance payment(s)" as the insurance company pays (total less the
     deductible) / "Deductible (less $100 deposit)" at completion — no deductible on file → flagged, never guessed. It follows the
     total until a person changes it; at $10,000+ (not insurance) "$100 + the rest at the end" warns and holds 📤 Send (Save works).
     Estimates saved before keep their schedules.
     Later the same day (owner 12/10): no "adds up to 100%" check — the payments must come to the contract total in dollars; when
     they don't, a neutral line says by how much and offers one-tap fixes; Save always works, Send waits. Commercial / GC at any
     total: 10% on the first day on site / 40% at 50% complete / 40% at substantial completion / 10% Net 30 after completion, each
     due Net X from its milestone invoice (X = the customer's terms on file, else Net 30 with a Net 15 / 30 picker saved to the
     customer). A home under $10,000: the balance is due at the final walkthrough; $10,000+: the 40% draw is due within 15 days,
     asked for at the walkthrough, and the 🏁 Final walkthrough reminds the PM (shown only).
  7. The schedule editor's style id ("gcps-css") was shared with two other modules — whichever was drawn first won, so a PM coming
     from the job page got an unstyled schedule (full-width boxes, the "when" words cut off). Each module has its own id now.
Usage: python3 tools/patch_ESTPAYFIX.py [index.html]"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_ESTPAYFIX__'
if MARK in t:
    print('ESTPAYFIX: already patched'); sys.exit(0)
for need in ('__GC_PATCH_PAYTERMS__', '__GC_PATCH_FIELDSIMPLE__', '__GC_PATCH_FIELDPORTAL__'):
    assert need in t, 'ESTPAYFIX needs ' + need

PAIRS = []   # every change, for the tools/*.js copies of the same patches
def once(old, new, n=1):
    global t
    c = t.count(old); assert c == n, ('ESTPAYFIX anchor', c, old[:120]); t = t.replace(old, new); PAIRS.append((old, new))

# 1. the switch: CSS (the whole row is the target; the page draws the switch)
once("R + ' .ck{display:flex;align-items:center;gap:10px;min-height:48px;font-size:15px;font-weight:600;margin:6px 0 0}' + R + ' .ck input{width:24px;min-height:24px;height:24px;flex:0 0 24px}' +",
     "R + ' .ck{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 12px;border:1px solid #d1d5db;border-radius:12px;background:#fff;font-size:15px;font-weight:600;color:#111827;margin:10px 0 0;cursor:pointer;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}' +   /* patch ESTPAYFIX (__GC_PATCH_ESTPAYFIX__): a switch, not a squeezed text box */\n"
     "    R + ' .ck input[type=checkbox]{-webkit-appearance:none;appearance:none;position:relative;flex:0 0 52px;width:52px;max-width:52px;height:32px;min-height:32px;margin:0;padding:0;border:0;border-radius:16px;background:#d1d5db;cursor:pointer;transition:background .15s}' +\n"
     "    R + ' .ck input[type=checkbox]::after{content:\"\";position:absolute;top:3px;left:3px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:left .15s}' +\n"
     "    R + ' .ck input[type=checkbox]:checked{background:#15803d}' + R + ' .ck input[type=checkbox]:checked::after{left:23px}' + R + ' .ck.on{border-color:#15803d;background:#f0fdf4}' +\n"
     "    R + ' .ck .ckw{flex:1;min-width:0}' + R + ' .ck small{display:block;font-weight:500;font-size:12.5px;color:#4b5563;margin-top:2px}' + R + ' .ck.on small{color:#166534}' +")
# 1b. the switch: the row (On / Off in words)
once("      '<label class=\"ck\"><input type=\"checkbox\" data-qe-f=\"final\"' + (st.pay && st.pay.final === 'completion' ? ' checked' : '') + '> Final payment due on completion</label>' +",
     "      (function(){ if (qKind() === 'com') return qTermsHtml(st); var fo = !!(st.pay && st.pay.final === 'completion'); return '<label class=\"ck' + (fo ? ' on' : '') + '\" data-qe-ck=\"final\"><input type=\"checkbox\" role=\"switch\" data-qe-f=\"final\" aria-checked=\"' + fo + '\"' + (fo ? ' checked' : '') + '><span class=\"ckw\">Final payment due on completion<small>' + (fo ? 'On — the last payment is due when the job is complete' : 'Off') + '</small></span></label>'; })() +   /* patch ESTPAYFIX */")
# 1c. a change redraws (the schedule's due words follow)
once("if (f === 'final') { st.pay = Object.assign({}, st.pay || { key: 'net30', days: 30 }, { final: t.checked ? 'completion' : '' }); touch(); return; }",
     "if (f === 'final') { st.pay = Object.assign({}, st.pay || { key: 'net30', days: 30 }, { final: t.checked ? 'completion' : '' }); touch(); paint(); return; }   /* patch ESTPAYFIX: the schedule follows */")

# 2. the last payment due on completion — the quick form's plan …
once("  if (rows && st.sched) rows = st.sched;\n",
     "  if (rows && st.sched) rows = st.sched;\n"
     "  try { if (rows && W._gcPayTerms && W._gcPayTerms.finalOnDone) rows = W._gcPayTerms.finalOnDone(rows, kind !== 'com' && !!(st.pay && st.pay.final === 'completion'), key, st.paper || 'std'); } catch (e) { warn(e); }   /* patch ESTPAYFIX: never for commercial */\n")
# … the paper / the builder / the job (PROPTERMS' planOf): a NEW estimate starts from the owner's 12/10 schedule (by its total and the
#   kind of job) and follows the total until a person changes it (drawPlan.auto); a saved estimate keeps the rows it was saved with
once("  var rows = null, own = false; try { if (W._gcPayTerms && W._gcPayTerms.familyOf(key)) { own = !!(dp && dp._fe && dp.key === key && Array.isArray(dp.rows) && dp.rows.length); rows = own ? W._gcPayTerms.clean(dp.rows) : W._gcPayTerms.defaultRows(key, st.key); } } catch (x) {}",
     "  var rows = null, own = false, start = null, auto = false, kP = '';\n"
     "  try { if (W._gcPayTerms && W._gcPayTerms.familyOf(key)) {\n"
     "    own = !!(dp && dp._fe && dp.key === key && Array.isArray(dp.rows) && dp.rows.length);\n"
     "    kP = insKindPT(e, p, st) ? 'ins' : W._gcPayTerms.familyOf(key) === 'com' ? 'com' : 'res';   /* patch ESTPAYFIX: an insurance job counts as residential, with its own schedule */\n"
     "    start = W._gcPayTerms.startRows ? W._gcPayTerms.startRows(key, st.key, { total: total, kind: kP, ded: dedOfPT(e, p) }) : null;\n"
     "    var kept = !own && dp && dp.key === key && Array.isArray(dp.rows) && dp.rows.length && dp.auto !== true;   /* a saved estimate keeps its schedule */\n"
     "    if (own || kept) rows = W._gcPayTerms.clean(dp.rows);\n"
     "    else if (start && ((dp && dp.auto === true) || isNewEstPT(e))) { rows = start; auto = true; }   /* new / never changed: follows the total */\n"
     "    else rows = W._gcPayTerms.defaultRows(key, st.key); } } catch (x) {}\n"
     "  try { if (rows && W._gcPayTerms && W._gcPayTerms.finalOnDone) rows = W._gcPayTerms.finalOnDone(rows, kP !== 'com' && !!(st.pay && st.pay.final === 'completion'), key, st.key); } catch (x) {}   /* patch ESTPAYFIX: final payment due on completion */")
once("draws: drawsOf(key, total, p, rows), rows: rows };", "draws: drawsOf(key, total, p, rows), rows: rows, start: start, auto: auto, kindP: kP };")
once("function planOf(e, st){",
     "/* patch ESTPAYFIX: a new estimate (never saved, or first seen unsaved in this session — an autosave must not turn it into an old one) */\n"
     "var NEWEST = {}; function isNewEstPT(e){ var id = s(e && e.id), un = !(s(e && e.firstSavedAt) || s(e && e.savedAt)); if (un && id) NEWEST[id] = 1; return un || !!(id && NEWEST[id]); }\n"
     "/* patch ESTPAYFIX: the CRM's own insurance-job check (FIELDMORE's kind 'ins' / _gcIsInsuranceJob), and the deductible on file (never guessed) */\n"
     "function insKindPT(e, p, st){ if (st && st.kind === 'insurance') return true; try { if (p && W._gcFieldMore && W._gcFieldMore.kind && W._gcFieldMore.kind(p) === 'ins') return true; } catch (x) {} try { if (p && typeof W._gcIsInsuranceJob === 'function' && W._gcIsInsuranceJob(p)) return true; } catch (x) {} return false; }\n"
     "function dedOfPT(e, p){ var d = num(e && e.deductible) || num(p && p.deductible) || num(p && p.claim && p.claim.deductible); if (!d && p) { try { var A = W._gcClaims, c = A && A.forProject ? A.forProject(p.id) : null; d = num(c && (c.deductible || (c.claim && c.claim.deductible))); } catch (x) {} } return d > 0 ? d : 0; }\n"
     "function planOf(e, st){")
once("est.drawPlan = { key: plD.key, _fe: false, by: 'default' };", "est.drawPlan = { key: plD.key, _fe: false, by: 'default', auto: !!plD.auto };   /* patch ESTPAYFIX */")

# 7. PAYTERMS' page module: the new starting schedules, the $10,000 rule, the deductible flag, the editor
once("var MS = { signing: 'signing', mark: 'mark', final: 'finished', punch: 'punch' };", "var MS = { signing: 'signing', mark: 'mark', final: 'finished', punch: 'punch', ins: 'mark' };   /* patch ESTPAYFIX: as the insurance pays — staff mark it when the check comes */")
once("function line(d){ return K.rowText(d, d.amount != null); }",
     "function line(d){ return K.rowText(d, d.amount != null); }\n"
     "/* patch ESTPAYFIX (owner 12/10): a NEW estimate's first schedule, by its total and the kind of job (until a person changes it):\n"
     "   under $10,000: $100 deposit at signing + the balance at completion · a home job of $10,000 or more: 10% deposit / 40% at 50% complete /\n"
     "   50% at completion · commercial $10,000 or more: the template's own default · an insurance job (any total): $100 deposit, the insurance\n"
     "   payment(s) as the insurance company pays (the total less the deductible), the deductible less the $100 deposit at completion */\n"
     "var BIG = 10000;\n"
     "function depAmt(){ var d = 0; try { d = P() && P().drawCfg ? num(P().drawCfg().deposit) : 0; } catch (e) {} return d > 0 ? d : 100; }\n"
     "/* owner 12/10: commercial / GC — 10% on the first day on site (start / mobilization) · 40% at 50% complete · 40% at substantial completion · 10% Net 30 after completion */\n"
     "var COMROWS = [{ id: 'd1', name: 'First day on site', when: 'mark', atPct: 1, type: 'pct', v: 10, site: true }, { id: 'd2', name: '50% complete', when: 'mark', atPct: 50, type: 'pct', v: 40 },\n"
     "  { id: 'd3', name: 'substantial completion (before the punch list)', when: 'mark', atPct: 100, type: 'pct', v: 40 }, { id: 'd4', name: 'completion', when: 'final', type: 'pct', v: 10, net: 30 }];\n"
     "/* the 🏁 Final walkthrough: a gentle reminder for the PM when the job's payment #2 is collected there (shown only — nobody is contacted) */\n"
     "function walkNote(p){ try { var R = p && p.drawPlan && Array.isArray(p.drawPlan.rows) ? K.clean(p.drawPlan.rows) : []; var i = -1; R.forEach(function(r, k){ if (r.walk === 'final' && !(r.inv > 0) && i < 0) i = k; }); if (i < 0) return ''; var T = num(p.contract) || num(p.contractAmt) || num(p.drawPlan.total), c = K.calc(R, T), r = c.rows[i], amt = T > 0 && r ? ' — ' + money(r.amount) : '';\n"
     "  var head = r.inv > 0 ? 'Try to collect draw #' + (i + 1) + ' here (due within ' + r.inv + ' days)' + amt : 'Collect the balance here (due at the final walkthrough)' + amt;\n"
     "  return '<div data-ps-walk style=\"margin:8px 0;padding:8px 10px;border:1px solid #fde68a;border-radius:10px;background:#fffbeb;color:#78350f;font-weight:700;font-size:13px\">💵 ' + esc(head) + '<span style=\"display:block;font-weight:500\">' + (r.inv > 0 ? 'Getting it at the walkthrough beats waiting the ' + r.inv + ' days. ' : '') + 'Nothing is sent to the customer from here.</span></div>'; } catch (e) { warn(e); return ''; } }\n"
     "/* owner 12/10: a home of $10,000+ — from the moment the 40% (50% complete) draw's invoice exists until it is paid, the job's PM sees\n"
     "   \"Mid-job walkthrough: ask for draw #2 — $X (due within 15 days)\" on the job page (the PM only; nothing is sent to the customer) */\n"
     "function midNote(p){ try { if (!p || !p.drawPlan || !Array.isArray(p.drawPlan.rows)) return ''; var R = K.clean(p.drawPlan.rows), i = -1; R.forEach(function(r, k){ if (r.walk === 'mid' && r.inv > 0 && i < 0) i = k; }); if (i < 0) return '';\n"
     "  var me = meUser(), nm = low(me && me.name), pmN = low(p.pm || p.projectManager); if (!nm || !pmN || nm !== pmN) return '';\n"
     "  var id = R[i].id, L = arr(C().invoices).filter(function(x){ return x && s(x.pid) === s(p.id) && arr(x.drawIds).indexOf(id) >= 0 && !/^(void|cancel|delet)/i.test(s(x.status)); }); if (!L.length) return '';\n"
     "  if (L.some(function(iv){ return (/paid/i.test(s(iv.status)) && !/unpaid|partial/i.test(s(iv.status))) || s(iv.paidAt) || s(iv.paidDate); })) return '';   /* paid (on any of its invoices) → gone */\n"
     "  var T = num(p.contract) || num(p.contractAmt) || num(p.drawPlan.total), amt = T > 0 ? K.calc(R, T).rows[i].amount : num(L[0].amt);\n"
     "  return '<div data-ps-mid role=\"note\" style=\"margin:8px 0;padding:10px 12px;border:1px solid #fde68a;border-radius:12px;background:#fffbeb;color:#78350f;font-weight:700;font-size:14px\">💵 Mid-job walkthrough: ask for draw #' + (i + 1) + ' — ' + money(amt) + ' (due within ' + R[i].inv + ' days)<span style=\"display:block;font-weight:500;font-size:12.5px\">For you only — nothing is sent to the customer from here.</span></div>'; } catch (e) { warn(e); return ''; } }\n"
     "function midPlace(pid){ try { var d = D.getElementById('_gcJobDash'); if (!d) return; arr([].slice.call(d.querySelectorAll('[data-ps-mid]'))).forEach(function(x){ x.remove(); }); var p = arr(C().projects).filter(function(x){ return x && s(x.id) === s(pid); })[0], h = midNote(p); if (!h) return;\n"
     "  var at = d.querySelector('.gc-fs-jm') || d.querySelector('.gcfp-grid'); if (at && at.parentNode) at.insertAdjacentHTML('beforebegin', h); else d.insertAdjacentHTML('beforeend', h); } catch (e) { warn(e); } }\n"
     "(function(){ var f = W._gcJobDashboard; if (typeof f !== 'function' || f.__gcPM2) return; var w = function(jobId){ var r = f.apply(this, arguments), id = s(jobId && jobId.id ? jobId.id : jobId); midPlace(id); later(function(){ midPlace(id); }, 700); return r; };\n"
     "  try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {} w.__gcPM2 = true; W._gcJobDashboard = w; })();   /* one draw after the page settles; no repeating timer */\n"
     "function startRows(key, tplKey, ctx){\n"
     "  ctx = ctx || {}; var fam = K.familyOf(key); if (!fam) return null;\n"
     "  var T = num(ctx.total), dep = depAmt();\n"
     "  if (ctx.kind === 'ins') { var D0 = num(ctx.ded), ok = D0 >= dep;\n"
     "    return K.clean([{ id: 'd1', name: 'Deposit', when: 'signing', type: 'amt', v: dep, lab: true }, { id: 'd2', name: 'Insurance payment(s)', when: 'ins', type: 'rest', v: 0, lab: true },\n"
     "      { id: 'd3', name: ok ? 'Deductible (less ' + money(dep) + ' deposit)' : 'Deductible (enter amount)', when: 'final', type: 'amt', v: ok ? r2(D0 - dep) : 0, lab: true, ded: true, need: !ok }]); }\n"
     "  if (ctx.kind === 'com' || fam === 'com') return K.clean(COMROWS);   /* owner 12/10: commercial / GC at any total — 10 / 40 / 40 / 10, the $10,000 rule does not apply */\n"
     "  if (T >= BIG) {   /* owner 12/10: a home's second payment is due Net 15 — we ask for it at the walkthrough */\n"
     "    return K.clean([{ id: 'd1', name: 'signing', when: 'signing', type: 'pct', v: 10, dep: true }, { id: 'd2', name: '50% complete', when: 'mark', atPct: 50, type: 'pct', v: 40, inv: 15, walk: 'mid' }, { id: 'd3', name: 'completion', when: 'final', type: 'pct', v: 50 }]); }\n"
     "  return K.clean([{ id: 'd1', name: 'Deposit', when: 'signing', type: 'amt', v: dep, lab: true }, { id: 'd2', name: 'Balance', when: 'final', type: 'rest', v: 0, lab: true, walk: 'final' }]);   /* owner 12/10: due at the final walkthrough, on completion */\n"
     "}\n"
     "/* $10,000 or more (not an insurance job): a deposit of at least $100 AND a progress payment before completion — never $100 + the rest at the end */\n"
     "function bigWhy(rows, total, kind){\n"
     "  if (kind === 'ins' || kind === 'com' || !(num(total) >= BIG)) return '';\n"
     "  var c = K.calc(rows, total), dep = c.rows.some(function(r){ return r.when === 'signing' && (r.credit ? r.base : r.amount) >= 99.995; }), mid = c.rows.some(function(r){ return !r.credit && (r.when === 'mark' || r.when === 'ins') && r.amount > 0.004; });\n"
     "  return dep && mid ? '' : 'A job of ' + money(BIG) + ' or more needs a deposit (at least $100) and at least one progress payment before completion — not $100 with the rest at the end. ↺ Template default sets 10 / 40 / 50. 💾 Save works; 📤 Send waits until it is fixed.';\n"
     "}\n"
     "function dedWhy(rows){ return K.clean(rows).some(function(r){ return r.ded && r.need; }) ? 'Deductible: none on file (or less than the deposit) — type the homeowner\\'s deductible balance in its row. 📤 Send waits until it is filled.' : ''; }\n"
     "function sendWhy(rows, total, kind){ return bigWhy(rows, total, kind) || dedWhy(rows); }\n"
     "function warnHtml(name, plan){ if (name !== 'quick' && name !== 'builder') return ''; var w = sendWhy(plan && plan.rows, plan && plan.total, plan && plan.kind); return w ? '<div class=\"pswarn\" data-ps-warn role=\"alert\">⚠ ' + esc(w) + '</div>' : ''; }")
once("var rows = K.clean(plan && plan.rows), c = K.calc(rows, plan && plan.total), def = defaultRows(plan && plan.key, plan && plan.tplKey);",
     "var rows = K.clean(plan && plan.rows), c = K.calc(rows, plan && plan.total), def = plan && plan.start ? K.clean(plan.start) : defaultRows(plan && plan.key, plan && plan.tplKey);   /* patch ESTPAYFIX */")
once("'<input data-ps-f=\"v\" data-i=\"' + i + '\" inputmode=\"decimal\" aria-label=\"Amount of payment ' + (i + 1) + '\" value=\"' + esc(r.v) + '\">' +",
     "(r.type === 'rest' ? '<span class=\"gm psrest\" data-ps-rest=\"' + i + '\">the rest of the contract</span>' : '<input data-ps-f=\"v\" data-i=\"' + i + '\" inputmode=\"decimal\" aria-label=\"Amount of payment ' + (i + 1) + '\"' + (r.need ? ' class=\"psneed\" placeholder=\"enter amount\"' : '') + ' value=\"' + esc(r.need ? '' : r.v) + '\">') +   /* patch ESTPAYFIX */")
once("opt('pct', '%', r.type) + opt('amt', '$', r.type) + '</select>'", "opt('pct', '%', r.type) + opt('amt', '$', r.type) + opt('rest', 'Rest', r.type) + '</select>'")
once("'<div class=\"pstx\" data-ps-text>Prints: '", "warnHtml(name, { rows: rows, total: plan && plan.total, kind: plan && plan.kind }) + '<div class=\"pstx\" data-ps-text>Prints: '")
once(".gcps select[data-ps-f=type]{width:62px!important;flex:0 0 62px!important}", ".gcps select[data-ps-f=type]{width:76px!important;flex:0 0 76px!important}")
once("'.gcps .pstx{", "'.gcps .pswarn{margin-top:6px;padding:6px 8px;border-radius:8px;font-weight:700;font-size:12.5px;background:#fffbeb;color:#92400e;border:1px solid #fde68a}.gcps .psneed{border-color:#d97706!important;background:#fffbeb!important}.gcps .psrest{flex:1 1 auto;font-weight:700}' +\n    '.gcps .pstx{")
once("else if (f === 'type') { r.type = v === 'amt' ? 'amt' : 'pct'; if (r.type === 'pct') delete r.credit; }",
     "else if (f === 'type') { r.type = v === 'amt' ? 'amt' : v === 'rest' ? 'rest' : 'pct'; if (r.type !== 'amt') delete r.credit; }   /* patch ESTPAYFIX: + the rest */")
once("else if (f === 'v') r.v = r2(Math.max(0, num(v)));",
     "else if (f === 'v') { r.v = r2(Math.max(0, num(v))); if (r.need && r.v > 0) { delete r.need; if (/enter amount/i.test(r.name)) r.name = 'Deductible (less ' + money(depAmt()) + ' deposit)'; } }   /* patch ESTPAYFIX: the deductible typed */")
once("else if (a === 'reset') rows = defaultRows(p.key, p.tplKey) || rows;",
     "else if (a === 'reset') { if (typeof H.reset === 'function') { H.reset(); H.repaint(); return; } rows = (p.start ? K.clean(p.start) : defaultRows(p.key, p.tplKey)) || rows; }   /* patch ESTPAYFIX: the default for this total and job */")
once("return { key: st.plan.key, rows: st.plan.rows, total: st.plan.total, tplKey: st.key };",
     "return { key: st.plan.key, rows: st.plan.rows, total: st.plan.total, tplKey: st.key, start: st.plan.start, kind: st.plan.kindP };")
once("  var tx = el.querySelector('[data-ps-text]'); if (tx) tx.textContent = 'Prints: ' + K.text(c);",
     "  var tx = el.querySelector('[data-ps-text]'); if (tx) tx.textContent = 'Prints: ' + K.text(c);\n"
     "  try { var wh = warnHtml(s(el.getAttribute('data-ps-host')), p), we = el.querySelector('[data-ps-warn]'); if (we) we.remove(); if (wh && tx) tx.insertAdjacentHTML('beforebegin', wh); } catch (e) {}   /* patch ESTPAYFIX */")
once("  nextOf: nextOf, forecast: forecast, won: won, canEdit: canEdit,",
     "  nextOf: nextOf, forecast: forecast, won: won, canEdit: canEdit, startRows: startRows, walkNote: walkNote, midNote: midNote, COMROWS: COMROWS, bigWhy: bigWhy, dedWhy: dedWhy, sendWhy: sendWhy, BIG: BIG,")

# 8. the quick form: the start schedule follows the total until a person changes it; ↺ goes back to following; 📤 waits on the rules
once("var st = S.cur, total = qTotal(st), key = 'dep5050', rows = null, p = proj(st.pid);", "var st = S.cur, total = qTotal(st), key = 'dep5050', rows = null, p = proj(st.pid), start = null, kind = '';")
once("key = pl.key; rows = pl.rows || null; } catch (e) { warn(e); }", "key = pl.key; rows = pl.rows || null; start = pl.start || null; kind = pl.kindP || ''; } catch (e) { warn(e); }")
once("  return { key: key, rows: rows, total: total, tplKey: st.paper };", "  return { key: key, rows: rows, total: total, tplKey: st.paper, start: start, kind: kind };")
once("repaint: function(){ paint(); } }); }", "repaint: function(){ paint(); }, reset: function(){ if (S.cur) { S.cur.sched = null; touch(); } } }); }   /* patch ESTPAYFIX: ↺ = follow the default again */")
once("_fe: !!st.sched, by: st.sched ? 'person' : 'default', at: at }", "_fe: !!st.sched, by: st.sched ? 'person' : 'default', auto: !st.sched, at: at }")
once("sched: e.drawPlan && e.drawPlan._fe && Array.isArray(e.drawPlan.rows) && e.drawPlan.rows.length ? clone(e.drawPlan.rows) : null };",
     "sched: e.drawPlan && (e.drawPlan._fe || e.drawPlan.auto !== true) && Array.isArray(e.drawPlan.rows) && e.drawPlan.rows.length ? clone(e.drawPlan.rows) : null };   /* patch ESTPAYFIX: a saved schedule is kept; one never changed (auto) follows the total */")
once("st.paper = paperFor(st.pid, { paper: stx.paper }); st.pay = payStart(st.pid, st.paper);",
     "st.paper = paperFor(st.pid, { paper: stx.paper }); st.pay = payStart(st.pid, st.paper);\n"
     "  try { if (st.pay && !st.pay.final && W._gcPropTerms.state({ pid: st.pid, proposalTemplate: st.paper || 'std', jobType: s(p && (p.type || p.jobType)) || s(lead && lead.type), lines: [], totalCharge: 0 }).plan.key !== 'c1040') st.pay.final = 'completion'; } catch (e) {}   /* patch ESTPAYFIX: the new schedules end at completion */")
once("else if ((a = t.getAttribute('data-qe-price')) != null) { st.sections[+a].price = s(t.value); }",
     "else if ((a = t.getAttribute('data-qe-price')) != null) { st.sections[+a].price = s(t.value); qSchedFollow(); }   /* patch ESTPAYFIX */")
once("function qSchedWhy(){",
     "function qSchedFollow(){ var b = D.querySelector('#gc-qe [data-qe-sched]'); if (!b || !W._gcPayTerms) return; var h = qSchedHtml(); if (h && b.innerHTML !== h) b.innerHTML = h; }   /* patch ESTPAYFIX: the amounts (and a default) follow the prices */\n"
     "function qSchedWhy(){")
once("var qsw = qSchedWhy(); if (qsw) return qsw;",
     "var qsw = qSchedWhy(); if (qsw) return qsw;\n"
     "  if (forSend && W._gcPayTerms && W._gcPayTerms.sendWhy) { var qp9 = qPlan(), sw9 = qp9.rows ? W._gcPayTerms.sendWhy(qp9.rows, qp9.total, qp9.kind) : ''; if (sw9) return 'Payment schedule: ' + sw9; }   /* patch ESTPAYFIX: Save works, Send waits */")
# … the rule (PAYTERMS' page module)
once("W._gcPayTerms = Object.assign({}, K, { core: K, draws: draws,",
     "/* patch ESTPAYFIX: \"Final payment due on completion\" — the last payment (not a credited deposit) is due on completion: its Net days\n"
     "   go while it is on (amounts unchanged); off → the template's Net days for that row come back (the same row id and \"when\") */\n"
     "function finalOnDone(rows, on, key, tplKey){\n"
     "  var R = K.clean(rows), L = -1; R.forEach(function(r, i){ if (!r.credit) L = i; }); if (L < 0) return R;\n"
     "  if (on) { delete R[L].net; return R; }\n"
     "  if (!R[L].net) { var d = defaultRows(key, tplKey) || [], m = d.filter(function(x){ return x.id === R[L].id && x.when === R[L].when && num(x.net) > 0; })[0]; if (m) R[L].net = m.net; }\n"
     "  return R;\n"
     "}\n"
     "W._gcPayTerms = Object.assign({}, K, { core: K, finalOnDone: finalOnDone, draws: draws,")

# 7b. typing the flagged deductible: the box loses its flag and the row its "(enter amount)" name as you type (no redraw under the finger)
once("  H.set(editRow(H, +t.getAttribute('data-i'), f, t.value), true); refresh(el, H);\n",
     "  H.set(editRow(H, +t.getAttribute('data-i'), f, t.value), true); refresh(el, H);\n"
     "  if (f === 'v' && t.classList.contains('psneed') && num(t.value) > 0) { try { var ri = +t.getAttribute('data-i'), rr = K.clean(H.plan().rows)[ri], nm = el.querySelector('[data-ps-f=\"name\"][data-i=\"' + ri + '\"]'); t.classList.remove('psneed'); t.removeAttribute('placeholder'); if (nm && rr) nm.value = rr.name; } catch (x) {} }   /* patch ESTPAYFIX */\n")
# 9. the payment schedule's look on the phone: three modules shared the style id "gcps-css" (the approvals card's, PHONESAVE's one-tap
#    cell field and the schedule editor), so the one drawn first won — a PM who opened the job page / approvals first got the schedule
#    with no styles at all (every box a full-width text box, the "when" words cut off). Each has its own id now, and PHONESAVE's
#    rules are scoped to its own field (it also used the class .gcps).
once("function css(){\n  if (D.getElementById('gcps-css')) return;\n  var x = D.createElement('style'); x.id = 'gcps-css';\n",
     "function css(){\n  if (D.getElementById('gcps-pay-css')) return;   /* patch ESTPAYFIX: its own id (two other modules used gcps-css) */\n  var x = D.createElement('style'); x.id = 'gcps-pay-css';\n")
once("function css(){\n  if (D.getElementById('gcps-css')) return;\n  var st = D.createElement('style'); st.id = 'gcps-css';\n  st.textContent = '._ap2Card",
     "function css(){\n  if (D.getElementById('gcps-ap-css')) return;   /* patch ESTPAYFIX: its own id */\n  var st = D.createElement('style'); st.id = 'gcps-ap-css';\n  st.textContent = '._ap2Card")
_ps0 = "function css(){\n  if (D.getElementById('gcps-css')) return;\n  var st = D.createElement('style'); st.id = 'gcps-css';\n  st.textContent = '.gcps{display:inline-flex"
assert t.count(_ps0) == 1, ('ESTPAYFIX anchor PHONESAVE css', t.count(_ps0))
_pi = t.index(_ps0); _pe = t.index("(D.head || D.documentElement).appendChild(st);\n}", _pi)
_blk = t[_pi:_pe]; assert _blk.count('.gcps') == 5, _blk.count('.gcps')
_blk = _blk.replace("D.getElementById('gcps-css')) return;", "D.getElementById('gcps-phone-css')) return;   /* patch ESTPAYFIX: its own id, its rules scoped to its own field */").replace("st.id = 'gcps-css';", "st.id = 'gcps-phone-css';").replace('.gcps', '.gcps[data-gcps]')
PAIRS.append((t[_pi:_pe], _blk)); t = t[:_pi] + _blk + t[_pe:]
# 10. owner 12/10: "Don't have the adds up to 100 percent check, just make sure it adds up and suggest numbers to make it add up."
#     The check is in dollars (the core above). Adds up → a small green "✓ Adds up to $X"; not → a neutral amber line
#     "Payments come to $X — $Y short / over" with one-tap fixes (each shows its new number; nothing changes until tapped):
#     put the difference on the last payment · make the last one "the rest" · spread evenly (all % rows). 💾 Save always works;
#     📤 Send (and 👁 Preview) wait only while it does not add up. The $10,000 rule and the deductible flag stay.
once("function sumHtml(c){ return c.ok ? (c.total > 0 ? '✓ Adds up to 100% of ' + money(c.total) : '✓ Adds up to 100%') : '⚠ ' + c.why; }",
     "function sumHtml(c){ return c.ok ? (c.total > 0 ? '✓ Adds up to ' + money(c.total) : '') : c.why; }   /* patch ESTPAYFIX: dollars, no 100% rule */\n"
     "function sumCls(c){ return 'pssum ' + (c.ok ? (c.total > 0 ? 'ok' : 'nt') : 'bad'); }\n"
     "function pTxt(v){ return (+r2(v).toFixed(2)) + '%'; }\n"
     "/* the one-tap fixes for a schedule that does not come to the contract total — each only if it really fixes it */\n"
     "function fixes(rows, T){\n"
     "  var R = K.clean(rows), out = [], c0 = K.calc(R, T); T = c0.total; if (c0.ok || !(T > 0) || !R.length || !c0.diff) return out;\n"
     "  var ti = -1, li = -1; R.forEach(function(r, i){ if (!r.credit) { li = i; if (r.type !== 'rest') ti = i; } });\n"
     "  if (ti >= 0) {\n"
     "    var A = K.clean(R), x = A[ti];\n"
     "    if (x.type === 'pct') { x.v = Math.round((x.v + c0.diff / T * 100) * 100) / 100; if (!K.calc(A, T).ok) { A = K.clean(R); x = A[ti]; x.type = 'amt'; x.v = r2(c0.rows[ti].amount + c0.diff); delete x.dep; } }\n"
     "    else x.v = r2(x.v + c0.diff);\n"
     "    if (x.v > 0 && K.calc(A, T).ok) out.push({ k: 'last', rows: A, label: 'Put the difference on the last payment → ' + (x.type === 'pct' ? pTxt(x.v) + ' (' + money(K.calc(A, T).rows[ti].amount) + ')' : money(x.v)) });\n"
     "  }\n"
     "  if (li >= 0 && !c0.rests) { var B = K.clean(R); B[li].type = 'rest'; B[li].v = 0; delete B[li].dep; B[li].lab = true; if (B[li].when === 'final' || !B[li].name) B[li].name = 'Balance'; var cB = K.calc(B, T); if (cB.ok && cB.rows[li].amount > 0) out.push({ k: 'rest', rows: B, label: 'Make the last one “the rest” → ' + money(cB.rows[li].amount) }); }\n"
     "  if (R.length > 1 && R.every(function(r){ return r.type === 'pct' && !r.credit; })) {\n"
     "    var n = R.length, each = Math.floor(10000 / n) / 100, lastV = r2(100 - each * (n - 1)), E = K.clean(R); E.forEach(function(r, i){ r.v = i === n - 1 ? lastV : each; });\n"
     "    if (K.calc(E, T).ok) out.push({ k: 'even', rows: E, label: 'Spread evenly → ' + pTxt(each) + (lastV !== each ? ' each, the last ' + pTxt(lastV) : ' each') });\n"
     "  }\n"
     "  return out;\n"
     "}\n"
     "function fixHtml(p){ var f = []; try { f = fixes(p && p.rows, p && p.total); } catch (e) { warn(e); } return f.length ? '<div class=\"psfix\" data-ps-fix><div class=\"psfixh\">Make it add up (one tap):</div>' + f.map(function(x){ return '<button type=\"button\" data-ps-a=\"fix\" data-fix=\"' + x.k + '\">' + esc(x.label) + '</button>'; }).join('') + '</div>' : ''; }")
once("'<div class=\"pssum ' + (c.ok ? 'ok' : 'bad') + '\" data-ps-sum role=\"status\">' + esc(sumHtml(c)) + '</div>' +",
     "'<div class=\"' + sumCls(c) + '\" data-ps-sum role=\"status\">' + esc(sumHtml(c)) + '</div>' + fixHtml({ rows: rows, total: plan && plan.total }) +   /* patch ESTPAYFIX */")
once("  var sm = el.querySelector('[data-ps-sum]'); if (sm) { sm.className = 'pssum ' + (c.ok ? 'ok' : 'bad'); sm.textContent = sumHtml(c); }",
     "  var sm = el.querySelector('[data-ps-sum]'); if (sm) { sm.className = sumCls(c); sm.textContent = sumHtml(c); var fo = el.querySelector('[data-ps-fix]'); if (fo) fo.remove(); var fh = fixHtml(p); if (fh) sm.insertAdjacentHTML('afterend', fh); }   /* patch ESTPAYFIX: the fixes follow the numbers */")
once("  else if (a === 'reset') {",
     "  else if (a === 'fix') { var fx = fixes(p.rows, p.total).filter(function(x){ return x.k === b.getAttribute('data-fix'); })[0]; if (!fx) { H.repaint(); return; } rows = fx.rows; }   /* patch ESTPAYFIX: a one-tap fix */\n"
     "  else if (a === 'reset') {")
once(".gcps .pssum.bad{background:#fef2f2;color:#991b1b;border:1px solid #fecaca}",
     ".gcps .pssum.bad{background:#fffbeb;color:#92400e;border:1px solid #fde68a}.gcps .pssum.nt{display:none}"
     ".gcps .psfix{display:flex;flex-direction:column;gap:6px;margin-top:6px}.gcps .psfixh{font-size:12px;font-weight:700;color:#92400e}"
     ".gcps .psfix button{min-height:44px!important;width:100%!important;text-align:left!important;padding:8px 12px!important;border:1px solid #f59e0b!important;border-radius:10px!important;background:#fff!important;color:#78350f!important;font-weight:700!important;font-size:13.5px!important;cursor:pointer;touch-action:manipulation}")
once("var c = K.calc(pl.rows, pl.total); if (c.ok) return false;",
     "var c = K.calc(pl.rows, pl.total); if (c.ok || true) return false;   /* patch ESTPAYFIX (owner 12/10): Save always works — the schedule's own line says what is off and offers the fixes */")
# the quick form: Save always works; Send and Preview wait while it does not add up
once("function ready(forSend){", "function ready(forSend, forPv){")
once("  var qsw = qSchedWhy(); if (qsw) return qsw;\n", "  if (forSend || forPv) { var qsw = qSchedWhy(); if (qsw) return qsw; }   /* patch ESTPAYFIX: 💾 Save always works */\n")
once("  var why = ready(false); if (why) { status(why, 'warn'); return; }\n  wrapPaper();", "  var why = ready(false, true); if (why) { status(why, 'warn'); return; }\n  wrapPaper();")
# 11. owner 12/10: commercial / GC at any total 10 / 40 / 40 / 10 (first day on site · 50% complete · substantial completion · Net 30
#     after completion); each payment due Net X from its milestone invoice, X = the customer's terms on file (customers[].gcInfo.payTerms,
#     the field 💳 invoices already read) — none on file → Net 30 and a small Net 15 / Net 30 picker that saves to the customer record.
#     The completion switch stays off for commercial. A home's second payment is due Net 15 — asked for at the walkthrough (12. below).
once("function qTotal(st){",
     "/* patch ESTPAYFIX: the customer's own terms (customers[].gcInfo.payTerms — what 💳 invoices read), for commercial / GC jobs */\n"
     "function custRec(st){ var p = proj(st.pid), name = low(s(p && p.client) || s(st.overview && st.overview.to)); if (!name) return null; return arr((W._crm || {}).customers).filter(function(c){ return c && low(c.name) === name; })[0] || null; }\n"
     "function custNet(st){ var c = custRec(st), m = /net\\s*(\\d+)/i.exec(s(c && c.gcInfo && c.gcInfo.payTerms)); return m ? Math.max(0, Math.min(120, +m[1])) : 0; }\n"
     "function saveCustTerms(st, d){ var c = custRec(st); if (!c) return false; var id = s(c.id), nm = low(c.name);\n"
     "  var L = arr((W._crm || {}).customers).map(function(x){ return x && (id ? s(x.id) === id : low(x.name) === nm) ? Object.assign({}, x, { gcInfo: Object.assign({}, x.gcInfo || {}, { payTerms: 'Net ' + d }), updatedAt: new Date().toISOString() }) : x; });\n"
     "  var up = function(x){ return x && (id ? s(x.id) === id : low(x.name) === nm) ? Object.assign({}, x, { gcInfo: Object.assign({}, x.gcInfo || {}, { payTerms: 'Net ' + d }), updatedAt: new Date().toISOString() }) : x; };   /* like every customer save: the screen, this device, the cloud */\n"
     "  try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {} try { if (W._setCustomers) W._setCustomers(function(prev){ return Array.isArray(prev) ? prev.map(up) : L; }); } catch (e) { warn(e); } try { if (W._crm) W._crm.customers = L; } catch (e) {}\n"
     "  try { if (W.idbSet) W.idbSet('customers', L); } catch (e) {} try { var f = W._supaUpsertNow || W._supaUpsert; if (f) f('customers', L); } catch (e) { warn(e); } return true; }\n"
     "function qKindOf(st){ try { var p = proj(st.pid); return s(W._gcPropTerms.state({ id: st.id || 'quick', pid: st.pid, proposalTemplate: st.paper || 'std', client: s(st.overview && st.overview.to), jobType: s(p && (p.type || p.jobType)), lines: [], totalCharge: 0 }).plan.kindP); } catch (e) { return ''; } }\n"
     "function qKind(){ return S.cur ? qKindOf(S.cur) : ''; }\n"
     "function qCustPay(st){ if (qKindOf(st) !== 'com') return; var n = custNet(st) || 30; st.pay = { key: 'net' + n, days: n, final: '', by: 'cust' }; }\n"
     "function qTermsHtml(st){ var c = custRec(st), on = custNet(st), d = Math.round(num(st.pay && st.pay.days)) || on || 30;\n"
     "  return '<div data-qe-terms style=\"margin:10px 0 0;padding:10px 12px;border:1px solid #d1d5db;border-radius:12px;background:#fff\"><label for=\"gc-qe-ct\" style=\"margin:0\">Terms: Net ' + d + (on ? ' (' + esc(c.name) + '’s terms)' : ' (set the customer’s terms)') + '</label>' +\n"
     "    '<select id=\"gc-qe-ct\" data-qe-f=\"cterms\">' + [15, 30].map(function(n){ return '<option value=\"' + n + '\"' + (n === d ? ' selected' : '') + '>Net ' + n + '</option>'; }).join('') + (d !== 15 && d !== 30 ? '<option value=\"' + d + '\" selected>Net ' + d + '</option>' : '') + '</select>' +\n"
     "    '<small style=\"display:block;margin-top:4px;color:#4b5563;font-size:12.5px\">Each payment is due Net ' + d + ' from its milestone invoice; the last 10% is always Net 30 after completion.' + (c ? (on ? '' : ' Your pick is saved to ' + esc(c.name) + '’s record for their next job.') : ' No customer record yet — this estimate only.') + '</small></div>'; }\n"
     "function qTotal(st){")
once("  return st;\n}\nfunction fromEst(e){", "  try { qCustPay(st); } catch (e) {}   /* patch ESTPAYFIX: commercial — the customer's terms on file (or Net 30) */\n  return st;\n}\nfunction fromEst(e){")
once("  if (f === 'final') { st.pay = Object.assign({}, st.pay || { key: 'net30', days: 30 }, { final: t.checked ? 'completion' : '' }); touch(); paint(); return; }",
     "  if (f === 'cterms') { var cd = Math.round(num(t.value)) || 30; st.pay = { key: 'net' + cd, days: cd, final: '', by: 'cust' }; saveCustTerms(st, cd); touch(); paint(); return; }   /* patch ESTPAYFIX: saved to the customer's record */\n"
     "  if (f === 'final') { st.pay = Object.assign({}, st.pay || { key: 'net30', days: 30 }, { final: t.checked ? 'completion' : '' }); touch(); paint(); return; }")
# 12. a home's payment #2: due Net 15 from its milestone invoice; the 🏁 Final walkthrough reminds the PM (shown only)
once("net: r.net || 0, dep: !!r.dep };", "net: r.net || 0, dep: !!r.dep, inv: r.inv || 0, walk: r.walk || '' };   /* patch ESTPAYFIX */")
once("      var nr = due.filter(function(d){ return d.row && d.net > 0; })[0]; if (nr) return",
     "      var ir = due.filter(function(d){ return d.row && d.inv > 0; })[0]; if (ir) return plus(today, ir.inv);   /* patch ESTPAYFIX: a home's payment #2 — Net 15 from its milestone invoice */\n"
     "      var nr = due.filter(function(d){ return d.row && d.net > 0; })[0]; if (nr) return")
once("      '<div class=\"gc-a8-note\">Walk the job with the customer, check off the punch list",
     "      (W._gcPayTerms && W._gcPayTerms.walkNote ? W._gcPayTerms.walkNote(p) : '') +   /* patch ESTPAYFIX: payment #2 is asked for at the walkthrough */\n"
     "      '<div class=\"gc-a8-note\">Walk the job with the customer, check off the punch list")
# 13. a schedule change clears an old "Payment schedule: …" message above the buttons (it no longer says what is on screen)
once("set: function(rows){ if (S.cur) { S.cur.sched = rows; touch(); } }",
     "set: function(rows){ if (S.cur) { S.cur.sched = rows; touch(); if (S.msg && /^Payment schedule:/.test(S.msg[0])) unstatus(); } }")
once("reset: function(){ if (S.cur) { S.cur.sched = null; touch(); } }",
     "reset: function(){ if (S.cur) { S.cur.sched = null; touch(); if (S.msg && /^Payment schedule:/.test(S.msg[0])) unstatus(); } }")
# 14. owner 12/10: "If jobs are dragged from 0-100 then only the one draw comes … don't make multiple invoices for each draw, just group all
#     together." makeDrawInvoice already puts every draw a progress change makes due on ONE invoice (a labelled line each). Now a later
#     change adds its draws to this job's draw invoice that is still an unsent draft, instead of a second invoice; a sent one is never
#     touched (the new draws get their own invoice). The 🏁 Final walkthrough's signature on a draw-plan job goes the same way (the
#     plan's remaining draws, merged), not a separate lump "Final" invoice the plan would bill again.
once("  if (typeof W._setInvoices === 'function') W._setInvoices(function(l){ return (Array.isArray(l) ? l : []).concat([inv]); });\n  else if (W._gcApplySync) W._gcApplySync('invoices', arr(C().invoices).concat([inv]));",
     "  var open = invsOf(p.id).filter(function(iv){ return iv && iv.createdBy === 'draw-plan' && arr(iv.drawIds).length && /^draft$/i.test(s(iv.status)) && !s(iv.sentAt) && !s(iv.emailedAt) && !s(iv.sent) && !s(iv.qboId) && iv.deleted !== true; })[0];   /* patch ESTPAYFIX: one invoice */\n"
     "  if (open) {\n"
     "    var ids0 = arr(open.drawIds), addL = inv.drawLines.filter(function(l){ return ids0.indexOf(l.id) < 0; }); if (!addL.length) return open;\n"
     "    var lines = arr(open.drawLines).concat(addL), tot = r2(lines.reduce(function(a, l){ return a + num(l.amt); }, 0));\n"
     "    var mg = Object.assign({}, open, { drawIds: ids0.concat(addL.map(function(l){ return l.id; })), drawLines: lines, amt: tot, desc: 'Draw ready — job at ' + Math.round(pct) + '%: ' + money(tot) + ' (' + lines.map(function(l){ return s(l.desc); }).join(' + ') + ')', due: inv.due, why: inv.why, updatedAt: new Date().toISOString() });\n"
     "    var swap = function(l){ return (Array.isArray(l) ? l : []).map(function(x){ return x && s(x.id) === s(open.id) ? mg : x; }); };\n"
     "    if (typeof W._setInvoices === 'function') W._setInvoices(swap); else if (W._gcApplySync) W._gcApplySync('invoices', swap(C().invoices));\n"
     "    try { if (W._crm && Array.isArray(W._crm.invoices)) W._crm.invoices = swap(W._crm.invoices); } catch (x) {}\n"
     "    try { var aq = JSON.parse(localStorage.getItem('gc_invoice_approvals') || '[]'), ch = false; aq.forEach(function(a){ if (a && a.invId === mg.id && a.status === 'pending') { a.amt = mg.amt; a.desc = mg.desc; ch = true; } }); if (ch) localStorage.setItem('gc_invoice_approvals', JSON.stringify(aq)); } catch (x) {}   /* the ✅ Approvals card shows the new total */\n"
     "    return mg;\n"
     "  }\n"
     "  if (typeof W._setInvoices === 'function') W._setInvoices(function(l){ return (Array.isArray(l) ? l : []).concat([inv]); });\n  else if (W._gcApplySync) W._gcApplySync('invoices', arr(C().invoices).concat([inv]));")
once("      var amt = r2(contract - billed);\n",
     "      var amt = r2(contract - billed), dpIv = null, isPlan = !!(p.drawMode === 'plan' && p.drawPlan && W._gcPropTerms && W._gcPropTerms.makeDrawInvoice);   /* patch ESTPAYFIX: a draw-plan job — the plan's remaining draws, on one invoice */\n"
     "      if (isPlan) { try { dpIv = W._gcPropTerms.makeDrawInvoice(Object.assign({}, p, { pct: 100 }), 100, 'milestone'); } catch (e) {} }\n")
once("      if (contract > 0 && amt > 0.01) {\n        var d = today(); invId = 'INV_WT_'",
     "      if (dpIv) { invId = s(dpIv.id); note = 'the draw invoice ' + money(num(dpIv.amt)); }\n      else if (contract > 0 && amt > 0.01 && !isPlan) {\n        var d = today(); invId = 'INV_WT_'")
# 8b. the quick form's state() reports the payment choice (the switch, the person's own schedule) for tests / support
once("cur: S.cur && { id: S.cur.id, pid: S.cur.pid, leadId: S.cur.leadId, starter: S.cur.starter, paper: S.cur.paper, sections: clone(S.cur.sections) },",
     "cur: S.cur && { id: S.cur.id, pid: S.cur.pid, leadId: S.cur.leadId, starter: S.cur.starter, paper: S.cur.paper, sections: clone(S.cur.sections), pay: S.cur.pay ? clone(S.cur.pay) : null, sched: !!S.cur.sched },   /* patch ESTPAYFIX */")
# 3. the form's messages: their own line (not the first template chip)
once("'<div class=\"st\" data-qe-st role=\"status\"", "'<div class=\"st\" data-qe-st data-qe-msg role=\"status\"")
once("D.querySelector('#gc-qe [data-qe-st]')", "D.querySelector('#gc-qe [data-qe-msg]')", 2)

# 4. the "when" dropdown: its own full-width row
once(".gcps select[data-ps-f=when]{flex:1 1 150px!important;width:auto!important;min-width:0!important}",
     ".gcps select[data-ps-f=when]{flex:1 1 100%!important;width:100%!important;min-width:0!important}")

# 5. the PM's simple phone job page: every PM-type role (FIELDSIMPLE) and their own-job portal tiles (FIELDPORTAL)
once("function pmRole(){ var r = role(); return /project\\s*manager|\\bapm\\b|assistant\\s*p/i.test(r) && !/admin|owner|office/i.test(r); }",
     "function pmRole(){ var r = role(); return (/project\\s*manager|\\bapm\\b|assistant\\s*p|\\bpm\\b/i.test(r) || !!(W._gcApmRole && W._gcApmRole(r))) && !/admin|owner|office/i.test(r); }   /* patch ESTPAYFIX: every PM-type role (Roofing PM, Senior PM, APM) */")
once("function pmRole(){ return /project manager|\\bapm\\b|assistant p/i.test(role()); }\nfunction perms(p){",
     "function pmRole(){ return /project manager|\\bapm\\b|assistant p|\\bpm\\b/i.test(role()); }   /* patch ESTPAYFIX */\nfunction perms(p){")

# 6. the schedule core (netlify/functions/_lib/payterms.js — the portal's server — and its copy in index.html, word for word):
#    a "rest of the contract" row (type 'rest': the Balance / the insurance payments), labelled rows (lab: "Deposit at signing",
#    "Balance due at completion", "Insurance payment(s) due as the insurance company pays …", "Deductible (less $100 deposit) due at
#    completion"), "When insurance pays" in the when list, a deductible row with nothing on file is flagged (need) — never guessed.
CORE = [
 ("var WHEN = { signing: 'At signing', mark: 'Milestone (staff mark it)', final: 'Completion', punch: 'Completion + punch list' };",
  "var WHEN = { signing: 'At signing', mark: 'Milestone (staff mark it)', final: 'Completion', punch: 'Completion + punch list', ins: 'When insurance pays' };   /* patch ESTPAYFIX: + as the insurance company pays */"),
 ("var when = WHEN[s(r.when)] ? s(r.when) : 'mark', type = s(r.type) === 'amt' ? 'amt' : 'pct';",
  "var when = WHEN[s(r.when)] ? s(r.when) : 'mark', type = s(r.type) === 'amt' ? 'amt' : s(r.type) === 'rest' ? 'rest' : 'pct';   /* patch ESTPAYFIX: rest = the rest of the contract */"),
 ("    if (r.dep === true && type === 'pct' && when === 'signing') o.dep = true;   /* a % deposit (\"10% deposit at signing\") */\n",
  "    if (r.dep === true && type === 'pct' && when === 'signing') o.dep = true;   /* a % deposit (\"10% deposit at signing\") */\n"
  "    if (type === 'rest') { o.v = 0; delete o.credit; }   /* patch ESTPAYFIX: its amount is the contract total less every other payment */\n"
  "    if (r.lab === true) o.lab = true;   /* the name is the payment's label (\"Deposit\", \"Balance\", \"Deductible …\") */\n"
  "    if (r.ded === true && type === 'amt') o.ded = true; if (o.ded && r.need === true) o.need = true;   /* the deductible; need: none on file — never guessed */\n"),
 ("  R.forEach(function(r){ if (r.type === 'pct') pctSum = r2(pctSum + r.v); else if (!r.credit) fixed = r2(fixed + r.v); });",
  "  R.forEach(function(r){ if (r.type === 'pct') pctSum = r2(pctSum + r.v); else if (r.type === 'amt' && !r.credit) fixed = r2(fixed + r.v); });\n"
  "  var rests = R.filter(function(r){ return r.type === 'rest'; }).length;   /* patch ESTPAYFIX */"),
 ("  out.forEach(function(r){ r.amount = r2(r.base - r.less); });\n",
  "  out.forEach(function(r){ r.amount = r2(r.base - r.less); });\n"
  "  if (rests) { var paid = r2(out.reduce(function(a, r){ return a + (r.type === 'rest' ? 0 : r.amount); }, 0)); out.forEach(function(r){ if (r.type === 'rest') { r.amount = rests === 1 ? r2(T - paid) : 0; r.base = r.amount; } }); }   /* patch ESTPAYFIX: the rest of the contract */\n"),
 ("  if (T > 0) { if (Math.abs(exact - T) > 0.01) ok = false; }\n  else if (fixed > 0 || Math.abs(pctSum - 100) > 0.005) ok = false;",
  "  if (rests) { if (rests > 1) { ok = false; why = 'Only one payment can be \"the rest\" of the contract.'; } else if (T > 0 && exact > T + 0.01) { ok = false; why = 'Payments come to ' + money(r2(exact)) + ' before the balance — ' + money(r2(exact - T)) + ' over.'; } }   /* patch ESTPAYFIX: a fixed amount + the rest is complete */\n"
  "  else if (T > 0) { if (Math.abs(exact - T) > 0.01) ok = false; }\n  else if (fixed > 0 || Math.abs(pctSum - 100) > 0.005) ok = false;"),
 ("  if (ok && T > 0) {   /* the last non-credit row takes the cents */",
  "  if (ok && T > 0 && !rests) {   /* the last non-credit row takes the cents (a \"rest\" row already does) */"),
 ("  return { ok: ok, why: ok ? '' : why, rows: out, total: T, pctSum: pctSum, fixed: fixed, sum: sumAll };",
  "  return { ok: ok, why: ok ? '' : why, rows: out, total: T, pctSum: pctSum, fixed: fixed, sum: sumAll, rests: rests, diff: T > 0 ? r2(T - exact) : 0 };"),
 ("function rowText(r, withAmt){\n",
  "function rowText(r, withAmt){\n"
  "  if (r.lab || r.type === 'rest') {   /* patch ESTPAYFIX: \"Deposit at signing: $100\" · \"Balance due at completion: $9,900\" · \"Insurance payment(s) due as the insurance company pays …\" */\n"
  "    var L = s(r.name) || (r.type === 'rest' ? 'Balance' : r.ded ? 'Deductible' : 'Payment'); if (r.need) L = 'Deductible (enter amount)';\n"
  "    var w = r.when === 'signing' ? ' at signing' : r.when === 'ins' ? ' due as the insurance company pays (each check as it is received: the first / ACV check, then depreciation and supplements)' : r.net > 0 ? ' due Net ' + r.net + ' after completion' : r.when === 'punch' ? ' due at completion (and the punch list)' : r.when === 'final' ? ' due at completion' : ' due ' + words('the milestone', 'at');\n"
  "    var hd = (r.type === 'pct' ? pctTxt(r.v) + ' ' : '') + L + w;\n"
  "    if (r.need) return hd;\n"
  "    if (!withAmt || !(r.amount != null)) return hd + (r.type === 'amt' ? ': ' + money(r.v) : '');\n"
  "    return hd + ': ' + money(r.amount);\n"
  "  }\n"),
 ("  if (r.when === 'punch' && !/punch/i.test(head)) head += ' (and the punch list)';\n",
  "  if (r.when === 'punch' && !/punch/i.test(head)) head += ' (and the punch list)';\n"
  "  if (r.when === 'ins') head = (r.credit ? 'Deposit' : r.type === 'amt' ? money(r.v) : pctTxt(r.v)) + ' when the insurance company pays' + (s(r.name) ? ' (' + s(r.name) + ')' : '');   /* patch ESTPAYFIX */\n"),
 ("  else if (T > 0) { if (Math.abs(exact - T) > 0.01) ok = false; }\n  else if (fixed > 0 || Math.abs(pctSum - 100) > 0.005) ok = false;\n  if (!ok && !why) {\n    if (T > 0) { sumAll = r2(exact); var sp = r2(sumAll / T * 100); why = 'The payments add up to ' + money(sumAll) + ' (' + pctTxt(sp) + ') — they must add up to 100% of ' + money(T) + (sumAll < T ? ' (' + money(T - sumAll) + ' short).' : ' (' + money(sumAll - T) + ' over).'); }\n    else why = fixed > 0 ? 'Enter the prices first — a $ payment needs the contract total to check it adds up.' : 'The % payments add up to ' + pctTxt(pctSum) + ' — they must add up to 100%.';\n  }\n",
  "  else if (T > 0) { if (Math.abs(exact - T) > 0.01) ok = false; }   /* patch ESTPAYFIX (owner 12/10): the check is in dollars — % rows + $ rows + the rest come to the contract total; no \"100%\" rule, nothing to check before there is a price */\n  if (!ok && !why && T > 0) { sumAll = r2(exact); why = 'Payments come to ' + money(sumAll) + ' — ' + (sumAll < T ? money(r2(T - sumAll)) + ' short' : money(r2(sumAll - T)) + ' over') + '.'; }\n"),
 ("    if (r.lab === true) o.lab = true;",
  "    if (r.site === true) o.site = true;   /* patch ESTPAYFIX: commercial's first payment — on the first day on site */\n    if (num(r.inv) > 0) o.inv = Math.min(120, Math.round(num(r.inv)));   /* due N days from its milestone invoice (a home's payment #2: 15) */\n    if (r.walk === 'mid' || r.walk === 'final') o.walk = r.walk;   /* asked for at the (mid-job / final) walkthrough */\n    if (r.lab === true) o.lab = true;"),
 ("function rowText(r, withAmt){\n  if (r.lab || r.type === 'rest') {",
  "function rowText(r, withAmt){   /* patch ESTPAYFIX: + \"due within 15 days — we ask for it at the walkthrough\" */\n  var t0 = rowText0(r, withAmt); return r.inv > 0 ? t0 + ' (due within ' + r.inv + ' days' + (r.walk ? ' — we ask for it at the ' + (r.walk === 'mid' ? 'mid-job' : 'final') + ' walkthrough' : '') + ')' : t0;\n}\nfunction rowText0(r, withAmt){\n  if (r.walk === 'final' && r.when === 'final' && !(r.inv > 0)) { var hb = (r.type === 'pct' ? pctTxt(r.v) + ' ' : '') + (s(r.name) || 'Balance') + ' due at the final walkthrough'; return withAmt && r.amount != null ? hb + ': ' + money(r.amount) : hb + (r.type === 'amt' ? ': ' + money(r.v) : ''); }   /* owner 12/10: a home under $10,000 */\n  if (r.site) { var hs = (r.type === 'amt' ? money(r.v) : pctTxt(r.v)) + ' on the first day on site (start / mobilization)'; return withAmt && r.amount != null ? hs + ': ' + money(r.amount) : hs; }\n  if (r.lab || r.type === 'rest') {"),
]
def core(txt, where):
    for old, new in CORE:
        c = txt.count(old); assert c == 1, ('ESTPAYFIX core anchor', where, c, old[:100]); txt = txt.replace(old, new)
    return txt
CF = os.path.join(ROOT, 'netlify/functions/_lib/payterms.js')
cf0 = open(CF, encoding='utf-8').read()
assert cf0 in t or 'patch ESTPAYFIX: + as the insurance company pays' in cf0, 'ESTPAYFIX: index.html\'s schedule core is not netlify/functions/_lib/payterms.js'
if 'patch ESTPAYFIX: + as the insurance company pays' not in cf0:
    cf1 = core(cf0, 'payterms.js'); t = t.replace(cf0, cf1); open(CF, 'w', encoding='utf-8').write(cf1)
else:
    assert cf0 not in t or True
    old_core = None
    # payterms.js already patched (a rerun on a fresh index.html): copy it in
    import re as _re
    m = _re.search(r"<script id=\"gc-patch-payterms\">\n\(function\(\)\{ var module = \{ exports: \{\} \};\n([\s\S]*?)window\._gcPayTermsCore = module\.exports; \}\)\(\);", t)
    assert m, 'ESTPAYFIX: the core block'
    t = t[:m.start(1)] + cf0 + t[m.end(1):]

open(p, 'w', encoding='utf-8').write(t)
# the tools/*.js copies of the patches changed here get the same edits (each one only where its old words are in that file)
for f in ('fieldsimple.js', 'fieldportal.js', 'payterms_tail.js', 'propterms.js', 'quickest_tail.js', 'portalsignup_tail.js', 'phonesave_tail.js'):
    fp = os.path.join(ROOT, 'tools', f)
    if not os.path.exists(fp): continue
    c0 = c = open(fp, encoding='utf-8').read()
    for old, new in PAIRS:
        if old in c and new not in c: c = c.replace(old, new)
    if c != c0: open(fp, 'w', encoding='utf-8').write(c); print('ESTPAYFIX: tools/' + f + ' updated')
print('ESTPAYFIX: patched')
