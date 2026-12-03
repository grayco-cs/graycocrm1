# patch PORTALFIX (tools/patch_PORTALFIX.py) — a read-only check of the owner's Head Start jobs (12/3) found:
#  1. the 1 MB flag (_gcFlagBigDocs) marked files kept in storage (ref sb:crm-files/…, no inline data) oversize + needsReview, so the
#     portal hid survey reports and signed contracts over 1 MB. A stored-by-ref file is not in the job file: never flagged; an old
#     size-only flag on one is taken off (a needsReview set for another reason stays). portal.js: a size-only flag never hides a ref doc.
#  2. DOCAUTO2: the background sweep only looked at jobs created from 11/09 — hazard papers never went out on older live jobs; the Start
#     gate flipped a job back active → approved again and again (28 times on 12/1 for one job) and showed a blocking alert. Now the sweep
#     runs the hazard-only send for every live job that still needs them (the ⏸ pause gate is unchanged: paused → nothing is sent); the
#     gate flips a job back at most once per change (same from → to, same missing papers) and then shows the blocker on the job card
#     (no alert box). Lead papers (Lead 01 / 02): the job's words "has / does have lead", "lead present", … (not "no lead", "lead-free",
#     "lead test negative", "does not have lead"), its notes list and scope fields, or a pre-1978 child-occupied building (Head Start,
#     school, daycare).
#  3. ZIP import: folder / file instructions win over the file-name rules — "do NOT show in any portal" / "not for portal" / "past
#     versions" → never in any portal; "Show in Sub Portal" → the job's subs see it (shareSubs), never the customer; "Show in Owner
#     Portal" → the customer sees it (change orders, pay apps in it too; sub / W-9 / COI / payroll / vendor papers still never);
#     README / index .txt notes → never in any portal. Staff: "↻ Re-check portal folders" on the job's Files & Docs re-applies these
#     rules by each doc's stored ZIP path — a preview first, Undo after, and a doc a person changed by hand is never touched.
#  4. Held sends: request-many answers held:true when ⏸ data-entry mode skipped the e-mail (pause.js answers like a success and queues
#     nothing) — the CRM says "Held …", never "e-mailed".
p = 'index.html'; s = open(p, encoding='utf-8').read()
assert 'patch PORTALFIX' not in s
def sub(a, b):
    global s
    assert s.count(a) == 1, (a[:90], s.count(a)); s = s.replace(a, b)

# ── 1. the 1 MB flag: never for a file kept in storage ──
sub("""    var b = docBytes(d);
    var big = b > _DOC_FLAG_BYTES;
    if(big){
      summary.push({ id:d.id, name:d.name || d.id, bytes:b, pid:d.pid || '' });
      if(!d.oversize){ d.oversize = true; d.needsReview = true; d.sizeBytes = b; changed = true; }
    } else if(d.oversize){
      delete d.oversize; delete d.needsReview; d.sizeBytes = b; changed = true;
    }""",
"""    var b = docBytes(d);
    var big = b > _DOC_FLAG_BYTES && !_gcDocRefStored(d);   /* patch PORTALFIX: a file kept in storage is not in the job file */
    if(big){
      summary.push({ id:d.id, name:d.name || d.id, bytes:b, pid:d.pid || '' });
      if(!d.oversize){ var _had = d.needsReview === true; d.oversize = true; d.needsReview = true; if(!_had) d.reviewWhy = 'size'; d.sizeBytes = b; changed = true; }
    } else if(d.oversize){
      /* patch PORTALFIX: only a size-only review flag comes off — one set for another reason (an import / quick-add waiting) stays */
      var _so = _gcSizeOnlyReview(d); d.oversize = false; if(_so){ d.needsReview = false; d.reviewWhy = ''; } d.sizeBytes = b; changed = true;   /* explicit values: a dropped key can come back from a merge */
    }""")
sub("""// Scan the library, mark oversize documents, and leave a small summary that the
// alert bar can read without loading megabytes of file data.""",
"""/* patch PORTALFIX: stored by reference (sb:crm-files/…, no inline data) — the job file holds a few hundred bytes, whatever its size */
function _gcDocRefStored(d){ return !!(d && /^sb:crm-files\\//.test(String(d.ref || '')) && !(typeof d.data === 'string' && d.data.length)); }
/* a review flag the size check set (reviewWhy 'size', or an old flag with nothing else waiting on it) */
function _gcSizeOnlyReview(d){
  if(!d || d.needsReview !== true) return false;
  if(d.reviewWhy) return d.reviewWhy === 'size';
  return d.confirmed !== false && d.importPreview !== true && d.needsFiling !== true && !/^(quickadd|mobile|voice)$/i.test(String(d.source || ''));
}
window._gcDocRefStored = _gcDocRefStored; window._gcSizeOnlyReview = _gcSizeOnlyReview;
// Scan the library, mark oversize documents, and leave a small summary that the
// alert bar can read without loading megabytes of file data.""")

