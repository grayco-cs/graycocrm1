#!/usr/bin/env python3
"""patch PERMITMAIL — the permit office's e-mails post themselves to the right job's 🏛 Permits.

  python3 tools/patch_PERMITMAIL.py [index.html]

Owner: "permit and inspection e-mails from the county/city permit office should post themselves to the correct job's permits
section." The server half is netlify/functions/_lib/permitmail.js (bid-inbox.js hands it every notice that reaches the receiving
domain — the org-wide Google content-compliance rule's copy to permitmail@in.grayco-cs.com, a forward, leads@ / bids@, the e-mail
history copy). It keeps one record per notice in gc_kv "gc_permit_notices" (matched by permit #, else the job's address; never a
guess) and puts a FAILED / partial inspection on the job PM's To-Do (high priority; the office when the job has no PM).

This CRM half (index.html):
  • every notice matched to a job is applied ONCE by a person who may change that job (admins / the office, or the job's PM — by
    role and assignment): the permit # goes on the job's 🏛 Permits (a new row if the job does not have that number yet — not
    shown on the customer portal until someone ticks it), the job's activity log gets the line ("🏛 Permit office: 006 Building –
    Framing — Failed · permit #… · date — comments"), and a PASSED inspection ticks the job's matching scheduled 📋 Inspection.
  • the job's 🏛 Permits panel shows "📬 From the permit office": permit #, type, inspection, date, result, comments, the
    inspector, how it matched, "📧 Open the original e-mail" (Gmail, by its Message-ID) and the e-mail's text.
  • unmatched notices: the office's To-Do "🏛 Permit notices to put on a job (n)" → "Post to job…" — a picker per notice (the
    jobs at the same address first) → portal-extra.js permit-assign; "Not ours" sets one aside. In-app only, no pop-ups.
  • the owner checklist: the Gmail content-compliance rule (org-wide) that ALSO delivers permit-office notices to the CRM.
Each anchor occurs exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* patch PERMITMAIL: permit-office e-mail onto the job */'
if MARK in src:
    print('already patched')
    sys.exit(0)


def rep(anchor, new):
    global src
    n = src.count(anchor)
    assert n == 1, ('anchor', anchor[:80], n)
    src = src.replace(anchor, new)


# ── 1. the job's 🏛 Permits panel: "📬 From the permit office" under "＋ Add a permit" ─────────────────────────
rep("""    '<div class="gp2-acts"><button type="button" class="gp2-btn" data-gp2-a="new">＋ Add a permit</button></div>' +\n""",
    """    '<div class="gp2-acts"><button type="button" class="gp2-btn" data-gp2-a="new">＋ Add a permit</button></div>' +\n"""
    """    (W._gcPermitMail && W._gcPermitMail.html ? W._gcPermitMail.html(OPEN) : '') +   /* patch PERMITMAIL */\n""")

# ── 2. the owner checklist: the Gmail rule ──────────────────────────────────────────────────────────────────
RULE = ("  { id: 'rule_permits', g: 'soon', t: 'Gmail rule: permit-office e-mails post themselves to the job (~5 min)', how: "
        "'admin.google.com → Apps → Google Workspace → Gmail → Compliance → Content compliance → Configure (or Add another rule). "
        "Description: Permit notices to CRM. 1. Email messages to affect: Inbound. 2. If ANY of the following match the message → Add → Advanced content match → "
        "Location: Subject → Matches regex → (?i)\\\\b(inspection|permit|plan review)\\\\b.{0,80}\\\\b(status|results?|update|passed|failed|approved|disapproved|cancel+ed|issued|comments|expir\\\\w*)\\\\b → Save. "
        "Add again → Advanced content match → Location: Body → Matches regex → (?i)\\\\binspection result information\\\\b|\\\\b(permit|record) (number|no\\\\.?|#|numbered)\\\\s*[:#]?\\\\s*[A-Z0-9-]{5,} → Save. "
        "3. If the above expressions match, do the following: Modify message → Also deliver to → Add more recipients → Add → Basic → permitmail@in.grayco-cs.com → Save. "
        "Show options → Account types to affect: Users (and Groups) → Envelope filter: leave OFF — the notices go to whoever pulled the permit, so the rule is org-wide. Save. "
        "Mail still reaches that person as before; only the CRM\\'s copy is extra, and the CRM keeps only real permit-office notices. Anyone can also forward a notice to permitmail@in.grayco-cs.com. Each one lands on its job\\'s 🏛 Permits (or on the office To-Do to pick the job).' },   /* patch PERMITMAIL */\n")
rep("  { id: 'rule_history', g: 'soon',", RULE + "  { id: 'rule_history', g: 'soon',")

# ── 3. the CRM half ──────────────────────────────────────────────────────────────────────────────────────────
JS = r"""
<script id="gc-patch-permitmail">
/* ═══════════════════════════════════════════════════════════════════════════
   patch PERMITMAIL: permit-office e-mail onto the job — owner: "permit and inspection e-mails from the county/city permit office
   should post themselves to the correct job's permits section."
   The server (netlify/functions/_lib/permitmail.js, via bid-inbox.js) keeps each notice in gc_kv "gc_permit_notices", matched by
   permit # (else the job's address — never a guess), and puts a failed inspection on the job PM's To-Do. Here:
     • a matched notice is applied ONCE (admins / the office, or the job's PM — by role and assignment): the permit # on the
       job's 🏛 Permits (a new row is NOT on the customer portal until ticked), a line in the job's activity log, a PASSED
       inspection ticks the matching scheduled 📋 Inspection (patch INSPECT2's result — no notice for a pass).
     • 🏛 Permits → "📬 From the permit office": permit #, type, inspection, date, result, comments, inspector, the original e-mail.
     • unmatched → the office's To-Do "🏛 Permit notices to put on a job" → "Post to job…" (portal-extra permit-assign).
   In-app only: no e-mail, no text, no push, no pop-ups.
   API: window._gcPermitMail = { state(), load(force), forJob(pid), unmatched(), html(pid), picker(), apply() }
   ═══════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if (window.__GC_PATCH_PERMITMAIL__) return; window.__GC_PATCH_PERMITMAIL__ = true;
var W = window, D = document, KEY = 'gc_permit_notices';
var ST = function(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms || 0); };
var SI = function(f, ms){ return (W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval).call(W, f, ms); };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function ymdOf(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function today(){ return ymdOf(new Date()); }
function addDays(d, n){ var x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return ymdOf(x); }
function dayTxt(d){ var x = new Date(s(d) + 'T12:00:00'); return isNaN(x) ? s(d) : x.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
function whenTxt(v){ var x = new Date(s(v)); return isNaN(x) ? '' : x.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
function lsGet(k){ try { return localStorage.getItem(k); } catch (e) { return null; } }
function warn(e){ try { console.warn('[GC PERMITMAIL]', e && e.message || e); } catch (x) {} }
function permitNorm(v){ return s(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }

/* ── who (by role and by assignment — never by name) ── */
function crm(){ return W._crm || {}; }
function A(){ return W._gcAut || null; }
function projects(){ return arr(crm().projects); }
function proj(pid){ var a = A(); var p = a && a.proj ? a.proj(pid) : null; if (p) return p; return projects().filter(function(x){ return String(x.id) === String(pid); })[0] || null; }
function myEmail(){ try { if (W.__GC_AUTH__ && typeof W.__GC_AUTH__.email === 'function') return low(W.__GC_AUTH__.email()); } catch (e) {} return low(crm().user && crm().user.email); }
function me(){
  var e = myEmail(), m = W._gcMeNow, users = arr(crm().users), byE = users.filter(function(x){ return e && low(x.email) === e; });
  var u = m && s(m.name) && (!e || !m.email || low(m.email) === e) ? (users.filter(function(x){ return low(x.name) === low(m.name); })[0] || m) : (byE[0] || crm().user || {});
  return { email: e || low(u.email), name: s(u.name) || e, role: s(u.role || (m && m.role)) || s((byE[0] || {}).role) };
}
function isAdmin(){ try { if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return true; } catch (e) {} try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function role(){ try { if (W._gcRP && W._gcRP.role) { var r = s(W._gcRP.role()); if (r) return r; } } catch (e) {} return me().role; }
function isCompany(){ return isAdmin() || /admin|owner|office/i.test(role()); }
function isPmRole(){ return /project manager|\bp\.?m\b|\bapm\b/i.test(role()); }
function mine(p){ var n = low(me().name); return !!p && !!n && [p.pm, p.projectManager, p.apm].some(function(x){ return low(x) === n; }); }
function canApply(p){ return !!p && (isCompany() || mine(p)); }
function canPick(){ return isCompany() || isPmRole(); }

/* ── the cloud (read only here; changes go through portal-extra) ── */
function kvGet(key){
  var base = s(lsGet('grayco_sb_url') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), k = s(lsGet('grayco_sb_key'));
  if (!k) return Promise.resolve(undefined);
  return W.fetch(base + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&select=value,updated_at', { headers: { apikey: k }, cache: 'no-store' })
    .then(function(r){ return r && r.ok ? r.json() : undefined; }).then(function(rows){ if (!Array.isArray(rows)) return undefined; var v = rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; }, function(){ return undefined; });
}
function fx(action, body){
  return W.fetch('/.netlify/functions/portal-extra', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ action: action }, body || {})) })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'No answer.' }; }); }, function(){ return { ok: false, error: 'No connection.' }; });
}

