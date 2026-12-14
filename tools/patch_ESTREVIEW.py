#!/usr/bin/env python3
"""Idempotent patch ESTREVIEW — the owner's decisions on the estimating review (12/13).

  python3 tools/patch_ESTREVIEW.py [index.html]

  1. One margin source of truth by job type (Commercial 25 / 20 over $500k, Residential 40, Insurance 40, Roofing 50,
     New construction 25): netlify/functions/_lib/estshape.js is copied to /estshape-core.js and loaded with /estreview.js
     (window._gcMarginCfg, window._gcDefaultMargin). The builder's "22% margin (default)" button becomes the JOB TYPE's default;
     the on-screen 30% relabel and the "Residential default margin 30%" label are gone; Estimate types (⚙ Settings) also edits the
     large-commercial margin and lists every default; the claims page's insurance 30 % and Job Profit's goal defaults (40/30/25/20)
     read the one config. Saved estimates keep their own numbers.
  2. Every multiplier shows as "20% margin (1.25×)" (the builder's buttons, every margin menu); the travel calculator's "15% / 30%
     margin" are now margin-correct (1.1765 / 1.4286).
  3. Signature kickoff runs on the server (portal-sign.js → _lib/estkickoff.js); the page's AUT3 deposit + welcome stand down; the
     approved "draft schedule" card is applied here (srvapply op sched_from_template).
  4. Save never puts a proposal in the portal: ESTFLOW's onSave no longer posts; "📤 Put in portal" / the phone sheet's send ask
     for approval (the proposal shows once Send is approved — portal-sign.js visible()).
  5. All ways to start an estimate land in one shape (estreview.js at the cloud write); ✨ Draft estimate prices to the job type.
  6. Default proposal layout by job type (portaltpl forEst); the 5-page layout leaves the PDF design picker (old sent copies stay).
  7. Estimate follow-up texts: never by the Feb 1 24-hour rule (the page copy of autoappr + its note); "Day 2, 5 and 10" copy fixed.
Every anchor must occur exactly once (else nothing is written). The same edits go to the tools/*.js sources when they carry the
anchor. A second run prints "already patched".
"""
import sys, os, re, base64, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_ESTREVIEW__'
src = open(path, encoding='utf-8').read()

# the shared rules are always refreshed (the server file is the source)
core_src = os.path.join(ROOT, 'netlify', 'functions', '_lib', 'estshape.js')
core_dst = os.path.join(os.path.dirname(os.path.abspath(path)), 'estshape-core.js')
copied = False
if os.path.abspath(core_src) != os.path.abspath(core_dst):
    a = open(core_src, encoding='utf-8').read()
    b = open(core_dst, encoding='utf-8').read() if os.path.exists(core_dst) else None
    if a != b:
        shutil.copyfile(core_src, core_dst); copied = True

if MARK in src:
    print('already patched' + (' (estshape-core.js refreshed)' if copied else '')); sys.exit(0)

TOOLS = {}
def tool(name):
    if name not in TOOLS:
        p = os.path.join(HERE, name)
        TOOLS[name] = [p, open(p, encoding='utf-8').read() if os.path.exists(p) else None, False]
    return TOOLS[name]

def once(old, new, label, tools=()):
    global src
    n = src.count(old); assert n == 1, ('ESTREVIEW anchor count != 1', label, n)
    src = src.replace(old, new)
    for tn in tools:
        t = tool(tn)
        if t[1] is not None and t[1].count(old) == 1:
            t[1] = t[1].replace(old, new); t[2] = True

def lab(m):
    m = float(m)
    if abs(m - 1) < 1e-9: return '0% margin — cost only (1.00×)'
    p = round((1 - 1 / m) * 1000) / 10
    return ('%g' % p) + '% margin (' + ('%.2f' % m) + '×)'

# ── 1. the builder screen (base64 _estHTML): the job-margin row, the override row, the settings labels, travel ──
A = "_estHTML=decodeURIComponent(escape(atob('"
assert src.count(A) == 1, ('ESTREVIEW _estHTML', src.count(A))
i = src.index(A) + len(A); j = src.index("'", i)
h = base64.b64decode(src[i:j]).decode('utf-8')
def hrep(old, new, label):
    global h
    n = h.count(old); assert n == 1, ('ESTREVIEW _estHTML anchor', label, n)
    h = h.replace(old, new)
