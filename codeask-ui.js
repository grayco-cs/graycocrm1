/* codeask-ui.js — patch ELECCALC (__GC_PATCH_CODEASK__): 📘 Ask a code / construction question, the code profiles editor, job reminders.
   Owner 12/15: "If I have a question on framing or electrical code I should get answers for it in my CRM." / "Plumbing and HVAC too" /
   "All these can be asked in my search bar up top" / "OSHA too" / "mitigation, commercial, concrete, framing, whatever".
   • Opens from: the top search bar (a question-shaped search → "📘 Ask: …" first, normal results still shown), the job page (📘 Code question
     beside Documents), the Estimate Builder (⚡ Electrical card / calculator).
   • The topic (trade) is guessed from the question and can be changed; the place is the open job (city → county → state), else
     "Which job or city?" (default: GrayCo's home county). The server (netlify/functions/code-ask.js) adds the job's code profile to the prompt.
   • Every answer shows its fixed lines: "model code — confirm with <place> inspector", "not legal advice", "safety program", "manufacturer".
   • Per-job Q&A history (kept on the server, archived — never deleted). Admins: ⚙ Code profiles (confirm editions / amendments / law with
     a source + verified date; owner setup questions; edition watch; change log).
   Who: admins, estimators, PMs / APMs, the office — by role (window._gcElecCanUse), never by name; subs / customers never.
   No alert / confirm / prompt; no timer reaches the cloud; nothing is sent until "Ask" is pressed. */