/* ── the notices ── */
var N = { list: [], ok: false, at: 0, applied: 0 }, DONE = {};
function live(){ return N.list.filter(function(r){ return r && !r.deleted; }); }
function forJob(pid){ return live().filter(function(r){ return s(r.pid) === String(pid); }).sort(function(a, b){ return (s(b.date) || s(b.at)) < (s(a.date) || s(a.at)) ? -1 : 1; }); }
function unmatched(){ return live().filter(function(r){ return !s(r.pid); }); }
function headline(r){
  if (r.kind === 'inspection') return (r.inspType || 'Inspection') + ' — ' + (r.result || 'status update');
  if (r.kind === 'issued') return (r.permitType ? r.permitType + ' permit' : 'Permit') + ' issued';
  if (r.kind === 'expiring') return (r.permitType ? r.permitType + ' permit' : 'Permit') + (r.result === 'Expired' ? ' expired' : ' expiring') + (r.expires ? ' ' + dayTxt(r.expires) : '');
  return 'Plan review comments';
}
function summary(r){ return ('🏛 Permit office: ' + headline(r) + (r.permitNo ? ' · permit #' + r.permitNo : '') + (r.date ? ' · ' + r.date : '') + (r.comments ? ' — ' + r.comments : '')).slice(0, 500); }
function load(force){
  if (!force && Date.now() - N.at < 60000) return Promise.resolve(false);
  N.at = Date.now();
  return kvGet(KEY).then(function(v){
    if (v === undefined) return false;
    N.list = arr(v); N.ok = true;
    try { apply(); } catch (e) { warn(e); }
    repaint(); return true;
  });
}
function repaint(){
  try { if (W._gcTD2 && W._gcTD2.paint) W._gcTD2.paint(); } catch (e) {}
  try { if (D.getElementById('gp2-panel')) D.dispatchEvent(new CustomEvent('gc:inspections', { detail: { permitMail: true } })); } catch (e) {}   /* the 🏛 Permits panel repaints on it */
}

