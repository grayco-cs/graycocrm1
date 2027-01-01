/* ============================================================================
   GrayCo — 🛡 GC PAPERWORK STRIP ON THE JOB PAGE (patch GCDOCS, owner 12/14).   /gcdocs.js
   Loaded at the end of index.html (tools/patch_GCDOCS.py, which also puts the empty [data-gcdocs-pid] slot under the job's money tiles).
   The server does the work (netlify/functions/_lib/gcdocs.js, gc-docs.js): when a GC customer's job is approved, or any customer's
   proposal is approved / signed → a COI request to OUR insurance agent, GrayCo's W-9 in that customer's portal, a schedule of values
   draft on ✅ Approvals. This strip shows where each one stands, with buttons:
     COI   requested / received / waiting (no agent e-mail, no holder address) · "Request again" · what the contract asks for (ticks)
     W-9   posted / waiting (details / signature) · "Make again" · Open (admin / office: it carries the tax ID) · ✍ Sign (admins)
     A homeowner's job (patch HOMEPAPERS): the W-9 and two small buttons, ＋ Add COI · ＋ Add schedule of values; they are made when someone asks.
     SOV   draft ⚠ / approved & posted / not needed (💵 pay on completion: offered anyway, one line) · Review (lines a person may correct — never filled by the CRM) · Rebuild from estimate ·
           Approve in ✅ Approvals · 🏗 Pay apps
   Staff only, by role (admin / office / PM / estimator; the server checks again). No timers, no pop-up dialogs; nothing here contacts
   a customer. Console: _gcGcDocs.state()
   ========================================================================== */
(function (W, D) {
'use strict';
if (!W || !D || W._gcGcDocs) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ var x = Math.round((parseFloat(v) || 0) * 100) / 100; return (x < 0 ? '−$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function day(v){ var t = s(v).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return ''; var d = new Date(t + 'T12:00:00Z'); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); }
function warn(e){ try { console.warn('[GC gcdocs]', e && e.message || e); } catch (x) {} }
function toast(m){ try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {} var t = D.createElement('div'); t.setAttribute('role', 'status'); t.setAttribute('data-gc-keep', '1'); t.textContent = m;
  t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483600;background:#1f2937;color:#fff;padding:10px 16px;border-radius:10px;font:14px/1.4 Inter,Arial,sans-serif;max-width:calc(100vw - 32px)'; D.body.appendChild(t); later(function(){ t.remove(); }, 5000); }
function token(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.access_token) return x.access_token; } catch (e) {} try { return (JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) { return ''; } }
function api(body){
  return W.fetch('/.netlify/functions/gc-docs', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'HTTP ' + r.status }; }); }, function(){ return { ok: false, error: 'Cannot reach the server — check the connection.' }; });
}
/* who: roles only */
function role(){ try { if (W._gcRP && typeof W._gcRP.role === 'function') { var r = s(W._gcRP.role()); if (r) return r; } } catch (e) {} try { var m = W._gcMeNow || (typeof W._gcMeUser === 'function' ? W._gcMeUser() : null); return s(m && m.role); } catch (e) { return ''; } }
function crew(){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {} return /admin|office|owner|project manager|\bpm\b|\bapm\b|estimat|superintendent/i.test(role()); }

var S = { st: {}, busy: {}, open: {}, edit: {}, msg: {}, loads: 0, auto: {} };