# ── 2a. lead text (DOCKEYS keyDocs + HAZTEXT _gcHazOf) ──
sub("""function keyDocs(pj){
  if (!pj) return [];""",
"""/* patch PORTALFIX: lead from the job's words. "No lead" / "lead-free" / "lead test negative" / "does not have lead" are taken out
   first (never a false yes); then "has / does have / contains / found lead", "lead present / found / positive", lead paint / lead-based
   say yes. A pre-1978 child-occupied building (Head Start, school, daycare, preschool) needs the lead papers too (EPA RRP). */
var LEAD_NEG = [/\\blead[- ]?free\\b/g,
  /\\b(?:no|not|non|without|zero|never|free of|negative for|absence of|nothing)\\s+(?:any\\s+|known\\s+|detectable\\s+|the\\s+)?lead\\b(?:[- ]?(?:based|paint|hazards?|found|present))?/g,
  /\\b(?:does|do|did|has|have|had|is|was|were)\\s*(?:n['\\u2019]?t|\\s+not)\\s+(?:have\\s+|has\\s+|had\\s+|contain\\s+|show\\s+|find\\s+|test(?:ed)?\\s+positive\\s+for\\s+)?(?:any\\s+)?lead\\b(?:[- ]?(?:based|paint))?/g,
  /\\blead\\s+(?:test(?:s|ing|ed)?|results?|swabs?|samples?|screen(?:ing)?|check)\\s+(?:came back\\s+|were\\s+|was\\s+|is\\s+|are\\s+)?(?:negative|clear|clean|neg)\\b/g,
  /\\blead[- ]?(?:negative|neg)\\b/g];
var LEAD_POS = /\\b(?:has|have|had|having|contains?|containing|contained|found|finding|positive for|presence of|confirmed|detected|there(?:'s|\\u2019s| is| are| was))\\s+(?:some\\s+|a little\\s+|definitely\\s+|known\\s+|confirmed\\s+)?lead\\b(?![- ]?(?:time|gen|source|generation|s?\\s+(?:to|from|for)\\b))|\\blead\\s+(?:is\\s+|was\\s+)?(?:present|found|detected|confirmed|positive)\\b|\\blead[- ]based|\\blead paint|\\blead[- ](?:hazard|abatement|safe|dust|soil|inspection|risk)/;
var CHILD_OCC = /school|daycare|day care|head ?start|child[- ]?occupied|child ?care|preschool|pre-k|early (?:learning|childhood)/;
function leadStrip(t){ t = String(t == null ? '' : t).toLowerCase(); LEAD_NEG.forEach(function(re){ t = t.replace(re, ' '); }); return t; }
function leadSays(t){ return LEAD_POS.test(leadStrip(t)); }
function notesText(n){ return Array.isArray(n) ? n.map(function(x){ return x && typeof x === 'object' ? [x.text, x.note, x.body].filter(Boolean).join(' ') : s(x); }).join(' ') : s(n); }
function leadExtra(pj){ return [notesText(pj.notes), notesText(pj.noteLog), pj.scopeOfWork, pj.scopeText, pj.siteNotes].filter(function(v){ return v && typeof v === 'string'; }).join(' '); }
function pre1978(pj, t){ var la = pj.leadAsb || {}, y = parseInt(la.yearBuilt || pj.yearBuilt || pj.builtYear, 10); return (y > 1800 && y < 1978) || /pre[- ]?1978|before 1978|built (?:in )?(?:18\\d\\d|19[0-6]\\d|197[0-7])\\b/.test(String(t || '').toLowerCase()); }
function childOcc(pj, t){ return CHILD_OCC.test((String(t || '') + ' ' + [pj.client, pj.customer, pj.type, pj.jobType, pj.name].map(s).join(' ')).toLowerCase()); }
function leadNeed(pj){ if (!pj) return { lead: false, child: false }; var t = leadStrip([pj.name, pj.type, pj.jobType, pj.scope, pj.description, pj.internalNotes, pj.scopeNotes, pj.desc, pj.workDescription].map(s).join(' ') + ' ' + leadExtra(pj)), c = childOcc(pj, t);
  return { lead: LEAD_POS.test(t) || (c && pre1978(pj, t)), child: c, pre1978: pre1978(pj, t), says: LEAD_POS.test(t) }; }
W._gcLeadStrip = leadStrip; W._gcLeadSays = leadSays; W._gcLeadNeed = leadNeed;
function keyDocs(pj){
  if (!pj) return [];""")
sub("""  var out = [], add = function(a){ a.forEach(function(x){ if (out.indexOf(x) < 0) out.push('gcb_' + x); }); }, has = function(re){ return re.test(t); };""",
"""  t = leadStrip(t + ' ' + leadExtra(pj)) + ' ';   /* patch PORTALFIX: the notes list / scope fields too; "no lead" / "lead-free" out first */
  var PFX_CHILD = childOcc(pj, t), PFX_LEAD = LEAD_POS.test(t) || (PFX_CHILD && pre1978(pj, t));
  var out = [], add = function(a){ a.forEach(function(x){ if (out.indexOf(x) < 0) out.push('gcb_' + x); }); }, has = function(re){ return re.test(t); };
  if (PFX_LEAD) { add(['lead_01', 'lead_03', 'lead_05']); if (PFX_CHILD) add(['lead_02']); }   /* patch PORTALFIX */""")
sub("""W._gcHazOf = function(p){ var t = hazWords(p), out = {}, a = (p && p.leadAsb) || {};""",
"""W._gcHazOf = function(p){ var t = W._gcLeadStrip ? W._gcLeadStrip(hazWords(p)) : hazWords(p), out = {}, a = (p && p.leadAsb) || {};   /* patch PORTALFIX: "no lead" / "lead-free" never read as lead */""")
sub("""  out.lead = /lead[- ]?based|lead paint|\\blead (abatement|hazard|test|testing|safe|dust|soil|found|inspection|risk)|\\bRRP\\b|renovate right|pre[- ]?1978/i.test(t) || !!(a.leadFound || a.abatement || a.testKit);""",
"""  out.lead = /lead[- ]?based|lead paint|\\blead (abatement|hazard|test|testing|safe|dust|soil|found|inspection|risk)|\\bRRP\\b|renovate right|pre[- ]?1978/i.test(t) || !!(a.leadFound || a.abatement || a.testKit);
  try { if (!out.lead && W._gcLeadNeed && W._gcLeadNeed(p).lead) out.lead = true; } catch (e) {}   /* patch PORTALFIX: "this does have lead", a pre-1978 Head Start */""")

# ── 2b. DOCAUTO2: the gate (once per change, no alert box) + the sweep (older live jobs: hazard papers) ──
sub("""      if (prev == null || prev === st || !STARTED.test(st) || STARTED.test(prev)) return;
      var miss = missing(p); if (!miss.length) return;
      LASTST[p.id] = prev;""",
"""      if (prev == null || prev === st || !STARTED.test(st) || STARTED.test(prev)) return;
      var miss = missing(p); if (!miss.length) return;
      /* patch PORTALFIX: at most ONE flip back per change (this job, this from → to, these missing papers) — remembered here and on the
         job (another computer, a sync echo, a reload); after that the status stays and the job card shows the blocker */
      var gk = String(p.id) + '|' + prev + '>' + st + '|' + miss.slice().sort().join(','), hg = p.hazGate || {};
      if (FLIPPED[gk] || (hg.key === gk && hg.flipped)) {
        LASTST[p.id] = st;
        if (!(hg.key === gk && hg.held)) { var hf = function(list){ return (list || []).map(function(q){ if (!q || q.id !== p.id) return q; return Object.assign({}, q, { hazGate: { key: gk, flipped: true, held: true, status: st, missing: miss.slice(), at: new Date().toISOString() }, updatedAt: new Date().toISOString() }); }); };
          if (W._setProjects) W._setProjects(hf); if (W._crm) W._crm.projects = hf(W._crm.projects);
          try { if (W._gcApplySync && W._crm) W._gcApplySync('projects', W._crm.projects); } catch (e) {} }
        return;
      }
      FLIPPED[gk] = 1;
      LASTST[p.id] = prev;""")
