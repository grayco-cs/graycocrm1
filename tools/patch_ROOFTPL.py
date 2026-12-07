#!/usr/bin/env python3
"""patch ROOFTPL (owner 12/7: "I need a template for roofing specifically not just residential").

A built-in "GrayCo — Roofing" proposal / contract template (id grayco-roofing, kind 'roofing'), the default BY ROLE like the other
job-kind templates (never by a person's name). An estimate picks it from its job's type words (roof / re-roof / reroof / shingle /
roofing) for residential AND commercial roof jobs; insurance claims, mitigation and environmental jobs keep their own templates
(they are checked first, as before). Its notes / exclusions / clauses (tools/propterms.js): the payment lines, the scope and
hidden-conditions lines, the roofing lines already in the catalog (the warranty's roofing years included) and two drafted roof
lines. Its draws follow the residential plans; a commercial roof job (the job's commercial flag / type words, or a commercial / GC
customer) gets the commercial 10 / 40 / 40 / 10.

Part 2 (owner 12/7: "Each PM can do their own default in the estimate cuz some do more roofs or more commercial etc."): a person's
OWN default template, set by themselves in the 📐 Estimate Builder (☆ Make this my default / ★ My default), stored per user id in gc_kv
gc_estimate_templates .personal[userId] = { tpl, at, hist }. A new estimate: its own saved choice > its creator's default (from the moment
they set it — older estimates keep theirs) > the job-kind default; a deleted template falls back to the job-kind default. The admin
template list shows who has which personal default (read-only, names from the users list).

Edits tools/portaltpl.js and tools/propterms.js and the same text inlined in index.html (<script id="gc-patch-portaltpl"> /
<script id="gc-patch-propterms">). Idempotent: every anchor must occur exactly once; a second run prints "already patched".
"""
import os, sys

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
INDEX = os.path.join(root, 'index.html')
MARK = '/* ROOFTPL */'

PORTALTPL = [
    # the built-in template (right after Residential)
    ("var BUILTIN = [builtin('grayco-resi-portal', 'residential', 'GrayCo — Residential', 'PROPOSAL & CONTRACT', true),\n",
     "var BUILTIN = [builtin('grayco-resi-portal', 'residential', 'GrayCo — Residential', 'PROPOSAL & CONTRACT', true),\n"
     "  builtin('grayco-roofing', 'roofing', 'GrayCo — Roofing', 'PROPOSAL & CONTRACT', true),   /* ROOFTPL */   /* owner 12/7: \"a template for roofing specifically not just residential\" — residential and commercial roof jobs */\n"),
    # the kind: roof words before new construction / commercial / residential (insurance, mitigation, environmental stay first)
    ("function kindText(t, p){\n",
     "var ROOF_JOB = /\\broof|re-?roof|shingle/i;   /* ROOFTPL */   /* roof / roofing / re-roof / reroof / shingle job types */\n"
     "/* ROOFTPL: a commercial job (its flag or its type words — the estimate's 📐 Job type too): a commercial roof job's proposal gets the commercial draws */\n"
     "function comJob(p, e){ var t = [p && p.type, p && p.jobType, p && p.jobTypeLabel, p && p.category, p && p.division, e && e.jobType].map(s).join(' '); return !!(p && (p.isCommercial === true || p.commercial === true)) || /commercial|industrial|tenant|\\bti\\b|government|municipal|church|school|retail|warehouse|office build/i.test(t); }\n"
     "var KIND_WORD = { residential: 'residential', roofing: 'roofing (residential and commercial)', commercial: 'commercial', mitigation: 'mitigation', insurance: 'insurance', environmental: 'environmental', newcon: 'new construction' };   /* ROOFTPL */\n"
     "function kindText(t, p){\n"),
    ("  if (/new construction/i.test(t)) return 'newcon';\n",
     "  if (ROOF_JOB.test(t)) return 'roofing';   /* ROOFTPL: residential or commercial — before new construction / commercial / residential */\n"
     "  if (/new construction/i.test(t)) return 'newcon';\n"),
    # the editor's "by role" line names the template's own job kind
    ("' checked' : '') + '> Default for every project manager, estimator, office and admin user on residential jobs (by role",
     "' checked' : '') + '> Default for every project manager, estimator, office and admin user on ' + esc(KIND_WORD[t.kind] || 'residential') /* ROOFTPL */ + ' jobs (by role"),
    ("kindOf: kindOf, reviewFor: reviewFor,",
     "kindOf: kindOf, comJob: comJob /* ROOFTPL */, reviewFor: reviewFor,"),
]