hrep('<button class="mb" onclick="setJM(\'mat\',this)" title="22% margin on every line (price = cost ÷ 0.78)">22% margin (default)</button>',
     '<button class="mb" data-m="typedef" id="jm-typedef" onclick="window._gcSetTypeDefault?window._gcSetTypeDefault(this):setJM(\'mat\',this)" title="The job type’s default margin (📐 Estimates → ⚙ Settings → Estimate types)">Job type default</button><!-- ' + MARK + ' -->',
     'typedef button')
hrep('<button class="mb" onclick="setJM(\'mat\',this)">Per-type (Settings)</button>', '<button class="mb" data-m="mat" onclick="setJM(\'mat\',this)" title="Each line by its type: material / labor / subs / equipment margins from Settings">By line type (Settings)</button>', 'per-type')
hrep('<button class="mb" onclick="setJM(\'custom\',this)">Custom...</button>', '<button class="mb" data-m="custom" onclick="setJM(\'custom\',this)">Custom...</button>', 'custom')
rxb = re.compile(r'<button class="mb" onclick="(setJM|setOM)\(([0-9.]+),this\)">(\d\.\d{2})×</button>')
nb = len(rxb.findall(h)); assert nb == 15, ('ESTREVIEW mult buttons', nb)
h = rxb.sub(lambda m: '<button class="mb" data-m="' + m.group(2) + '" onclick="' + m.group(1) + '(' + m.group(2) + ',this)">' + lab(m.group(2)) + '</button>', h)
hrep('<label>Default margin on every line (%) — sets the four multipliers below</label>', '<label>By-line-type margin (%) — only when “By line type” is picked (job-type defaults: Estimate types above) — sets the four multipliers below</label>', 'set-margin-pct label')
for k in ['material', 'labor', 'sub', 'equipment']:
    hrep('<label>Default ' + k + ' margin (multiplier)</label>', '<label>By-line-type ' + k + ' (multiplier — 1.25× = 20% margin)</label>', 'mult label ' + k)
hrep('<option value="1.15">15% margin</option>', '<option value="1.1765">15% margin (1.18×)</option>', 'travel 15')
hrep('<option value="1.30">30% margin</option>', '<option value="1.4286">30% margin (1.43×)</option>', 'travel 30')
hrep('<option value="1.00">Cost only — 0% margin (default)</option>', '<option value="1.00">Cost only — 0% margin (1.00×, default)</option>', 'travel 0')
rxh = re.compile(r'<option value="([0-9.]+)"([^>]*)>(\d\.\d{2})×</option>')
nh = len(rxh.findall(h)); assert nh >= 12, ('ESTREVIEW _estHTML line menus', nh)
h = rxh.sub(lambda m: '<option value="' + m.group(1) + '"' + m.group(2) + '>' + lab(m.group(1)) + '</option>', h)
src = src[:i] + base64.b64encode(h.encode('utf-8')).decode('ascii') + src[j:]

# ── 2. the relabel at mount (22 → 30) and the settings labels the mount adds ──
once("c.querySelectorAll('#job-mb .mb').forEach(function(b){ if(/^22% margin \\(default\\)$/.test((b.textContent||'').trim())){ b.textContent='30% margin (default)'; b.title='30% margin on every line (price = cost / 0.70)'; } });",
     "try{ if(window._gcJMActive) window._gcJMActive(); }catch(_e){}   /* patch ESTREVIEW: the first button is the job type's default (no 30% relabel) */", 'relabel')
once("_lb.textContent='Residential default margin (%) — 30% = price is cost x 1.4286';",
     "_lb.textContent='By-line-type margin (%) — only when “By line type” is picked (job-type defaults: Estimate types above)';", 'resi label')
once("<label>Commercial default margin (%) — 20% = price is cost x 1.25</label>", "<label>Large commercial margin (%) — contract over $500,000 (also in Estimate types) — 20% margin (1.25×)</label>", 'com label')

