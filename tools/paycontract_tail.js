<script id="gc-patch-paycontract">
/* __GC_PATCH_PAYCONTRACT__ — 💵 Pay from contract (owner 12/11: "Make sure when I put employee contracts in here their pay structures sometimes
   can be unique and they need to be read by CRM and acted correctly everytime it's very important to be able to read and figure out how and what
   we are paying someone and why").
   · Payroll → Employees → a person: the card "💵 Pay from contract" — upload a contract / offer letter / pay agreement / raise letter (PDF or
     photo; stored in the CRM file store like the W-4) → the server reader (netlify/functions/pay-contract.js) → each pay component side by side
     with the exact contract words (page) → ✅ Confirm / Set aside / ✏ Fix; "❓ Needs your answer"; the effective date; every version kept.
     "How we pay <name> and why" — the confirmed rules, the words, the dates, the admin's answers.
   · Payroll → Run payroll, after Calculate: "💵 What the contract says" — the calculator (window._gcPayPlan.calc) per person: every pay line with
     its "why", pending commission with its trigger, what it could not figure, and a ⚠ warning when this payroll differs. It never changes payroll.
   WHO (owner answer 1, 12/13): admins AND the office see it all (window._gcPayrollCanSee — the payroll rule: admins + the office) and the
   office may add a paper to be read (preparing payroll); ✅ Confirm / Set aside / ✏ Fix / answers / dates and the "Estimator TBA" decision are
   for admins (window._gcPayrollIsAdmin — the database's role, never a name). No timers; the server is asked only when a screen opens or
   an admin taps. No pop-ups. */
(function(){
'use strict';
var W = window, FN = '/.netlify/functions/pay-contract';
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function PP(){ return W._gcPayPlan; }
function isAdmin(){ try { return typeof W._gcPayrollIsAdmin === 'function' && !!W._gcPayrollIsAdmin(); } catch (e) { return false; } }
function canSee(){ if (isAdmin()) return true; try { return (typeof W._gcPayrollCanSee === 'function' && !!W._gcPayrollCanSee()) || (typeof W._gcIsOfficeFull === 'function' && !!W._gcIsOfficeFull()); } catch (e) { return false; } }
function api(method, q, body){
  return fetch(FN + (q ? '?' + q : ''), method === 'GET' ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'Bad answer (' + r.status + ')' }; }); }, function(){ return { ok: false, error: 'Cannot reach the server.' }; });
}
var CSS = {
  card: 'background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;margin-bottom:14px;',
  btn: 'background:#15803d;color:#fff;border:none;border-radius:7px;padding:7px 12px;font-weight:700;font-size:12px;cursor:pointer;font-family:inherit;',
  btn2: 'background:#fff;color:#334155;border:1px solid #cbd5e1;border-radius:7px;padding:6px 10px;font-weight:600;font-size:12px;cursor:pointer;font-family:inherit;',
  inp: 'border:1px solid #cbd5e1;border-radius:6px;padding:6px 8px;font-size:12px;font-family:inherit;',
  sub: 'font-size:11px;color:#64748b;',
  quote: 'background:#fffbeb;border:1px solid #fde68a;border-left:4px solid #f59e0b;border-radius:6px;padding:8px 10px;font-size:12px;color:#422006;font-family:Georgia,serif;line-height:1.45;white-space:pre-wrap;'
};
var CHIP = { read: ['#dcfce7', '#166534', '✅ Read — numbers are in the words'], admin: ['#e0f2fe', '#075985', '✏ Admin numbers'], check: ['#fef3c7', '#92400e', '⚠ Check'], conflict: ['#fee2e2', '#991b1b', '⛔ Conflict — pick one'], other: ['#f1f5f9', '#334155', '📝 Other — pay by hand'] };
function chip(c){ var k = c.setAside ? ['#f1f5f9', '#64748b', 'Set aside'] : (c.confirm && c.confirm.by) ? ['#bbf7d0', '#14532d', '✔ Confirmed by ' + esc(c.confirm.by) + ' ' + esc(s(c.confirm.at).slice(0, 10))] : (CHIP[c.state] || CHIP.check); return '<span style="display:inline-block;background:' + k[0] + ';color:' + k[1] + ';border-radius:999px;padding:2px 8px;font-size:10px;font-weight:800;">' + k[2] + '</span>'; }