PROPTERMS = [
    ("NEW = 'grayco-newcon';\nvar ALL = ['std', RES, COM, COMGC, MIT, INS, ENV, NEW];\n",
     "NEW = 'grayco-newcon', ROOFT = 'grayco-roofing';   /* ROOFTPL */\nvar ALL = ['std', RES, ROOFT, COM, COMGC, MIT, INS, ENV, NEW];\n"),
    ("TPL_LABEL[NEW] = 'New construction';\n",
     "TPL_LABEL[NEW] = 'New construction'; TPL_LABEL[ROOFT] = 'Roofing';   /* ROOFTPL */\n"),
    # the Roofing template's lines (after the catalog — the same items, ticked for it too)
    ("  { id: 'rf_n_yard', sect: 'note', addon: 'Roofing', text: 'We protect landscaping with tarps and run a magnet sweep for nails.', tpls: ['std', RES, COM, COMGC, INS, NEW], need: ROOF, drafted: true },\n];\n",
     "  { id: 'rf_n_yard', sect: 'note', addon: 'Roofing', text: 'We protect landscaping with tarps and run a magnet sweep for nails.', tpls: ['std', RES, COM, COMGC, INS, NEW], need: ROOF, drafted: true },\n];\n"
     "/* ROOFTPL (owner 12/7: \"a template for roofing specifically not just residential\"): GrayCo — Roofing's lines. The payment lines, the scope and\n"
     "   hidden-conditions lines, the roofing notes / exclusions above (the warranty's roofing years; decking without a price — r_x_deck prints one —\n"
     "   and one gutters / landscaping line each) and two drafted roof lines for the owner to review. No $ in notes or exclusions. */\n"
     "CATALOG.push({ id: 'rf_x_struct', sect: 'excl', text: 'Structural repairs to rafters, trusses or roof framing unless listed.', tpls: [ROOFT], conflict: 'rafter|truss|framing|structural', drafted: true },\n"
     "  { id: 'rf_n_attic', sect: 'note', text: 'Dust and nails can fall into the attic during tear-off; please cover or move items stored there.', tpls: [ROOFT], drafted: true });\n"
     "var ROOF_SET = ['n_warranty', 'n_permits', 'c_draw_due', 'c_other_gc', 'r_x_scope', 'r_x_hidden', 'p_n_due', 'p_n_draws', 'p_n_pause', 'p_n_methods', 'r_x_interior', 'r_x_gutters', 'r_x_permits',\n"
     "  'r_x_landscape', 'r_n_weather', 'r_n_pets', 'r_n_power', 'r_n_colors', 'rf_x_deck', 'rf_x_drip', 'rf_x_layers'];\n"
     "CATALOG.forEach(function(c){ if (ROOF_SET.indexOf(c.id) >= 0 && c.tpls.indexOf(ROOFT) < 0) c.tpls.push(ROOFT); });\n"),
    # the customer type: a commercial roof job starts as a commercial owner / GC (as commercial jobs do)
    ("  if (k === 'commercial' || k === 'newcon') return /construct|builders?\\b|contract|general/i.test(name) ? 'gc' : 'commercial';\n",
     "  if (k === 'commercial' || k === 'newcon' || (k === 'roofing' && comJob(p, e))) return /construct|builders?\\b|contract|general/i.test(name) ? 'gc' : 'commercial';   /* ROOFTPL: a commercial roof job */\n"),
    ("function kindOf(p, e){ try { return T() && T().kindOf ? T().kindOf(p, e) : 'residential'; } catch (x) { return 'residential'; } }\n",
     "function kindOf(p, e){ try { return T() && T().kindOf ? T().kindOf(p, e) : 'residential'; } catch (x) { return 'residential'; } }\n"
     "function comJob(p, e){ try { return !!(T() && T().comJob && T().comJob(p, e)); } catch (x) { return false; } }   /* ROOFTPL */\n"),
    # the draws: a roof job follows the residential plans; a commercial roof job (commercial owner / GC customer) the commercial one
    ("  if (kind === 'residential' && total > drawCfg().threshold) return 'r203050';\n",
     "  if (kind === 'roofing' && cust === 'commercial') return 'c1040';   /* ROOFTPL: a commercial roof job (a GC customer already gets it above) */\n"
     "  if ((kind === 'residential' || kind === 'roofing') && total > drawCfg().threshold) return 'r203050';   /* ROOFTPL: a home's roof → the residential plans */\n"),
]