/* ── apply a matched notice to its job, once ── */
function kindOf(t){ t = low(t); if (/roof/.test(t)) return 'roofing'; if (/electr/.test(t)) return 'electrical'; if (/plumb/.test(t)) return 'plumbing'; if (/mechan|hvac/.test(t)) return 'mechanical'; if (/demo/.test(t)) return 'demolition'; return 'building'; }
function inspType(t){   /* patch INSPECT2's types from the office's words ("006 Building – Framing") */
  var l = low(t);
  if (/lead/.test(l)) return 'lead'; if (/asbest/.test(l)) return 'asbestos'; if (/mold|mould/.test(l)) return 'mold';
  if (/electr/.test(l)) return 'electrical'; if (/plumb/.test(l)) return 'plumbing'; if (/mechan|hvac/.test(l)) return 'mechanical';
  if (/fram/.test(l)) return 'framing'; if (/final/.test(l)) return 'final'; if (/build|footing|foundation|insulat|drywall|rough/.test(l)) return 'building';
  return 'other';
}
function apply(){
  if (!N.ok || !A() || !A().saveProject) return 0;
  var n = 0;
  live().forEach(function(r){ if (s(r.pid) && !DONE[r.id] && applyOne(r)) n++; });
  N.applied += n; return n;
}
function applyOne(r){
  var p = proj(r.pid); if (!p || !canApply(p)) return false;
  var aid = 'PMN_' + s(r.id);
  if (arr(p.activity).some(function(x){ return s(x.id) === aid; })) { DONE[r.id] = 1; return false; }
  DONE[r.id] = 1;
  var num = permitNorm(r.permitNo), payer = '';
  try { if (W._gcPermit2 && W._gcPermit2.payerDefault) payer = W._gcPermit2.payerDefault(p); } catch (e) {}
  Promise.resolve(A().saveProject(r.pid, function(q){
    if (arr(q.activity).some(function(x){ return s(x.id) === aid; })) return;
    var l = arr(q.permits).slice(), i = num ? l.findIndex(function(x){ return permitNorm(x.number) === num && x.deleted !== true; }) : -1;
    if (num && i < 0) {
      l.push({ id: 'PERMML' + num.slice(-24), kind: kindOf(r.permitType), type: r.permitType ? s(r.permitType).slice(0, 70) + ' permit' : '', number: s(r.permitNo).slice(0, 60), office: s(r.office).slice(0, 120),
        issued: s(r.issued), expires: s(r.expires), status: r.kind === 'issued' ? 'Issued' : '', payer: payer || undefined, payerAuto: !!payer, portal: false,
        notes: 'Added from the permit office\'s e-mail (' + (r.matchedBy === 'address' ? 'matched by the job address' : r.matchedBy === 'office' ? 'put on this job by ' + s(r.assignedBy || 'the office') : 'matched by the permit #') + '). Not on the customer portal until "Show on the customer portal" is ticked.',
        fromNotice: s(r.id), createdAt: nowIso(), createdBy: 'Permit office e-mail', updatedAt: nowIso(), updatedBy: 'Permit office e-mail', history: [{ at: nowIso(), by: 'Permit office e-mail', what: 'added', note: s(r.id) }] });
      q.permits = l;
    } else if (i >= 0) {
      var x = Object.assign({}, l[i]), ch = false;
      if (!s(x.issued) && s(r.issued)) { x.issued = s(r.issued); ch = true; }
      if (!s(x.expires) && s(r.expires)) { x.expires = s(r.expires); ch = true; }
      if (!s(x.office) && s(r.office)) { x.office = s(r.office).slice(0, 120); ch = true; }
      if (ch) { x.updatedAt = nowIso(); x.history = arr(x.history).concat([{ at: nowIso(), by: 'Permit office e-mail', what: 'edited', note: s(r.id) }]).slice(-60); l[i] = x; q.permits = l; }
    }
    q.activity = arr(q.activity).concat([{ id: aid, type: 'permit', text: summary(r), at: s(r.at) || nowIso(), by: 'Permit office e-mail', noticeId: s(r.id) }]).slice(-200);
  })).then(function(){
    if (r.kind === 'inspection' && r.result === 'Passed') tick(r);
    try { D.dispatchEvent(new CustomEvent('gc:permits', { detail: { pid: String(r.pid), notice: r.id } })); } catch (e) {}
  }, warn);
  return true;
}
/* a PASSED inspection: tick the job's matching scheduled inspection (same kind, on or up to 2 weeks before the notice's date) */
function tick(r){
  var I = W._gcInsp2; if (!I || !I.list || !I.result) return;
  var ty = inspType(r.inspType), d = s(r.date) || today();
  var rows = arr(I.list(r.pid, false)).filter(function(x){ return s(x.status) === 'scheduled' && (x.type === ty || inspType(x.label) === ty) && (!s(x.date) || (s(x.date) <= addDays(d, 1) && s(x.date) >= addDays(d, -14))); })
    .sort(function(a, b){ return Math.abs(Date.parse(s(a.date) || d) - Date.parse(d)) - Math.abs(Date.parse(s(b.date) || d) - Date.parse(d)); });
  if (!rows.length) return;
  Promise.resolve(I.result(r.pid, rows[0].id, { result: 'pass', note: 'Passed — from the permit office\'s e-mail' + (r.permitNo ? ' (permit #' + r.permitNo + ')' : '') + (r.inspector ? ', inspector ' + r.inspector : '') })).catch(warn);
}