sub("""      var f = function(list){ return (list || []).map(function(q){ if (!q || q.id !== p.id) return q; var n = Object.assign({}, q, { status: prev, updatedAt: new Date().toISOString() }); n.statusLog""",
"""      var f = function(list){ return (list || []).map(function(q){ if (!q || q.id !== p.id) return q; var n = Object.assign({}, q, { status: prev, updatedAt: new Date().toISOString(), hazGate: { key: gk, flipped: true, from: st, to: prev, missing: miss.slice(), at: new Date().toISOString() } }); n.statusLog""")
sub("""      try { (W._gcStageNote ? W._gcStageNote.alert : W.alert)('⛔ "' + s(p.name) + '" cannot be ' + st + ' yet.""",
"""      try { (W._gcStageNote ? W._gcStageNote.alert : function(){})('⛔ "' + s(p.name) + '" cannot be ' + st + ' yet.""")   # patch PORTALFIX: never a blocking alert box
sub("""var STARTED = /^(active|in progress|completed|complete)$/i, LASTST = {};""",
"""var STARTED = /^(active|in progress|completed|complete)$/i, LASTST = {}, FLIPPED = {};   /* patch PORTALFIX: FLIPPED — once per change */
/* patch PORTALFIX: the blocker on the job card, when the gate already put the status back once and someone (or a sync) set it again */
function gateNote(p){ var g = p && p.hazGate; if (!g || !g.held) return ''; return ' <span style="font-weight:600">— the status says ' + esc(g.status || 'started') + '; the CRM put it back once and now leaves it, but the papers below are still missing.</span>'; }""")
sub("""font-size:13px"><b>⛔ This job cannot start</b>""", """font-size:13px"><b>⛔ This job cannot start</b>' + gateNote(p) + '""")
sub("""    var todo = list.filter(function(b){ return !sent[b.id] && (!hazOnly || HAZ.indexOf(b.id) > -1); }).slice(0, opts.ids ? 10 : MAX);""",
"""    var todo = list.filter(function(b){ return !sent[b.id] && !(hazOnly && delivered(p, b.id)) && (!hazOnly || HAZ.indexOf(b.id) > -1); }).slice(0, opts.ids ? 10 : MAX);   /* patch PORTALFIX: one given by hand is not sent again */""")
sub("""    return { ok: true, made: j.made || 0, mailed: !!j.mailed, noEmail: !!j.noEmail };""",
"""    return { ok: true, made: j.made || 0, mailed: !!j.mailed && !j.held, held: !!j.held, noEmail: !!j.noEmail, hazOnly: hazOnly };   /* patch PORTALFIX: held = ⏸ skipped the e-mail */""")
sub("""  var L = ((W._crm && W._crm.projects) || []).filter(function(p){ return active(p) && (started(p) || (p.docAuto && p.docAuto.on)); }).slice(0, 40), i = 0;""",
"""  /* patch PORTALFIX: + every live job that still needs its hazard papers (older jobs too — run() sends only those: hazOnly); not worked
     out yet → run() works it out. Newer / switched-on jobs first. The pause gate above and in run() is unchanged. */
  var hzDue = function(p){ if (started(p) || (p.docAuto && p.docAuto.on)) return false; return !HZ[p.id] || missing(p).length > 0; };
  var all = ((W._crm && W._crm.projects) || []).filter(function(p){ return active(p); });
  var L = all.filter(function(p){ return started(p) || (p.docAuto && p.docAuto.on); }).concat(all.filter(hzDue)).slice(0, 40), i = 0;""")
sub("""W._gcHazGate = { missing: function(p){ return p ? missing(p) : []; }, needed: hazNeeded, HAZ: HAZ };""",
"""W._gcHazGate = { missing: function(p){ return p ? missing(p) : []; }, needed: hazNeeded, HAZ: HAZ, gate: function(){ return gate(); }, sweep: function(force){ if (force) LAST = 0; return sweep(); }, run: function(pid, o){ return run(pid, o); }, flipped: function(){ return Object.keys(FLIPPED); } };   /* patch PORTALFIX: + gate / sweep / run for tests */""")

# ── 4. held, not "e-mailed" ──
HELD = "Held — ⏸ Data-entry mode is on, so the e-mail did not go out (nothing is queued). The papers are in the customer\\'s portal; send the e-mail again after data-entry mode is turned off."
sub("""    var msg = r.ok ? (r.made ? '✍️ ' + r.made + ' paper' + (r.made === 1 ? '' : 's') + ' in the customer\\'s portal' + (r.mailed ? ' — e-mailed' : r.noEmail""",
    """    var msg = r.ok ? (r.made ? '✍️ ' + r.made + ' paper' + (r.made === 1 ? '' : 's') + ' in the customer\\'s portal' + (r.held ? ' — ' + '""" + HELD + """' : r.mailed ? ' — e-mailed' : r.noEmail""")
sub("""toast(r && r.ok ? '✍️ ' + (r.made || 0) + ' paper(s) in the customer\\'s portal' + (r.mailed ? ' — e-mailed' : '') : 'Not sent: '""",
    """toast(r && r.ok ? '✍️ ' + (r.made || 0) + ' paper(s) in the customer\\'s portal' + (r.held ? ' — ' + '""" + HELD + """' : r.mailed ? ' — e-mailed' : '') : 'Not sent: '""")
sub("""      if (j && j.ok) { var via = ch === 'email' ? 'e-mail with the file attached + customer portal'""",
    """      if (j && j.ok && j.held) { log(pid, k, { act: 'held', via: chName, note: 'data-entry mode — in the portal, the e-mail did not go out' }); toast('""" + HELD + """', true); return { ok: true, held: true }; }   /* patch PORTALFIX */
      if (j && j.ok) { var via = ch === 'email' ? 'e-mail with the file attached + customer portal'""")