MYDEF = '/* ROOFTPL:mydef */'
MYFUNCS = r"""/* ROOFTPL:mydef (owner 12/7: "Each PM can do their own default in the estimate cuz some do more roofs or more commercial etc."): a person's OWN
   default template, set by themselves only (📐 Estimate Builder → ☆ Make this my default), kept per user id in gc_kv gc_estimate_templates
   .personal[userId] = { tpl, at, hist: [{ tpl, at }] } (tpl '' = none, 'std' = the GrayCo standard). A NEW estimate: its own saved choice >
   its creator's default as it was when the estimate began (estimates made before keep theirs) > the job-kind default. A deleted template →
   the job-kind default. By user id and role — never a name in the code. */
var MY_ROLES = ['pm', 'estimator', 'office', 'admin', 'owner'];
function personalMap(){ var sv = S.saved || lsGet('gc_esttpl_v1') || {}; return sv.personal && typeof sv.personal === 'object' ? sv.personal : {}; }
function myHist(uid){ var r = personalMap()[s(uid)]; if (!r || typeof r !== 'object') return []; var h = arr(r.hist).filter(function(x){ return x && s(x.at); }); return h.length ? h : (s(r.at) ? [{ tpl: s(r.tpl), at: s(r.at) }] : []); }
function resolveMine(id){ id = s(id); if (!id) return null; if (id === 'std') return { id: 'std', t: null }; var t = get(id); return t ? { id: id, t: t } : null; }
function personalNow(uid){ var r = personalMap()[s(uid)]; return r && typeof r === 'object' ? resolveMine(r.tpl) : null; }
function personalAt(uid, at){ var pick = null; myHist(uid).forEach(function(x){ if (s(x.at) <= at && (!pick || s(x.at) >= s(pick.at))) pick = x; }); return pick ? resolveMine(pick.tpl) : null; }
function creatorOf(e){
  var c = [e.createdBy, e.by, e.estimator, e.estimatorEmail, e.estimatorName].map(low).filter(Boolean);
  for (var i = 0; i < c.length; i++) { var u = arr(C().users).filter(function(x){ return x && x.id && (low(x.name) === c[i] || (x.email && low(x.email) === c[i])); })[0]; if (u) return u; }
  return null;
}
function personalFor(e, at){ var u = creatorOf(e); return u ? personalAt(u.id, at) : null; }
function canMine(u){ u = u || myUser(); if (!u || !u.id) return false; if (isAdmin()) return true; return MY_ROLES.indexOf(roleOf(u)) >= 0; }
/* set / clear MY default (only mine); the templates list and everyone else's defaults are kept as they are */
function setMine(tplId){
  var u = myUser(); tplId = s(tplId); if (!canMine(u) || (tplId && !resolveMine(tplId))) return Promise.resolve(false);
  return kvRead(KEY).then(function(cur){
    if (cur === undefined) return false;   /* not reachable: nothing is overwritten */
    var base = cur && typeof cur === 'object' ? cur : {}, P = Object.assign({}, base.personal && typeof base.personal === 'object' ? base.personal : {}), old = P[u.id] && typeof P[u.id] === 'object' ? P[u.id] : {}, at = nowIso();
    P[u.id] = { tpl: tplId, at: at, hist: arr(old.hist).concat([{ tpl: tplId, at: at }]).slice(-20) };
    var val = Object.assign({}, base, { list: arr(base.list), v: 1, personal: P });
    S.saved = val; lsSet('gc_esttpl_v1', val);
    return kvWrite(KEY, val);
  });
}
/* a NEW estimate in the builder: my own default, else the estimator's / by role (as before) */
function newDefault(name){ var u = myUser(), m = u ? personalNow(u.id) : null; if (m) return m.id; var t = defaultForPerson(name); return t ? t.id : ''; }
function paintMine(){
  var b = D.getElementById('ej-ptpl-my'), sel = D.getElementById('ej-ptpl'); if (!b || !sel) return;
  var u = myUser(), cur = s(sel.value), m = u ? personalNow(u.id) : null, mine = !!(m && m.id === cur), show = canMine(u) && !!cur;
  b.style.display = show ? '' : 'none'; b.textContent = mine ? '★ My default' : '☆ Make this my default'; b.setAttribute('aria-pressed', mine ? 'true' : 'false');
  b.title = mine ? 'Your new estimates start with this template (only yours) — tap to stop' : 'Start your new estimates with this template (only yours)';
}
function personalCard(){
  if (!isAdmin()) return '';
  var rows = users().map(function(u){ var m = personalNow(u.id); return m ? '<li data-pt-mine="' + esc(u.id) + '">' + esc(u.name) + ' — ' + esc(m.id === 'std' ? 'GrayCo standard proposal' : m.t.name) + '</li>' : ''; }).join('');
  return '<div class="gcpt-card" data-pt-mine-list="1"><b>Personal defaults</b><span class="gcpt-note">Each person sets their own (📐 Estimate Builder → ☆ Make this my default); their new estimates start with it. ' + (rows ? '' : 'Nobody has one yet — the job type picks the template.') + '</span>' + (rows ? '<ul style="margin:6px 0 0 18px;padding:0;font-size:13px">' + rows + '</ul>' : '') + '</div>';
}
"""
PORTALTPL2 = [
    ('/* ── 📐 Estimate Builder: "📄 Proposal template" ── */\n', MYFUNCS + '/* ── 📐 Estimate Builder: "📄 Proposal template" ── */\n'),
    ("  if (want) return get(want);\n  var p = jobOfEst(e), at = firstAt(e);\n  if (!at) return null;\n",
     "  if (want) return get(want);\n  var p = jobOfEst(e), at = firstAt(e);\n  if (!at) return null;\n"
     "  var my = personalFor(e, at); if (my) return my.t;   /* ROOFTPL:mydef */   /* the creator's own default ('std' → the GrayCo standard) */\n"),
    ("      else { var f = D.getElementById('ej-est'), t = defaultForPerson(f && f.value); sl.proposalTemplate = t ? t.id : ''; sl._ptplAuto = true; }\n",
     "      else { var f = D.getElementById('ej-est'); sl.proposalTemplate = newDefault(f && f.value); sl._ptplAuto = true; }   /* ROOFTPL:mydef */\n"),
    ("  if (sel.value !== cur) sel.value = cur;\n}\nfunction mountBuilder(){\n",
     "  if (sel.value !== cur) sel.value = cur;\n  paintMine();   /* ROOFTPL:mydef */\n}\nfunction mountBuilder(){\n"),
    ("font-size:14px\"></select>';\n",
     "font-size:14px\"></select>' +\n"
     "      '<button type=\"button\" id=\"ej-ptpl-my\" aria-pressed=\"false\" style=\"display:none;margin-top:6px;min-height:36px;padding:6px 10px;border:1px solid #d1d5db;border-radius:8px;background:#fff;color:#92400e;font:700 13px Inter,Arial,sans-serif;cursor:pointer\">☆ Make this my default</button>';   /* ROOFTPL:mydef */\n"),
    ("    sel.addEventListener('change', function(){ var sl = slot(); if (sl) { sl.proposalTemplate = s(sel.value); sl._ptplAuto = false; } });\n",
     "    sel.addEventListener('change', function(){ var sl = slot(); if (sl) { sl.proposalTemplate = s(sel.value); sl._ptplAuto = false; } paintMine(); });\n"
     "    var my = box.querySelector('#ej-ptpl-my');   /* ROOFTPL:mydef: ☆ / ★ — my own default (only mine) */\n"
     "    my.addEventListener('click', function(){ var cur = s(sel.value), u = myUser(), m = u ? personalNow(u.id) : null; if (!cur) return; my.disabled = true;\n"
     "      setMine(m && m.id === cur ? '' : cur).then(function(){ my.disabled = false; paintMine(); }, function(){ my.disabled = false; paintMine(); }); });\n"),
    ("var t = defaultForPerson(est.value); sl.proposalTemplate = t ? t.id : ''; paintBuilder(); } });\n",
     "sl.proposalTemplate = newDefault(est.value); paintBuilder(); } });   /* ROOFTPL:mydef */\n"),
    ("'<div class=\"gcpt-card\"><b>GrayCo standard proposal</b><span class=\"gcpt-note\">Every estimate with no template — its wording: Estimates → ⚙ Proposal template.</span></div>' +\n",
     "'<div class=\"gcpt-card\"><b>GrayCo standard proposal</b><span class=\"gcpt-note\">Every estimate with no template — its wording: Estimates → ⚙ Proposal template.</span></div>' +\n"
     "      personalCard() +   /* ROOFTPL:mydef */\n"),
    ("    var val = { list: l, v: 1, updatedAt: nowIso(), by: meName() };\n",
     "    var val = { list: l, v: 1, updatedAt: nowIso(), by: meName(), personal: (cur && cur.personal) || (S.saved && S.saved.personal) || {} };   /* ROOFTPL:mydef: everyone's own defaults kept */\n"),
    ("comJob: comJob /* ROOFTPL */,",
     "comJob: comJob /* ROOFTPL */, mine: { now: personalNow, at: personalAt, set: setMine, can: canMine, creatorOf: creatorOf, newDefault: newDefault } /* ROOFTPL:mydef */,"),
]