/* ── the job's 🏛 Permits panel: "📬 From the permit office" ── */
function css(){
  if (D.getElementById('pmn-css')) return;
  var st = D.createElement('style'); st.id = 'pmn-css';
  st.textContent = '.pmn-sec{margin:14px 0 6px;font-size:15px}.pmn-row{border:1px solid #e7e5e4;border-left:4px solid #d4a017;border-radius:11px;padding:10px 12px;margin:8px 0;font-size:13.5px;background:#fff;color:#1c1c1c}' +
    '.pmn-row.fail{border-left-color:#b91c1c}.pmn-row.pass{border-left-color:#15803d}.pmn-mut{color:#57534e;font-size:12.5px}.pmn-chip{display:inline-block;font-size:11px;font-weight:800;border-radius:999px;padding:2px 8px;margin-left:6px;background:#fef3c7;color:#92400e}' +
    '.pmn-chip.fail{background:#fee2e2;color:#991b1b}.pmn-chip.pass{background:#dcfce7;color:#166534}.pmn-pre{white-space:pre-wrap;font:12.5px/1.45 Inter,Arial,sans-serif;background:#fafaf9;border:1px solid #e7e5e4;border-radius:8px;padding:8px;max-height:260px;overflow:auto;margin:6px 0 0}' +
    '.pmn-row a{color:#92400e;font-weight:700}.pmn-row summary{cursor:pointer;font-weight:700;font-size:12.5px;color:#44403c;margin-top:6px}' +
    '.pmn-ov{position:fixed;inset:0;z-index:2147483100;background:rgba(20,20,20,.6);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto;font:14px Inter,Arial,sans-serif}' +
    '.pmn-card{background:#fff;color:#1c1c1c;width:100%;max-width:760px;border-radius:14px;padding:16px 18px 22px;box-sizing:border-box}.pmn-card h2{margin:0 0 4px;font-size:19px}' +
    '.pmn-x{float:right;border:none;background:#e7e5e4;border-radius:8px;padding:9px 13px;font-weight:800;cursor:pointer;min-height:40px}.pmn-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;align-items:center}' +
    '.pmn-acts select{font:15px Inter,Arial,sans-serif;padding:8px;border:1px solid #d6d3d1;border-radius:9px;min-height:40px;max-width:100%;flex:1 1 260px}' +
    '.pmn-btn{padding:9px 13px;border-radius:9px;border:none;background:#d4a017;color:#1c1c1c;font-weight:800;cursor:pointer;min-height:40px;font-size:13.5px}.pmn-btn.sec{background:#e7e5e4}' +
    '.pmn-err{color:#b91c1c;font-weight:700;font-size:13px;min-height:16px;margin-top:4px}.pmn-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483400;background:#1c1c1c;color:#fff;border-radius:10px;padding:10px 14px;font:600 13px Inter,Arial,sans-serif;max-width:92vw}' +
    '@media (max-width:640px){.pmn-ov{padding:0}.pmn-card{border-radius:0;min-height:100vh;padding:14px 14px 28px}}';
  D.head.appendChild(st);
}
function cls(r){ return r.result === 'Failed' || r.result === 'Partial' || r.result === 'Expired' ? 'fail' : (r.result === 'Passed' || r.result === 'Issued' ? 'pass' : ''); }
function mailLink(r){ var id = s(r.messageId).replace(/^<|>$/g, ''); return id ? 'https://mail.google.com/mail/u/0/#search/' + encodeURIComponent('rfc822msgid:' + id) : ''; }
function how(r){ return r.matchedBy === 'address' ? 'matched by the job address' : r.matchedBy === 'permit' ? 'matched by the permit #' : r.matchedBy === 'office' ? 'put on this job by ' + (s(r.assignedBy) || 'the office') : ''; }
function rowHtml(r){
  var c = cls(r), ml = mailLink(r);
  return '<div class="pmn-row ' + c + '" data-pmn-row="' + esc(r.id) + '">' +
    '<div><b>' + (r.kind === 'inspection' ? '📋 ' : '🏛 ') + esc(headline(r)) + '</b><span class="pmn-chip ' + c + '" data-pmn-result>' + esc(r.result || '—') + '</span></div>' +
    '<div>' + (r.permitNo ? 'Permit # <b data-pmn-num>' + esc(r.permitNo) + '</b>' : '') + (r.permitType ? ' · ' + esc(r.permitType) : '') + (r.office ? ' · ' + esc(r.office) : '') + '</div>' +
    (r.kind === 'inspection' ? '<div class="pmn-mut" data-pmn-insp>Inspection: ' + esc(r.inspType || '—') + (r.date ? ' · ' + esc(dayTxt(r.date)) : '') + (r.inspector ? ' · Inspector ' + esc(r.inspector) : '') + '</div>' : (r.date ? '<div class="pmn-mut">' + esc(dayTxt(r.date)) + '</div>' : '')) +
    (r.expires && r.kind !== 'inspection' ? '<div class="pmn-mut">Expires ' + esc(dayTxt(r.expires)) + '</div>' : '') +
    (r.comments ? '<div data-pmn-comments><b>Comments:</b> ' + esc(r.comments) + '</div>' : '') +
    '<div class="pmn-mut">Came in ' + esc(whenTxt(r.at)) + (how(r) ? ' · ' + esc(how(r)) : '') + (r.address ? ' · ' + esc(r.address) : '') + '</div>' +
    (ml ? '<div><a href="' + esc(ml) + '" target="_blank" rel="noopener" data-pmn-mail>📧 Open the original e-mail</a> <span class="pmn-mut">(in the Gmail of the person it was sent to)</span></div>' : '') +
    (s(r.text) ? '<details><summary>Show the e-mail' + (r.subject ? ' — ' + esc(s(r.subject).slice(0, 90)) : '') + '</summary><pre class="pmn-pre">' + esc(r.text) + '</pre></details>' : '') + '</div>';
}
function html(pid){
  css();
  if (!N.ok && Date.now() - N.at > 5000) ST(function(){ load(true); }, 0);
  var l = forJob(pid);
  return '<h3 class="pmn-sec" data-pmn-sec>📬 From the permit office' + (l.length ? ' (' + l.length + ')' : '') + '</h3>' +
    (l.length ? l.map(rowHtml).join('') : '<div class="pmn-mut" data-pmn-none>Nothing yet. Inspection results, "permit issued", plan review and expiring notices that reach the CRM (permitmail@in.grayco-cs.com) land here by themselves.</div>');
}