once("b.textContent=useOvr?('x'+ovrMult+' override'):jobMult==='mat'?((settings.marginPct||30)+'% margin (x'+marginMult(settings.marginPct||30)+')'+(el.value==='Insurance'?' — insurance is usually priced in Xactimate':'')):s._pinned?('x'+jm.toFixed(4)+' as saved'):(el.value==='Commercial'&&Math.abs(jm-cm)<1e-9)?(_gcComPct()+'% margin (x'+cm+') commercial'):('x'+jm.toFixed(2)+' set by hand');",
     "b.textContent=(function(L){return useOvr?('Override — '+L(ovrMult)):jobMult==='mat'?('By line type (Settings)'+(el.value==='Insurance'?' — insurance is usually priced in Xactimate':'')):s._pinned?(L(jm)+' as saved'):(el.value==='Commercial'&&Math.abs(jm-cm)<1e-9)?(L(cm)+' commercial'):(L(jm)+' set by hand');})(window._gcEstShape?window._gcEstShape.label:function(m){return 'x'+(+m).toFixed(2);});   /* patch ESTREVIEW: margin + multiplier */", 'type badge')

# ── 3. the active button: by data-m (the labels no longer start with the multiplier) ──
LOOP = "document.querySelectorAll('#job-mb .mb').forEach(b=>{const bm=parseFloat(b.textContent);b.classList.toggle('active',String(bm)===String(jobMult));});"
n = src.count(LOOP); assert n == 2, ('ESTREVIEW loops', n)
src = src.replace(LOOP, "if(window._gcJMActive){window._gcJMActive();}else{document.querySelectorAll('#job-mb .mb').forEach(b=>{const bm=parseFloat(b.getAttribute('data-m')||b.textContent);b.classList.toggle('active',String(bm)===String(jobMult));});}")
once("  if(jobMult==='mat'){const el=document.querySelector('#job-mb .mb:last-child');if(el)el.classList.add('active');}",
     "  if(jobMult==='mat'&&!window._gcJMActive){const el=document.querySelector('#job-mb .mb:last-child');if(el)el.classList.add('active');}", 'mat active')

# ── 4. every margin menu in the builder: "20% margin (1.25×)" ──
b0 = src.index('let rates=[],estimates=[]'); b1 = src.index('var _estHTML=')
seg = src[b0:b1]
rxo = re.compile(r'<option value="([0-9.]+)"([^>]*)>(\d\.\d{2})(?:x|×)(?: \(cost only\))?</option>')
no = len(rxo.findall(seg)); assert no >= 40, ('ESTREVIEW option menus', no)
seg = rxo.sub(lambda m: '<option value="' + m.group(1) + '"' + m.group(2) + '>' + lab(m.group(1)) + '</option>', seg)
seg = re.sub(r'>22% margin \(1\.28(?:x|×)\)</option>', '>22% margin (1.28×)</option>', seg)
src = src[:b0] + seg + src[b1:]
once("  if(jobMult === 'mat') return 'Type default (' + _gcMf(typeMultiplier(t)) + 'x)';\n  return 'Job margin (' + _gcMf(parseFloat(jobMult)) + 'x)';",
     "  if(jobMult === 'mat') return 'Line-type default — ' + (window._gcEstShape ? window._gcEstShape.label(typeMultiplier(t)) : _gcMf(typeMultiplier(t)) + 'x');\n  return 'Job margin — ' + (window._gcEstShape ? window._gcEstShape.label(parseFloat(jobMult)) : _gcMf(parseFloat(jobMult)) + 'x');", 'type opt label')
once("  if(useOvr) return 'Override (' + _gcMf(ovrMult) + 'x)';", "  if(useOvr) return 'Override — ' + (window._gcEstShape ? window._gcEstShape.label(ovrMult) : _gcMf(ovrMult) + 'x');", 'ovr opt label')
once("  const marginLabel=margin===1.00?'cost only (0% margin)':margin===1.15?'15% margin':'30% margin';",
     "  const marginLabel=window._gcEstShape?window._gcEstShape.label(margin):(margin===1.00?'cost only (0% margin)':'margin x'+margin);   /* patch ESTREVIEW */", 'travel label')

# ── 5. commercial small / large judged from the config (not a hard 25) ──
once("function _gcRuleTotal(){var c=0;try{lines.forEach(function(l){c+=lineBaseCost(l)||0;});}catch(e){}return c/(1-GC_SMALL_COM_RATE);}",
     "function _gcRuleTotal(){var c=0;try{lines.forEach(function(l){c+=lineBaseCost(l)||0;});}catch(e){}var r=GC_SMALL_COM_RATE;try{r=window._gcDefaultMargin('Commercial',0)||r;}catch(e){}return c/(1-r);}   /* patch ESTREVIEW: the commercial target from the one config */", 'rule total')