STAGES = (
    (MARK, (('<script id="gc-patch-portaltpl">', 'portaltpl.js', PORTALTPL), ('<script id="gc-patch-propterms">', 'propterms.js', PROPTERMS))),
    (MYDEF, (('<script id="gc-patch-portaltpl">', 'portaltpl.js', PORTALTPL2),)),
)


def apply(text, edits, where):
    for old, new in edits:
        n = text.count(old)
        assert n == 1, 'ROOFTPL anchor found %d times in %s: %r' % (n, where, old[:90])
        text = text.replace(old, new)
    return text


def main():
    t = open(INDEX, encoding='utf-8').read()
    done = 0
    for mark, files in STAGES:
        for tag, fn, edits in files:
            assert t.count(tag) == 1, 'ROOFTPL: %s found %d times' % (tag, t.count(tag))
            i = t.index(tag) + len(tag) + 1; j = t.index('</script>', i)
            block = t[i:j]
            if mark not in block:
                block = apply(block, edits, 'index.html ' + fn)
                assert '</script' not in block.lower()
                t = t[:i] + block + t[j:]; done += 1
                print('ROOFTPL: %s — %d edits (%s)' % (fn, len(edits), mark))
            src = os.path.join(here, fn)
            js = open(src, encoding='utf-8').read()
            if mark not in js:
                js = apply(js, edits, 'tools/' + fn)
                open(src, 'w', encoding='utf-8').write(js)
            assert js.strip() + '\n' == block, 'ROOFTPL: tools/%s and index.html differ' % fn
    if not done:
        print('ROOFTPL: already patched')
        return 0
    open(INDEX, 'w', encoding='utf-8').write(t)
    print('ROOFTPL: index.html patched')
    return 0


if __name__ == '__main__':
    sys.exit(main())
