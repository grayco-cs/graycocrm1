#!/usr/bin/env python3
"""patch DOCSTEPS — every job type's papers work by themselves, reach the customer's portal, and every step leads to a next step
(owner 12/7, from the DOCAUDIT audit).

 1. 🛡 Claims "Next step": at Work / Final invoice the card no longer repeats "Send final invoice + completion certificate" once the
    depreciation request is logged (depRequestedAt), a "final" carrier update went out, or no recoverable depreciation is owed — it
    falls through to "move to Final invoice → Depreciation released → closed". The drying report counts as sent / prepared when
    the claim says so (drying.sentAt / preparedAt), not only while its outbox row exists.
 2. ✍️ DOCAUTO: a job the 📑 paperwork list calls NOT an emergency (a Construction-company "Water / Fire Damage" rebuild, owner
    11/16) never sends the Mitigation emergency authorizations (water emergency services / fire & smoke work authorization).
 3. 📑 JOBDOCS: a plain Environmental job (no lead / asbestos / mold words) gets an Environmental set: work authorization,
    environmental services agreement, daily log (file), final visual inspection & clearance record — and no construction
    selection sheet under "More papers" (DOCAUTO drops the selection papers on non-construction jobs).
 4. A Mitigation-company job typed "Other" gets the water set (the paperwork list already did) in DOCAUTO and 🧭 Steps too.
 5. Commercial "Application for payment" on 📑 Paperwork routes to 🏗 Pay apps (AIA G702 / G703, which goes after ✅ Approvals);
    the row shows the pay app's state (sent / paid).
 6. New Construction is commercial or residential by the job (🏢 Commercial box, its words) and the customer's record, so a
    residential new build gets the selection sheet and the TN / AR / MS residential riders (unknown: commercial, as before).
 7. 🧭 Steps: Construction (contract → permit → selections → change orders → final walkthrough → COC → final invoice → warranty →
    lien release), Roofing (contract → permit → material order → install → final inspection / photos → COC → final invoice →
    warranty) and Environmental playbooks. A step ticks itself when its paper is signed / sent (📑 Paperwork, the portal, ✍️
    Customer papers) or, for the final invoice, when the job's final invoice is sent; each group shows "➡ Next: …".
 8. 📚 Library: "Smoke & Odor Cleaning — Completion Record (Post-Cleaning Sign-Off)" (Fire & Smoke), used by the fire paperwork
    and the fire playbook, so it can be sent.
Keeps tools/steps_tail.js, tools/docauto_tail.js and tools/resto_templates.js in sync (the same anchors, when present).
Idempotent: run it again and nothing changes. Usage: python3 tools/patch_DOCSTEPS.py [index.html]"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
MARK = 'patch DOCSTEPS'

R = []   # (old, new, [tool copies])

# ── 1. claims next step ──
R.append(("  if (c.phase === 'Work' || c.phase === 'Final invoice') return S('final',",
          "  if ((c.phase === 'Work' || c.phase === 'Final invoice') && !(c.depRequestedAt || outboxFor(c.id).some(function(x){ return x && x.kind === 'final' && x.status === 'sent'; }) || !((parseFloat(m.depOutstanding) || 0) > 0))) return S('final',   /* patch DOCSTEPS: done / nothing owed → the next stage */", []))
R.append(("function dryOutState(c){ var d = c && c.drying || {}; if (!d.reportDocId) return '';",
          "function dryOutState(c){ var d = c && c.drying || {}; if (d.sentAt) return 'sent'; if (!d.reportDocId) return ''; if (d.preparedAt && !outbox().some(function(x){ return x.refId === d.reportDocId; })) return 'prepared';   /* patch DOCSTEPS */", []))

# ── 2 / 3 / 4. DOCAUTO: the job's set, by the paperwork list ──
R.append(("return Promise.resolve(W._gcDocSet.forJob(pid)).then(function(set){ return (set && set.ids) || []; }",
          "return Promise.resolve(W._gcDocSet.forJob(pid)).then(function(set){ return byJob(pid, (set && set.ids) || []); }", ['docauto_tail.js']))
R.append(("function setOf(pid){ if (!W._gcDocSet || !lib())",
          "/* patch DOCSTEPS: the 📑 paperwork list decides — not an emergency (a Construction \"Water / Fire Damage\" rebuild, owner 11/16) → no\n"
          "   Mitigation emergency authorization; a job with only a fallback set (plain Environmental, Mitigation \"Other\") gets that set's\n"
          "   customer papers; no construction selection papers on an Environmental / Mitigation job */\n"
          "var MIT_AUTH = ['gcb_water_emergency_auth', 'gcb_fire_work_auth'], CON_ONLY = ['gcb_selections', 'gcb_selection_deadline'];\n"
          "function byJob(pid, ids){\n"
          "  try {\n"
          "    var p = proj(pid), J = W._gcJobDocs; if (!p || !J || typeof J.detect !== 'function') return ids;\n"
          "    var d = J.detect(p), ty = Array.isArray(d.types) ? d.types : [], out = ids.slice();\n"
          "    if (!d.emergency) out = out.filter(function(id){ return MIT_AUTH.indexOf(id) < 0; });\n"
          "    if (d.fallback) ((J.want(p) || {}).items || []).forEach(function(x){ if (x && x.who === 'customer' && /^gcb_/.test(s(x.doc)) && (x.for || []).indexOf(d.fallback) > -1 && out.indexOf(x.doc) < 0) out.push(x.doc); });\n"
          "    if (ty.length && ty.indexOf('construction') < 0) out = out.filter(function(id){ return CON_ONLY.indexOf(id) < 0; });\n"
          "    return out;\n"
          "  } catch (e) { return ids; }\n"
          "}\n"
          "function setOf(pid){ if (!W._gcDocSet || !lib())", ['docauto_tail.js']))

# ── 3 / 4. JOBDOCS: the Environmental fallback set; the fallback named ──
R.append(("  { key: 'construction', label: '🏗 Construction / reconstruction'",
          "  /* patch DOCSTEPS: a plain Environmental job (no lead / asbestos / mold words) — the general Environmental set */\n"
          "  { key: 'environmental', label: '🧪 Environmental (general)', company: 'environmental', fallback: true, items: [\n"
          "    it('gcb_work_auth', 'Work authorization', 'before', { who: 'customer' }),\n"
          "    it('gcb_env_abatement_agreement', 'Environmental services agreement (scope, containment, clearance, waste)', 'before', { who: 'customer' }),\n"
          "    it('gcb_env_daily_log', 'Daily log — containment, negative air & entry', 'during', { who: 'file' }),\n"
          "    it('gcb_env_clearance', 'Final visual inspection & clearance record', 'after', { who: 'customer' })] },\n"
          "  { key: 'construction', label: '🏗 Construction / reconstruction'", []))
R.append(("    it('', 'Smoke / odor cleaning completion record (post-cleaning sign-off)', 'after', { who: 'customer' }),",
          "    it('gcb_smoke_odor_completion', 'Smoke / odor cleaning completion record (post-cleaning sign-off)', 'after', { who: 'customer' }),   /* patch DOCSTEPS: its form */", []))
R.append(("var T = typeText(p), co = company(p), hz = hazOf(p), out = [], byType = {}, rows = table().types;",
          "var T = typeText(p), co = company(p), hz = hazOf(p), out = [], byType = {}, rows = rowsAll(), fb = '';   /* patch DOCSTEPS: + the fallback sets */", []))
R.append(("    if (arr(r.all).length) return;\n    if (r.notUnder",
          "    if (arr(r.all).length || r.fallback) return;   /* patch DOCSTEPS: a fallback set only when nothing else matched */\n    if (r.notUnder", []))
R.append(("if (w) { out.push('water'); byType.water = true; } }",
          "if (w) { out.push('water'); byType.water = true; fb = 'water'; } }\n"
          "  if (co === 'environmental' && !out.length && rows.some(function(r){ return r.key === 'environmental'; })) { out.push('environmental'); fb = 'environmental'; }   /* patch DOCSTEPS: plain Environmental → the general set */", []))
R.append(("  return { types: out, byType: byType, emergency: co === 'mitigation'",
          "  return { fallback: fb, types: out, byType: byType, emergency: co === 'mitigation'", []))
R.append(("var d = detect(p), rows = table().types, out = [], at = {};",
          "var d = detect(p), rows = rowsAll(), out = [], at = {};", []))
R.append(("/* → { types: [keys], byType: { key: true } (matched on the job type / tags, not the notes), emergency } */",
          "/* patch DOCSTEPS: the table's rows + a built-in fallback set a saved table does not have yet (an admin's table from before it) */\n"
          "function rowsAll(){ var t = table().types; return t.concat(DEFAULT.types.filter(function(d){ return d.fallback && !t.some(function(r){ return s(r.key) === s(d.key); }); })); }\n"
          "/* → { types: [keys], byType: { key: true } (matched on the job type / tags, not the notes), emergency } */", []))

# ── 6. New Construction: commercial or residential by the job / the customer ──
R.append(("function commercial(p){",
          "/* patch DOCSTEPS: New Construction is not always commercial — the job (🏢 Commercial box, its words) or the customer's record says */\n"
          "function custRec(p){ var L = arr(W._crm && W._crm.customers), id = s(p.customerId || p.custId || p.clientId), nm = low(p.client || p.customer || p.customerName); if (!id && !nm) return null; return L.find(function(c){ return c && ((id && s(c.id) === id) || (nm && low(c.name || c.company) === nm)); }) || null; }\n"
          "function newBuildCommercial(p){\n"
          "  if (p.isCommercial === false || /residential|homeowner|single[\\s-]*family|custom home|new home|\\bhouse\\b/i.test(typeText(p) + ' ' + noteText(p))) return false;\n"
          "  var c = custRec(p), ct = low(c && (c.type || c.customerType || c.kind));\n"
          "  if (c && /commercial|business|\\bgc\\b|general contractor|developer|property manag|government|church|school/.test(ct)) return true;\n"
          "  if (c && /homeowner|residential|individual/.test(ct) && !c.autoAdded) return false;\n"
          "  return true;   /* not known: commercial, as before */\n"
          "}\n"
          "function commercial(p){\n"
          "  if (p.isCommercial !== true && !la(p).units5 && /new construction/i.test(typeText(p)) && !/commercial|tenant|(^|[^a-z])ti([^a-z]|$)/i.test(typeText(p).replace(/new construction/ig, ''))) return newBuildCommercial(p);", []))

# ── 5. pay application → 🏗 Pay apps; its state on the row ──
R.append(("  try { var pp = W._gcPapers && W._gcPapers.itemState(p, x); if (pp) return pp; }",
          "  if (x.doc === 'gcb_pay_app') { var pa = arr(p.payApps).filter(function(a){ return a && !a.removed && s(a.status) && a.status !== 'draft'; }); if (pa.length) { var la2 = pa[pa.length - 1]; return la2.status === 'paid' ? { done: true, txt: '🏗 Pay app #' + s(la2.n) + ' paid' } : { sent: true, txt: '🏗 Pay app #' + s(la2.n) + ' sent / waiting on ✅ Approvals' }; } }   /* patch DOCSTEPS */\n"
          "  try { var pp = W._gcPapers && W._gcPapers.itemState(p, x); if (pp) return pp; }", []))
R.append(("var x = findItem(p, k); if (!x || !x.doc || !/^gcb_/.test(x.doc)) { toast('That one has no paper to send",
          "var x = findItem(p, k); if (x && x.doc === 'gcb_pay_app') return payRoute(pid);   /* patch DOCSTEPS: the Application for Payment is made in 🏗 Pay apps */\n"
          "  if (!x || !x.doc || !/^gcb_/.test(x.doc)) { toast('That one has no paper to send", []))
R.append(("/* 📤 Send — the person's click only; ⏸ data-entry mode holds it */",
          "/* patch DOCSTEPS: the Application for Payment (AIA G702 / G703) has its own flow — 🏗 Pay apps, then ✅ Approvals */\n"
          "function payRoute(pid){\n"
          "  var PA = W._gcA8 && W._gcA8.payApp;\n"
          "  if (PA && typeof PA.open === 'function') { try { PA.open(pid); } catch (e) {} toast('🏗 Pay applications — make the pay app here; it goes to the owner / GC after ✅ Approvals.'); return Promise.resolve({ ok: true, routed: 'pay apps → approvals' }); }\n"
          "  toast('The Application for Payment is made in 🧰 Job tools → 🏗 Pay apps.', true); return Promise.resolve({ ok: false, routed: '' });\n"
          "}\n"
          "/* patch DOCSTEPS: one paper's state on a job (🧭 Steps ticks itself from it) */\n"
          "function paperState(p, doc){ if (!p || !doc) return null; var x = arr(jd(p).items).find(function(y){ return y && y.doc === doc; }) || { k: doc, doc: doc }; var st = stateOfItem(p, x); if (st) return st; var da = p.docAuto || {}; if ((da.given || {})[doc]) return { done: true, txt: 'given' }; if ((da.sent || {})[doc]) return { sent: true, txt: 'in the portal' }; return null; }\n"
          "/* 📤 Send — the person's click only; ⏸ data-entry mode holds it */", []))
R.append(("        + (W._gcEpaHud && W._gcEpaHud.sendBtn ? W._gcEpaHud.sendBtn(p, x, st)",
          "        + (x.doc === 'gcb_pay_app' ? (st && !st.sent ? '' : '<button type=\"button\" data-jd=\"send\">🏗 Pay app…</button>') : '')   /* patch DOCSTEPS */\n"
          "        + (x.doc === 'gcb_pay_app' ? '' : W._gcEpaHud && W._gcEpaHud.sendBtn ? W._gcEpaHud.sendBtn(p, x, st)", []))
R.append(("  css: css, signedRefresh: signedRefresh, next: next, writeJobs: writeJobs, WHEN: WHEN,",
          "  css: css, signedRefresh: signedRefresh, next: next, writeJobs: writeJobs, WHEN: WHEN, paperState: paperState, payRoute: payRoute, rowsAll: rowsAll,   /* patch DOCSTEPS */", []))

# ── 3. the admin's table editor keeps a row's fallback / "not under" marks (they were lost on 💾 Save) ──
R.append(("'\" data-emergency=\"' + (r.emergency ? 1 : '') + '\" style=\"border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin:0 0 10px\">'",
          "'\" data-emergency=\"' + (r.emergency ? 1 : '') + '\" data-fallback=\"' + (r.fallback ? 1 : '') + '\" data-notunder=\"' + esc(r.notUnder || '') + '\" style=\"border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin:0 0 10px\">'", []))
R.append(("if (f.getAttribute('data-emergency')) r.emergency = true;",
          "if (f.getAttribute('data-emergency')) r.emergency = true; if (f.getAttribute('data-fallback')) r.fallback = true; if (s(f.getAttribute('data-notunder'))) r.notUnder = s(f.getAttribute('data-notunder'));   /* patch DOCSTEPS */", []))

# ── 7. 🧭 Steps: construction / roofing / environmental; a step ticks itself; the next step ──
R.append(("function kinds(p){",
          "/* patch DOCSTEPS: construction, roofing and environmental playbooks (a step ticks itself when its paper is signed / sent) */\n"
          "PLAY.construction = ['🏗 Construction', [\n"
          "  ['c1', 'Before work starts', 'Contract signed (construction agreement + scope)', 'gcb_contract', 'Customer signs'],\n"
          "  ['c2', 'Before work starts', 'Permit: owner\\'s-agent authorization signed, then the permit pulled', 'gcb_permit_auth', 'Customer signs · building department'],\n"
          "  ['c3', 'Before ordering', 'Selections made and signed (finishes, fixtures, colors)', 'gcb_selections', 'Customer signs'],\n"
          "  ['c4', 'Any change (as needed)', 'Change order signed before the changed work', 'gcb_change_order', 'Customer signs'],\n"
          "  ['c5', 'Work done', 'Final walkthrough / punch list sign-off', 'gcb_walkthrough', 'Customer signs'],\n"
          "  ['c6', 'Punch list done', 'Certificate of completion', 'gcb_completion', 'Customer signs'],\n"
          "  ['c7', 'With the certificate', 'Final invoice sent', '', 'Customer'],\n"
          "  ['c8', 'Final invoice sent', 'Warranty certificate', 'gcb_warranty', 'Customer'],\n"
          "  ['c9', 'Final payment received', 'Lien release (unconditional waiver on final payment)', 'gcb_lien_uncond_final', 'Customer · lender']]];\n"
          "PLAY.roofing = ['🏠 Roofing', [\n"
          "  ['r1', 'Before work starts', 'Contract signed', 'gcb_contract', 'Customer signs'],\n"
          "  ['r2', 'Before work starts', 'Permit: owner\\'s-agent authorization signed, then the permit pulled', 'gcb_permit_auth', 'Customer signs · building department'],\n"
          "  ['r3', 'Before the material is ordered', 'Material order: shingle / color confirmed (pre-installation acknowledgment)', 'gcb_roof_preinstall', 'Customer signs · supplier'],\n"
          "  ['r4', 'Install day', 'Tear-off and install; decking replaced is recorded', 'gcb_roof_decking', 'File · customer copy'],\n"
          "  ['r5', 'Install done', 'Final inspection + photos (every slope, vents, flashing, cleanup)', 'gcb_walkthrough', 'Customer · file (job photos)'],\n"
          "  ['r6', 'Inspection passed', 'Certificate of completion', 'gcb_completion', 'Customer signs'],\n"
          "  ['r7', 'With the certificate', 'Final invoice sent', '', 'Customer'],\n"
          "  ['r8', 'Final invoice sent', 'Warranty certificate (+ roof care guide)', 'gcb_warranty', 'Customer']]];\n"
          "PLAY.environmental = ['🧪 Environmental', [\n"
          "  ['e1', 'Before work starts', 'Work authorization signed', 'gcb_work_auth', 'Customer signs'],\n"
          "  ['e2', 'Before work starts', 'Environmental services agreement (scope, containment, clearance, waste)', 'gcb_env_abatement_agreement', 'Customer signs'],\n"
          "  ['e3', 'Every work day', 'Daily log: containment, negative air & entry', 'gcb_env_daily_log', 'File'],\n"
          "  ['e4', 'Work done', 'Final visual inspection & clearance record', 'gcb_env_clearance', 'Customer · file'],\n"
          "  ['e5', 'With the clearance', 'Final invoice sent', '', 'Customer']]];\n"
          "if (PLAY.fire && !PLAY.fire[1].some(function(x){ return x[0] === 'f7'; })) PLAY.fire[1].push(['f7', 'Cleaning done', 'Smoke / odor cleaning completion record signed', 'gcb_smoke_odor_completion', 'Customer signs · adjuster copy']);\n"
          "var OPT = { c4: 1 }, FINV = { c7: 1, r7: 1, e5: 1 };   /* as needed: never \"the next step\"; the final invoice: from the invoices */\n"
          "function roofJob(p){ return /\\broof|shingle|re-?roof/i.test([p.type, p.jobType, p.name, p.trade, p.workType].map(s).join(' ')); }\n"
          "function finalInv(p){ var L = (W._crm && W._crm.invoices) || []; return /paid in full/i.test(s(p.status)) || L.some(function(iv){ if (!iv || s(iv.pid) !== s(p.id) || (iv.type && iv.type !== 'client')) return false; return (iv.isFinal === true || iv.drawType === 'final' || /final/i.test(s(iv.desc))) && /^(sent|paid|partial)/i.test(s(iv.status)); }); }\n"
          "function stepsFor(k, p){ var l = PLAY[k][1]; if (k === 'construction') { var com = false; try { com = ((W._gcJobDocs.want(p) || {}).items || []).some(function(x){ return x.doc === 'gcb_sov'; }); } catch (e) {} if (com) l = l.map(function(x){ return x[0] === 'c3' ? ['c3', 'Before work starts', 'Schedule of values agreed (commercial)', 'gcb_sov', 'Owner / GC signs'] : x; }); } return l; }\n"
          "function autoDone(p, x){\n"
          "  try {\n"
          "    if (FINV[x[0]]) return finalInv(p) ? 'final invoice sent' : '';\n"
          "    if (!x[3] || !W._gcJobDocs || !W._gcJobDocs.paperState) return '';\n"
          "    var st = W._gcJobDocs.paperState(p, x[3]); if (!st || !(st.done || st.sent)) return '';\n"
          "    return st.na ? 'not needed' : st.sent ? 'sent' : 'signed / done';\n"
          "  } catch (e) { return ''; }\n"
          "}\n"
          "function stepDone(p, x){ var m = (p.steps || {})[x[0]]; if (m) return m; var a = autoDone(p, x); return a ? { auto: a } : null; }\n"
          "function nextOf(p, l){ for (var i = 0; i < l.length; i++) if (!OPT[l[i][0]] && !stepDone(p, l[i])) return l[i]; return null; }\n"
          "function doneIds(p, k){ return stepsFor(k, p).filter(function(x){ return stepDone(p, x); }).map(function(x){ return x[0]; }); }\n"
          "function kinds(p){", ['steps_tail.js']))
R.append(("  return k;\n}\nfunction proj(pid){",
          "  try {   /* patch DOCSTEPS: the 📑 paperwork list's own types */\n"
          "    var J = W._gcJobDocs, ty = J && J.types ? J.types(p) : [];\n"
          "    if (J && ty.indexOf('construction') > -1 && !J.emergency(p)) k = k.filter(function(x){ return x !== 'water' && x !== 'fire'; });   /* owner 11/16: a Construction \"Water / Fire Damage\" job is a rebuild */\n"
          "    ['water', 'fire'].forEach(function(t){ if (ty.indexOf(t) > -1 && k.indexOf(t) < 0) k.push(t); });   /* a Mitigation \"Other\" job → water */\n"
          "    if (ty.indexOf('environmental') > -1 && k.indexOf('environmental') < 0) k.push('environmental');\n"
          "    if (ty.indexOf('construction') > -1) k.unshift(roofJob(p) ? 'roofing' : 'construction');\n"
          "  } catch (e) {}\n"
          "  return k;\n}\nfunction proj(pid){", ['steps_tail.js']))
R.append(("var g = PLAY[k], n = g[1].length, d = g[1].filter(function(x){ return st[x[0]]; }).length;",
          "var g = [PLAY[k][0], stepsFor(k, p)], n = g[1].length, d = g[1].filter(function(x){ return stepDone(p, x); }).length, nx = nextOf(p, g[1]);   /* patch DOCSTEPS */", ['steps_tail.js']))
R.append(("' · ' + d + '/' + n + '</summary>';",
          "' · ' + d + '/' + n + '</summary>' + '<div class=\"m\" data-js-next=\"' + esc(nx ? nx[0] : '') + '\" style=\"font-weight:700;color:#0f766e;margin:2px 0 4px\">' + (nx ? '➡ Next: ' + esc(nx[2]) + ' (' + esc(nx[1]) + ')' : '✓ Every step done') + '</div>';", ['steps_tail.js']))
R.append(("g[1].forEach(function(x){ var ok = st[x[0]];",
          "g[1].forEach(function(x){ var ok = stepDone(p, x);", ['steps_tail.js']))
R.append(("data-js-done' + (ok ? ' checked' : '') + ' aria-label",
          "data-js-done' + (ok ? ' checked' : '') + (ok && ok.auto ? ' disabled title=\"Ticked by itself\"' : '') + ' aria-label", ['steps_tail.js']))
R.append(("(ok ? ' · ✓ ' + esc(ok.by) + ' ' + esc(nice(ok.at)) : '')",
          "(ok ? ' · ✓ ' + (ok.auto ? esc(ok.auto) + ' (by itself)' : esc(ok.by) + ' ' + esc(nice(ok.at))) : '')", ['steps_tail.js']))
R.append(("var sig = JSON.stringify([p.id, kinds(p), p.steps || {}]);",
          "var sig = JSON.stringify([p.id, kinds(p), p.steps || {}, kinds(p).map(function(k){ return doneIds(p, k).join(','); })]);   /* patch DOCSTEPS: + what ticked itself */", ['steps_tail.js']))
R.append(("W._gcJobSteps = { forJob: function(p){ return kinds(p).map(function(k){ return { kind: k, title: PLAY[k][0], steps: PLAY[k][1] }; }); }, done: done, PLAY: PLAY };",
          "W._gcJobSteps = { forJob: function(p){ return kinds(p).map(function(k){ var l = stepsFor(k, p); return { kind: k, title: PLAY[k][0], steps: l, done: doneIds(p, k), next: nextOf(p, l) }; }); }, done: done, PLAY: PLAY, stepDone: stepDone, nextOf: nextOf };   /* patch DOCSTEPS: + done / next */", ['steps_tail.js']))

# ── 8. 📚 the smoke / odor completion record ──
SMOKE = ('T("smoke_odor_completion", "Smoke & Odor Cleaning — Completion Record (Post-Cleaning Sign-Off)", "Fire & Smoke", ["insurance", "residential", "commercial"], true, l2(['
         '["title", "Smoke and Odor Cleaning Completion Record", "Post-cleaning sign-off"], '
         '["info", [["Customer / owner", "{customer}"], ["Property address", "{job_address}"], ["Job / claim", "{job_name}"], ["PO / Job #", "{po}"], ["Date", "{date}"]]], '
         '["checks", ["Soot and smoke residue cleaned from the surfaces in the scope", "Odor treatment finished (thermal fog, hydroxyl or ozone — see the odor control notice)", "HVAC / ductwork cleaned or sealed where the scope says", "Debris removed; work areas cleaned", "Customer walked the rooms with GrayCo and checked for odor"]], '
         '["info", [["Rooms cleaned", "&nbsp;"], ["Odor treatment used / dates", "&nbsp;"], ["Items still open (if any)", "&nbsp;"]]], '
         '["p", "Contents cleaning, pack-back and repairs (rebuild) are separate unless included in your agreement. If you notice smoke odor coming back, call GrayCo at {office_phone}."], '
         '["sigs", "Customer / owner", "GrayCo representative"]]));   /* patch DOCSTEPS */')
R.append(("gcb_contents_storage: 'mit', gcb_contents_return: 'mit',",
          "gcb_contents_storage: 'mit', gcb_contents_return: 'mit', gcb_smoke_odor_completion: 'mit',   /* patch DOCSTEPS */", []))
R.append(("'contents_return', 'equipment_removal_signoff']",
          "'contents_return', 'equipment_removal_signoff', 'smoke_odor_completion']", []))


def after_line(t, start, add):
    """insert `add` as a new line right after the one line that starts with `start`"""
    i = t.find('\n' + start)
    assert i > -1 and t.find('\n' + start, i + 1) < 0, 'anchor line not found once: ' + start
    j = t.index('\n', i + 1)
    return t[:j + 1] + add + '\n' + t[j + 1:]


src = open(path, encoding='utf-8').read()
if MARK in src:
    print('already patched'); sys.exit(0)
for old, new, _ in R:
    n = src.count(old)
    assert n == 1, 'anchor found %d times: %r' % (n, old[:90])
    src = src.replace(old, new)
src = after_line(src, 'T("equipment_removal_signoff", ', SMOKE)
assert MARK in src
open(path, 'w', encoding='utf-8').write(src)
print('patched', path)

# the tool copies (the same anchors, when present)
for name in ['steps_tail.js', 'docauto_tail.js']:
    fp = os.path.join(HERE, name); t = open(fp, encoding='utf-8').read()
    if MARK in t: continue
    ch = 0
    for old, new, tools in R:
        if name in tools and t.count(old) == 1: t = t.replace(old, new); ch += 1
    if ch: open(fp, 'w', encoding='utf-8').write(t); print('  synced', name, ch)
fp = os.path.join(HERE, 'resto_templates.js'); t = open(fp, encoding='utf-8').read()
if MARK not in t and ('\nT("equipment_removal_signoff", ' in t or t.startswith('T("equipment_removal_signoff", ')):
    t = after_line('\n' + t, 'T("equipment_removal_signoff", ', SMOKE)[1:]; open(fp, 'w', encoding='utf-8').write(t); print('  synced resto_templates.js')