# ── 6. Estimate types (⚙ Settings): + large commercial, + the list of every default ──
ET = ['esttypes_tail.js']
once("/* ── ⚙ Settings → Estimate types (tabs; owners / executives edit) ── */",
     "/* patch ESTREVIEW (owner 12/13): ONE margin config — these targets + the large-commercial margin are what every screen reads */\n"
     "function largePct(){ var st = G('settings'), v = parseFloat(st && st.comMarginPct); return isFinite(v) && v > 0 && v < 95 ? v : 20; }\n"
     "function marginSummary(){ var E = W._gcEstShape; if (!E) return ''; var c = E.cfgFrom(G('settings'));\n"
     "  return '<div class=\"etc-m\" data-ets-summary=\"1\" style=\"margin:4px 0 8px\"><b>Margin defaults (one source of truth):</b> ' + ORDER.map(function(k){ return esc(TYPES[k].short) + ' ' + esc(E.label(E.multOf(c[k]))) + (k === 'Commercial' ? ' — over $500,000: ' + esc(E.label(E.multOf(c.CommercialLarge))) : ''); }).join(' · ') + '. Price = cost ÷ (1 − margin). Saved estimates keep their own numbers.</div>'; }\n"
     "/* ── ⚙ Settings → Estimate types (tabs; owners / executives edit) ── */", 'et helpers', ET)
once("    (k === 'Commercial' ? '<div class=\"etc-m\" style=\"margin-bottom:6px\">Commercial over $500,000 keeps “Commercial default margin” below (large commercial).</div>' : '') +",
     "    (k === 'Commercial' ? '<div class=\"etc-g\"><label>Large commercial margin % (contract over $500,000)<input type=\"number\" id=\"ets-large\" min=\"1\" max=\"90\" step=\"0.5\" value=\"' + esc(largePct()) + '\"' + dis + '></label></div>' : '') + marginSummary() +", 'et large', ET)
once("      var r = saveType(SET_TAB, { target: ($('ets-target') || {}).value, alert: ($('ets-alert') || {}).value, tools: tl, bidCats: bc });",
     "      var r = saveType(SET_TAB, { target: ($('ets-target') || {}).value, alert: ($('ets-alert') || {}).value, large: ($('ets-large') || {}).value, tools: tl, bidCats: bc });", 'et save', ET)
once("  if (o === null) delete st.estTypes[k];",
     "  if (o === null) { delete st.estTypes[k]; if (k === 'Commercial') st.comMarginPct = 20; }\n"
     "  else if (k === 'Commercial' && o.large != null && s(o.large) !== '') { var lg = pctOk(o.large); if (!lg) return { ok: false, error: 'Margins are between 1 and 90 %.' }; st.comMarginPct = lg; }", 'et reset', ET)
once("if (Math.abs(multOfPct(t) - m) < 1e-9) b.textContent = t + '% margin (x' + multOfPct(t) + ') ' + short(k).toLowerCase() + ' target';",
     "if (Math.abs(multOfPct(t) - m) < 1e-9) b.textContent = (W._gcEstShape ? W._gcEstShape.label(multOfPct(t)) : t + '% margin (x' + multOfPct(t) + ')') + ' — ' + short(k).toLowerCase() + ' target';", 'et badge', ET)

# ── 7. Job Profit goals: the defaults are the estimate margin defaults ──
once("var GOAL_DEFAULT = {insurance:40, residential:30, commercial:20, commercialSmall:25}; /* MARGIN500: commercial = large (over $500,000); commercialSmall = $500,000 or less */",
     "var GOAL_DEFAULT = {insurance:40, residential:40, commercial:20, commercialSmall:25}; /* MARGIN500: commercial = large (over $500,000); commercialSmall = $500,000 or less */\n"
     "/* patch ESTREVIEW (owner 12/13): goals stay their own admin setting, but a goal nobody set follows the estimate margin defaults (one config) */\n"
     "function _gcGoalDef(){ try { var c = window._gcMarginCfg && window._gcMarginCfg.get(); if (c && c.Residential) return { insurance: c.Insurance, residential: c.Residential, commercial: c.CommercialLarge, commercialSmall: c.Commercial }; } catch (e) {} return GOAL_DEFAULT; }", 'goal default')
