#!/usr/bin/env python3
"""patch CCMATCH (owner 12/3: "Make sure we are matching these well … Don't duplicate. Match by address, recent customer, name of job, PO.")

index.html only (the servers: netlify/functions/companycam-sync.js, companycam-webhook.js; the shared matcher: /photo-match-core.js).
  1. the CRM page loads /photo-match-core.js (window.GCPhotoMatch) + the "Merge into <job>" tail (tools/ccmatch_tail.js);
  2. 📸 GrayCo Photos, "Link these photo projects": the three answers of the shared matcher —
       sure   → "📸 Linked to <job> (matched by PO/address)"  [Undo] [OK]
       likely → "CompanyCam project '…' — is this <job> (PO …)?"  [Yes] [Pick another] [It's a new job]
       none   → "New CompanyCam project — link to a job"  <job picker> [Link] [＋ Create job]
  3. 📸 CompanyCam sync status (admin / office) + the To-Do line: the same kinds, Undo on a linked one, the duplicate jobs with "Merge into";
  4. 📄 Pull Documents links a gallery only on a sure match (it matched a job by its exact name before);
  5. the browser's old "a new project becomes a Bidding job by itself" (patch CC autoCreate) never makes one now.
Each anchor is asserted exactly once. Run from the repo root: python3 tools/patch_CCMATCH.py
"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'index.html')
t = open(P, encoding='utf-8').read()
if '__GC_PATCH_CCMATCH__' in t:
    print('CCMATCH already applied'); sys.exit(0)

def rep(old, new):
    global t
    n = t.count(old)
    assert n == 1, ('anchor found %d times' % n, old[:90])
    t = t.replace(old, new)

TAIL = open(os.path.join(ROOT, 'tools', 'ccmatch_tail.js'), encoding='utf-8').read()

# 1. the shared matcher + the merge tail, before the PORTALDOCS core
rep('<script src="docver-core.js"></script>',
    '<script src="photo-match-core.js"></script>   <!-- patch CCMATCH: the one photo-project ↔ job matcher, shared with netlify/functions/companycam-sync.js + companycam-webhook.js -->\n'
    '<script>\n' + TAIL + '\n</script>\n'
    '<script src="docver-core.js"></script>')

# 2. GrayCo Photos: the rows
rep("      var js = linkJobsOf(x);\n",
    "      if (window.__GC_PATCH_CCMATCH__ && ccmRowOk(x)) return ccmRow(x);   /* patch CCMATCH */\n      var js = linkJobsOf(x);\n")
rep("function pcoverBtn(){", r"""/* patch CCMATCH: the shared matcher's three answers on this list (sure / likely / none) — one inline question, never a popup */
LK.pick = LK.pick || {}; LK.arm = LK.arm || {};
function ccmRowOk(x){ return !!x && (x.kind === 'linked' || x.kind === 'link' || x.kind === 'new' || x.kind === 'contact'); }
function ccmBtn(a, cc, id, label, main){ return '<button class="' + (main ? 'pv-cta' : 'pv-link') + '" style="min-height:40px;padding:0 ' + (main ? 16 : 12) + 'px" data-a="' + a + '" data-v="' + esc(cc) + '" data-id="' + esc(id || '') + '">' + label + '</button>'; }
function ccmJobs(x){
  var first = linkJobsOf(x), seen = {}, out = [];
  first.forEach(function(j){ if (!seen[j.id]) { seen[j.id] = 1; out.push({ id: j.id, name: j.name }); } });
  items().filter(function(it){ return it && it.kind === 'job' && !seen[it.id]; }).sort(function(a, b){ return low(a.name) < low(b.name) ? -1 : 1; }).slice(0, 400)
    .forEach(function(it){ out.push({ id: it.id, name: s(it.name) + (it.address ? ' — ' + s(it.address) : '') }); });
  return out;
}
function ccmPicker(x){
  return '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px"><select data-lkpick="' + esc(x.cc) + '" aria-label="Pick its job" style="flex:1 1 220px;min-width:0;min-height:40px;border:1px solid #CBD2DC;border-radius:10px;padding:0 8px">' +
    '<option value="">Pick its job…</option>' + ccmJobs(x).map(function(j){ return '<option value="' + esc(j.id) + '">' + esc(j.name || j.id) + '</option>'; }).join('') + '</select>' +
    ccmBtn('lkpicklink', x.cc, '', 'Link', true) + '</div>';
}
function ccmRow(x){
  var nm = x.name || ('Photo project ' + x.cc), js = linkJobsOf(x), j0 = js[0], h = '<div class="pv-lk" data-ccm="' + esc(x.kind) + '" style="border:1px solid #E3E5EE;border-radius:12px;padding:10px 12px;margin:0 0 8px;background:#fff">';
  var sub = '<div class="pv-sub">' + esc([x.address, x.creator ? 'by ' + x.creator : '', x.created].filter(Boolean).join(' · ')) + '</div>';
  if (x.kind === 'linked') {
    var jid = s(x.job) || (j0 && j0.id) || '', it = itemById(jid), jn = it ? it.name : (j0 ? j0.name : jid);
    return h + '<div style="font-weight:800">' + esc(window.GCPhotoMatch ? window.GCPhotoMatch.linkedText(jn, x.by) : '📸 Linked to ' + jn) + '</div><div class="pv-sub">CompanyCam project “' + esc(nm) + '”' + (x.address ? ' · ' + esc(x.address) : '') + '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">' + ccmBtn('lkundo', x.cc, jid, 'Undo', false) + ccmBtn('lkok', x.cc, jid, 'OK', true) + '</div></div>';
  }
  if (x.kind === 'link' && j0 && !LK.pick[x.cc]) {
    var po = '', it0 = itemById(j0.id), raw = it0 && (it0.raw || it0.job || it0);
    try { po = s(raw && (raw.po || raw.autoPO)); } catch (e) {}
    return h + '<div style="font-weight:800">CompanyCam project “' + esc(nm) + '” — is this ' + esc(j0.name || j0.id) + (po ? ' (PO ' + esc(po) + ')' : '') + '?</div>' + sub +
      (x.why ? '<div class="pv-sub" style="margin-top:4px">' + esc(x.why) + '</div>' : '') +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">' + ccmBtn('lklink', x.cc, j0.id, 'Yes', true) + ccmBtn('lkpick', x.cc, '', 'Pick another', false) + ccmBtn('lkmake', x.cc, '', 'It’s a new job', false) + '</div></div>';
  }
  return h + '<div style="font-weight:800">' + (x.kind === 'link' ? 'Which job is CompanyCam project “' + esc(nm) + '”?' : 'New CompanyCam project — link to a job') + '</div>' +
    (x.kind === 'link' ? sub : '<div class="pv-sub">“' + esc(nm) + '”' + (x.address ? ' · ' + esc(x.address) : '') + '</div>') + ccmPicker(x) +
    '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">' + ccmBtn('lkmake', x.cc, '', '＋ Create job', false) + '</div></div>';
}
/* Undo: the project comes off that job here at once (the server takes it off on the next sync and never links that pair again) */
function ccmUnlinkLocal(pid, cc){
  var now = nowIso();
  function off(p){
    var have = ccIdsOf(p); if (have.indexOf(cc) < 0) return p;
    var o = Object.assign({}, p);
    ['ccProjectId', 'companyCamId', 'companycamId', 'ccId', 'ccamId', 'ccProjectUrl', 'companyCamUrl', 'ccamUrl', 'ccUrl', 'sourceUrl'].forEach(function(f){ if (s(o[f]) && (s(o[f]) === cc || s(o[f]).indexOf('/projects/' + cc) >= 0)) o[f] = ''; });
    o.ccMoreIds = arr(o.ccMoreIds).filter(function(v){ return s(v) !== cc && s(v).indexOf('/projects/' + cc) < 0; });
    o.photoLinks = arr(o.photoLinks).map(function(l){ return l && s(l.projectId) === cc && !l.undone ? Object.assign({}, l, { undone: now, undoneBy: myName() }) : l; });
    return Object.assign(o, { ccUnlinkedAt: now, savedAt: now, updatedAt: now });
  }
  if (/^PRJcc_/.test(s(pid))) return Promise.resolve();
  try { window.__GC_MANUAL_SAVE__ = true; } catch (e) {}
  try { if (window._setProjects) window._setProjects(function(prev){ return Array.isArray(prev) ? prev.map(function(p){ return p && String(p.id) === String(pid) ? off(p) : p; }) : prev; }); } catch (e) {}
  return Promise.resolve(typeof window._gcProjectsRaw === 'function' ? window._gcProjectsRaw() : (window.idbGet ? window.idbGet('projects') : null)).then(function(all){
    if (!Array.isArray(all)) return;
    var next = all.map(function(p){ return p && String(p.id) === String(pid) ? off(p) : p; });
    return Promise.resolve(window.idbSet ? window.idbSet('projects', next) : null).then(function(){ try { if (window._supaUpsert) window._supaUpsert('projects', next); } catch (e) {} });
  }).catch(function(){}).then(function(){ later(function(){ try { window.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500); itemsMemo = null; delete ccCache[pid]; });
}
window._gcCCUnlinkLocal = ccmUnlinkLocal;
function ccmPost(body){ return window.fetch(FN_CC + '?proxy=review', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-gc-cc': '1' }, body: JSON.stringify(body) }).then(function(r){ return r && r.json ? r.json() : null; }).catch(function(){ return null; }); }
function ccmAct(a, cc, jobId, b){
  if (!cc || !linkAllowed()) return;
  if (a === 'lkpick') { LK.pick[cc] = 1; return renderMain(); }
  if (a === 'lkpicklink') { var sel = b && b.parentElement && b.parentElement.querySelector('select[data-lkpick]'), v = sel ? s(sel.value) : ''; if (!v) { LK.msg = 'Pick its job first.'; return renderMain(); } return linkAct('lklink', cc, v); }
  var it = itemById(jobId), jn = it ? it.name : jobId;
  if (a === 'lkundo') { LK.done[cc] = 1; LK.msg = 'Undone — that CompanyCam project is off ' + jn + ' and won’t be linked there again.'; renderMain();
    return ccmUnlinkLocal(jobId, cc).then(function(){ return ccmPost({ cc: cc, act: 'unlink', job: String(jobId), kind: 'linked' }); }).then(function(j){ if (!j || !j.ok) toast('Undone here; the server list updates on the next sync.'); emit('cc'); }); }
  if (a === 'lkok') { LK.done[cc] = 1; LK.msg = ''; renderMain(); return ccmPost({ cc: cc, act: 'done', kind: 'linked' }).then(function(){ emit('cc'); }); }
  if (a === 'lkmake') { LK.done[cc] = 1; LK.msg = 'It becomes a new job on the next sync (within 15 minutes).'; renderMain(); return ccmPost({ cc: cc, act: 'make', kind: '' }).then(function(j){ if (!j || !j.ok) toast('Could not ask the server — try again later.'); emit('cc'); }); }
}
function pcoverBtn(){""")
rep("    case 'lklink': case 'lkno': return linkAct(a, v, id);   /* patch PHOTOLINK */",
    "    case 'lklink': case 'lkno': return linkAct(a, v, id);   /* patch PHOTOLINK */\n    case 'lkundo': case 'lkok': case 'lkmake': case 'lkpick': case 'lkpicklink': return ccmAct(a, v, id, b);   /* patch CCMATCH */")

# 3. 📸 CompanyCam sync status + To-Do
rep("var KIND = { match: 'Looks like an existing job',",
    "var KIND = { linked: '📸 Linked automatically', new: 'New CompanyCam project — link to a job', match: 'Looks like an existing job',")
rep("      + (x.kind === 'contact' ? '' : x.kind === 'pm' ?",
    "      + (x.kind === 'linked' ? '<button type=\"button\" data-ccs-act=\"unlink\" data-cc=\"' + esc(x.cc) + '\" data-job=\"' + esc(x.job || (x.jobs && x.jobs[0] && x.jobs[0].id) || '') + '\" data-kind=\"linked\" style=\"padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;cursor:pointer\">Undo</button>'\n"
    "          + '<button type=\"button\" data-ccs-act=\"done\" data-cc=\"' + esc(x.cc) + '\" data-kind=\"linked\" style=\"padding:6px 10px;border-radius:8px;border:0;background:#16a34a;color:#fff;font-weight:700;cursor:pointer\">OK</button>' : '')   /* patch CCMATCH */\n"
    "      + (x.kind === 'contact' || x.kind === 'linked' ? '' : x.kind === 'pm' ?")
rep("post('review', { cc: cc, act: act, kind: act === 'make' ? '' : kind,",
    "if (act === 'unlink' && W._gcCCUnlinkLocal) { try { W._gcCCUnlinkLocal(b.getAttribute('data-job') || '', cc); } catch (e) {} }   /* patch CCMATCH */\n"
    "    post('review', { cc: cc, act: act, job: b.getAttribute('data-job') || '', kind: act === 'make' ? '' : kind,")
rep("      S.msg = r.ok ? (act === 'contact' ?",
    "      S.msg = r.ok ? (act === 'unlink' ? 'Undone — it won\\'t be linked to that job again; pick its job on 📸 GrayCo Photos.' : act === 'contact' ?")
rep("  if (!rv.length) h1 += '<div style=\"color:#64748b;margin-top:4px\">Nothing waiting.</div>';",
    "  if (!rv.length) h1 += '<div style=\"color:#64748b;margin-top:4px\">Nothing waiting.</div>';\n"
    "  if (W._gcCCMatchMerge) { try { h1 += W._gcCCMatchMerge.html(); } catch (e) {} }   /* patch CCMATCH: duplicate jobs → Merge into */")
rep("  var t = e.target;\n  if ((OV && t === OV) || t.closest('[data-ccs-close]')) { close(); paint(); return; }",
    "  var t = e.target;\n  if ((OV && t === OV) || t.closest('[data-ccs-close]')) { close(); paint(); return; }\n"
    "  if (W._gcCCMatchMerge && W._gcCCMatchMerge.click(t, paint)) return;   /* patch CCMATCH */")
rep("        if (rv.length) out.push({ id: 'ccsync_review', cat: 'CompanyCam', label: '📸 CompanyCam: ' + rv.length + ' project' + (rv.length === 1 ? '' : 's') + ' to review',",
    "        var rvNew = rv.filter(function(x){ return x && (x.kind === 'new' || x.kind === 'contact'); }).length;   /* patch CCMATCH */\n"
    "        rv = rv.filter(function(x){ return x && x.kind !== 'linked'; });\n"
    "        if (rv.length) out.push({ id: 'ccsync_review', cat: 'CompanyCam', label: rvNew === rv.length ? '📸 New CompanyCam project — link to a job' + (rvNew > 1 ? ' (' + rvNew + ')' : '') : '📸 CompanyCam: ' + rv.length + ' project' + (rv.length === 1 ? '' : 's') + ' to review',")

# 4. 📄 Pull Documents: a sure match only
rep("        var match = crmProjs.find(function(p){ if(!p) return false; if(p.ccId && p.ccId===ccId) return true;",
    "        var match = window.GCPhotoMatch ? (function(){ var m = window.GCPhotoMatch.match(cp, crmProjs, {}); return (m.outcome === 'sure' || m.outcome === 'linked') ? m.job : null; })() : crmProjs.find(function(p){ if(!p) return false; if(p.ccId && p.ccId===ccId) return true;")

# 6. the duplicate guard at the projects setter's bottom layer (every path that makes a job)
rep("  var w = function(v){\n    if(!Array.isArray(v)) return raw.apply(this, arguments);",
    "  var w = function(v){\n"
    "    var G = name === '_setProjects' && typeof window.__gcJobGuard === 'function' ? window.__gcJobGuard : null;   /* patch CCMATCH: never a second copy of a job */\n"
    "    if(G){ if(typeof v === 'function'){ var fv = v; v = function(prev){ return G(fv(prev)); }; } else if(Array.isArray(v)) v = G(v); return w2.call(this, v); }\n"
    "    return w2.apply(this, arguments);\n"
    "  };\n"
    "  var w2 = function(v){\n    if(!Array.isArray(v)) return raw.apply(this, arguments);")

# 7. the ➕ New project form already asked ("Did you mean …?" with the PO / address / customer, then "Create a NEW project anyway"):
#    what it makes is a person's answer — never dropped or asked again by the guard
rep("createdVia: 'invoice-entry', dataEntry: { via: 'invoice-entry'",
    "_dupOk: true, createdVia: 'invoice-entry', dataEntry: { via: 'invoice-entry'")

# 5. no job by itself from the browser
rep("    if (!lastNew.length) return 0;\n    if (!(window._gcAutoGate ? window._gcAutoGate('companycam_new_jobs', lastNew.length",
    "    if (!lastNew.length) return 0;\n    if (window.GCPhotoMatch) return 0;   /* patch CCMATCH (owner 12/3): never a job by itself — the To-Do \"New CompanyCam project — link to a job\" */\n"
    "    if (!(window._gcAutoGate ? window._gcAutoGate('companycam_new_jobs', lastNew.length")

open(P, 'w', encoding='utf-8').write(t)
print('CCMATCH applied')