# ── 3. ZIP import: folder instructions ──
sub("""function custOk(path){ return CUST_OK.test(low(path).replace(/[_]+/g, ' ')); }""",
"""function custOk(path){ return CUST_OK.test(low(path).replace(/[_]+/g, ' ')); }
/* patch PORTALFIX (owner's Head Start ZIPs): what a FOLDER (or the file name) says beats the file-name rules.
   never  — "do NOT show in any portal", "not for portal", "no portal", "past / old versions", "superseded", "internal only"
   subs   — "Show in Sub Portal": the job's subs see it (shareSubs), never the customer
   owner  — "Show in Owner Portal" / "Owner Portal": the customer sees it (change orders and pay apps in it too) — but never sub /
            W-9 / COI / payroll / vendor papers (standing rule: never sub data to customers)
   readme — a README / index / read-first note (.txt / .md / .rtf): never in any portal
   The deepest folder that says something wins; "never" anywhere in the path wins over everything. */
var FR_NEVER = /\\b(?:do\\s*n[o']?t|don'?t|never)\\s+(?:show|share|post|put)\\b[^\\/]*\\bportals?\\b|\\bnot\\s+(?:for|in|on)\\s+(?:any\\s+|the\\s+)?(?:\\w+\\s+)?portals?\\b|\\bno\\s+portals?\\b|\\bpast\\s+versions?\\b|\\bold\\s+versions?\\b|\\bsuperseded\\b|\\binternal\\s+only\\b/;
var FR_SUB = /\\b(?:show|share|post|put)\\s+(?:in|on|to)\\s+(?:the\\s+)?sub(?:contractor)?s?['\\u2019]?\\s*portal|\\bsub(?:contractor)?s?['\\u2019]?\\s*portal\\b/;
var FR_OWNER = /\\b(?:show|share|post|put)\\s+(?:in|on|to)\\s+(?:the\\s+)?(?:owner|customer|client)s?['\\u2019]?\\s*portal|\\b(?:owner|customer|client)s?['\\u2019]?\\s*portal\\b/;
var FR_HARD = /\\bw-?9\\b|\\bcoi\\b|certificate of insurance|insurance cert|\\bsubs?\\b|subcontract|sub-?contractor|sub.?agreement|payroll|timesheet|pay ?stub|commission|\\b1099\\b|tax return|vendor|supplier|purchase order/;
function frNorm(t){ return low(t).replace(/[_]+/g, ' ').replace(/\\s+/g, ' '); }
function isReadme(name){ var n = low(name); return /\\.(txt|md|rtf)$/.test(n) && /read\\s*-?\\s*me|^index\\b|read first|^instructions?\\b/.test(n.replace(/[_]+/g, ' ')); }
function folderRule(path, name){
  var segs = s(path).split('/').filter(Boolean), nm = s(name) || segs[segs.length - 1] || '';
  if (segs.some(function(x){ return FR_NEVER.test(frNorm(x)); })) return { rule: 'never', why: 'the folder says it is not for any portal' };
  if (isReadme(nm) || (W.GCPortalSec && W.GCPortalSec.isIndex(nm))) return { rule: 'readme', why: 'a README / index note' };   /* patch PORTALFIX3: "00 Index - Read First.pdf" too */
  for (var i = segs.length - 1; i >= 0; i--) {
    var t = frNorm(segs[i]);
    if (FR_SUB.test(t)) return { rule: 'subs', why: 'the folder says Show in Sub Portal' };
    if (FR_OWNER.test(t)) {
      var rest = frNorm(segs.join(' / ')).replace(FR_OWNER, ' ').replace(/\\b(?:show|share|post|put)\\s+(?:in|on|to)\\b/g, ' ');
      if (FR_HARD.test(rest)) return { rule: '', why: '' };   /* sub / tax / payroll / vendor paper: the file-name rule keeps it out */
      return { rule: 'owner', why: 'the folder says Show in Owner Portal' };
    }
  }
  return { rule: '', why: '' };
}
/* the portal fields a folder rule sets on a doc (null = not set) */
var FR_KEYS = ['portalShare', 'portalLive', 'shareSubs', 'hideFromCustomer', 'hideFromSubs', 'internal', 'portalNever', 'portalOffWhy', 'portalRule'];
function frTarget(fr){
  if (fr.rule === 'never' || fr.rule === 'readme') return { portalShare: false, portalLive: false, shareSubs: false, hideFromCustomer: true, hideFromSubs: true, internal: true, portalNever: true, portalOffWhy: fr.why, portalRule: fr.rule };
  if (fr.rule === 'subs') return { portalShare: false, portalLive: false, shareSubs: true, hideFromCustomer: true, hideFromSubs: null, internal: null, portalNever: null, portalOffWhy: fr.why + ' (the job\\u2019s subs see it, never the customer)', portalRule: 'subs' };
  if (fr.rule === 'owner') return { portalShare: true, portalLive: true, shareSubs: null, hideFromCustomer: null, internal: null, portalNever: null, portalOffWhy: null, portalRule: 'owner' };
  return null;
}
function frBlank(k){ return k === 'portalOffWhy' || k === 'portalRule' ? '' : false; }
function frSnap(d){ var o = {}; FR_KEYS.forEach(function(k){ o[k] = d && d[k] != null && d[k] !== '' ? d[k] : null; }); return o; }
function frSame(a, b, keys){ return (keys || FR_KEYS).every(function(k){ var x = a[k], y = b[k]; if (typeof x === 'boolean' || typeof y === 'boolean' || x == null || y == null) return !!x === !!y; return String(x) === String(y); }); }
var FR_FLAGS = ['portalShare', 'shareSubs', 'hideFromCustomer', 'hideFromSubs', 'internal', 'portalNever'];
/* changed by a person after the import (or after the last re-check)? then a re-check never touches it */
function frHand(d){
  if (d.zipPortal && typeof d.zipPortal === 'object') return !frSame(frSnap(d), d.zipPortal, FR_FLAGS);
  if (d.portalHand === true || s(d.subOnly) || d.shareSubs === true || d.hideFromCustomer === true || d.hideFromSubs === true) return true;
  if (d.portalShare === true && d.internal === true) return true;
  if (d.portalShare === true && s(d.portalLiveAt) && s(d.uploadedAt) && s(d.portalLiveAt) !== s(d.uploadedAt)) return true;   /* ticked again later */
  if (d.portalShare !== true && s(d.portalLiveAt)) return true;   /* it was in the portal, someone took it out */
  return false;
}
function applyFolder(r){
  var fr = folderRule(r.path, r.name); r.portalRule = fr.rule;
  if (fr.rule === 'never' || fr.rule === 'readme') { r.portal = false; r.portalWhy = fr.why; r.portalNote = ''; }
  else if (fr.rule === 'subs') { r.portal = false; r.portalWhy = ''; r.subs = true; r.portalNote = fr.why + ' — the job’s subs see it, never the customer'; }
  else if (fr.rule === 'owner') { r.portal = true; r.portalWhy = ''; r.portalNote = ''; }
}""")
sub("""  if (r.size > MAX_FILE) r.status = 'big';
  S.rows.push(r);""", """  applyFolder(r);   /* patch PORTALFIX: the folder's instruction */
  if (r.size > MAX_FILE) r.status = 'big';
  S.rows.push(r);""")