once("function goals(){ var g=lsGet('gc_margin_goals', null); var o={}; Object.keys(GOAL_DEFAULT).forEach(function(k){ o[k]=(g && isFinite(parseFloat(g[k]))) ? parseFloat(g[k]) : GOAL_DEFAULT[k]; }); return o; }",
     "function goals(){ var g=lsGet('gc_margin_goals', null), D0=_gcGoalDef(); var o={}; Object.keys(GOAL_DEFAULT).forEach(function(k){ o[k]=(g && isFinite(parseFloat(g[k]))) ? parseFloat(g[k]) : D0[k]; }); return o; }", 'goals()')
once("ov.querySelector('#gck-g-'+k).value=GOAL_DEFAULT[k]; }); };", "ov.querySelector('#gck-g-'+k).value=_gcGoalDef()[k]; }); };", 'goal reset')
once("o[k]=isFinite(v)?v:GOAL_DEFAULT[k]; });", "o[k]=isFinite(v)?v:_gcGoalDef()[k]; });", 'goal save')
once("Owner defaults (40 / 30 / 25 / 20)</button>", "Same as the estimate margin defaults</button>", 'goal btn')
once("+'<div class=\"gck-note\" style=\"padding:0\">Margin = profit ÷ billed. Jobs below their goal are highlighted on Job Profit.</div>'",
     "+'<div class=\"gck-note\" style=\"padding:0\">Margin = profit ÷ billed. Jobs below their goal are highlighted on Job Profit. Goals are their own setting; a goal left at the default follows the estimate margin defaults (📐 Estimates → ⚙ Settings → Estimate types: Insurance '+_gcGoalDef().insurance+'% · Residential '+_gcGoalDef().residential+'% · Commercial '+_gcGoalDef().commercialSmall+'% / '+_gcGoalDef().commercial+'% over $500k).</div>'", 'goal note')

# ── 8. claims: the insurance target from the one config ──
once("var INS_MARGIN = 0.30;        /* owner rule: insurance work uses the 30 % default margin */",
     "var INS_MARGIN = 0.40;        /* patch ESTREVIEW: the fallback — insMargin() reads the Insurance default margin from the one config (owner 12/13: 40 %) */\n"
     "function insMargin(){ try { if (window._gcMarginCfg) return window._gcMarginCfg.pct('Insurance') / 100; } catch (e) {} return INS_MARGIN; }", 'ins margin')
once("margin: INS_MARGIN, costBudget: r2((rcv + extras) * (1 - INS_MARGIN)), targetProfit: r2((rcv + extras) * INS_MARGIN)",
     "margin: insMargin(), costBudget: r2((rcv + extras) * (1 - insMargin())), targetProfit: r2((rcv + extras) * insMargin())", 'ins money')
once("(type === 'flat' ? 0 : INS_MARGIN * 100)", "(type === 'flat' ? 0 : insMargin() * 100)", 'ins price')
once("'<div class=\"gcbb-info\" style=\"margin-top:10px\">Insurance job: <b>30 % default margin</b>",
     "'<div class=\"gcbb-info\" style=\"margin-top:10px\">Insurance job: <b>' + Math.round((m.margin || 0.4) * 1000) / 10 + ' % default margin</b>", 'ins text')

# ── 9. ✨ Draft estimate prices to the job type's margin ──
once("function draftLines(key, m){", "var TASK_TYPE = { roof: 'Roofing', water: 'Insurance' };   /* patch ESTREVIEW: the task's job type → its default margin (one config) */\nfunction draftLines(key, m){", 'draft type')
once("  var mult = 1 / (1 - Math.min(90, Math.max(0, num(set.marginPct) || 30)) / 100), tax = 1 + (num(set.tax) || 0) / 100;",
     "  var mult = 1 / (1 - Math.min(90, Math.max(0, (W._gcMarginCfg ? W._gcMarginCfg.pct(TASK_TYPE[key] || 'Residential') : num(set.marginPct)) || 40)) / 100), tax = 1 + (num(set.tax) || 0) / 100;", 'draft mult')

# ── 10. the signature kickoff: the server makes the cards; the page applies an approved draft schedule ──
once("      if (A.jobAuto(p, 'invoiceEmail') && num(p.contract) > 0 && W._gcDrawMilestones",
     "      if (!(W._gcEstReview && W._gcEstReview.kickoffOnServer) && A.jobAuto(p, 'invoiceEmail') && num(p.contract) > 0 && W._gcDrawMilestones", 'aut3 deposit')