function css(){
  if (D.getElementById('gcgd-css')) return;
  var st = D.createElement('style'); st.id = 'gcgd-css';
  st.textContent = [
    '.gcgd{width:100%;box-sizing:border-box;border:1px solid #e5e7eb;border-left:4px solid #d4a017;border-radius:10px;background:#fff;padding:8px 10px;margin:0 0 10px;font:13px/1.4 Inter,system-ui,Arial,sans-serif;color:#1f2937}',
    '.gcgd .hd{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center}.gcgd .tt{font-weight:800;font-size:13px;margin-right:4px}',
    '.gcgd .chip{display:inline-flex;gap:4px;align-items:center;border-radius:999px;padding:3px 9px;font-size:12px;font-weight:700;background:#f3f4f6;color:#374151;border:1px solid #e5e7eb;cursor:pointer;font-family:inherit}',
    '.gcgd .chip.ok{background:#ecfdf5;color:#065f46;border-color:#a7f3d0}.gcgd .chip.wait{background:#fffbeb;color:#92400e;border-color:#fcd34d}.gcgd .chip.bad{background:#fef2f2;color:#991b1b;border-color:#fecaca}',
    '.gcgd .b{border:1px solid #d1d5db;background:#fff;border-radius:8px;padding:5px 10px;font:inherit;font-weight:700;font-size:12px;cursor:pointer;min-height:30px;color:#1f2937}',
    '.gcgd .b.go{background:#16a34a;border-color:#16a34a;color:#fff}.gcgd .b.gold{background:#d4a017;border-color:#b8890f;color:#1f2937}.gcgd .b[disabled]{opacity:.55;cursor:default}',
    '.gcgd .pn{border-top:1px dashed #e5e7eb;margin-top:8px;padding-top:8px}.gcgd .mut{color:#6b7280;font-size:12px}.gcgd .row{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:4px 0}',
    '.gcgd .wr{color:#b45309;font-weight:700}.gcgd .tw{overflow-x:auto;max-width:100%}.gcgd table{border-collapse:collapse;width:100%;font-size:12.5px}.gcgd td,.gcgd th{padding:4px 6px;border-bottom:1px solid #f1f5f9;text-align:left;vertical-align:top}.gcgd td.n,.gcgd th.n{text-align:right;white-space:nowrap}',
    '.gcgd input[type=text]{font:inherit;font-size:12.5px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;width:100%;box-sizing:border-box;min-width:0}.gcgd input.v{max-width:120px;text-align:right}',
    '.gcgd label{display:inline-flex;gap:4px;align-items:center}.gcgd .msg{font-size:12px;margin-top:4px}.gcgd canvas{border:1px dashed #9ca3af;border-radius:8px;background:#fafafa;width:100%;max-width:420px;height:auto;touch-action:none;display:block}',
    '@media (max-width:600px){.gcgd .hd .chip{font-size:11.5px}.gcgd .tt{width:100%}}'
  ].join('\n');
  D.head.appendChild(st);
}

/* ── the chips ── */
function coiChip(r){
  var c = r && r.coi; if (!c) return ['COI — not started', ''];
  if (c.state === 'received') return ['COI ✓ received ' + day(c.receivedAt), 'ok'];
  if (c.state === 'requested') return ['COI requested ' + day(c.at) + (c.reminded ? ' · not back yet' : ''), c.reminded ? 'wait' : ''];
  if (c.state === 'need_agent') return ['COI waiting — add the insurance agent e-mail', 'wait'];
  if (c.state === 'need_holder') return ['COI waiting — customer ' + arr(c.missing).join(' / '), 'wait'];
  return ['COI did not go out', 'bad'];
}
function w9Chip(r){
  var w = r && r.w9; if (!w) return ['W-9 — not started', ''];
  if (w.state === 'posted') return ['W-9 ✓ posted ' + day(w.at), 'ok'];
  if (w.state === 'need_signature') return ['W-9 waiting — signature', 'wait'];
  if (w.state === 'need_info') return ['W-9 waiting — company details', 'wait'];
  return ['W-9 not made', 'bad'];
}
function sovChip(r){
  var v = r && r.sov; if (!v) return ['SOV — not started', ''];
  if (v.state === 'posted') return ['SOV ✓ approved & posted ' + day(v.approvedAt), 'ok'];
  if (v.state === 'skipped') return ['SOV — not needed (pay on completion)', ''];
  if (v.state === 'draft') return ['SOV draft' + (arr(v.warn).length ? ' ⚠ ' + arr(v.warn).length : ' — ready to approve'), arr(v.warn).length ? 'wait' : ''];
  return ['SOV not made', 'bad'];
}
function chip(k, x){ return '<button type="button" class="chip ' + x[1] + '" data-gd="tog" data-k="' + k + '" aria-expanded="false">' + esc(x[0]) + '</button>'; }

