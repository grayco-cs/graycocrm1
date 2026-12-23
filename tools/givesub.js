<script id="gc-patch-givesub">
/* __GC_PATCH_GIVESUB__ — 🤝 Give this job to a sub (tools/patch_GIVESUB.py, owner 12/14).
   Owner: "I need to be able to invite people to the project into their sub portal but it doesn't go into the bid portal, it's just their
   project. It needs to be an option next to Put on bid portal — giving the job to that sub as theirs." Plans: "it'll go into the portal if
   there's a portal entry or e-mailed to them as a part of the invite."
   • The job header: 🤝 Give to a sub, next to 📢 Put on bid portal (same people: admin, estimator, the office, the job's PM / APM — by role).
   • The sheet: pick the sub (search the Subs list), the trade, and the job's files to share (plans ticked; money papers never listed).
   • Paperwork first (owner rule 12/14: paperwork blocks awarding): a sub missing W-9 / COI (or an expired COI) / workers' comp can't be
     given the job yet — 📨 Send their portal link to finish papers instead.
   • Give: the sub goes on the job (patch SUBJOBS addToJob, status Awarded, via "🤝 give to sub") → the job shows in THEIR portal (never
     the bid portal); the ticked files are posted to that sub's portal only (shareSubs + subOnly, the PORTALDOCS2 rule); a sub with a portal
     login gets SUBJOBS' "You've been added" note; a sub with no login yet gets the portal link e-mail naming the job (this click is the
     staff approval, the same as 📨 Send link). Nothing else is sent. */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_GIVESUB__) return; W.__GC_PATCH_GIVESUB__ = true;
function s(v){ return v == null ? '' : String(v); }
function low(v){ return s(v).trim().toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC GIVESUB]', e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function SJ(){ return W._gcSubJobs || null; }
function HUB(){ return W._gcSubHub || null; }
function proj(pid){ return arr(crm().projects).filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
function toast(m, bad){ try { var h = HUB(); if (h && h.toast) return h.toast(m, bad); if (W._gcToast) return W._gcToast(m); } catch (e) {} }
function nowIso(){ return new Date().toISOString(); }
function myEmail(){ try { var A = W.__GC_AUTH__; var e = A && A.email && A.email(); if (e) return low(e); } catch (e) {} return ''; }
function myName(){ var em = myEmail(); var u = arr(crm().users).filter(function(x){ return low(x.email) === em; })[0]; return low(u && u.name); }
function mine(v){ v = low(v); return !!v && (v === myEmail() || v === myName()); }
var S = { opened: 0, given: 0, last: null, err: '' };

/* who: the 📢 Put on bid portal people + the job's APM (by role and by link, never a name) */
function canGive(p){
  if (!p) return false;
  try { if (W._gcBidPost && W._gcBidPost.canPost && W._gcBidPost.canPost({ pid: p.id })) return true; } catch (e) {}
  try { if (SJ() && SJ().canStaff && SJ().canStaff()) return true; } catch (e) {}
  return [p.pm, p.apm, p.assistantPm, p.pmEmail].some(mine);
}

/* paperwork (the SUBSYNC rule): W-9, a COI that has not expired, workers' comp (or exempt) */
function papers(sb){
  var files = arr(sb.files), fk = function(re){ return files.some(function(f){ return re.test(s(f.kind) + ' ' + s(f.sub) + ' ' + s(f.label) + ' ' + s(f.name)); }); };
  var out = [], today = new Date().toISOString().slice(0, 10);
  if (!(sb.w9 || fk(/w-?9/i))) out.push('W-9');
  var ce = s(sb.insExp || sb.coiExp || sb.glExp || sb.insuranceExp).slice(0, 10);
  if (!(sb.coi || ce || fk(/\bcoi\b|liabil/i))) out.push('COI'); else if (ce && /^\d{4}-\d{2}-\d{2}$/.test(ce) && ce < today) out.push('COI (expired ' + ce + ')');
  if (!(sb.wc || sb.wcExempt || s(sb.wcExp) || fk(/workers|\bwc\b/i))) out.push("Workers' comp");
  return out;
}

/* the job's files a sub may get: no money / contract / insurance papers (the portal's own SUBDOC_NO rule) */
var PLAN = /plan|drawing|blue.?print|\bspec|survey|elevation|layout|architect|engineer|structural|submittal|cut.?sheet|install|scope|addend|detail|sheet/i;
var NEVER = /proposal|estimate|contract|invoice|insurance|\bclaim|carrier|adjust|\bcost|budget|pric|\bbid|quote|agreement|w-?9|\bcoi\b|payment|check|receipt|lien|statement|change.?order|xactimate|scope of loss|\btax|payroll|commission|profit|margin|\$/i;
function allDocs(){ return Promise.resolve(W.idbGet ? W.idbGet('projectDocs') : null).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return Array.isArray(v) ? v : (crm().projectDocs || W._gcProjectDocs || []).slice(); }, function(){ return (crm().projectDocs || []).slice(); }); }
function writeDocs(next, changed){
  try { if (W.idbSet) W.idbSet('projectDocs', next); } catch (e) {}
  try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ if (!Array.isArray(prev)) return next; var by = {}; changed.forEach(function(r){ by[r.id] = r; }); return prev.map(function(d){ return d && by[d.id] ? by[d.id] : d; }); }); } catch (e) {}
  try { if (W._crm) W._crm.projectDocs = next; } catch (e) {}
  try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {}
}
function jobDocs(pid){ return allDocs().then(function(all){ return all.filter(function(d){ return d && s(d.pid || d.projectId) === s(pid) && !d.deleted && !d.archived && !NEVER.test(s(d.cat) + ' ' + s(d.name) + ' ' + s(d.docKind)); }); }); }