/* ── the profile card ── */
var ST = {};   /* per person: { versions, open (plan id), msg, fix (comp id) } */
function personKey(p){ return s(p && (p.userId || p.id)); }
function mount(el, prof){
  if (!el) return;
  if (!canSee() || !PP()) { el.innerHTML = ''; return; }
  var id = personKey(prof);
  if (!id) { el.innerHTML = '<div style="' + CSS.card + '"><b style="font-size:13px;">💵 Pay from contract</b><div style="' + CSS.sub + '">Link this payroll profile to a person on the people list first.</div></div>'; return; }
  var S = ST[id] = ST[id] || { versions: null };
  el._gcPc = { prof: prof, id: id };
  if (S.versions == null) {
    el.innerHTML = '<div style="' + CSS.card + '"><b style="font-size:13px;">💵 Pay from contract</b><div style="' + CSS.sub + '">Loading…</div></div>';
    api('GET', 'person=' + encodeURIComponent(id)).then(function(r){ S.versions = r && r.ok ? (r.versions || []) : []; if (!(r && r.ok)) S.msg = ['⚠ ' + ((r && r.error) || 'Could not load'), '#fef2f2']; draw(el); });
    return;
  }
  draw(el);
}
function setVersions(id, plan){ var S = ST[id]; S.versions = (S.versions || []).filter(function(v){ return v.id !== plan.id; }).concat([plan]); S.open = plan.id; }
function draw(el){
  var ctx = el._gcPc, prof = ctx.prof, id = ctx.id, S = ST[id], L = (S.versions || []).slice().sort(function(a, b){ return num(b.version) - num(a.version); });
  var P = PP(), name = s(prof.name) || 'this person';
  var open = L.find(function(v){ return v.id === S.open; }) || L[0] || null;
  var warn = P.profileCheck(S.versions || [], prof, today());
  var h = '<div style="' + CSS.card + '" data-pc="1">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;"><div><b style="font-size:13px;">💵 Pay from contract</b>'
    + '<div style="' + CSS.sub + '">Their contract / offer letter / pay agreement / raise letter, read word for word. Nothing is used for pay until an admin confirms each part.</div></div>'
    + '<div><label style="' + CSS.btn + 'display:inline-block;">📄 Add contract or raise letter<input type="file" data-pc-file accept="application/pdf,image/*" style="display:none"></label></div></div>'
    + (S.msg ? '<div data-pc-msg style="margin-top:8px;background:' + S.msg[1] + ';border-radius:8px;padding:8px 10px;font-size:12px;">' + esc(S.msg[0]) + '</div>' : '')
    + (warn.length ? '<div data-pc-warn style="margin-top:8px;background:#fff7ed;border:1px solid #fdba74;border-radius:8px;padding:8px 10px;font-size:12px;color:#9a3412;"><b>⚠ Payroll setup differs from the confirmed contract:</b> ' + warn.map(esc).join(' · ') + '</div>' : '');
  if (L.length) {
    h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">' + L.map(function(v){
      var n = (v.components || []).length, c = (v.components || []).filter(function(x){ return x.confirm && x.confirm.by && !x.setAside; }).length;
      return '<button data-pc-open="' + esc(v.id) + '" style="' + CSS.btn2 + (open && v.id === open.id ? 'border-color:#15803d;background:#f0fdf4;' : '') + (v.status === 'archived' ? 'opacity:.6;' : '') + '">v' + esc(v.version) + ' · ' + esc(v.effective || 'no date') + ' · ' + c + '/' + n + ' confirmed' + (v.status === 'archived' ? ' · archived' : '') + '</button>';
    }).join('') + '</div>';
  } else h += '<div style="' + CSS.sub + 'margin-top:10px;">No contract on file yet.</div>';
  if (open) h += review(open, S);
  h += summaryHtml(S.versions || [], name);
  h += '</div>';
  el.innerHTML = h;
  wire(el);
}
function review(v, S){
  var P = PP(), comps = v.components || [], qs = v.questions || [], adm = isAdmin();
  var h = '<div data-pc-review style="margin-top:12px;border-top:1px solid #e2e8f0;padding-top:10px;">'
    + '<div style="display:flex;gap:10px;align-items:end;flex-wrap:wrap;">'
    + '<div><div style="' + CSS.sub + 'font-weight:700;">VERSION ' + esc(v.version) + (v.file && v.file.name ? ' · ' + esc(v.file.name) : '') + '</div>'
    + (v.file && v.file.ref ? '<a href="#" data-pc-file-open="' + esc(v.file.ref) + '" style="font-size:12px;color:#2563eb;">📎 Open the paper</a>' : '') + (v.scan ? ' <span style="' + CSS.sub + '">(a scan — words could not be matched to the paper\'s text)</span>' : '') + '</div>'
    + '<label style="' + CSS.sub + '">Takes effect<br><input type="date"' + (adm ? '' : ' disabled') + ' data-pc-eff value="' + esc(v.effective || '') + '" style="' + CSS.inp + '"></label>'
    + '<label style="' + CSS.sub + '">This paper<br><select' + (adm ? '' : ' disabled') + ' data-pc-kind style="' + CSS.inp + '"><option value="replaces"' + (v.kind !== 'amends' ? ' selected' : '') + '>replaces all earlier pay</option><option value="amends"' + (v.kind === 'amends' ? ' selected' : '') + '>changes only the pay it names (raise letter)</option></select></label>'
    + (adm ? '<button data-pc-arch style="' + CSS.btn2 + '">' + (v.status === 'archived' ? '↩ Restore' : '🗄 Archive (kept, not used)') + '</button>' : '') + '</div>'
    + (adm ? '' : '<div data-pc-viewonly style="margin-top:6px;font-size:12px;color:#475569;">👁 You can see everything and add a paper; an admin confirms each part.</div>')
    + (!v.effective ? '<div style="margin-top:6px;font-size:12px;color:#92400e;">⚠ No effective date yet — this version is not used until it has one.</div>' : '');
  var open = qs.filter(function(q){ return !s(q.answer); }), done = qs.filter(function(q){ return s(q.answer); });
  if (qs.length) {
    h += '<div data-pc-questions style="margin-top:10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:10px 12px;">'
      + '<b style="font-size:12px;color:#1d4ed8;">❓ Needs your answer' + (open.length ? ' (' + open.length + ')' : ' — all answered') + '</b>'
      + open.map(function(q){ var c = comps.find(function(x){ return x.id === q.compId; }); return '<div style="margin-top:8px;"><div style="font-size:12px;">' + esc(q.q) + (c ? ' <span style="' + CSS.sub + '">(' + esc(c.label) + ')</span>' : '') + '</div>'
        + (!adm ? '<div style="' + CSS.sub + '">An admin answers this.</div>' : '<div style="display:flex;gap:6px;margin-top:4px;"><input data-pc-ans="' + esc(q.id) + '" placeholder="Your answer — saved with the contract" style="' + CSS.inp + 'flex:1;"><button data-pc-ans-save="' + esc(q.id) + '" style="' + CSS.btn + '">Save answer</button></div>') + '</div>'; }).join('')
      + done.map(function(q){ return '<div style="margin-top:6px;font-size:12px;color:#334155;">✓ ' + esc(q.q) + ' <b>→ ' + esc(q.answer) + '</b> <span style="' + CSS.sub + '">(' + esc(q.by) + ', ' + esc(s(q.at).slice(0, 10)) + ')</span></div>'; }).join('')
      + '</div>';
  }
  h += comps.map(function(c){
    var q = P.openQuestion(c, v), canConfirm = adm && !c.setAside && !(c.confirm && c.confirm.by) && c.state !== 'check' && !(c.state === 'conflict' && c.numbersOk === false);
    var row = '<div data-pc-comp="' + esc(c.id) + '" style="display:grid;grid-template-columns:minmax(220px,1fr) minmax(240px,1.2fr);gap:12px;margin-top:10px;padding:10px;border:1px solid ' + (c.state === 'conflict' && !c.setAside ? '#fca5a5' : '#e2e8f0') + ';border-radius:10px;' + (c.setAside ? 'opacity:.55;' : '') + '">'
      + '<div><div style="font-size:10px;font-weight:800;color:#64748b;text-transform:uppercase;">' + esc(P.TYPES[c.type] || c.type) + (c.effective || c.end ? ' · ' + esc(c.effective || '…') + ' → ' + esc(c.end || '…') : '') + '</div>'
      + '<div style="font-size:13px;font-weight:700;margin:2px 0;">' + esc(c.label) + '</div>'
      + '<div style="font-size:12px;color:#111827;">' + esc(P.ruleText(c)) + '</div>'
      + '<div style="margin-top:4px;">' + chip(c) + '</div>'
      + (c.why && !(c.confirm && c.confirm.by) ? '<div style="font-size:11px;color:#92400e;margin-top:4px;">' + esc(c.why) + '</div>' : '')
      + (c.adminFix ? '<div style="font-size:11px;color:#075985;margin-top:4px;">✏ ' + esc(c.adminFix.note) + ' — ' + esc(c.adminFix.by) + ' ' + esc(s(c.adminFix.at).slice(0, 10)) + '</div>' : '')
      + (c.setAside ? '<div style="font-size:11px;color:#64748b;margin-top:4px;">Set aside: ' + esc(c.setAside.note || '') + ' (' + esc(c.setAside.by) + ')</div>' : '')
      + (q ? '<div style="font-size:11px;color:#1d4ed8;margin-top:4px;">❓ Waits on your answer above</div>' : '')
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">'
      + (canConfirm ? '<button data-pc-confirm="' + esc(c.id) + '" style="' + CSS.btn + '">✅ Confirm — I read the words</button>' : '')
      + (!adm ? '' : !c.setAside ? '<button data-pc-aside="' + esc(c.id) + '" style="' + CSS.btn2 + '">Set aside</button>' : '<button data-pc-unaside="' + esc(c.id) + '" style="' + CSS.btn2 + '">↩ Restore</button>')
      + (adm && c.type !== 'other' && c.type !== 'terms' && !c.setAside ? '<button data-pc-fix="' + esc(c.id) + '" style="' + CSS.btn2 + '">✏ Fix numbers</button>' : '')
      + '</div>' + (adm && S.fix === c.id ? fixBox(c) : '') + '</div>'
      + '<div><div style="font-size:10px;font-weight:800;color:#92400e;text-transform:uppercase;margin-bottom:3px;">The contract says' + (c.page ? ' · page ' + esc(c.page) : '') + '</div>'
      + '<div data-pc-quote style="' + CSS.quote + '">' + (c.quote ? esc(c.quote) : '<i>(no words quoted)</i>') + '</div></div></div>';
    return row;
  }).join('');
  return h + '</div>';
}
function fixBox(c){
  var P = PP(), keys = (P.NUMS[c.type] || []).slice(), p = c.params || {};
  var h = '<div data-pc-fixbox style="margin-top:8px;background:#f8fafc;border:1px dashed #94a3b8;border-radius:8px;padding:8px;">'
    + '<div style="' + CSS.sub + 'margin-bottom:4px;">Type the numbers the contract really says. They are kept as your fix, with your note and what the reader had.</div>';
  if (c.type === 'tiered_commission' || !keys.length) h += '<textarea data-pc-fixjson style="' + CSS.inp + 'width:100%;min-height:70px;font-family:monospace;">' + esc(JSON.stringify(p)) + '</textarea>';
  else h += keys.map(function(k){ return '<label style="' + CSS.sub + 'display:inline-block;margin:0 8px 4px 0;">' + esc(k.replace(/_/g, ' ')) + '<br><input data-pc-fixk="' + esc(k) + '" value="' + esc(p[k] == null ? '' : p[k]) + '" style="' + CSS.inp + 'width:90px;"></label>'; }).join('');
  return h + '<input data-pc-fixnote placeholder="Why — where this number comes from" style="' + CSS.inp + 'width:100%;margin-top:4px;"><div style="margin-top:6px;"><button data-pc-fixsave="' + esc(c.id) + '" style="' + CSS.btn + '">Save my numbers</button></div></div>';
}
function summaryHtml(versions, name){
  var P = PP(), S = P.summary(versions, name, today());
  var h = '<div data-pc-summary style="margin-top:14px;border-top:1px solid #e2e8f0;padding-top:10px;"><b style="font-size:14px;">📘 ' + esc(S.title) + '</b>';
  if (!S.now.length) h += '<div style="' + CSS.sub + 'margin-top:4px;">Nothing confirmed for today yet — payroll follows the Pay setup above until an admin confirms the contract.</div>';
  h += S.now.map(function(x){ return '<div style="margin-top:8px;padding-left:10px;border-left:3px solid #16a34a;"><div style="font-size:12px;"><b>' + esc(x.type) + ':</b> ' + esc(x.rule) + '</div>'
    + '<div style="font-size:11px;color:#422006;font-family:Georgia,serif;">' + esc(x.words) + '</div>'
    + '<div style="' + CSS.sub + '">In effect ' + esc(x.from || '—') + (x.to ? ' → ' + esc(x.to) : ' on') + '</div>'
    + x.answers.map(function(a){ return '<div style="font-size:11px;color:#1d4ed8;">Admin answer: ' + esc(a) + '</div>'; }).join('') + '</div>'; }).join('');
  if (S.versions.length) h += '<details style="margin-top:10px;"><summary style="font-size:12px;cursor:pointer;color:#334155;">Every version (' + S.versions.length + ') — kept for good</summary>'
    + S.versions.map(function(v){ return '<div style="margin-top:6px;font-size:11px;"><b>v' + esc(v.version) + '</b> · from ' + esc(v.effective) + ' · ' + esc(v.kind === 'amends' ? 'changes some pay' : 'full contract') + ' · ' + esc(v.status) + (v.file ? ' · ' + esc(v.file) : '')
      + v.parts.map(function(p){ return '<div style="margin-left:12px;">• ' + esc(p.type) + ': ' + esc(p.rule) + ' — <i>' + esc(p.status) + '</i></div>'; }).join('')
      + v.answers.map(function(a){ return '<div style="margin-left:12px;color:#1d4ed8;">Addendum: ' + esc(a.q) + ' → ' + esc(a.a) + ' (' + esc(a.by) + ' ' + esc(a.at) + ')</div>'; }).join('') + '</div>'; }).join('') + '</details>';
  return h + '</div>';
}
function wire(el){
  var ctx = el._gcPc, id = ctx.id, S = ST[id];
  function say(t, bg){ S.msg = [t, bg || '#f0fdf4']; draw(el); }
  function post(body, okMsg){ body.person = id; return api('POST', '', body).then(function(r){ if (r && r.ok && r.plan) { setVersions(id, r.plan); S.fix = null; say(okMsg || 'Saved.'); } else say('⚠ ' + ((r && r.error) || 'Not saved'), '#fef2f2'); }); }
  function q(sel){ return el.querySelector(sel); }
  function all(sel, fn){ Array.prototype.forEach.call(el.querySelectorAll(sel), fn); }
  var open = (S.versions || []).find(function(v){ return v.id === S.open; }) || (S.versions || []).slice().sort(function(a, b){ return num(b.version) - num(a.version); })[0];
  var f = q('[data-pc-file]');
  if (f) f.onchange = function(){
    var file = f.files && f.files[0]; if (!file) return;
    if (!/pdf|image/.test(file.type || '') && !/\.(pdf|jpe?g|png|webp)$/i.test(file.name)) { say('⚠ Only a PDF or a photo can be read.', '#fef2f2'); return; }
    if (typeof W._gcStoreFile !== 'function') { say('⚠ The file store is not ready — try again in a moment.', '#fef2f2'); return; }
    say('Saving the paper and reading it… (this can take half a minute)', '#eff6ff');
    Promise.resolve(W._gcStoreFile(file, { kind: 'doc', name: 'Pay contract — ' + s(ctx.prof.name) + ' — ' + file.name })).then(function(meta){
      if (!meta || !meta.ref) { say('⚠ The paper could not be saved.', '#fef2f2'); return; }
      return api('POST', '', { action: 'read', person: id, name: s(ctx.prof.name), ref: meta.ref, fileName: file.name }).then(function(r){
        if (r && r.ok && r.plan) { setVersions(id, r.plan); say(isAdmin() ? 'Read. Check each part against the contract words, then ✅ Confirm it. Nothing is used for pay until you do.' : 'Read and saved. An admin checks each part against the words and confirms it — nothing is used for pay until then.', '#eff6ff'); }
        else say('⚠ ' + ((r && r.read && r.read.why) || (r && r.error) || 'Could not read it') + ' — the paper is saved; nothing was changed.', '#fef2f2');
      });
    }, function(){ say('⚠ The paper could not be saved.', '#fef2f2'); });
  };
  all('[data-pc-open]', function(b){ b.onclick = function(){ S.open = b.getAttribute('data-pc-open'); S.msg = null; S.fix = null; draw(el); }; });
  all('[data-pc-file-open]', function(a){ a.onclick = function(e){ e.preventDefault(); if (W._gcFileUrl) Promise.resolve(W._gcFileUrl(a.getAttribute('data-pc-file-open'))).then(function(u){ if (u) W.open(u, '_blank'); }); }; });
  if (!open || !isAdmin()) return;
  var eff = q('[data-pc-eff]'); if (eff) eff.onchange = function(){ if (eff.value) post({ action: 'effective', plan: open.id, date: eff.value }, 'Effective date saved.'); };
  var kd = q('[data-pc-kind]'); if (kd) kd.onchange = function(){ post({ action: 'kind', plan: open.id, kind: kd.value }, 'Saved.'); };
  var ar = q('[data-pc-arch]'); if (ar) ar.onclick = function(){ post({ action: open.status === 'archived' ? 'restore' : 'archive', plan: open.id }, open.status === 'archived' ? 'Restored.' : 'Archived — kept, never used for pay.'); };
  all('[data-pc-confirm]', function(b){ b.onclick = function(){ post({ action: 'confirm', plan: open.id, comp: b.getAttribute('data-pc-confirm') }, 'Confirmed.'); }; });
  all('[data-pc-aside]', function(b){ b.onclick = function(){ post({ action: 'aside', plan: open.id, comp: b.getAttribute('data-pc-aside'), note: 'set aside by an admin' }, 'Set aside — kept, not used.'); }; });
  all('[data-pc-unaside]', function(b){ b.onclick = function(){ post({ action: 'aside', undo: true, plan: open.id, comp: b.getAttribute('data-pc-unaside') }, 'Restored.'); }; });
  all('[data-pc-fix]', function(b){ b.onclick = function(){ S.fix = S.fix === b.getAttribute('data-pc-fix') ? null : b.getAttribute('data-pc-fix'); draw(el); }; });
  all('[data-pc-fixsave]', function(b){ b.onclick = function(){
    var c = (open.components || []).find(function(x){ return x.id === b.getAttribute('data-pc-fixsave'); }); if (!c) return;
    var box = b.closest('[data-pc-fixbox]'), params = JSON.parse(JSON.stringify(c.params || {})), js = box.querySelector('[data-pc-fixjson]');
    if (js) { try { params = JSON.parse(js.value); } catch (e) { say('⚠ That is not readable — check the brackets.', '#fef2f2'); return; } }
    else Array.prototype.forEach.call(box.querySelectorAll('[data-pc-fixk]'), function(i){ var k = i.getAttribute('data-pc-fixk'), v = s(i.value); if (v === '') delete params[k]; else params[k] = num(v); });
    post({ action: 'fix', plan: open.id, comp: c.id, params: params, note: s(box.querySelector('[data-pc-fixnote]').value) }, 'Your numbers are saved — now ✅ Confirm it.');
  }; });
  all('[data-pc-ans-save]', function(b){ b.onclick = function(){ var k = b.getAttribute('data-pc-ans-save'), i = el.querySelector('[data-pc-ans="' + k + '"]'); post({ action: 'answer', plan: open.id, q: k, answer: s(i && i.value) }, 'Answer saved with the contract.'); }; });
}