(function(W, D){
'use strict';
if (!W || !D || W._gcCodeAsk) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function CP(){ return W.GCCodeProfiles; }
var FN = '/.netlify/functions/code-ask';
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function canUse(){ try { return typeof W._gcElecCanUse === 'function' ? !!W._gcElecCanUse() : isAdmin(); } catch (e) { return false; } }
function hdr(){ var h = { 'Content-Type': 'application/json' }; try { var t = W.__GC_AUTH__ && W.__GC_AUTH__.token && W.__GC_AUTH__.token(); if (t) h.Authorization = 'Bearer ' + t; } catch (e) {} return h; }
function api(qs, body){ return W.fetch(FN + (qs || ''), body ? { method: 'POST', headers: hdr(), body: JSON.stringify(body) } : { headers: hdr(), cache: 'no-store' }).then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'answer ' + r.status }; }).then(function(j){ if (!r.ok && j && j.ok !== false) j.ok = false; return j || { ok: false }; }); }, function(){ return { ok: false, error: 'Could not reach the server — try again.' }; }); }
function projects(){ return arr(W._crm && W._crm.projects).filter(function(p){ return p && p.id && !p.deleted; }); }
function proj(pid){ return projects().filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
function openJob(){ try { var op = W._gcOpenProject; if (op && op.id) return op; var pid = s(W._gcOpenPid); return pid ? proj(pid) : null; } catch (e) { return null; } }
function jobFields(p){ return p ? { pid: s(p.id), name: s(p.name), address: s(p.address || p.addr), city: s(p.city), county: s(p.county), state: s(p.state), type: s(p.type || p.jobType), permitDate: s(p.permitDate || p.permit_date), contract: +(p.contract || p.contractAmount || 0) || 0, startDate: s(p.startDate || p.start) } : null; }

var ST = { q: '', trade: '', tradeAuto: true, pid: '', job: null, layerId: '', busy: false, ans: null, err: '', hist: null, store: null, admin: false };

function css(){
  if (D.getElementById('gc-ca-css')) return;
  var st = D.createElement('style'); st.id = 'gc-ca-css';
  st.textContent = [
    '#gc-ca{position:fixed;inset:0;z-index:100060;background:rgba(20,20,20,.35);display:flex;justify-content:flex-end;font:14px/1.45 -apple-system,BlinkMacSystemFont,Segoe UI,Inter,Arial,sans-serif;color:#1f2328}',
    '#gc-ca *{box-sizing:border-box}#gc-ca .ca-p{background:#fff;width:min(620px,100%);height:100%;overflow:auto;padding:14px 16px 60px;border-left:3px solid #e67e22}',
    '#gc-ca h2{font-size:17px;margin:0 0 10px;display:flex;align-items:center;gap:8px}#gc-ca h2 span{flex:1}',
    '#gc-ca textarea,#gc-ca select,#gc-ca input{width:100%;min-height:40px;padding:8px;border:1px solid #d0d7de;border-radius:8px;font:inherit;background:#fff;color:#1f2328}',
    '#gc-ca textarea{min-height:84px}#gc-ca label{display:block;font-size:12px;color:#57606a;margin:8px 0 3px}',
    '#gc-ca .ca-btn{min-height:42px;padding:8px 14px;border-radius:8px;border:1px solid #d6d0c4;background:#fff;font-weight:700;cursor:pointer;color:#1f2328}#gc-ca .ca-pri{background:#e67e22;border-color:#e67e22;color:#fff}',
    '#gc-ca .ca-box{border:1px solid #eee5d8;background:#fffdf9;border-radius:10px;padding:10px;margin-top:10px}#gc-ca .ca-line{font-size:12.5px;color:#9a3412;margin-top:4px;font-weight:700}',
    '#gc-ca .ca-note{font-size:12px;color:#57606a}#gc-ca .ca-cite{font-size:12.5px;margin:3px 0}#gc-ca a{color:#9a4a0b}#gc-ca .ca-err{color:#991b1b;margin-top:8px}',
    '#gc-ca .ca-ans{white-space:pre-wrap}#gc-ca details summary{cursor:pointer;font-weight:700;color:#7f4513;min-height:30px}',
    '[data-ca-jobbtn]{margin-left:8px;padding:4px 10px;border-radius:999px;border:1px solid #e3c9a8;background:#fff7ed;color:#7f4513;font:700 12px Arial,sans-serif;cursor:pointer;min-height:30px}'
  ].join('');
  D.head.appendChild(st);
}
function tradeOpts(){ return CP() ? CP().tradeList() : [{ key: 'general', label: 'General construction' }]; }
function profile(){ var Cp = CP(); if (!Cp) return null; return Cp.resolve(ST.job || {}, ST.store || {}, ST.layerId ? { layerId: ST.layerId } : {}); }
function render(){
  var el = D.getElementById('gc-ca'); if (!el) return;
  var Cp = CP(), prof = profile(), job = ST.job;
  var h = '<div class="ca-p" role="dialog" aria-label="Ask a code question"><h2><span>📘 Ask a code / construction question</span><button type="button" class="ca-btn" data-ca="close">✕</button></h2>';
  h += '<label for="ca-q">Question</label><textarea id="ca-q" data-ca-in="q" placeholder="e.g. Do I need AFCI breakers in a kitchen remodel?">' + esc(ST.q) + '</textarea>';
  h += '<label for="ca-t">Topic ' + (ST.tradeAuto ? '(guessed from the question — change it if wrong)' : '') + '</label><select id="ca-t" data-ca-in="trade">' + tradeOpts().map(function(t){ return '<option value="' + esc(t.key) + '"' + (t.key === ST.trade ? ' selected' : '') + '>' + esc(t.label) + '</option>'; }).join('') + '</select>';
  if (job && job.pid) h += '<div class="ca-note" style="margin-top:8px">Job: <b>' + esc(job.name || job.pid) + '</b> — ' + esc(prof ? prof.label : '') + ' <button type="button" class="ca-btn" data-ca="pick" style="min-height:30px;padding:3px 10px">change</button></div>';
  else {
    var opts = '<option value="">— pick —</option><optgroup label="Places">' + (Cp ? Cp.layers(ST.store || {}).filter(function(l){ return l.id !== 'fallback'; }).map(function(l){ return '<option value="L:' + esc(l.id) + '"' + (ST.layerId === l.id ? ' selected' : '') + '>' + esc(l.name + ', ' + l.state + ' (' + l.kind + ')') + '</option>'; }).join('') : '') + '</optgroup><optgroup label="Jobs">' + projects().slice(0, 300).map(function(p){ return '<option value="P:' + esc(p.id) + '">' + esc(s(p.name) + (p.address ? ' — ' + s(p.address) : '')) + '</option>'; }).join('') + '</optgroup>';
    h += '<label for="ca-w">Which job or city?</label><select id="ca-w" data-ca-in="where">' + opts + '</select>' + (prof ? '<div class="ca-note">' + esc(prof.label) + '</div>' : '');
  }
  h += '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button type="button" class="ca-btn ca-pri" data-ca="ask"' + (ST.busy ? ' disabled' : '') + '>' + (ST.busy ? 'Asking…' : 'Ask') + '</button>' + (isAdmin() ? '<button type="button" class="ca-btn" data-ca="admin">⚙ Code profiles</button>' : '') + '</div>';
  if (ST.err) h += '<div class="ca-err">' + esc(ST.err) + '</div>';
  if (ST.ans) h += ansHtml(ST.ans);
  if (job && job.pid && prof && Cp) { var rem = Cp.jobReminders(job, prof, (ST.store && ST.store.company) || {}); if (rem.length) h += '<div class="ca-box"><b>Reminders for this job</b>' + rem.map(function(r){ return '<div class="ca-cite">• ' + esc(r.text) + ' <a href="' + esc(r.source) + '" target="_blank" rel="noopener">source</a> (verified ' + esc(r.verifiedOn) + ')</div><div class="ca-line">' + esc(r.line) + '</div>'; }).join('') + '</div>'; }
  if (ST.hist && ST.hist.length) h += '<details class="ca-box"><summary>Earlier questions on this job (' + ST.hist.length + ')</summary>' + ST.hist.slice().reverse().map(function(x){ return '<div class="ca-cite"><b>' + esc(x.q) + '</b> <span class="ca-note">' + esc(s(x.at).slice(0, 10)) + ' · ' + esc(x.by) + '</span><div class="ca-ans">' + esc(x.answer) + '</div></div>'; }).join('') + '</details>';
  if (ST.admin && isAdmin()) h += adminHtml();
  h += '</div>';
  el.innerHTML = h;
}
function ansHtml(a){
  var h = '<div class="ca-box" data-ca-answer><div class="ca-note">' + esc(a.place || '') + ' · ' + esc(a.tradeLabel || '') + '</div><div class="ca-ans" style="margin-top:6px">' + esc(a.answer) + '</div>';
  if (arr(a.citations).length) h += '<div style="margin-top:8px"><b>Code references</b>' + a.citations.map(function(c){ return '<div class="ca-cite">• ' + esc([c.code, c.section].filter(Boolean).join(' ')) + (c.layer ? ' — ' + esc(c.layer) : '') + (c.confirmed ? '' : ' <span class="ca-line" style="display:inline">model code — confirm with ' + esc(a.confirmWith || 'the local') + ' inspector</span>') + (c.link ? ' <a href="' + esc(c.link) + '" target="_blank" rel="noopener">link</a>' : '') + '</div>'; }).join('') + '</div>';
  if (s(a.confirmLocal)) h += '<div class="ca-cite"><b>Confirm locally:</b> ' + esc(a.confirmLocal) + '</div>';
  if (s(a.whoToCall)) h += '<div class="ca-cite"><b>Who to call:</b> ' + esc(a.whoToCall) + '</div>';
  arr(a.lines).forEach(function(l){ h += '<div class="ca-line" data-ca-fixed>' + esc(l) + '</div>'; });
  return h + '</div>';
}
function adminHtml(){
  var Cp = CP(); if (!Cp) return '';
  var store = ST.store || Cp.emptyStore(), qs = Cp.ownerQuestions(store), watch = Cp.editionWatch(store);
  var h = '<div class="ca-box" data-ca-admin><b>⚙ Code profiles (admins)</b><div class="ca-note">A value counts only with a SOURCE link you opened and the date you verified it. Unconfirmed values stay "model code — confirm with &lt;place&gt;".</div>';
  h += '<details><summary>Owner setup questions (' + qs.length + ')</summary>' + qs.map(function(q){ return '<div class="ca-cite">• ' + esc(q.q) + (q.link ? ' — <a href="' + esc(q.link) + '" target="_blank" rel="noopener">check</a>' : '') + '<div class="ca-note">' + q.check.map(esc).join('<br>') + '</div></div>'; }).join('') + '</details>';
  if (watch.length) h += '<details open><summary>Edition watch (' + watch.length + ')</summary>' + watch.map(function(w){ return '<div class="ca-cite">• ' + esc(w.label) + '</div>'; }).join('') + '</details>';
  var L = Cp.layers(store).filter(function(l){ return l.id !== 'fallback'; });
  h += '<label>Place</label><select data-ca-set="layer">' + L.map(function(l){ return '<option value="' + esc(l.id) + '">' + esc(l.name + ', ' + l.state + ' (' + l.kind + ')') + '</option>'; }).join('') + '</select>';
  h += '<label>What</label><select data-ca-set="kind"><option value="editions">Adopted edition</option><option value="rules">Local amendment (calculator value)</option><option value="law">Contractor-law item</option></select>';
  h += '<label>Code / rule / law key</label><select data-ca-set="key">' + Object.keys(Cp.FAMILIES).map(function(f){ return '<option value="' + f + '">' + f + ' — ' + esc(Cp.FAMILIES[f].label) + '</option>'; }).join('') + Object.keys(Cp.RULES).map(function(k){ return '<option value="' + k + '">' + k + ' — ' + esc(Cp.RULES[k].label) + '</option>'; }).join('') + Cp.LAW_TOPICS.map(function(t){ return '<option value="' + t[0] + '">' + t[0] + ' — ' + esc(t[1]) + '</option>'; }).join('') + '</select>';
  h += '<label>Value (edition year, or JSON e.g. ["kitchen","bedroom"] / {"threshold":25000})</label><input data-ca-set="value"><label>Effective date</label><input type="date" data-ca-set="effective"><label>Source link (the page you opened)</label><input data-ca-set="source" placeholder="https://…"><label>Verified on</label><input type="date" data-ca-set="verifiedOn">';
  h += '<div style="margin-top:8px"><button type="button" class="ca-btn ca-pri" data-ca="setval">Save to the profile</button> <span class="ca-note" data-ca-setmsg></span></div>';
  if (arr(store.log).length) h += '<details><summary>Change log (' + store.log.length + ')</summary>' + store.log.slice(-40).reverse().map(function(x){ return '<div class="ca-note">' + esc(x.at) + ' · ' + esc(x.what) + ' · ' + esc([x.layerId, x.family || x.key, x.edition, x.effective].filter(Boolean).join(' ')) + (x.source ? ' · <a href="' + esc(x.source) + '" target="_blank" rel="noopener">source</a>' : '') + '</div>'; }).join('') + '</details>';
  return h + '</div>';
}
function loadStore(){ if (ST.store) return Promise.resolve(ST.store); if (W._gcCodeStore) { ST.store = W._gcCodeStore; return Promise.resolve(ST.store); } return api('?profiles=1').then(function(j){ ST.store = (j && j.store) || null; if (ST.store) W._gcCodeStore = ST.store; return ST.store; }); }
function loadHist(){ if (!ST.job || !ST.job.pid) { ST.hist = null; return Promise.resolve(); } return api('?history=1&pid=' + encodeURIComponent(ST.job.pid)).then(function(j){ ST.hist = j && j.ok ? arr(j.items) : null; }); }
function onInput(ev){
  var t = ev.target, k = t && t.getAttribute && t.getAttribute('data-ca-in'); if (!k) return;
  if (k === 'q') { ST.q = t.value; if (ST.tradeAuto && CP()) { var g = CP().guessTrade(ST.q); if (g !== ST.trade) { ST.trade = g; var sel = D.getElementById('ca-t'); if (sel) sel.value = g; } } return; }
  if (k === 'trade') { ST.trade = t.value; ST.tradeAuto = false; return; }
  if (k === 'where' && ev.type === 'change') { var v = t.value; if (/^P:/.test(v)) { ST.job = jobFields(proj(v.slice(2))); ST.layerId = ''; loadHist().then(render); } else { ST.job = null; ST.layerId = v.slice(2); } render(); }
}
function ask(){
  if (ST.busy) return; var q = s(ST.q); if (q.length < 4) { ST.err = 'Type the question first.'; return render(); }
  ST.busy = true; ST.err = ''; render();
  var body = { action: 'ask', question: q, trade: ST.trade || (CP() ? CP().guessTrade(q) : 'general'), pid: ST.job && ST.job.pid || '', job: ST.job || null, layerId: ST.layerId || '' };
  return api('', body).then(function(j){
    ST.busy = false;
    if (!j || !j.ok) { ST.err = (j && j.error) || 'No answer — try again.'; return render(); }
    ST.ans = j.answer; if (ST.job && ST.job.pid) { ST.hist = arr(ST.hist).concat([{ q: q, answer: j.answer.answer, at: new Date().toISOString(), by: 'you' }]); }
    render();
  });
}
function setVal(){
  var get = function(k){ var e = D.querySelector('#gc-ca [data-ca-set="' + k + '"]'); return e ? s(e.value) : ''; };
  var raw = get('value'), v = raw; try { v = JSON.parse(raw); } catch (e) {}
  var kind = get('kind'), body = { action: 'profile-set', layerId: get('layer'), kind: kind, key: get('key'), value: kind === 'editions' ? { edition: raw, effective: get('effective'), source: get('source'), verifiedOn: get('verifiedOn') } : { value: v, effective: get('effective'), source: get('source'), verifiedOn: get('verifiedOn') } };
  var m = D.querySelector('#gc-ca [data-ca-setmsg]');
  if (!body.value.source || !body.value.verifiedOn) { if (m) m.textContent = 'A source link and the verified date are required.'; return; }
  if (m) m.textContent = 'Saving…';
  api('', body).then(function(j){ if (j && j.ok) { ST.store = j.store; W._gcCodeStore = j.store; render(); var m2 = D.querySelector('#gc-ca [data-ca-setmsg]'); if (m2) m2.textContent = '✓ Saved'; } else if (m) m.textContent = 'Not saved: ' + s(j && j.error); });
}
function onClick(ev){
  if (ev.target && ev.target.id === 'gc-ca') return close();
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-ca]') : null; if (!b) return;
  var a = b.getAttribute('data-ca');
  if (a === 'close') return close();
  if (a === 'ask') return ask();
  if (a === 'pick') { ST.job = null; ST.layerId = ''; ST.hist = null; return render(); }
  if (a === 'admin') { ST.admin = !ST.admin; return render(); }
  if (a === 'setval') return setVal();
}
function open(o){
  o = o || {};
  if (!canUse()) return false;
  css();
  ST.q = s(o.q); ST.ans = null; ST.err = ''; ST.busy = false; ST.admin = false;
  ST.tradeAuto = !o.trade; ST.trade = o.trade || (CP() ? CP().guessTrade(ST.q) : 'general');
  ST.layerId = s(o.layerId);
  var j = o.job && (o.job.address || o.job.pid) ? o.job : jobFields(o.pid ? proj(o.pid) : openJob());
  ST.job = j || null;
  if (!ST.job && !ST.layerId && CP()) ST.layerId = CP().HOME_LAYER;   /* default: GrayCo's home county */
  var el = D.getElementById('gc-ca'); if (!el) { el = D.createElement('div'); el.id = 'gc-ca'; D.body.appendChild(el); el.addEventListener('input', onInput); el.addEventListener('change', onInput); el.addEventListener('click', onClick); el.addEventListener('keydown', function(ev){ if (ev.key === 'Escape') close(); }); }
  render();
  try { var qa = D.getElementById('ca-q'); if (qa && !ST.q) qa.focus(); } catch (e) {}
  loadStore().then(function(){ return loadHist(); }).then(function(){ if (D.getElementById('gc-ca')) render(); });
  return true;
}
function close(){ var el = D.getElementById('gc-ca'); if (el) el.remove(); }