once("    A.queue({ kind: 'welcome', projectId: pid, title: '👋 Welcome — ' + s(p.name), subject: 'Welcome to GrayCo — ' + s(p.name), html: welcomeHtml(p) });",
     "    if (!(W._gcEstReview && W._gcEstReview.kickoffOnServer)) A.queue({ kind: 'welcome', projectId: pid, title: '👋 Welcome — ' + s(p.name), subject: 'Welcome to GrayCo — ' + s(p.name), html: welcomeHtml(p) });   /* patch ESTREVIEW: the server's signature kickoff card replaces it */", 'aut3 welcome')
once("  if (a.op === 'post_expense' || a.op === 'escalate_expense') return srvExpense(a, c, d, at, by);   /* round 3 */",
     "  if (a.op === 'post_expense' || a.op === 'escalate_expense') return srvExpense(a, c, d, at, by);   /* round 3 */\n"
     "  if (a.op === 'sched_from_template') return srvSched(a, c, d);   /* patch ESTREVIEW: the signed job's draft schedule, approved */", 'apply sched')
once("/* round 3: the expense approvals list (gc_expense_approvals, kept on each computer and in the cloud) */",
     "/* patch ESTREVIEW: an approved \"🗓 Draft schedule\" card → the job type's template (the CRM's own picker first) on the job's schedule */\n"
     "function srvSched(a, c, d){\n"
     "  var pid = String(d.pid || a.pid || ''), p = srvRec(c.projects, pid); if (!p) return null;\n"
     "  var T = W._gcSchedTemplates, O = W._gcTplOffer; if (!T || !O || typeof O.apply !== 'function') return null;\n"
     "  var has = (Array.isArray(c.schedule) ? c.schedule : []).some(function(r){ return r && String(r.pid) === pid && r.tpl && r.deleted !== true; });\n"
     "  if (has) return { ok: true, note: 'the job already has a schedule from a template' };\n"
     "  var tid = ''; try { tid = T.pick(pid) || ''; } catch (e) {} if (!tid && d.tpl && T.get(d.tpl)) tid = String(d.tpl);\n"
     "  if (!tid) return { ok: false, note: 'no schedule template fits this job type' };\n"
     "  var st = /^\\d{4}-\\d{2}-\\d{2}$/.test(String(d.start || '')) ? String(d.start) : new Date().toISOString().slice(0, 10);\n"
     "  var made = O.apply(pid, tid, false, st); made = Array.isArray(made) ? made : [];\n"
     "  if (!made.length) return { ok: false, note: 'nothing was made from template ' + tid };\n"
     "  try { if (W._gcSchedPick && W._gcSchedPick.accept) W._gcSchedPick.accept(pid, made.map(function(r){ return { id: r.id }; })); } catch (e) {}\n"
     "  return { ok: true, note: made.length + ' tasks from ' + tid };\n"
     "}\n"
     "/* round 3: the expense approvals list (gc_expense_approvals, kept on each computer and in the cloud) */", 'srvSched fn')
once("    var probe = a.op === 'create_invoice' ? (a.data && a.data.invoice) :",
     "    var probe = a.op === 'sched_from_template' ? srvRec((W._crm || {}).projects, (a.data || {}).pid || a.pid) : a.op === 'create_invoice' ? (a.data && a.data.invoice) :", 'probe')

# ── 11. Save never puts a proposal in the portal (owner decision 4) ──
EF = ['estflow.js']
fsrc = tool('estflow.js')[1] or ''
if '   • The portal: when' not in fsrc: fsrc = src   # r232: the tools copy is already patched — take the header from the page
s0 = fsrc.index('   • The portal: when'); s1 = fsrc.index('   • ?estreview=')
once(fsrc[s0:s1],
     "   • The portal (patch ESTREVIEW, owner decision 12/13): SAVING an estimate never puts it in the customer's portal. The proposal shows\n"
     "     there only after its Send is approved: 📤 Send estimate, or \"📤 Send (needs approval)\" on this card, makes ONE ✅ Approvals card\n"
     "     (\"📨 Put proposal in customer portal + send\"); approved → it is in the portal and the notice goes. A draft that came in by text\n"
     "     (source text-in) is the same.\n", 'estflow header', EF)
once("function onSave(est){\n  try {\n    if (!est || !est.id || !allowed()) return;",
     "function onSave(est){\n  try {\n    if (est) return;   /* patch ESTREVIEW (owner decision 4): Save never puts a proposal in the portal — Send (approved) does */\n    if (!est || !est.id || !allowed()) return;", 'estflow onSave', EF)