/* ── Run payroll: what the contract says, per person ── */
var RUN = { people: null, manual: {} };
/* the job's roles for a person — the estimator's commission follows the job's ESTIMATOR only, never sold-by (owner answer 2); a job with no
   estimator counts for someone only after an admin assigns it ("Estimator TBA — owner assigns") */
function rolesOf(job, u){ return PP().jobRoles(job, u, RUN.tba || {}); }
function jobOf(p, pays, u){
  var contract = 0; try { contract = (typeof W._gcCountsAsContract === 'function' ? W._gcCountsAsContract(p) : true) ? num(p.contract || p.contractAmount) : 0; } catch (e) { contract = 0; }
  /* payments in, and refunds / chargebacks as negative amounts (they reverse commission paid as collected — owner answer 4) */
  var col = pays.filter(function(x){ return x && (x.pid === p.id || x.projectId === p.id) && num(x.amount || x.amt) !== 0 && !x.deleted && !x.voided; }).map(function(x){ var a = num(x.amount || x.amt), neg = x.refund === true || /refund|chargeback|reversal|returned/i.test(s(x.type) + ' ' + s(x.kind)); return { date: s(x.paidDate || x.collectedDate || x.refundDate || x.date).slice(0, 10), amount: neg ? -Math.abs(a) : a }; }).filter(function(x){ return x.date; }).sort(function(a, b){ return a.date < b.date ? -1 : 1; });
  var run = 0, full = ''; col.forEach(function(x){ run += x.amount; if (!full && contract > 0 && run >= contract - 0.005) full = x.date; });
  var sg = p.contractSigned && p.contractSigned.at;
  var d = (RUN.tba || {})[p.id], noEst = !PP().hasEstimator(p);
  return { id: p.id, name: s(p.name), roles: u ? rolesOf(p, u) : [], noEstimator: noEst, estimatorAssigned: noEst && d && d.decision === 'assign' ? { by: d.by, at: d.at } : null, contract: contract, gp: p.gp != null && p.gp !== '' ? num(p.gp) : (p.grossProfit != null && p.grossProfit !== '' ? num(p.grossProfit) : null),
    signedAt: s(p.contractSignedAt || p.signedAt || sg).slice(0, 10), completedAt: s(p.completedAt || p.completedDate).slice(0, 10), paidInFullAt: full, collections: col };
}
function runMount(out, ctx){
  if (!out || !canSee() || !PP() || !ctx || !(ctx.lines || []).length) { if (out) out.innerHTML = ''; return; }
  out.innerHTML = '<div style="' + CSS.card + '"><b style="font-size:14px;">💵 What the contract says</b><div style="' + CSS.sub + '">Loading the confirmed contracts…</div></div>';
  var getPeople = RUN.people && RUN.ref === ctx.lines ? Promise.resolve(RUN.people) : api('GET', 'all=1').then(function(r){ RUN.people = r && r.ok ? (r.people || {}) : {}; RUN.tba = r && r.ok ? (r.tba || {}) : {}; RUN.ref = ctx.lines; return RUN.people; });   /* asked again only after a new Calculate */
  getPeople.then(function(people){ return build(out, ctx, people); });
}
function build(out, ctx, people){
  var P = PP(), G = W.__GC_PAY || {}, from = ctx.from, to = ctx.to;
  var users = (typeof G.users === 'function' ? G.users() : (W._crm && W._crm.users) || []) || [];
  var projects = (W._crm && W._crm.projects) || [];
  var wk = function(d){ var c = 3; try { if (W._gcPayHoursCutoff) c = W._gcPayHoursCutoff(); } catch (e) {} var x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - ((x.getDay() - (c + 1) + 14) % 7)); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); };
  var paysP = typeof W.idbGet === 'function' ? Promise.resolve(W.idbGet('projectPayments')).then(function(v){ return Array.isArray(v) ? v : []; }, function(){ return []; }) : Promise.resolve([]);
  var profsP = typeof G.profiles === 'function' ? Promise.resolve(G.profiles()).catch(function(){ return []; }) : Promise.resolve([]);
  return Promise.all([paysP, profsP]).then(function(rs){
    var pays = rs[0], profs = rs[1] || [];
    var rows = (ctx.lines || []).map(function(L){
      var pid = s(L.empId), vers = people[pid] || [];
      if (!vers.length) return null;
      var u = users.find(function(x){ return x && s(x.id) === pid; }) || null, prof = profs.find(function(x){ return s(x.userId || x.id) === pid; }) || null;
      var hp = typeof G.hoursFor === 'function' ? Promise.resolve(G.hoursFor(L.name, from, to, prof && prof.otAfter)).catch(function(){ return { days: [] }; }) : Promise.resolve({ days: [] });
      return hp.then(function(hrs){
        var m = RUN.manual[pid] || {};
        var jobs = projects.map(function(p){ return jobOf(p, pays, u); });
        var inp = { from: from, to: to, days: (hrs.days || []).map(function(d){ return { date: d.date, hours: d.hours }; }), jobs: jobs.filter(function(j){ return j.roles.length; }), allJobs: jobs,
          miles: m.miles, nightsAway: m.nights, units: m.units ? [{ unit: m.unitKind || '', qty: m.units }] : [], metrics: m.metricName ? (function(o){ o[m.metricName] = m.metric; return o; })({}) : {}, drawBalance: m.drawBalance };
        inp.payDate = ctx.payDate;
        var res = P.calc(vers, inp, { weekOf: wk, frequency: prof && prof.period });
        var warn = P.compare(res, { gross: L.gross }, prof);
        return { L: L, pid: pid, res: res, warn: warn, needs: needsOf(vers, to), adp: P.adpHandoff(res) };
      });
    }).filter(Boolean);
    var tbaList = P.estimatorTba(projects.map(function(p){ return jobOf(p, pays, null); }), from, to, RUN.tba || {});
    return Promise.all(rows).then(function(list){ draw2(out, ctx, list, tbaList); });
  });
}
function needsOf(vers, d){ var p = PP().planAt(vers, d), n = {}; p.comps.forEach(function(c){ if (!PP().usable(c, c._v)) return; if (c.type === 'mileage') n.miles = 1; if (c.type === 'per_diem' && /night/.test(s(c.params.per))) n.nights = 1; if (c.type === 'piece_rate') { n.units = 1; n.unitKind = s(c.params.unit); } if (c.type === 'bonus' && /performance/.test(s(c.params.kind))) { n.metric = 1; n.metricName = s(c.params.target_metric); } if (c.type === 'draw' && c.params.recoverable === true) n.draw = 1; }); return n; }
function tbaHtml(tbaList){
  if (!tbaList || !tbaList.length) return '';
  var adm = isAdmin(), ppl = Object.keys(RUN.people || {}), users = ((W.__GC_PAY && typeof W.__GC_PAY.users === 'function' ? W.__GC_PAY.users() : (W._crm && W._crm.users)) || []);
  var opts = ppl.map(function(id){ var u = users.find(function(x){ return x && s(x.id) === id; }); return '<option value="' + esc(id) + '">' + esc((u && u.name) || id) + '</option>'; }).join('');
  return '<div data-pctba style="margin-top:12px;border:1px solid #fcd34d;border-radius:10px;background:#fffbeb;padding:10px 12px;">'
    + '<b style="font-size:13px;color:#92400e;">⏳ Estimator TBA — owner assigns</b><div style="' + CSS.sub + '">These jobs have no estimator listed, so their commission is not paid to anyone until an admin picks the person or skips it. Never paid automatically, never to sold-by.</div>'
    + tbaList.map(function(t){ var open = !t.decision;
      return '<div data-pctba-job="' + esc(t.job) + '" style="margin-top:8px;padding-top:8px;border-top:1px solid #fde68a;font-size:12px;"><b>' + esc(t.name) + '</b> — ' + esc(t.why)
        + '<div style="margin-top:2px;color:' + (open ? '#b45309' : '#334155') + ';">' + (open ? '⚠ ' : '✓ ') + esc(t.status) + '</div>'
        + (adm ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;align-items:center;"><select data-pctba-person="' + esc(t.job) + '" style="' + CSS.inp + '"><option value="">— pick the person —</option>' + opts + '</select>'
          + '<button data-pctba-assign="' + esc(t.job) + '" data-name="' + esc(t.name) + '" style="' + CSS.btn + '">Assign</button><button data-pctba-skip="' + esc(t.job) + '" data-name="' + esc(t.name) + '" style="' + CSS.btn2 + '">Skip — no commission</button>'
          + (!open ? '<button data-pctba-clear="' + esc(t.job) + '" style="' + CSS.btn2 + '">↩ Undo</button>' : '') + '</div>' : '<div style="' + CSS.sub + '">Needs an admin decision.</div>') + '</div>'; }).join('')
    + '<div data-pctba-msg style="' + CSS.sub + 'margin-top:6px;"></div></div>';
}
function adpHtml(a){
  var P = PP(), parts = [];
  if (a.regHours) parts.push('Reg ' + a.regHours + ' h'); if (a.otHours) parts.push('O/T ' + a.otHours + ' h'); if (a.days) parts.push(a.days + ' days ' + P.money(a.dayAmount));
  if (a.salary) parts.push('Salary ' + P.money(a.salary)); if (a.commission) parts.push('Commission ' + P.money(a.commission)); if (a.bonus) parts.push('Bonus ' + P.money(a.bonus));
  if (a.reimbursement) parts.push('Reimbursement ' + P.money(a.reimbursement)); if (a.allowance) parts.push('Allowance ' + P.money(a.allowance)); if (a.other) parts.push('Other ' + P.money(a.other));
  return '<div data-pcrun-adp style="padding:6px 12px;border-top:1px solid #f1f5f9;font-size:12px;background:#f0fdf4;"><b>🏦 For the ADP hand-off:</b> ' + esc(parts.join(' · ') || 'nothing this check')
    + (a.notes.length ? '<div style="' + CSS.sub + '">' + a.notes.map(esc).join(' · ') + '</div>' : '') + '<div style="' + CSS.sub + '">ADP pays — the CRM only figures it. Enter or check these on Payroll → 🏦 ADP hand-off.</div></div>';
}
function draw2(out, ctx, list, tbaList){
  var P = PP();
  if (!list.length && !(tbaList || []).length) { out.innerHTML = '<div style="' + CSS.card + '"><b style="font-size:14px;">💵 What the contract says</b><div style="' + CSS.sub + '">No one on this payroll has a confirmed contract yet (Payroll → Employees → a person → 💵 Pay from contract).</div></div>'; return; }
  var h = '<div style="' + CSS.card + '" data-pcrun="1"><b style="font-size:14px;">💵 What the contract says — ' + esc(ctx.from) + ' → ' + esc(ctx.to) + '</b>'
    + '<div style="' + CSS.sub + '">From each person\'s confirmed contract, line by line, with the contract words. It shows, explains and warns — it never changes this payroll.</div>';
  list.forEach(function(x){
    var r = x.res, m = RUN.manual[x.pid] || {};
    h += '<div data-pcrun-person="' + esc(x.pid) + '" style="margin-top:12px;border:1px solid ' + (x.warn.length ? '#fdba74' : '#e2e8f0') + ';border-radius:10px;overflow:hidden;">'
      + '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px 12px;background:#f8fafc;"><b style="font-size:13px;">' + esc(x.L.name) + '</b><span style="' + CSS.sub + '">contract v' + esc(r.version || '—') + (r.terms && r.terms.workerType ? ' · ' + esc(r.terms.workerType) : '') + ' · this check ' + esc(P.money(x.L.gross)) + ' · contract says <b style="color:#111827;">' + esc(P.money(r.total)) + '</b></span></div>';
    if (x.warn.length) h += '<div data-pcrun-warn style="background:#fff7ed;color:#9a3412;padding:8px 12px;font-size:12px;border-top:1px solid #fed7aa;"><b>⚠ Mismatch:</b> ' + x.warn.map(esc).join(' ') + ' Check before you submit — nothing was changed.</div>';
    h += '<table style="width:100%;border-collapse:collapse;font-size:12px;">' + r.lines.map(function(l){ return '<tr style="border-top:1px solid #f1f5f9;"><td style="padding:6px 12px;vertical-align:top;width:22%;"><b>' + esc(l.label) + '</b></td><td style="padding:6px 8px;vertical-align:top;word-break:break-word;"><div>' + esc(l.why) + '</div><div style="font-size:11px;color:#422006;font-family:Georgia,serif;">Why: ' + esc(l.words) + '</div></td><td style="padding:6px 12px;text-align:right;vertical-align:top;white-space:nowrap;font-weight:700;' + (l.amount < 0 ? 'color:#b91c1c;' : '') + '">' + esc(P.money(l.amount)) + '</td></tr>'; }).join('')
      + (r.lines.length ? '' : '<tr><td style="padding:6px 12px;color:#94a3b8;">No contract pay in this period.</td></tr>') + '</table>';
    if (r.pending.length) h += '<div style="padding:6px 12px;border-top:1px solid #f1f5f9;font-size:12px;"><b>⏳ Earned, not payable yet</b>' + r.pending.map(function(p){ return '<div style="margin-top:2px;">' + (p.amount != null ? esc(P.money(p.amount)) + ' — ' : '') + esc(p.trigger) + '</div>'; }).join('') + '</div>';
    if (r.notes.length) h += '<div style="padding:6px 12px;border-top:1px solid #f1f5f9;font-size:12px;color:#92400e;"><b>Could not figure:</b>' + r.notes.map(function(n){ return '<div>' + esc(n) + '</div>'; }).join('') + '</div>';
    if ((r.info || []).length) h += '<div style="padding:6px 12px;border-top:1px solid #f1f5f9;font-size:12px;color:#334155;"><b>ℹ Monthly items</b>' + r.info.map(function(n){ return '<div>' + esc(n) + '</div>'; }).join('') + '</div>';
    if (r.drawBalance) h += '<div style="padding:6px 12px;font-size:12px;">Draw still owed back after this check: ' + esc(P.money(r.drawBalance)) + '</div>';
    h += adpHtml(x.adp);
    var n = x.needs, inputs = [];
    if (n.miles) inputs.push(['miles', 'Miles', m.miles]); if (n.nights) inputs.push(['nights', 'Nights away', m.nights]); if (n.units) inputs.push(['units', (n.unitKind || 'Units') + ' done', m.units]);
    if (n.metric) inputs.push(['metric', n.metricName || 'Bonus target result', m.metric]); if (n.draw) inputs.push(['drawBalance', 'Draw owed back before this check', m.drawBalance]);
    if (inputs.length) h += '<div style="padding:6px 12px 10px;border-top:1px solid #f1f5f9;display:flex;gap:8px;flex-wrap:wrap;align-items:end;font-size:11px;">' + inputs.map(function(i){ return '<label style="' + CSS.sub + '">' + esc(i[1]) + '<br><input data-pcrun-in="' + esc(i[0]) + '" data-pid="' + esc(x.pid) + '" data-kind="' + esc(n.unitKind || '') + '" data-metric="' + esc(n.metricName || '') + '" inputmode="decimal" value="' + esc(i[2] == null ? '' : i[2]) + '" style="' + CSS.inp + 'width:90px;"></label>'; }).join('') + '<span style="' + CSS.sub + '">(not stored — for this check only)</span></div>';
    h += '</div>';
  });
  out.innerHTML = h + tbaHtml(tbaList) + '</div>';
  function tbaPost(body){ var m = out.querySelector('[data-pctba-msg]'); if (m) m.textContent = 'Saving…';
    api('POST', '', Object.assign({ action: 'tba' }, body)).then(function(r){ if (r && r.ok) { RUN.tba = RUN.tba || {}; RUN.tba[r.job] = r.tba; build(out, ctx, RUN.people || {}); } else if (m) m.textContent = '⚠ ' + ((r && r.error) || 'Not saved'); }); }
  if (isAdmin()) {
    Array.prototype.forEach.call(out.querySelectorAll('[data-pctba-assign]'), function(b){ b.onclick = function(){ var j = b.getAttribute('data-pctba-assign'), sel = out.querySelector('[data-pctba-person="' + j + '"]'), pid = sel && sel.value;
      if (!pid) { var m = out.querySelector('[data-pctba-msg]'); if (m) m.textContent = 'Pick the person first.'; return; }
      tbaPost({ job: j, jobName: b.getAttribute('data-name'), decision: 'assign', person: pid, personName: sel.options[sel.selectedIndex].text }); }; });
    Array.prototype.forEach.call(out.querySelectorAll('[data-pctba-skip]'), function(b){ b.onclick = function(){ tbaPost({ job: b.getAttribute('data-pctba-skip'), jobName: b.getAttribute('data-name'), decision: 'skip' }); }; });
    Array.prototype.forEach.call(out.querySelectorAll('[data-pctba-clear]'), function(b){ b.onclick = function(){ tbaPost({ job: b.getAttribute('data-pctba-clear'), decision: 'clear' }); }; });
  }
  Array.prototype.forEach.call(out.querySelectorAll('[data-pcrun-in]'), function(i){ i.onchange = function(){
    var pid = i.getAttribute('data-pid'), m = RUN.manual[pid] = RUN.manual[pid] || {}, k = i.getAttribute('data-pcrun-in'), v = s(i.value);
    m[k] = v === '' ? undefined : num(v); if (k === 'units') m.unitKind = i.getAttribute('data-kind'); if (k === 'metric') m.metricName = i.getAttribute('data-metric');
    build(out, ctx, RUN.people || {});
  }; });
}
W._gcPayContract = { mount: mount, runMount: runMount, _st: ST, _run: RUN, rolesOf: rolesOf, jobOf: jobOf, canSee: canSee, isAdmin: isAdmin };
})();
</script>