/* ── the top search bar: a question-shaped search → "📘 Ask: …" first (no AI call until it is picked) ── */
function merge(hits, q){
  q = s(q); if (!q || !canUse() || !CP() || !CP().isQuestion(q)) return hits;
  var t = CP().guessTrade(q), lbl = (CP().tradeList().filter(function(x){ return x.key === t; })[0] || {}).label || 'General';
  var job = openJob();
  return [{ type: 'ask', icon: '📘', label: 'Ask: ' + q, group: '📘 Ask', detail: [lbl + (job ? ' · job: ' + s(job.name) : ' · pick the job or city next')], codeAsk: { q: q, trade: t } }].concat(arr(hits));
}
function openAsk(h){ h = h || {}; return open({ q: h.q, trade: '' }); }

/* ── the job page: "📘 Code question" beside the Documents heading (a local look at the page; no cloud) ── */
function jobBtn(){
  var hd = D.getElementById('_jobDocs'); if (!hd || hd.querySelector('[data-ca-jobbtn]')) return;
  var pid = s(W._gcOpenPid); if (!pid || !canUse()) return;
  css();
  var b = D.createElement('button'); b.type = 'button'; b.setAttribute('data-ca-jobbtn', '1'); b.textContent = '📘 Code question';
  b.title = 'Ask a code / construction question for this job\'s city / county';
  b.onclick = function(ev){ ev.stopPropagation(); open({ pid: s(W._gcOpenPid) || pid }); };
  hd.appendChild(b);
}
setInterval(function(){ try { jobBtn(); } catch (e) {} }, 2500);

W._gcCodeAsk = { open: open, close: close, merge: merge, openAsk: openAsk, state: function(){ return { q: ST.q, trade: ST.trade, job: ST.job, layerId: ST.layerId, ans: ST.ans, err: ST.err }; } };
try { console.log('[GC] 📘 Ask a code question (patch ELECCALC) — _gcCodeAsk.open()'); } catch (e) {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