sub("""  else if (f.portalWhy) { r.internal = true; r.portalNever = true; r.portalOffWhy = f.portalWhy; }
  return r;
}""", """  else if (f.portalWhy) { r.internal = true; r.portalNever = true; r.portalOffWhy = f.portalWhy; }
  /* patch PORTALFIX: the folder's instruction (from the stored path) — "never" / README always win; "subs" unless a person ticked the customer box */
  var fr = folderRule(f.path, f.name), tg = frTarget(fr);
  if (tg && (fr.rule === 'never' || fr.rule === 'readme' || (fr.rule === 'subs' && !on))) {
    Object.keys(tg).forEach(function(k){ if (tg[k] == null) delete r[k]; else r[k] = tg[k]; });
    delete r.portalLiveAt; delete r.portalLiveBy;
  } else if (fr.rule) r.portalRule = fr.rule;
  r.zipPortal = frSnap(r);
  return r;
}""")
sub("""'<label class="pt"><input type="checkbox" data-zi-portal="' + r.id + '"' + (r.portal ? ' checked' : '') + '>""",
    """'<label class="pt"><input type="checkbox" data-zi-portal="' + r.id + '"' + (r.portal ? ' checked' : '') + (r.portalRule === 'never' || r.portalRule === 'readme' ? ' disabled' : '') + '>""")   # patch PORTALFIX: the folder says never

# ── 3b. ↻ Re-check portal folders (the job's Files & Docs; staff; preview → apply → Undo) ──
sub("""function watch(){
  wrapSet();
  try { var n = items().map(function(x){ return x.id + ':' + waitingFiles(x.b).length; })""", """/* patch PORTALFIX: ↻ Re-check portal folders — the folder rules again, by each imported doc's stored ZIP path (zipPath) */
function rcPlan(all, pid){
  var out = { changes: [], hand: [], same: 0 };
  arr(all).forEach(function(d){
    if (!d || String(d.pid) !== String(pid) || !s(d.zipPath) || d.deleted === true || d.archived === true) return;
    var fr = folderRule(d.zipPath, d.name), tg = frTarget(fr); if (!tg) return;
    var before = frSnap(d), after = Object.assign({}, before, tg);
    if (frSame(before, after, FR_FLAGS)) { out.same++; return; }
    if (frHand(d)) { out.hand.push({ id: d.id, name: s(d.name), path: s(d.zipPath) }); return; }
    out.changes.push({ id: d.id, name: s(d.name), path: s(d.zipPath), rule: fr.rule, why: fr.why, before: before, after: after });
  });
  return out;
}
function rcSay(x){ return x.portalNever || x.internal && !x.shareSubs && !x.portalShare ? 'no portal' : x.portalShare ? 'customer portal' : x.shareSubs ? 'sub portal only' : 'not shared'; }
function rcSave(next, ids){
  return Promise.resolve(typeof W.idbSet === 'function' ? W.idbSet('projectDocs', next) : null).catch(function(){}).then(function(){
    var by = {}; next.forEach(function(d){ if (d && ids[d.id]) by[d.id] = d; });
    try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ return Array.isArray(prev) ? prev.map(function(d){ return d && by[d.id] ? by[d.id] : d; }) : next; }); } catch (e) {}
    try { if (W._crm) W._crm.projectDocs = next; } catch (e) {}
    personWrote(['projectDocs']);
    try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {}
    return Object.keys(by).length;
  });
}
function rcApply(pid, plan){
  var run = uid('rc_'), at = nowIso(), by = myName(), want = {}; plan.changes.forEach(function(c){ want[c.id] = c; });
  return docsNow().then(function(all){
    var ids = {}, next = all.map(function(d){
      var c = d && want[d.id]; if (!c || !frSame(frSnap(d), c.before, FR_KEYS)) return d;   /* changed since the preview: left alone */
      var n = Object.assign({}, d);
      FR_KEYS.forEach(function(k){ n[k] = c.after[k] == null ? frBlank(k) : c.after[k]; });   /* explicit values (a dropped key can come back from a merge) */
      if (n.portalShare === true && d.portalShare !== true) { n.portalLiveAt = at; n.portalLiveBy = by; }
      n.portalRecheck = { run: run, at: at, by: by, before: c.before, beforeLiveAt: s(d.portalLiveAt), beforeLiveBy: s(d.portalLiveBy) }; n.zipPortal = frSnap(n); n.updatedAt = at; ids[d.id] = 1; return n;
    });
    return rcSave(next, ids).then(function(n){ RC.last = { run: run, pid: String(pid), n: n, at: at }; return { run: run, applied: n }; });
  });
}
function rcUndo(run){
  return docsNow().then(function(all){
    var ids = {}, kept = 0, at = nowIso(), next = all.map(function(d){
      var r = d && d.portalRecheck; if (!r || r.run !== run || r.undone) return d;
      if (d.zipPortal && !frSame(frSnap(d), d.zipPortal, FR_FLAGS)) { kept++; return d; }   /* changed by hand since: kept */
      var n = Object.assign({}, d);
      FR_KEYS.forEach(function(k){ n[k] = r.before[k] == null ? frBlank(k) : r.before[k]; });
      if (!r.before.portalShare && d.portalShare) { n.portalLiveAt = s(r.beforeLiveAt); n.portalLiveBy = s(r.beforeLiveBy); }
      n.portalRecheck = Object.assign({}, r, { undone: at }); n.zipPortal = frSnap(n); n.updatedAt = at; ids[d.id] = 1; return n;
    });
    return rcSave(next, ids).then(function(n){ return { undone: n, kept: kept }; });
  });
}
var RC = { last: null };
function rcOpen(pid){
  if (!canImport()) { toast('Re-checking portal folders is for admins, the office and PMs.'); return; }
  var p = proj(pid), body = shell('gczi-rc', '↻ Re-check portal folders' + (p ? ' — ' + (s(p.name) || 'job') : ''));
  body.innerHTML = '<div class="mut">Reading this job’s imported files…</div>';
  docsNow().then(function(all){
    var plan = rcPlan(all, pid);
    var h = '<div class="mut">The ZIP folder instructions, applied again to the files already imported (by the folder each one came from): “do NOT show in any portal” / “past versions” → no portal · “Show in Sub Portal” → the job’s subs only · “Show in Owner Portal” → the customer · README notes → no portal. Nothing changes until you press Apply.</div>';
    if (!plan.changes.length) h += '<div class="sum">✓ Nothing to change' + (plan.same ? ' — ' + plan.same + ' file' + (plan.same === 1 ? ' is' : 's are') + ' already right' : '') + '.</div>';
    else h += '<div class="grp">' + plan.changes.map(function(c){ return '<div class="row" data-rc="' + esc(c.id) + '"><div class="fn">' + esc(c.name) + '<small>' + esc(c.path) + ' · ' + esc(c.why) + '</small></div><div class="mut">' + esc(rcSay(c.before)) + ' → <b>' + esc(rcSay(c.after)) + '</b></div></div>'; }).join('') + '</div>';
    if (plan.hand.length) h += '<div class="mut" style="margin-top:8px">Left alone — changed by a person after the import: ' + plan.hand.map(function(x){ return esc(x.name); }).join(' · ') + '</div>';
    h += '<div class="foot">' + (plan.changes.length ? '<button type="button" class="btn go" data-rc-go>✓ Apply ' + plan.changes.length + ' change' + (plan.changes.length === 1 ? '' : 's') + '</button>' : '') + '<button type="button" class="btn" data-zi="close">Close</button></div><div data-rc-msg class="mut"></div>';
    body.innerHTML = h;
    var go = body.querySelector('[data-rc-go]');
    if (go) go.onclick = function(){ go.disabled = true; rcApply(pid, plan).then(function(r){
      var m = body.querySelector('[data-rc-msg]'); m.innerHTML = '✓ ' + r.applied + ' file' + (r.applied === 1 ? '' : 's') + ' changed. <button type="button" class="btn" data-rc-undo>↩ Undo</button>';
      toast('↻ ' + r.applied + ' file' + (r.applied === 1 ? '' : 's') + ' re-checked — ↩ Undo is in the sheet.');
      m.querySelector('[data-rc-undo]').onclick = function(){ this.disabled = true; rcUndo(r.run).then(function(u){ m.textContent = '↩ Undone — ' + u.undone + ' file' + (u.undone === 1 ? '' : 's') + ' back as before' + (u.kept ? ' (' + u.kept + ' changed by hand since: kept)' : '') + '.'; toast('↩ Re-check undone.'); }); };
    }, function(e){ go.disabled = false; toast('Not saved: ' + s(e && e.message || e)); }); };
  });
}
/* the button: the open job's Files & Docs tab, when it has imported files (staff who may import) — painted from the 3 s watch below */
function rcPaint(){
  try {
    var host = D.getElementById('gczi-rcbar'), j = W._gcOpenProject && W._gcOpenProject.id ? proj(W._gcOpenProject.id) : null, tab = '';
    try { tab = sessionStorage.getItem('grayco_subtab') || ''; } catch (e) {}
    var b = [].slice.call(D.querySelectorAll('main button')).filter(function(x){ return /^Files & Docs \\(/.test(s(x.textContent)); })[0], st = b ? b.parentElement : null;
    var has = j && arr(W._gcProjectDocs || crm().projectDocs).some(function(d){ return d && String(d.pid) === String(j.id) && s(d.zipPath) && d.deleted !== true; });
    if (!st || !j || tab !== 'projfiles' || !has || !canImport() || D.hidden) { if (host) host.remove(); return; }
    if (!host) { host = D.createElement('div'); host.id = 'gczi-rcbar'; host.setAttribute('data-gc-keep', '1'); host.style.cssText = 'margin:0 0 10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font:13px Inter,Arial,sans-serif';
      host.innerHTML = '<button type="button" data-rc-open style="border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:7px 12px;font:700 13px Inter,Arial,sans-serif;min-height:38px;cursor:pointer">↻ Re-check portal folders</button><span style="color:#64748b">ZIP folder instructions (no portal · sub portal · owner portal) applied again — preview first</span>';
      host.addEventListener('click', function(e){ if (e.target.closest && e.target.closest('[data-rc-open]')) { var jj = W._gcOpenProject; if (jj && jj.id) rcOpen(jj.id); } }); }
    host.setAttribute('data-pid', j.id);
    var n = st.nextElementSibling, after = st; while (n && n !== host && n.getAttribute && n.getAttribute('data-gc-keep') === '1') { after = n; n = n.nextElementSibling; }
    if (n !== host) after.parentElement.insertBefore(host, after.nextSibling);
  } catch (e) { warn(e); }
}
function watch(){
  rcPaint();   /* patch PORTALFIX */
  wrapSet();
  try { var n = items().map(function(x){ return x.id + ':' + waitingFiles(x.b).length; })""")