/* ── unmatched → the office's To-Do → "Post to job…" ── */
function toast(m, bad){ try { css(); var t = D.createElement('div'); t.className = 'pmn-toast'; t.setAttribute('role', 'status'); t.textContent = m; if (bad) t.style.background = '#991b1b'; D.body.appendChild(t); ST(function(){ try { t.remove(); } catch (e) {} }, 4200); } catch (e) {} }
var CLOSED = /^(archived|cancell?ed|deleted|dead|lost|completed?|closed|finished|paid)$/i;
function activeJobs(){ var del = arr([]).concat(crm().gc_deleted_projects || []).map(String); return projects().filter(function(p){ return p && p.id != null && p.deleted !== true && p.archived !== true && !CLOSED.test(s(p.status)) && del.indexOf(String(p.id)) < 0; }).sort(function(a, b){ return s(a.name).localeCompare(s(b.name)); }); }
function houseNo(a){ var m = /^\s*(\d{1,6})\b/.exec(s(a)); return m ? m[1] : ''; }
function suggested(r){
  var ids = {}; arr([]).concat(r.cands || []).forEach(function(x){ ids[String(x)] = 1; });
  var h = houseNo(r.address), out = [];
  projects().forEach(function(p){ if (!p || p.deleted === true) return; if (ids[String(p.id)] || (h && houseNo(p.address) === h)) out.push(p); });
  return out.slice(0, 8);
}
function optHtml(p){ return '<option value="' + esc(p.id) + '">' + esc(s(p.name) + (p.address ? ' — ' + s(p.address) : '') + (p.autoPO || p.po ? ' · PO ' + s(p.autoPO || p.po) : '')) + '</option>'; }
function pickerCard(r, all){
  var sg = suggested(r), sgIds = {}; sg.forEach(function(p){ sgIds[String(p.id)] = 1; });
  return '<div class="pmn-row ' + cls(r) + '" data-pmn-id="' + esc(r.id) + '"><div><b>' + esc(headline(r)) + '</b><span class="pmn-chip ' + cls(r) + '">' + esc(r.result || '—') + '</span></div>' +
    '<div>' + (r.permitNo ? 'Permit # <b>' + esc(r.permitNo) + '</b>' : '') + (r.permitType ? ' · ' + esc(r.permitType) : '') + (r.address ? ' · ' + esc(r.address) : '') + '</div>' +
    (r.comments ? '<div class="pmn-mut">Comments: ' + esc(r.comments) + '</div>' : '') +
    '<div class="pmn-mut">' + esc((r.fromName || r.from) + (r.subject ? ' — “' + s(r.subject).slice(0, 110) + '”' : '')) + (r.why ? ' · not matched: ' + esc(r.why) : '') + '</div>' +
    '<div class="pmn-acts"><select data-pmn-sel aria-label="Pick the job"><option value="">— pick the job —</option>' +
    (sg.length ? '<optgroup label="Same address">' + sg.map(optHtml).join('') + '</optgroup>' : '') +
    '<optgroup label="Active jobs">' + all.filter(function(p){ return !sgIds[String(p.id)]; }).map(optHtml).join('') + '</optgroup></select>' +
    '<button type="button" class="pmn-btn" data-pmn-post>Post to job</button><button type="button" class="pmn-btn sec" data-pmn-dis>Not ours</button></div><div class="pmn-err" role="status" data-pmn-err></div></div>';
}
function picker(){
  css();
  if (!canPick()) { toast('Permit notices are for admins, the office and PMs.', true); return null; }
  var old = D.getElementById('pmn-picker'); if (old) old.remove();
  var ov = D.createElement('div'); ov.id = 'pmn-picker'; ov.className = 'pmn-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('data-gc-keep', '1');
  function paint(){
    var l = unmatched(), all = activeJobs();
    ov.innerHTML = '<div class="pmn-card"><button type="button" class="pmn-x" data-pmn-close>Close</button><h2>🏛 Permit notices to put on a job (' + l.length + ')</h2>' +
      '<div class="pmn-mut">The CRM could not tell which job these are for (no job has the permit # or the address, or more than one does). Pick the job — it goes on that job\'s 🏛 Permits and activity log, and a failed inspection becomes the PM\'s To-Do.</div>' +
      (l.length ? l.map(function(r){ return pickerCard(r, all); }).join('') : '<p data-pmn-empty>Nothing to match. 👍</p>') + '</div>';
  }
  paint();
  ov.addEventListener('click', function(e){
    if (e.target === ov || (e.target.closest && e.target.closest('[data-pmn-close]'))) { ov.remove(); return; }
    var b = e.target.closest ? e.target.closest('[data-pmn-post],[data-pmn-dis]') : null; if (!b || b.disabled) return;
    var card = b.closest('[data-pmn-id]'), id = card.getAttribute('data-pmn-id'), pid = card.querySelector('[data-pmn-sel]').value, dis = b.hasAttribute('data-pmn-dis'), err = card.querySelector('[data-pmn-err]');
    if (!dis && !pid) { err.textContent = 'Pick the job first.'; return; }
    b.disabled = true; err.textContent = '';
    fx('permit-assign', dis ? { id: id, dismiss: true } : { id: id, pid: pid }).then(function(j){
      if (!j || !j.ok) { b.disabled = false; err.textContent = (j && j.error) || 'Could not save — try again.'; return; }
      N.list = N.list.map(function(x){ if (s(x.id) !== id) return x; var y = Object.assign({}, x); if (dis) { y.deleted = true; y.status = 'dismissed'; } else { y.pid = pid; y.status = 'assigned'; y.matchedBy = 'office'; y.assignedBy = me().name; } return y; });
      try { apply(); } catch (x) { warn(x); }
      card.parentNode.removeChild(card);
      toast(dis ? 'Set aside — not ours.' : '✓ On the job\'s 🏛 Permits' + (j.todo && j.todo.id ? ' — the failed inspection is on the PM\'s To-Do' : ''));
      repaint(); ST(function(){ load(true); }, 1500);
      if (!unmatched().length) paint();
    });
  });
  D.body.appendChild(ov);
  return ov;
}
W._gcTodoExt = Array.isArray(W._gcTodoExt) ? W._gcTodoExt : [];
W._gcTodoExt.push(function(){
  try {
    if (!N.ok || !isCompany()) return [];
    var um = unmatched(); if (!um.length) return [];
    return [{ key: 'pmn:um', cat: 'jobs', thing: 'pmn|um', prio: 'med', due: today(), title: '🏛 Permit notice' + (um.length > 1 ? 's' : '') + ' to put on a job (' + um.length + ')',
      sub: um.slice(0, 3).map(function(r){ return (r.permitNo ? '#' + r.permitNo + ' ' : '') + headline(r); }).join(' · '), vis: 'company', act: { l: 'Post to job…', f: picker } }];
  } catch (e) { warn(e); return []; }
});