function payOk(pid){ try { return !!(W._gcPayApps && W._gcPayApps.show(pid)); } catch (e) { return false; } }   /* patch PAYAPPINV: a schedule of values goes with pay applications, only on a commercial job */
function html(pid){
  var st = S.st[pid]; if (!st) return '<div class="gcgd" data-gcgd-box><span class="tt">🛡 GC paperwork</span><span class="mut">loading…</span></div>';
  if (st.error) return '<div class="gcgd" data-gcgd-box><span class="tt">🛡 GC paperwork</span><span class="mut">' + esc(st.error) + '</span></div>';
  var r = st.rec, started = !!(r && r.started), busy = !!S.busy[pid], dis = busy ? ' disabled' : '', h = '<div class="gcgd" data-gcgd-box data-gcgd-state="' + (started ? 'started' : 'idle') + '">';
  h += '<div class="hd"><span class="tt">🛡 GC paperwork</span>';
  if (!started) {
    h += '<span class="mut">' + (r && r.baseline ? 'This job was already approved before the CRM did this by itself.' : st.qualifies ? 'Starting…' : st.gc ? 'Starts by itself when the job is Approved (or the proposal is signed).' : 'Starts by itself when the proposal is approved / signed.') + '</span>';
    h += '<button type="button" class="b gold" data-gd="start"' + dis + '>Start now — ' + (st.home ? 'W-9' : payOk(pid) ? 'COI request, W-9, schedule of values' : 'COI request, W-9') + '</button></div>';
  } else {
    var ask = function(x){ return !!(x && x.state === 'skipped' && x.home); }, add = function(k, w){ return '<button type="button" class="b" data-gd="retry" data-step="' + k + '"' + dis + '>＋ Add ' + w + '</button>'; };   /* patch HOMEPAPERS */
    h += (ask(r.coi) ? '' : chip('coi', coiChip(r))) + chip('w9', w9Chip(r)) + (ask(r.sov) || !payOk(pid) ? '' : chip('sov', sovChip(r))) + (ask(r.coi) ? add('coi', 'COI') : '') + (ask(r.sov) && payOk(pid) ? add('sov', 'schedule of values') : '') + '</div>';
    var k = S.open[pid];
    if (k === 'coi') h += coiPanel(pid, st, r, dis);
    if (k === 'w9') h += w9Panel(pid, st, r, dis);
    if (k === 'sov' && payOk(pid)) h += sovPanel(pid, st, r, dis);
  }
  if (S.msg[pid]) h += '<div class="msg" data-gcgd-msg style="color:' + (S.msg[pid].bad ? '#991b1b' : '#065f46') + '">' + esc(S.msg[pid].t) + '</div>';
  return h + '</div>';
}
function coiPanel(pid, st, r, dis){
  var c = r.coi || {}, q = r.coiRequire || c.wording || {}, h = '<div class="pn" data-gcgd-panel="coi">';
  if (c.holder) h += '<div class="row"><span><b>Certificate holder:</b> ' + esc(c.holder.name) + (c.holder.address ? ' — ' + esc(c.holder.address) : '') + '</span></div>';
  if (c.reqId) h += '<div class="mut">Request [' + esc(c.reqId) + '] to our insurance agent only (never the customer). When the agent replies with the PDF it is filed on the job and posted to this customer’s portal.</div>';
  if (c.state === 'need_agent') h += '<div class="wr">No insurance agent e-mail — ⚙ Admin settings → 🛡 Insurance. Then “Request again”.</div>';
  if (c.state === 'need_holder') h += '<div class="wr">Add the customer’s ' + esc(arr(c.missing).join(' and ')) + ' on the customer record, then “Request again”.</div>';
  h += '<div class="row"><span class="mut">The contract asks for (only tick what the contract says):</span>'
    + ['ai:Additional insured', 'waiver:Waiver of subrogation', 'pnc:Primary & non-contributory'].map(function(x){ var p = x.split(':'); return '<label><input type="checkbox" data-gd-req="' + p[0] + '"' + (q[p[0]] ? ' checked' : '') + '> ' + esc(p[1]) + '</label>'; }).join('') + '</div>';
  h += '<div class="row"><button type="button" class="b" data-gd="reqsave"' + dis + '>Save ticks</button><button type="button" class="b" data-gd="retry" data-step="coi"' + dis + '>Request again</button>'
    + (c.state === 'received' && c.files ? '<button type="button" class="b" data-gd="open" data-id="gcd_coi0"' + dis + '>Open COI</button>' : '') + '</div>';
  return h + '</div>';
}
function w9Panel(pid, st, r, dis){
  var w = r.w9 || {}, h = '<div class="pn" data-gcgd-panel="w9">';
  h += '<div class="mut">GrayCo’s W-9 is made from the company tax profile kept on the server. It is posted only in this job’s portal (this customer and GrayCo staff).</div>';
  if (w.state === 'need_info') h += '<div class="wr">Company details are missing — 📄 Company documents → W-9 (admin / office), then “Make again”.</div>';
  if (w.state === 'need_signature') h += '<div class="wr">GrayCo’s signature is not saved yet' + (st.canSign ? ' — sign below once.' : ' — an admin signs it once here.') + '</div>';
  h += '<div class="row"><button type="button" class="b" data-gd="retry" data-step="w9"' + dis + '>Make again</button>' + (w.state === 'posted' && st.canW9 ? '<button type="button" class="b" data-gd="open" data-id="gcd_w9"' + dis + '>Open W-9</button>' : '') + (st.canSign ? '<button type="button" class="b" data-gd="sign"' + dis + '>✍ Sign GrayCo’s W-9</button>' : '') + '</div>';
  if (S.edit[pid + ':sign']) h += '<div data-gcgd-pad></div><div class="row"><button type="button" class="b go" data-gd="signsave"' + dis + '>Save signature</button><button type="button" class="b" data-gd="signclear">Clear</button><button type="button" class="b" data-gd="signx">Cancel</button></div>';
  return h + '</div>';
}
function sovPanel(pid, st, r, dis){
  var v = r.sov || {}, posted = v.state === 'posted', ed = S.edit[pid] || null, lines = ed || arr(v.lines), h = '<div class="pn" data-gcgd-panel="sov">';
  if (v.state === 'skipped' && !ed) return h + '<div class="mut">💵 Pay on completion — one final invoice when the job is complete, so no schedule of values is needed. If this customer asks for one anyway:</div><div class="row"><button type="button" class="b" data-gd="retry" data-step="sov"' + dis + '>Make a one-line schedule of values anyway</button></div></div>';
  h += '<div class="mut">' + (v.estName ? 'From estimate ' + esc(v.estName) + '. ' : '') + 'One line per scope section with its estimate total (GrayCo’s own prices). Contract ' + (v.contract > 0 ? money(v.contract) : '<b class="wr">enter value</b>') + (v.contractFrom ? ' (' + esc(v.contractFrom) + ')' : '') + ' · retainage ' + esc(String(v.retainagePct || 0)) + ' % (' + esc(v.retainageFrom || 'billing methods') + ')</div>';
  h += '<div class="tw"><table data-gcgd-sov><thead><tr><th>#</th><th>Scope section</th><th class="n">Scheduled value</th></tr></thead><tbody>';
  lines.forEach(function(l, i){
    h += '<tr><td>' + (i + 1) + '</td><td>' + (ed ? '<input type="text" data-gd-d="' + i + '" value="' + esc(l.desc) + '" maxlength="120" aria-label="Scope section">' : esc(l.desc) + (l.warn ? '<div class="wr">⚠ ' + esc(l.warn) + '</div>' : '')) + '</td><td class="n">'
      + (ed ? '<input type="text" class="v" inputmode="decimal" data-gd-v="' + i + '" value="' + (l.value == null ? '' : esc(String(l.value))) + '" placeholder="enter value" aria-label="Scheduled value">' : (l.value == null ? '<span class="wr">enter value</span>' : money(l.value))) + '</td></tr>';
  });
  var tot = lines.reduce(function(t, l){ return t + (l.value == null || l.value === '' ? 0 : Math.round(parseFloat(l.value) * 100) || 0); }, 0) / 100;
  h += '<tr><td></td><td><b>Total</b></td><td class="n"><b data-gcgd-total>' + money(tot) + '</b></td></tr></tbody></table></div>';
  if (!posted && arr(v.warn).length && !ed) h += '<div class="wr" data-gcgd-warn>⚠ ' + arr(v.warn).map(esc).join('<br>⚠ ') + '</div>';
  if (!posted && !arr(v.warn).length && !ed) h += '<div style="color:#065f46;font-weight:700">✓ The lines add up to the contract exactly.</div>';
  h += '<div class="row">';
  if (posted) h += '<span class="mut">Approved' + (v.approvedBy ? ' by ' + esc(v.approvedBy) : '') + ' — posted to the customer’s portal; pay apps bill from it.</span><button type="button" class="b" data-gd="open" data-id="gcd_sov"' + dis + '>Open SOV</button><button type="button" class="b" data-gd="payapps">🏗 Pay apps</button>';
  else if (ed) h += '<button type="button" class="b go" data-gd="sovsave"' + dis + '>Save draft</button><button type="button" class="b" data-gd="sovadd">＋ Line</button><button type="button" class="b" data-gd="sovx">Cancel</button>';
  else h += '<button type="button" class="b" data-gd="sovedit"' + dis + '>Correct lines</button><button type="button" class="b" data-gd="retry" data-step="sov"' + dis + '>Rebuild from estimate</button><button type="button" class="b gold" data-gd="inbox">Approve in ✅ Approvals</button>';
  h += '</div><div class="mut">Never shown to the customer before it is approved. The CRM never adds a line to make the total match.</div>';
  return h + '</div>';
}