sub("""W._gcZipImport = { open: open, openPlace: openPlace, match: match, placeByPath: placeByPath, internalWhy: internalWhy, guessCat: guessCat,""",
"""W._gcZipImport = { open: open, openPlace: openPlace, match: match, placeByPath: placeByPath, internalWhy: internalWhy, guessCat: guessCat,
  folderRule: folderRule, docRec: docRec, recheck: { plan: rcPlan, apply: rcApply, undo: rcUndo, open: rcOpen, paint: rcPaint, last: function(){ return RC.last; } },   /* patch PORTALFIX */""")
sub("""portal: r.portal, portalWhy: r.portalWhy, sched:""", """portal: r.portal, portalWhy: r.portalWhy, portalRule: r.portalRule || '', subs: !!r.subs, sched:""")

# ═════════ PORTALFIX3 (owner 12/3): the customer portal's document list — sections, clean titles + the job line, 1-2-3, signed / needs
# signature, no index, the signed-together version only, 🎨 material choices. CRM side: the shared rules file, the index rule in the ZIP
# import (above), and ONE small "📄 Portal documents" line under Files & Docs (the list as the customer sees it, its "⋯ Portal section"
# and "More ▸ 🎨 Add material choices") — no per-section upload slots, no new required step. ═════════
sub("""<script src="docver-core.js"></script>   <!-- patch PORTALDOCS: shared with netlify/functions (portal.js, portal-sign.js, portal-access.js, subportal.js, _lib/lien.js) -->""",
"""<script src="docver-core.js"></script>   <!-- patch PORTALDOCS: shared with netlify/functions (portal.js, portal-sign.js, portal-access.js, subportal.js, _lib/lien.js) -->
<script src="portalsec-core.js"></script>   <!-- patch PORTALFIX3: the portal's document sections / titles / numbering — shared with netlify/functions/portal.js -->""")
sub("""function watch(){
  rcPaint();   /* patch PORTALFIX */""", """/* patch PORTALFIX3: "📄 Portal documents" — the job's portal list exactly as the customer sees it (portal.js portal-docs: the same
   numbers, sections, titles and job line), opened on a tap (no polling); "⋯" on a row → Portal section; "More ▸" → 🎨 Add material choices.
   Display only: a stored file is never renamed. */
var PD = { pid: '', open: false, busy: false, list: null, err: '', more: false };
function pdCats(){ return arr(crm().gc_doc_categories || W.gc_doc_categories); }
function pdSecs(){ var P = W.GCPortalSec; return P ? P.sections(pdCats()) : []; }
function pdFetch(pid){
  PD.busy = true; PD.err = ''; pdDraw();
  return W.fetch('/.netlify/functions/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'portal-docs', projectId: String(pid) }) })
    .then(function(r){ return r.json().catch(function(){ return {}; }); }).then(function(j){
      PD.busy = false; if (PD.pid !== String(pid)) return;
      if (!j || !j.ok) { PD.list = null; PD.err = (j && j.error) || 'Could not read the portal list just now.'; } else { PD.list = j; }
      pdDraw();
    }, function(){ PD.busy = false; PD.err = 'Offline — try again.'; pdDraw(); });
}
function pdBadge(g){ if (!g) return ''; if (g.state === 'needs') return '<span class="pdb need">✍️ Needs signature</span>'; if (g.state === 'signed') return '<span class="pdb ok">✅ Signed' + (g.at ? ' ' + esc(g.at) : '') + (g.by && g.by.length ? ' · ' + esc(g.by.join(' & ')) : '') + '</span>'; return ''; }
function pdDraw(){
  var host = D.getElementById('gcpd3'); if (!host) return;
  var L = PD.list && PD.list.docs || [], secL = {}; pdSecs().forEach(function(x){ secL[x.k] = x; });
  var h = '<div class="pdh"><button type="button" data-pd-toggle class="pdbtn">' + (PD.open ? '▾' : '▸') + ' 📄 Portal documents' + (PD.list ? ' (' + L.length + ')' : '') + '</button><span class="mut">as the customer sees them</span>'
    + (PD.open ? '<button type="button" data-pd-more class="pdlink">More ▸</button>' : '') + '</div>';
  if (PD.open) {
    if (PD.more) h += '<div class="pdmore"><button type="button" class="pdbtn" data-pd-mat>🎨 Add material choices</button><span class="mut">colors, brochures, spec sheets, links — customer-visible, never needs a signature, no notice sent</span></div>';
    if (PD.busy) h += '<div class="mut">Reading…</div>';
    else if (PD.err) h += '<div class="mut">' + esc(PD.err) + '</div>';
    else if (PD.list && !L.length) h += '<div class="mut">Nothing in this job’s customer portal yet.</div>';
    var last = '';
    L.forEach(function(d){
      if (d.section !== last) { last = d.section; var sx = secL[d.section] || { label: d.section, icon: '' }; h += '<div class="pdsec">' + esc((sx.icon ? sx.icon + ' ' : '') + sx.label) + '</div>'; }
      h += '<div class="pdrow" data-pd-n="' + d.n + '"><div class="pdt"><b>' + d.n + ' · ' + esc(d.title) + '</b>' + pdBadge(d.sign) + '<small>' + esc([d.sub, d.date].filter(Boolean).join(' · ')) + (d.file ? ' · <span title="the stored file">' + esc(d.file) + '</span>' : '') + '</small></div>'
        + (d.id && !d.link ? '<button type="button" class="pdlink" data-pd-sec="' + esc(d.id) + '" title="Portal section">⋯</button>' : '') + '</div>';
    });
  }
  host.innerHTML = h;
}
function pdSetSection(id, key){
  return docsNow().then(function(all){
    var ids = {}, at = nowIso(), next = all.map(function(d){ if (!d || d.id !== id) return d; ids[d.id] = 1; return Object.assign({}, d, { portalSection: key || '', portalSectionBy: myName(), portalSectionAt: at, updatedAt: at }); });
    return rcSave(next, ids);
  }).then(function(){ toast('Portal section saved.'); return pdFetch(PD.pid); });
}
function pdSecMenu(id, btn){
  var old = D.getElementById('gcpd3-menu'); if (old) old.remove();
  var cur = (PD.list && PD.list.docs || []).find(function(x){ return x.id === id; }) || {};
  var m = D.createElement('div'); m.id = 'gcpd3-menu'; m.className = 'pdmenu';
  m.innerHTML = '<div class="mut">Portal section</div><select data-pd-pick>' + '<option value="">Automatic (from the kind)</option>' + pdSecs().map(function(x){ return '<option value="' + esc(x.k) + '"' + (cur.override === x.k ? ' selected' : '') + '>' + esc((x.icon ? x.icon + ' ' : '') + x.label) + '</option>'; }).join('') + '</select>'
    + '<button type="button" class="pdbtn" data-pd-save>Save</button><button type="button" class="pdlink" data-pd-close>Cancel</button>';
  btn.parentNode.parentNode.insertBefore(m, btn.parentNode.nextSibling);
  m.addEventListener('click', function(e){
    if (e.target.closest('[data-pd-close]')) m.remove();
    if (e.target.closest('[data-pd-save]')) { var v = m.querySelector('[data-pd-pick]').value; m.remove(); pdSetSection(id, v); }
  });
}
/* 🎨 Add material choices: PDFs / pictures (stored like every job file) or a link — each with a title and an optional note */
function pdMat(pid){
  var p = proj(pid), body = shell('gczi-mat', '🎨 Add material choices' + (p ? ' — ' + (s(p.name) || 'job') : ''));
  body.innerHTML = '<div class="mut">Color charts, brochures, spec sheets or a link. They show in the customer’s portal under 🎨 Material choices & selections. Never a signature, no e-mail or text is sent.</div>'
    + '<label class="pdf">Title<input type="text" data-m-title maxlength="90" placeholder="Shingle colors — GAF Timberline HDZ"></label>'
    + '<label class="pdf">Note (optional)<input type="text" data-m-note maxlength="200" placeholder="Pick a shingle color by Dec 15"></label>'
    + '<label class="pdf">File (PDF or picture)<input type="file" data-m-file accept="application/pdf,image/*"></label>'
    + '<label class="pdf">…or a link<input type="url" data-m-url placeholder="https://"></label>'
    + '<div class="foot"><button type="button" class="btn go" data-m-go>Add to the portal</button><span class="mut" data-m-msg></span></div>';
  body.querySelector('[data-m-go]').addEventListener('click', function(){
    var t = s(body.querySelector('[data-m-title]').value), note = s(body.querySelector('[data-m-note]').value), f = body.querySelector('[data-m-file]').files[0], u = s(body.querySelector('[data-m-url]').value), msg = body.querySelector('[data-m-msg]');
    if (!f && !/^https:\\/\\/\\S{4,}$/.test(u)) { msg.textContent = 'Add a file, or a link that starts with https://'; return; }
    msg.textContent = 'Adding…';
    pdMatAdd(pid, { title: t, note: note, file: f, url: u }).then(function(){ msg.textContent = '✓ Added'; toast('🎨 Added to the customer portal.'); if (PD.open && PD.pid === String(pid)) pdFetch(pid); }, function(e){ msg.textContent = 'Could not add it: ' + (e && e.message || e); });
  });
}
function pdMatAdd(pid, o){
  var at = nowIso(), by = myName(), title = s(o.title) || (o.file ? s(o.file.name) : 'Material choices');
  if (o.file) {
    if (typeof W._gcStoreFile !== 'function') return Promise.reject(new Error('file storage is not ready'));
    return Promise.resolve(W._gcStoreFile(o.file, { kind: 'doc' })).then(function(ref){
      ref = s(ref && ref.ref || ref); if (!ref) throw new Error('the file was not stored');
      var rec = { id: uid('mat_'), pid: String(pid), name: s(o.file.name) || 'Material choices.pdf', ref: ref, type: s(o.file.type), size: o.file.size || 0, uploadedAt: at, uploaded: at.slice(0, 10), savedAt: at, updatedAt: at,
        source: 'material-choices', docKind: 'selection', portalSection: 'selection', portalTitleText: title, portalNote: s(o.note).slice(0, 200), portalShare: true, portalLive: true, portalLiveAt: at, portalLiveBy: by, cat: 'Selections' };
      return docsNow().then(function(all){ var ids = {}; ids[rec.id] = 1; return rcSave(all.concat([rec]), ids); });
    });
  }
  var lk = { id: uid('ml_'), title: title.slice(0, 90), url: s(o.url), at: at, by: by, note: s(o.note).slice(0, 200), docKind: 'selection', portalSection: 'selection', portalLive: true, portalLiveAt: at, portalLiveBy: by };
  try { if (W._setProjects) W._setProjects(function(prev){ return (Array.isArray(prev) ? prev : []).map(function(x){ return x && String(x.id) === String(pid) ? Object.assign({}, x, { portalLinks: arr(x.portalLinks).concat([lk]), updatedAt: at }) : x; }); }); } catch (e) { return Promise.reject(e); }
  personWrote(['projects']);
  return Promise.resolve(lk);
}
function pdPaint(){
  try {
    var host = D.getElementById('gcpd3'), j = W._gcOpenProject && W._gcOpenProject.id ? proj(W._gcOpenProject.id) : null, tab = '';
    try { tab = sessionStorage.getItem('grayco_subtab') || ''; } catch (e) {}
    var b = [].slice.call(D.querySelectorAll('main button')).filter(function(x){ return /^Files & Docs \\(/.test(s(x.textContent)); })[0], st = b ? b.parentElement : null;
    if (!st || !j || tab !== 'projfiles' || D.hidden) { if (host) host.remove(); return; }
    if (PD.pid !== String(j.id)) { PD = { pid: String(j.id), open: false, busy: false, list: null, err: '', more: false }; if (host) { host.remove(); host = null; } }
    if (!host) {
      if (!D.getElementById('gcpd3-css')) { var cs = D.createElement('style'); cs.id = 'gcpd3-css'; cs.textContent = '#gcpd3{margin:0 0 10px;font:13px Inter,Arial,sans-serif}#gcpd3 .pdh{display:flex;gap:8px;align-items:center;flex-wrap:wrap}#gcpd3 .mut{color:#64748b}#gcpd3 .pdbtn{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:6px 10px;font:700 13px Inter,Arial,sans-serif;min-height:36px;cursor:pointer}#gcpd3 .pdlink{border:0;background:none;color:#1d4ed8;font:600 13px Inter,Arial,sans-serif;cursor:pointer;min-height:32px;padding:4px 8px}#gcpd3 .pdsec{margin:10px 0 2px;font-weight:800;color:#0f172a}#gcpd3 .pdrow{display:flex;gap:8px;align-items:flex-start;border-top:1px solid #e2e8f0;padding:6px 0}#gcpd3 .pdt{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}#gcpd3 .pdt small{display:block;color:#64748b}#gcpd3 .pdb{display:inline-block;margin-left:6px;border-radius:999px;padding:1px 8px;font-size:12px}#gcpd3 .pdb.need{background:#fef3c7;color:#92400e}#gcpd3 .pdb.ok{background:#dcfce7;color:#166534}#gcpd3 .pdmore,#gcpd3 .pdmenu{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0}#gcpd3 select{min-height:36px;max-width:100%}'; D.head.appendChild(cs); }
      host = D.createElement('div'); host.id = 'gcpd3'; host.setAttribute('data-gc-keep', '1');
      host.addEventListener('click', function(e){
        var t = e.target.closest ? e.target : null; if (!t) return;
        if (t.closest('[data-pd-toggle]')) { PD.open = !PD.open; if (PD.open && !PD.list && !PD.busy) pdFetch(PD.pid); else pdDraw(); }
        else if (t.closest('[data-pd-more]')) { PD.more = !PD.more; pdDraw(); }
        else if (t.closest('[data-pd-mat]')) pdMat(PD.pid);
        else if (t.closest('[data-pd-sec]')) pdSecMenu(t.closest('[data-pd-sec]').getAttribute('data-pd-sec'), t.closest('[data-pd-sec]'));
      });
    }
    host.setAttribute('data-pid', j.id);
    var n = st.nextElementSibling, after = st; while (n && n !== host && n.getAttribute && n.getAttribute('data-gc-keep') === '1') { after = n; n = n.nextElementSibling; }
    if (n !== host) after.parentElement.insertBefore(host, after.nextSibling);
    if (!host.firstChild) pdDraw();
  } catch (e) { warn(e); }
}
function watch(){
  pdPaint();   /* patch PORTALFIX3 */
  rcPaint();   /* patch PORTALFIX */""")