/* ── the button, next to 📢 Put on bid portal (patch BIDPOST's paintHead calls paint) ── */
function css(){
  if (D.getElementById('gcgs-css')) return;
  var st = D.createElement('style'); st.id = 'gcgs-css';
  st.textContent = [
    '#gcgs-head{display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border:1px solid #15803d;border-radius:10px;background:#f0fdf4;color:#14532d;font:700 13px Inter,Arial,sans-serif;cursor:pointer;margin-right:6px;align-self:stretch}',
    '#gcgs-head:hover{background:#dcfce7}',
    '.gcgs-ov{position:fixed;inset:0;z-index:2147483300;background:rgba(17,24,39,.45);display:flex;align-items:flex-start;justify-content:center;padding:4vh 12px;overflow:auto}',
    '.gcgs-m{background:#fff;color:#111827;border-radius:16px;width:min(640px,100%);box-shadow:0 20px 60px rgba(0,0,0,.25);font:14px Inter,Arial,sans-serif}',
    '.gcgs-m .hd{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid #e5e7eb}.gcgs-m .hd b{flex:1;font-size:16px}',
    '.gcgs-m .bd{padding:14px 16px}.gcgs-m .ft{display:flex;gap:8px;justify-content:flex-end;padding:12px 16px;border-top:1px solid #e5e7eb;flex-wrap:wrap}',
    '.gcgs-m label.k{display:block;font-weight:800;font-size:12.5px;color:#374151;margin:10px 0 6px;text-transform:uppercase;letter-spacing:.04em}',
    '.gcgs-m input[type=search],.gcgs-m input[type=text]{width:100%;min-height:42px;border:1px solid #d1d5db;border-radius:10px;padding:8px 12px;font:14px Inter,Arial,sans-serif;box-sizing:border-box}',
    '.gcgs-list{max-height:220px;overflow:auto;border:1px solid #e5e7eb;border-radius:10px;margin-top:6px}',
    '.gcgs-list button{display:flex;width:100%;text-align:left;gap:8px;align-items:center;padding:9px 12px;border:0;border-top:1px solid #f1f5f9;background:#fff;cursor:pointer;font:14px Inter,Arial,sans-serif;min-height:44px}',
    '.gcgs-list button:first-child{border-top:0}.gcgs-list button:hover{background:#f9fafb}.gcgs-list button[aria-pressed=true]{background:#ecfdf5;font-weight:700}',
    '.gcgs-list small{color:#6b7280}.gcgs-files label{display:flex;gap:8px;align-items:center;padding:6px 2px;min-height:36px}',
    '.gcgs-warn{margin-top:10px;padding:10px 12px;border-radius:10px;background:#fef3c7;border:1px solid #fcd34d;color:#78350f}',
    '.gcgs-ok{margin-top:10px;padding:10px 12px;border-radius:10px;background:#ecfdf5;border:1px solid #86efac;color:#14532d}',
    '.gcgs-b{padding:10px 14px;border-radius:10px;border:1px solid #d1d5db;background:#fff;font:700 14px Inter,Arial,sans-serif;cursor:pointer;min-height:42px}',
    '.gcgs-b.pri{background:#15803d;border-color:#15803d;color:#fff}.gcgs-b[disabled]{opacity:.5;cursor:not-allowed}',
    '.gcgs-msg{color:#b91c1c;font-weight:700;margin-top:8px;min-height:1em}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(st);
}
function paint(after, p, ed){
  var b = D.getElementById('gcgs-head');
  if (!p || !canGive(p) || !(after || ed)) { if (b) b.remove(); return; }
  css();
  if (!b) { b = D.createElement('button'); b.type = 'button'; b.id = 'gcgs-head'; b.setAttribute('data-gc-keep', '1'); b.textContent = '🤝 Give to a sub'; b.title = 'Give this job to one sub — it goes in their portal as their job (not on the bid portal)';
    b.addEventListener('click', function(ev){ ev.stopPropagation(); open(b.__pid); }); }
  b.__pid = p.id;
  var anchor = ed || (after && after.nextSibling);
  if (anchor && b.nextSibling !== anchor) anchor.parentNode.insertBefore(b, anchor);
}

/* ── the sheet ── */
var M = null;
function close(){ if (M && M.ov) M.ov.remove(); M = null; }
function open(pid){
  var p = proj(pid); if (!p) { toast('That job is not loaded yet.', true); return; }
  if (!SJ()) { toast('Subs are not loaded yet — try again in a moment.', true); return; }
  close(); css(); S.opened++;
  var ov = D.createElement('div'); ov.className = 'gcgs-ov'; ov.setAttribute('data-gc-keep', '1');
  ov.innerHTML = '<div class="gcgs-m" role="dialog" aria-modal="true" aria-label="Give this job to a sub"><div class="hd"><b>🤝 Give this job to a sub</b><button type="button" class="gcgs-b" data-gs="x" aria-label="Close">✕</button></div>' +
    '<div class="bd"><div style="color:#4b5563">' + esc(s(p.name) || 'This job') + (p.autoPO || p.po ? ' · PO ' + esc(s(p.autoPO || p.po)) : '') + '</div>' +
    '<label class="k" for="gcgs-q">Sub</label><input type="search" id="gcgs-q" data-gs="q" placeholder="Search subs — name, company, trade" autocomplete="off"><div class="gcgs-list" data-gs="list"></div>' +
    '<div data-gs="picked"></div>' +
    '<label class="k" for="gcgs-tr">Trade</label><input type="text" id="gcgs-tr" data-gs="trade" placeholder="e.g. Plumbing"><div id="gcss-host"></div>' +
    '<label class="k">Files to put in their portal</label><div class="gcgs-files" data-gs="files"><div style="color:#6b7280">Loading the job\'s files…</div></div>' +
    '<div class="gcgs-msg" data-gs="msg" role="alert"></div></div>' +
    '<div class="ft"><button type="button" class="gcgs-b" data-gs="x">Cancel</button><button type="button" class="gcgs-b" data-gs="papers" hidden>📨 Send portal link to finish papers</button><button type="button" class="gcgs-b pri" data-gs="give" disabled>🤝 Give the job</button></div></div>';
  D.body.appendChild(ov);
  M = { ov: ov, pid: s(p.id), sub: null, docs: [] };
  ov.addEventListener('click', onClick);
  ov.querySelector('[data-gs=q]').addEventListener('input', drawList);
  ov.querySelector('[data-gs=trade]').addEventListener('input', function(){ drawScope(false); });   /* patch GIVESCOPE */
  drawList();
  jobDocs(p.id).then(function(docs){ if (!M || M.ov !== ov) return; M.docs = docs; drawFiles(); }, function(e){ warn(e); });
  try { ov.querySelector('[data-gs=q]').focus(); } catch (e) {}
}
function onSub(sb){ var on = arr(SJ() && SJ().subs ? SJ().subs() : []); return on; }
function drawList(){
  if (!M) return;
  var q = low(M.ov.querySelector('[data-gs=q]').value), L = onSub();
  var p = proj(M.pid), on = {}; arr(p && p.subs).forEach(function(r){ if (!r.removedAt && s(r.subId)) on[s(r.subId)] = 1; });
  var rows = L.filter(function(x){ return !x.archived && !x.deleted && (!q || low([x.name, x.company, x.trade, x.contact].join(' ')).indexOf(q) > -1); })
    .sort(function(a, b){ return low(a.name || a.company).localeCompare(low(b.name || b.company)); }).slice(0, 40);
  M.ov.querySelector('[data-gs=list]').innerHTML = rows.length ? rows.map(function(x){ return '<button type="button" data-gs-sub="' + esc(x.id) + '" aria-pressed="' + (M.sub && s(M.sub.id) === s(x.id)) + '"><span style="flex:1">' + esc(s(x.name || x.company)) + ' <small>' + esc(s(x.trade)) + (on[s(x.id)] ? ' · already on this job' : '') + '</small></span></button>'; }).join('')
    : '<div style="padding:10px 12px;color:#6b7280">No sub matches. Add them in ⚑ Subs first.</div>';
}
/* patch GIVESCOPE (owner 12/22): the whole job, their trades or single line items; no price or with a budget — the same picker as the Subs tab */
function SC(){ return W._gcSubScope && W._gcSubScope.canStaff && W._gcSubScope.canStaff() ? W._gcSubScope : null; }
function scopeHost(){ return M && M.ov.querySelector('#gcss-host'); }
function drawScope(fresh){ if (!M || !M.sub || !SC()) return; SC().mount(scopeHost(), M.pid, s(M.sub.id), { trade: function(){ return M ? M.ov.querySelector('[data-gs=trade]').value : ''; }, reset: !!fresh }); }
function drawFiles(){
  if (!M) return;
  var el = M.ov.querySelector('[data-gs=files]'), sid = M.sub ? s(M.sub.id) : '';
  if (!M.docs.length) { el.innerHTML = '<div style="color:#6b7280">No files on this job yet. Add plans in 📄 Documents — they can be posted to this sub later.</div>'; return; }
  el.innerHTML = M.docs.map(function(d){
    var other = s(d.subOnly) && s(d.subOnly) !== sid, plan = PLAN.test(s(d.cat) + ' ' + s(d.name) + ' ' + s(d.docKind));
    return '<label><input type="checkbox" data-gs-doc="' + esc(d.id) + '"' + (other ? ' disabled' : plan || (sid && s(d.subOnly) === sid) ? ' checked' : '') + '> <span>' + esc(s(d.name) || 'File') + ' <small style="color:#6b7280">' + esc(s(d.cat)) + (other ? ' · posted to another sub\'s portal' : d.shareSubs === true && !s(d.subOnly) ? ' · every sub on the job sees it' : '') + '</small></span></label>';
  }).join('');
}
function pick(id){
  var sb = SJ().subById(id); if (!sb) return;
  var fresh = !M.sub || s(M.sub.id) !== s(sb.id);
  M.sub = sb;
  var tr = M.ov.querySelector('[data-gs=trade]'); if (tr && (!tr.value || tr.value === M.autoTrade)) { tr.value = s(sb.trade); M.autoTrade = tr.value; }   /* a typed trade stays */
  var miss = papers(sb), give = M.ov.querySelector('[data-gs=give]'), pp = M.ov.querySelector('[data-gs=papers]');
  M.ov.querySelector('[data-gs=picked]').innerHTML = miss.length
    ? '<div class="gcgs-warn" data-gs-miss="1">⚠ <b>' + esc(s(sb.name)) + '</b> is missing paperwork: <b>' + esc(miss.join(', ')) + '</b>. A job can\'t be given until it is in. 📨 Send their portal link — they upload it there; then give the job.</div>'
    : '<div class="gcgs-ok">✓ ' + esc(s(sb.name)) + ' — W-9, COI and workers\' comp on file.' + (sb.email ? '' : ' <b>No e-mail on file</b> — they won\'t get a note; send the portal link by text from ⚑ Subs.') + '</div>';
  give.disabled = !!miss.length; pp.hidden = !miss.length;
  M.ov.querySelector('[data-gs=msg]').textContent = '';
  drawList(); drawFiles(); drawScope(fresh);
}
function say(m){ if (M) M.ov.querySelector('[data-gs=msg]').textContent = m || ''; }
function api(body){ var h = HUB(); if (h && h.api) return h.api(body); return Promise.resolve({ ok: false, data: { error: 'Not ready yet — try again.' } }); }
function sendLink(btn){
  var sb = M.sub; if (!sb) return;
  btn.disabled = true; btn.textContent = '⏳ Sending…';
  api({ action: 's-link-send', subId: s(sb.id), projectId: M.pid }).then(function(r){
    if (r && r.ok !== false && r.data && r.data.sent) { btn.textContent = '✓ Link sent'; toast('📨 Portal link sent to ' + s(sb.name) + ' — they finish their papers there'); }
    else { btn.disabled = false; btn.textContent = '📨 Send portal link to finish papers'; say(s(r && r.data && r.data.error) || 'The link did not go out — try again.'); }
  }, function(e){ btn.disabled = false; btn.textContent = '📨 Send portal link to finish papers'; say(s(e && e.message) || 'The link did not go out.'); });
}
function give(btn){
  var sb = M.sub, pid = M.pid; if (!sb) { say('Pick the sub.'); return; }
  if (papers(sb).length) { say('Paperwork first — send their portal link.'); return; }
  var trade = s(M.ov.querySelector('[data-gs=trade]').value).trim(); if (!trade) { say('Give the trade.'); return; }
  var sc = null; if (SC()) { sc = SC().valueOf(scopeHost()); if (!sc) { say('Tick what they do, or choose Entire job.'); return; } if (SC().needsAmt(scopeHost())) { say('Type the price, or choose No price.'); return; } }   /* patch GIVESCOPE */
  var ids = Array.prototype.map.call(M.ov.querySelectorAll('[data-gs-doc]:checked'), function(x){ return x.getAttribute('data-gs-doc'); });
  btn.disabled = true; btn.textContent = '⏳ Giving the job…'; say('');
  var ov = M.ov;
  SJ().addToJob(pid, s(sb.id), trade, { via: '🤝 give to sub', status: 'Awarded', by: undefined, scope: sc }).then(function(res){
    if (!res) throw new Error('The job did not save — try again.');
    return shareDocs(pid, s(sb.id), ids).then(function(n){ return { res: res, n: n }; });
  }).then(function(o){
    S.given++; S.last = { pid: pid, subId: s(sb.id), res: o.res, files: o.n, at: nowIso() };
    /* a sub with no portal login gets the portal link naming the job (this click is the approval); one with a login gets SUBJOBS' note */
    return api({ action: 's-link', op: 'account', subId: s(sb.id) }).then(function(r){
      var has = !!(r && r.data && (r.data.account || r.data.hasLogin || r.data.viewed || r.data.active));
      if (has || !sb.email) return { mailed: false, has: has };
      return api({ action: 's-link-send', subId: s(sb.id), projectId: pid }).then(function(x){ return { mailed: !!(x && x.data && x.data.sent), has: false }; }, function(){ return { mailed: false, has: false }; });
    }, function(){ return { mailed: false, has: false }; }).then(function(m){
      if (M && M.ov === ov) close();
      toast('🤝 ' + s(sb.name) + ' has the job' + (o.n ? ' · ' + o.n + ' file' + (o.n === 1 ? '' : 's') + ' in their portal' : '') + (m.mailed ? ' · portal link e-mailed' : m.has ? ' · they were told in their portal' : ''));
    });
  }).catch(function(e){ S.err = s(e && e.message); btn.disabled = false; btn.textContent = '🤝 Give the job'; say(S.err || 'Not saved — try again.'); });
}
function shareDocs(pid, sid, ids){
  if (!ids.length) return Promise.resolve(0);
  return allDocs().then(function(all){
    var want = {}, changed = []; ids.forEach(function(i){ want[i] = 1; });
    var next = all.map(function(d){
      if (!d || !want[d.id] || s(d.pid || d.projectId) !== s(pid)) return d;
      if (s(d.subOnly) && s(d.subOnly) !== sid) return d;   /* never moved off another sub's portal */
      if (d.shareSubs === true && !s(d.subOnly)) return d;   /* every sub on the job already sees it */
      var q = Object.assign({}, d, { shareSubs: true, subOnly: sid, hideFromCustomer: d.portalShare === true ? d.hideFromCustomer : true, updatedAt: nowIso(), savedAt: nowIso(), givenVia: '🤝 give to sub' });
      changed.push(q); return q;
    });
    if (changed.length) writeDocs(next, changed);
    S.shared = changed.length;
    return ids.length;
  });
}
function onClick(ev){
  var t = ev.target; if (!t || !t.closest) return;
  if (t === M.ov || t.closest('[data-gs=x]')) { close(); return; }
  var b = t.closest('[data-gs-sub]'); if (b) { pick(b.getAttribute('data-gs-sub')); return; }
  var g = t.closest('[data-gs=give]'); if (g && !g.disabled) { give(g); return; }
  var pp = t.closest('[data-gs=papers]'); if (pp && !pp.disabled) { sendLink(pp); return; }
}
D.addEventListener('keydown', function(ev){ if (ev.key === 'Escape' && M) close(); }, true);

W._gcGiveSub = { paint: paint, open: open, canGive: canGive, papers: papers, state: function(){ return JSON.parse(JSON.stringify(S)); } };
try { console.log('[GC] 🤝 Give this job to a sub — their portal, not the bid portal (patch GIVESUB) — _gcGiveSub.state()'); } catch (e) {}
})();
</script>