/* ── signature pad (strokes in 0–1 units) ── */
var PAD = null;
function mountPad(box){
  var slot = box.querySelector('[data-gcgd-pad]'); if (!slot || slot.firstChild) return;
  var cv = D.createElement('canvas'); cv.width = 600; cv.height = 120; cv.setAttribute('aria-label', 'Sign here'); slot.appendChild(cv);
  var ctx = cv.getContext('2d'), strokes = [], cur = null;
  function pt(e){ var r = cv.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 600))), Math.max(0, Math.min(1, (e.clientY - r.top) / (r.height || 120)))]; }
  function draw(){ ctx.clearRect(0, 0, 600, 120); ctx.strokeStyle = '#111827'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; strokes.forEach(function(st){ ctx.beginPath(); st.forEach(function(p, i){ var x = p[0] * 600, y = p[1] * 120; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke(); }); }
  cv.addEventListener('pointerdown', function(e){ e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} cur = [pt(e)]; strokes.push(cur); draw(); });
  cv.addEventListener('pointermove', function(e){ if (!cur || cur.length > 390) return; e.preventDefault(); cur.push(pt(e)); draw(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function(n){ cv.addEventListener(n, function(){ cur = null; }); });
  PAD = { strokes: function(){ return strokes.filter(function(x){ return x.length > 1; }); }, clear: function(){ strokes = []; draw(); } };
}

/* ── paint / load ── */
function paint(){
  if (!crew()) return;
  css();
  Array.prototype.forEach.call(D.querySelectorAll('[data-gcgd-box]'), function(x){ if (!x.closest('[data-gcdocs-pid]')) x.remove(); });   /* patch JOBCALM: never on another page */
  Array.prototype.forEach.call(D.querySelectorAll('[data-gcdocs-pid]'), function(sp){
    var pid = s(sp.getAttribute('data-gcdocs-pid')); if (!pid) return;
    if (!S.st[pid] && !S.busy['load:' + pid]) load(pid);
    var st = S.st[pid];
    if (!st || st.error) { sp.style.display = 'none'; return; }   /* patch JOBCALM: nothing until it is known to be a GC job */
    var show = (st.rec && (st.rec.started || st.rec.baseline)) || st.qualifies || st.gc;
    if (st && !show) { sp.style.display = 'none'; return; }
    var sig = JSON.stringify([st, S.open[pid], S.edit[pid] ? 1 : 0, S.edit[pid + ':sign'] ? 1 : 0, S.busy[pid] ? 1 : 0, S.msg[pid]]);
    if (sp.__gdsig === sig && sp.firstChild) return; sp.__gdsig = sig;
    sp.style.display = 'block'; sp.style.width = '100%';
    sp.innerHTML = html(pid);
    if (S.edit[pid + ':sign']) mountPad(sp);
    sp.onclick = function(ev){ onClick(ev, sp, pid); };
    Array.prototype.forEach.call(sp.querySelectorAll('[data-gd="tog"]'), function(b){ b.setAttribute('aria-expanded', S.open[pid] === b.getAttribute('data-k') ? 'true' : 'false'); });
  });
}
function load(pid){
  S.busy['load:' + pid] = 1; S.loads++;
  return api({ op: 'state', pid: pid }).then(function(r){
    delete S.busy['load:' + pid];
    S.st[pid] = r && r.ok ? r : { error: (r && r.error) || 'Could not load.' };
    /* a job that qualifies now and is not on the list yet → start it (the server checks the rules and the once-per-job list again) */
    if (r && r.ok && r.live && r.qualifies && !r.rec && !S.auto[pid]) { S.auto[pid] = 1; act(pid, 'start', {}, true); }
    paint();
  });
}
function act(pid, op, extra, quiet){
  S.busy[pid] = 1; delete S.msg[pid]; paint();
  return api(Object.assign({ op: op, pid: pid }, extra || {})).then(function(r){
    delete S.busy[pid];
    if (!r || !r.ok) S.msg[pid] = { t: (r && r.error) || 'Did not work — try again.', bad: true };
    else if (!quiet) S.msg[pid] = { t: op === 'start' ? (r.already ? 'Already started.' : (S.st[pid] && S.st[pid].home ? '✓ Started — W-9.' : payOk(pid) ? '✓ Started — COI request, W-9 and schedule of values draft.' : '✓ Started — COI request and W-9.')) : op === 'retry' ? '✓ Done.' : op === 'sov_edit' ? '✓ Draft saved.' : op === 'require' ? '✓ Saved — the next COI request uses it.' : op === 'w9sign' ? '✓ Signature saved — tap “Make again”.' : '✓ Done.' };
    return load(pid).then(function(){ return r; });
  });
}
function readEdit(sp, pid){
  var ed = S.edit[pid]; if (!ed) return null;
  ed.forEach(function(l, i){ var d = sp.querySelector('[data-gd-d="' + i + '"]'), v = sp.querySelector('[data-gd-v="' + i + '"]'); if (d) l.desc = s(d.value); if (v) l.value = s(v.value) === '' ? null : s(v.value).replace(/[$,\s]/g, ''); });
  return ed;
}
function onClick(ev, sp, pid){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-gd]') : null; if (!b || b.disabled) return;
  ev.preventDefault(); ev.stopPropagation();
  var a = b.getAttribute('data-gd'), st = S.st[pid] || {}, r = st.rec || {};
  if (a === 'tog') { var k = b.getAttribute('data-k'); S.open[pid] = S.open[pid] === k ? '' : k; return paint(); }
  if (a === 'start') return act(pid, 'start');
  if (a === 'retry') return act(pid, 'retry', { step: b.getAttribute('data-step') });
  if (a === 'reqsave') { var q = {}; ['ai', 'waiver', 'pnc'].forEach(function(k){ var c = sp.querySelector('[data-gd-req="' + k + '"]'); q[k] = !!(c && c.checked); }); return act(pid, 'require', q); }
  if (a === 'open') { return api({ op: 'open', pid: pid, id: b.getAttribute('data-id') }).then(function(x){ if (x && x.ok && x.url) { try { W.open(x.url, '_blank', 'noopener'); } catch (e) { location.href = x.url; } } else toast((x && x.error) || 'Could not open it.'); }); }
  if (a === 'sign') { S.edit[pid + ':sign'] = 1; return paint(); }
  if (a === 'signx') { delete S.edit[pid + ':sign']; return paint(); }
  if (a === 'signclear') { if (PAD) PAD.clear(); return; }
  if (a === 'signsave') { var strokes = PAD ? PAD.strokes() : []; if (!strokes.length) { S.msg[pid] = { t: 'Sign in the box first.', bad: true }; return paint(); } delete S.edit[pid + ':sign']; return api({ op: 'w9sign', pid: pid, strokes: strokes }).then(function(x){ S.msg[pid] = x && x.ok ? { t: '✓ Signature saved — tap “Make again”.' } : { t: (x && x.error) || 'Not saved.', bad: true }; paint(); }); }
  if (a === 'sovedit') { S.edit[pid] = arr(r.sov && r.sov.lines).map(function(l){ return { desc: l.desc, value: l.value }; }); if (!S.edit[pid].length) S.edit[pid].push({ desc: '', value: null }); return paint(); }
  if (a === 'sovadd') { readEdit(sp, pid); S.edit[pid].push({ desc: '', value: null }); return paint(); }
  if (a === 'sovx') { delete S.edit[pid]; return paint(); }
  if (a === 'sovsave') { var lines = readEdit(sp, pid).filter(function(l){ return s(l.desc); }); delete S.edit[pid]; return act(pid, 'sov_edit', { lines: lines }); }
  if (a === 'inbox') { try { if (W._gcInbox && typeof W._gcInbox.open === 'function') { W._gcInbox.open('', { job: { pid: pid, ids: [s(r.sov && r.sov.cardId)], keys: [] } }); return; } } catch (e) { warn(e); } try { location.hash = '#apx=mine'; } catch (e) {} return; }
  if (a === 'payapps') { try { if (W._gcA8 && W._gcA8.payApp && W._gcA8.payApp.open) return W._gcA8.payApp.open(pid); if (W._gcBillMethods && W._gcBillMethods.open) return W._gcBillMethods.open(pid); } catch (e) { warn(e); } toast('Open the job → 🧰 Job tools → 💳 Billing → 🏗 Pay apps.'); }
}

var pend = false;
function soon(){ if (pend) return; pend = true; later(function(){ pend = false; try { paint(); } catch (e) { warn(e); } }, 200); }
try { new MutationObserver(function(muts){ for (var i = 0; i < muts.length; i++) { var t = muts[i].target; if (t && t.closest && t.closest('[data-gcdocs-pid]')) continue; soon(); return; } }).observe(D.body || D.documentElement, { childList: true, subtree: true }); } catch (e) {}
later(paint, 400);

W._gcGcDocs = { paint: paint, load: load, html: html, chips: { coi: coiChip, w9: w9Chip, sov: sovChip }, state: function(){ return { jobs: Object.keys(S.st), loads: S.loads, open: S.open }; }, _S: S };
try { console.log('[GC] 🛡 GC paperwork strip (patch GCDOCS) — _gcGcDocs.state()'); } catch (e) {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