sub("""  folderRule: folderRule, docRec: docRec, recheck: { plan: rcPlan, apply: rcApply, undo: rcUndo, open: rcOpen, paint: rcPaint, last: function(){ return RC.last; } },   /* patch PORTALFIX */""",
"""  folderRule: folderRule, docRec: docRec, recheck: { plan: rcPlan, apply: rcApply, undo: rcUndo, open: rcOpen, paint: rcPaint, last: function(){ return RC.last; } },   /* patch PORTALFIX */
  portalDocs: { paint: pdPaint, fetch: pdFetch, state: function(){ return PD; }, setSection: pdSetSection, material: pdMat, addMaterial: pdMatAdd },   /* patch PORTALFIX3 */""")

sub("""        '<div class="gcpd-mut">' + esc(it.name) + ' · ' + esc(m.noJob ? (m.sub && m.sub.why || '') : (m.job.why || '')) + '</div>' +""",
"""        (p && W.GCPortalSec ? '<div class="gcpd-mut" data-gcpd-desc><b>' + esc(W.GCPortalSec.cleanTitle(it.name)) + '</b> · ' + esc(W.GCPortalSec.subtitle(p)) + '</div>' : '') +   /* patch PORTALFIX3: the same descriptive title + job line as the portal (display only) */
        '<div class="gcpd-mut">' + esc(it.name) + ' · ' + esc(m.noJob ? (m.sub && m.sub.why || '') : (m.job.why || '')) + '</div>' +""")
open(p, 'w', encoding='utf-8').write(s)
print('PORTALFIX ok')