once("portalOnly: true, note: 'Please review your proposal.",
     "auto: true, apprTitle: ('📨 Put proposal in customer portal + send — ' + s(e.name || p.name)).slice(0, 120), note: 'Please review your proposal.", 'estflow post', EF)
once("    else { html = 'Not in the customer\\'s portal yet. <button type=\"button\" class=\"gcef-b pri\" data-gcef-a=\"post\">📤 Put in portal</button> <span class=\"m\">Posts the proposal to their portal only — nothing is e-mailed or texted.</span>'; cls = 'warn'; }",
     "    else if (r && r.status === 'pending') { html = '⏳ Waiting for approval on ✅ Approvals — it shows in the customer\\'s portal once Send is approved.'; cls = 'warn'; }   /* patch ESTREVIEW */\n"
     "    else { html = 'Not in the customer\\'s portal. <button type=\"button\" class=\"gcef-b pri\" data-gcef-a=\"post\">📤 Send (needs approval)</button> <span class=\"m\">Makes one ✅ Approvals card — the proposal shows in their portal only after it is approved.</span>'; cls = 'warn'; }", 'estflow card', EF)
once("/* the 📐 builder's Save (patch ESTFLOW hook in doSave): a person saved it → the job's portal gets it (a text-in draft waits for \"📤 Put in portal\") */",
     "/* the 📐 builder's Save (patch ESTFLOW hook in doSave) — patch ESTREVIEW: Save keeps it in the CRM; the portal gets it only after Send is approved */", 'estflow onSave comment', EF)
once("  seen(e.id).then(function(){ return EF.post(st.pid, e.id, { portalOnly: true, force: true }); }).then(function(r){",
     "  seen(e.id).then(function(){ return EF.post(st.pid, e.id, { force: true }); }).then(function(r){   /* patch ESTREVIEW: through ✅ Approvals — the portal shows it once approved */", 'phone send')
once("    done('✓ In ' + esc(s(p && p.client) || 'the customer') + '\\'s portal to review and sign (' + esc(money(tot)) + '). Nothing was e-mailed or texted.', 'ok', '✓ Sent to the portal');",
     "    done('✓ Sent for approval (' + esc(money(tot)) + ') — it shows in ' + esc(s(p && p.client) || 'the customer') + '\\'s portal once it is approved on ✅ Approvals.', 'ok', '✓ Sent for approval');", 'phone done')

# ── 12. default proposal layout by job type (owner decision 6) ──
PT = ['portaltpl.js']
once("  var my = personalFor(e, at); if (my) return my.t;   /* ROOFTPL:mydef */",
     "  var my = personalFor(e, at); if (my) return my.t;   /* ROOFTPL:mydef */\n"
     "  if (at >= '2026-12-14' && W._gcEstShape) {   /* patch ESTREVIEW (owner decision 6): homeowner jobs → GrayCo Residential, commercial / new construction → GrayCo standard */\n"
     "    var lay = W._gcEstShape.layoutFor(W._gcEstShape.keyOf(e.jobType) || W._gcEstShape.typeOfRec(p) || 'Residential');\n"
     "    return lay === 'std' ? null : (get(lay) || null);\n"
     "  }", 'layout default', PT)

# ── 13. the 5-page layout leaves the picker (archived; old sent copies stay viewable) ──
EP = ['estpdf_tail.js']
once("    opt('p5', '📘 GrayCo 5-page proposal (cover, scope, estimate, schedule, warranty, contact)') + opt('simple', '📄 Simple estimate') +",
     "    opt('simple', '📄 GrayCo standard proposal') +   /* patch ESTREVIEW: the 5-page layout is retired from the picker (old sent copies stay viewable) */", 'p5 picker', EP)
once("    h += '<button type=\"button\" class=\"gcep-sm\" data-ep=\"p5\">📘 Make proposal</button><button type=\"button\" class=\"gcep-sm\" data-ep=\"edit\">✏ Open estimate</button>';",
     "    h += '<button type=\"button\" class=\"gcep-sm\" data-ep=\"edit\">✏ Open estimate</button>';   /* patch ESTREVIEW: 📘 Make proposal (the 5-page layout) retired */", 'p5 button', EP)
once("return S.designs && S.designs[gT] === 'p5' ? 'p5' : 'simple'; }   /* patch CUSTPORTAL",
     "return 'simple'; }   /* patch ESTREVIEW: the 5-page layout is retired; patch CUSTPORTAL", 'p5 tpl default', EP)