/* ── when ── */
function hookPanel(){ var P = W._gcPermit2; if (!P || P.__pmn) return; var o = P.open; P.open = function(pid){ var r = o.apply(this, arguments); load(true); return r; }; P.__pmn = true; }
D.addEventListener('gc:permits', function(e){ if (!(e && e.detail && e.detail.notice)) ST(apply, 200); });
ST(function(){ hookPanel(); load(true); }, 4000);
ST(hookPanel, 9000);
SI(function(){ if (!D.hidden) load(false); }, 120000);

W._gcPermitMail = { state: function(){ return { ok: N.ok, at: N.at, notices: N.list.length, unmatched: unmatched().length, applied: N.applied }; }, load: load, forJob: forJob, unmatched: unmatched, html: html, picker: picker, apply: apply, headline: headline };
try { console.log('[GC] 🏛 PERMITMAIL: permit-office e-mail onto the job — _gcPermitMail.state()'); } catch (e) {}
/* patch PERMITMAIL: permit-office e-mail onto the job */
})();
</script>"""

rep("/* patch PERMIT: 🏛 Permits on each job */\n})();\n</script>", "/* patch PERMIT: 🏛 Permits on each job */\n})();\n</script>" + JS)

open(path, 'w', encoding='utf-8').write(src)
print('patched')