once("  var d = S.designs && S.designs[g]; return d === 'p5' || d === 'simple' ? d : 'simple';",
     "  return 'simple';   /* patch ESTREVIEW: the 5-page layout is retired (a saved \"p5\" group default reads as the standard) */", 'p5 group default', EP)
once("if (!/^(p5|simple)$/.test(v)) { toast('Pick the 5-page proposal or the simple estimate first.', true); return; }",
     "if (!/^(simple)$/.test(v)) { toast('Pick the GrayCo standard proposal first.', true); return; }", 'p5 ddef', EP)

# ── 14. auto-approve page copy: estimate follow-ups + kickoff cards never go by themselves ──
once("  if (k === 'lead_first_contact') return 'late';           /* patch GOLIVE2 */\n  if (/^lead_source/",
     "  if (k === 'lead_first_contact') return 'late';           /* patch GOLIVE2 */\n"
     "  if (k === 'record_fix') return 'record';                 /* patch SRVJOBS (the server's rule) */\n"
     "  if (/^(jan_)?estimate_?follow/.test(k) || m.autoCard === 'estimate_followup' || m.auto === 'estimate_followup') return 'estfollow';   /* patch ESTREVIEW (owner decision 7) */\n"
     "  if (m.kickoff === true) return 'kickoff';               /* patch ESTREVIEW (owner decision 3) */\n"
     "  if (/^lead_source/", 'autoap excluded')
once("var LBL = { price: '💲 price change',",
     "var LBL = { estfollow: 'estimate follow-up text (day 3 / 7) — a person always approves it', kickoff: 'signed-estimate kickoff (deposit / welcome / schedule) — the PM approves it', record: 'a record change — always a person', price: '💲 price change',", 'autoap LBL')
once("Always waiting for a person: an item someone put ⏸ On hold or rejected, ",
     "Always waiting for a person: every estimate follow-up text (day 3 and 7), the signed-estimate kickoff cards (deposit invoice draft, welcome note, draft schedule), an item someone put ⏸ On hold or rejected, ", 'autoap note')

# ── 15. the ⚡ Automations list (the page's copy of _lib/automations.js) ──
once("with the portal link and the PM’s work phone (no approval). Only estimates sent on / after the go-live cutoff; STOP, 🔕, consent, quiet hours (7 AM) and weekends (Monday 8 AM) apply. The old day 2 / 5 / 10 e-mails are gone.'],",
     "with the portal link and the PM’s work phone. Owner 12/13: EVERY one is a ✅ Approvals card (never sent by itself, never by the Feb 1 24-hour rule). Only estimates sent on / after the go-live cutoff; STOP, 🔕, consent, quiet hours (7 AM) and weekends (Monday 8 AM) apply. The old e-mail nudges are gone.'],\n"
     "  ['sign_kickoff_cards', 'cust', 'A', 0, 1, 'server', 'Signed estimate → kickoff cards', 'Owner 12/13: when a customer signs an estimate / contract in the portal, three ✅ Approvals cards for the PM — deposit invoice draft (then the normal invoice approval), welcome note, draft schedule from the job type’s template. Nothing is sent or scheduled until approved; made in data-entry mode too (nothing leaves).'],", 'auto rows')
once("Day 2, 5 and 10 follow-ups on a sent estimate (only the first one needs approval).",
     "Follow-up texts on day 3 and 7 on a sent estimate — each one waits on ✅ Approvals. When the customer signs, the PM gets three cards: deposit invoice draft, welcome note, draft schedule (nothing goes out until approved).", 'sign copy')

# ── 16. load the shared rules + this page's part ──
once('<script src="gc-features.js"></script>',
     '<script src="gc-features.js"></script>\n<script src="estshape-core.js"></script>   <!-- patch ESTREVIEW: margins by job type, "20% margin (1.25×)", one estimate shape — shared with netlify/functions/_lib/estshape.js -->\n<script src="estreview.js"></script>   <!-- patch ESTREVIEW (' + MARK + ') -->', 'scripts')

open(path, 'w', encoding='utf-8').write(src)
for tn, (p, t, ch) in TOOLS.items():
    if ch and t is not None: open(p, 'w', encoding='utf-8').write(t)
print('ESTREVIEW: patched', path, '| tools updated:', ', '.join(k for k, v in TOOLS.items() if v[2]) or 'none', '| estshape-core.js', 'copied' if copied else 'same')
