/* ============================================================================
   GrayCo CRM — JOBS FROM A TPA PROGRAM, on the page.   /tpajobs-ui.js   (patch TPAJOBS)
   Owner (12/28): the jobs we get from the Accuserve program (their portal, Sublynk, Xactimate) "automatically go into our system too".
   The mails to claims@ are read on the server (netlify/functions/_lib/tpajobs.js). Here:
   · claimHtml(c)  on a claim that came from a program: who sent it, the kind of work, emergency or not, "Not in the notice" with one next
     step and the boxes to fill in (saved on the claim and on its lead); a job the program took back says so on top.
   · card(x)       in the claims mail: the "confirm this address" mail (its code and link: admins only), a test, a job we were not told which
     one, a cancelled job that is not in the CRM, papers and training.
   · settings(A)   Insurance, Integrations (admins only): the last notice of each system, or "none received yet". Never "connected".
   Nothing here writes to a program or to a customer. No repeating timers.
   ========================================================================== */
(function(W, D){
'use strict';
if (W._gcTpaJobs) return;
function s(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function G(){ return W._gcClaims; }
function when(v){ var d = new Date(v); return isNaN(d) ? '' : d.toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
function crm(k){ return arr(W._crm && W._crm[k]); }
function admin(){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} try { return W._gcRP && W._gcRP.role ? /^admin/i.test(s(W._gcRP.role())) : false; } catch (e) { return false; } }
function office(){ try { return !(W._gcNoCustMoney && W._gcNoCustMoney()); } catch (e) { return false; } }   /* supers, assistant PMs and field people do not run claims */
var HOME = /@(?:[a-z0-9-]+\.)*(?:accuserve|sublynk|xactanalysis|xactware|verisk)\.com$/;
function isProgram(a){ return HOME.test(low(a)); }   /* these machines do not read answers: never offered as the address to write to */
function url(u){ u = s(u); return /^https:\/\//i.test(u) ? u : ''; }
function openBtn(u, l, gold){ return url(u) ? '<a class="tj-b' + (gold ? ' gold' : '') + '" href="' + esc(url(u)) + '" target="_blank" rel="noopener noreferrer">' + esc(l) + '</a>' : ''; }

/* ── the claim ── */
function leadOf(c){ var p = proj(c); try { return W._gcInsAuto.leadOf(c.leadId) || (p ? W._gcInsAuto.leadOf(p.leadId || p.fromLeadId) : null); } catch (e) { return null; } }
function proj(c){ var id = s(c.projectId); return id ? crm('projects').filter(function(x){ return x && s(x.id) === id; })[0] || null : null; }
function rows(c){ try { return arr(G().inbox.list()).filter(function(x){ return x && x.prog && x.match && x.match.claimId === c.id; }); } catch (e) { return []; } }
/* cancelled or given away? from the claim, and from the mails themselves (a page left open may still have the older claim) */
function gone(c){
  var n = c.progNotice || {}, t = function(v){ return Date.parse(v) || 0; }, x = n.status && n.status.k ? n.status : null, back = t(n.backAt);
  rows(c).forEach(function(r){ if (r.prog.kind === 'job') back = Math.max(back, t(r.prog.at)); }); rows(c).forEach(function(r){ if (r.prog.kind === 'cancel' && (!x || t(r.prog.at) > t(x.at))) x = { k: s(r.prog.gone) || 'cancelled', at: r.prog.at, from: s(r.prog.name) }; });
  return x && t(x.at) >= back ? x : null;
}
var LOSS = ['Water', 'Fire / smoke', 'Wind / hail', 'Storm', 'Tree', 'Mold', 'Vehicle', 'Theft / vandalism', 'Other'], WORK = [['mitigation', 'Mitigation'], ['reconstruction', 'Rebuild or roof'], ['both', 'Both']];
function facts(c){
  var p = proj(c) || {}, l = leadOf(c) || {}, one = function(){ for (var i = 0; i < arguments.length; i++) if (s(arguments[i])) return s(arguments[i]); return ''; };
  return [['insured', 'customer name', one(c.insured, p.client), 'Customer', 'text'], ['phone', 'phone', one(c.phone, p.clientPhone, p.phone, l.phone, l.clientPhone), 'Phone', 'tel'], ['email', 'e-mail', one(c.email, p.clientEmail, p.email, l.email, l.clientEmail), 'E-mail', 'email'], ['address', 'address', one(c.address, p.address), 'Address of the loss', 'text'],
    ['claimNumber', 'claim number', one(c.claimNumber), 'Claim number', 'text'], ['carrier', 'insurance company', one(c.carrier), 'Insurance company', 'text'], ['causeOfLoss', 'kind of loss', one(c.causeOfLoss), 'Kind of loss', LOSS], ['dateOfLoss', 'date of loss', one(c.dateOfLoss), 'Date of loss', 'date'], ['scope', 'kind of work', one(c.scope), 'Kind of work', WORK]];
}
function dk(id, f){ return 'tj-' + id + '-' + f; }   /* what is typed stays when the page draws itself again (the page's own drafts) */
function forget(A){ var D = A.S.drafts; if (D) Object.keys(D).forEach(function(k){ if (k.indexOf('tj-') === 0) delete D[k]; }); }
function asks(l){ return l && !s(l.phone) && !l.phoneAsked ? arr(l.phoneAsk).length : 0; }
var OPEN = '';
function claimHtml(c){
  var n = c && c.progNotice; if (!n || !office()) return ''; css();
  var from = s(n.from) || 'the program', g = gone(c), miss = facts(c).filter(function(f){ return !f[2]; }), ld = leadOf(c), pick = asks(ld), names = miss.map(function(f){ return f[1]; }), need = miss.some(function(f){ return f[0] === 'phone'; });
  if (pick) names = names.filter(function(x){ return x !== 'phone'; });
  later(c, ld);
  var dl = [['Program', s(c.program)], ['Notice from', from + (s(n.first) ? ', ' + when(n.first) : '')], ['Kind of work', arr(n.work).join(', ')], ['Emergency', n.emergency == null ? 'Not in the notice' : n.emergency ? 'Yes' : 'No'], ['Their job number', s(n.ref)], ['XactAnalysis number', s(((c.links || {}).xa || {}).assignmentId)]].filter(function(r){ return r[1]; });
  var form = OPEN === c.id && miss.length ? '<div class="tj-f" data-tjform="' + esc(c.id) + '">' + miss.filter(function(f){ return !(pick && f[0] === 'phone'); }).map(function(f){ return '<label>' + esc(f[3]) + (Array.isArray(f[4]) ? '<select class="gcbb-in" data-draft="' + esc(dk(c.id, f[0])) + '" name="tj-' + f[0] + '"><option value=""></option>' + f[4].map(function(o){ var k = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(k) + '">' + esc(t) + '</option>'; }).join('') + '</select>' : '<input class="gcbb-in" data-draft="' + esc(dk(c.id, f[0])) + '" name="tj-' + f[0] + '" type="' + f[4] + '" autocomplete="off">') + '</label>'; }).join('')
    + '<div class="tj-r"><button type="button" class="tj-b gold" data-a="tjsave" data-v="' + esc(c.id) + '">Save</button><button type="button" class="tj-b" data-a="tjfill" data-v="">Cancel</button></div></div>' : '';
  var also = arr(n.more).filter(function(x){ var k = low(x).replace(/[^a-z0-9]/g, ''); return !arr(G().list()).some(function(y){ return y && low(y.claimNumber).replace(/[^a-z0-9]/g, '') === k; }); });   /* one mail with several jobs: gone from here when that claim is there */
  return '<section class="tj" data-tj="claim">' + (g ? '<p class="tj-x" role="status"><b>' + esc(s(g.from) || from) + ' says this job is ' + (g.k === 'reassigned' ? 'reassigned to somebody else' : 'cancelled') + '</b> (' + esc(when(g.at)) + '). Nothing is deleted. Call them before more work is done.</p>' : '')
    + '<h3>Job from ' + esc(from) + '</h3><dl>' + dl.map(function(r){ return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl>'
    + (also.length ? '<p class="tj-w"><b>The same mail names ' + (also.length > 1 ? 'more jobs' : 'one more job') + ':</b> claim ' + esc(also.join(', ')) + '. Make a claim for ' + (also.length > 1 ? 'each of them' : 'it') + ' too.</p>' : '')
    + (pick && !g ? '<p class="tj-w"><b>The notice has more than one number.</b> Pick the customer’s on the lead. <button type="button" class="tj-b" data-a="tjlead" data-v="' + esc(s((leadOf(c) || {}).id)) + '">Pick the number</button></p>' : '')
    + (names.length && !g ? '<div class="tj-w"><p><b>Not in the notice:</b> ' + esc(names.join(', ')) + '.</p><p>Open it in ' + esc(from) + ' and fill in ' + (need && !pick ? 'the phone' : 'what is missing') + '.</p>' + (form || '<div class="tj-r">' + openBtn(n.link, 'Open it in ' + from) + '<button type="button" class="tj-b gold" data-a="tjfill" data-v="' + esc(c.id) + '">Fill it in</button></div>') + '</div>' : url(n.link) ? '<div class="tj-r">' + openBtn(n.link, 'Open it in ' + from) + '</div>' : '') + '</section>';
}
function save(c, v){   /* only what was typed, only into empty lines; the lead gets the same */
  return Promise.resolve(G().update(c.id, function(x){ Object.keys(v).forEach(function(k){ if (!s(x[k])) x[k] = v[k]; }); x.progNotice = Object.assign({}, x.progNotice, { typed: Object.assign({}, (x.progNotice || {}).typed, v) }); })).then(function(){ return toLead(c, v); });
}
var DID = {};   /* the lead may reach this computer a moment later than its claim: then it gets the typed lines the next time the claim is drawn, once */
function later(c, l){ var v = (c.progNotice || {}).typed; if (!v || !l || DID[c.id] || !((v.phone && !s(l.phone)) || (v.email && !s(l.email)) || (v.address && !s(l.address)))) return; DID[c.id] = 1; W.setTimeout(function(){ Promise.resolve(toLead(c, v)).catch(function(){}); }, 0); }
function toLead(c, v){
    var l = leadOf(c); if (!l || !W._gcLeadsHub || !W._gcLeadsHub.patchLead) return;
    return W._gcLeadsHub.patchLead(l.id, function(x){ var at = new Date().toISOString(), hit = false, put = function(k, val){ if (val && !s(x[k])) { x[k] = val; x._fe = Object.assign({}, x._fe || {}); x._fe[k] = { v: val, at: at, by: 'claim' }; hit = true; } }; put('phone', v.phone); put('email', v.email); put('address', v.address); put('claimNumber', v.claimNumber); put('carrier', v.carrier); put('contactName', v.insured); if (!hit) return false; });
}

/* ── the cards in the claims mail ── */
var ST = { v: null, at: 0, busy: false, err: '' };
function load(A){   /* asked when an admin opens the page that shows it, never on a timer */
  if (ST.busy || Date.now() - ST.at < 60000 || !admin()) return; ST.busy = true; ST.at = Date.now();
  W.fetch('/.netlify/functions/claim-inbox?programs=1', { cache: 'no-store' }).then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok || !j.ok) throw new Error(s(j.error) || 'It could not be read. Open this page again.'); ST.v = j; ST.err = ''; }); }).catch(function(e){ ST.err = s(e && e.message) || 'It could not be read.'; }).then(function(){ ST.busy = false; try { A && !A.dead && A.render && A.render(true); } catch (e) {} });
}
function card(A, x){   /* '' = not one of these: the list shows it as always */
  var p = x && x.prog; if (!p || !/^(verify|test|blank|ask|cancel|other)$/.test(s(p.kind))) return ''; css(); var n = s(p.name) || 'The program', h = '', done = 'Done, put it away';
  if (p.kind === 'verify') {
    h = p.login ? '<p><b>' + esc(n) + ' sent a sign-in or password mail.</b> Use it only if one of us asked for it.</p>' : '<p><b>' + esc(n) + ' asks to confirm the claims@ address.</b> Until this is done, no job notices come.</p>';
    if (!admin()) h += '<p>An admin sees the code and the link here.</p>';
    else { load(A); var v = arr(ST.v && ST.v.verify).filter(function(y){ return y.itemId === x.id; })[0]; h += !v ? '<p>' + (ST.busy ? 'Getting the code…' : esc(ST.err || 'This mail is older than 30 days. Ask them to send it again.')) + '</p>'
      : (s(v.code) ? '<p>Code: <b class="tj-code">' + esc(v.code) + '</b> <button type="button" class="tj-b" data-a="tjcopy" data-v="' + esc(v.code) + '">Copy</button></p>' : '') + (url(v.link) && !p.login ? '<div class="tj-r">' + openBtn(v.link, 'Confirm it on their page', true) + '</div>' : s(v.other) ? '<p>The link in it goes to another company’s page. Look at it before you open it:<br><span class="tj-u">' + esc(v.other) + '</span></p>' : '') + '<details><summary>Read the mail</summary><div class="txt">' + esc(v.text) + '</div></details>'; }
  } else if (p.kind === 'test') h = '<p><b>The test from ' + esc(n) + ' arrived.</b> Its notices reach the CRM. No claim was made.</p>';
  else if (p.kind === 'blank') { h = '<p><b>' + esc(n) + ' says there is a new job, but not which one.</b> Open it there, then make the claim or put this mail on it.</p><div class="tj-r">' + openBtn(p.link, 'Open it in ' + n, true) + '<button type="button" class="tj-b" data-a="new">New claim</button></div>'; }
  else if (p.kind === 'ask') h = '<p><b>' + esc(n) + ' wrote about a claim the CRM does not have' + (s((x.facts || {}).claim_number) ? ' (' + esc(x.facts.claim_number) + ')' : '') + '.</b> If it is a new job, make the claim. If you know it, put this mail on it.</p><div class="tj-r"><button type="button" class="tj-b" data-a="new">New claim</button></div>';
  else if (p.kind === 'cancel') { h = '<p><b>' + esc(n) + ' says a job is ' + (p.gone === 'reassigned' ? 'reassigned to somebody else' : 'cancelled') + '.</b> The CRM has no claim for it' + (s((x.facts || {}).claim_number) ? ' (claim ' + esc(x.facts.claim_number) + ')' : '') + '. If you know it, put this mail on it.</p>'; }
  else h = '<p><b>Not a job.</b> Papers, training, bills and news from ' + esc(n) + ' never make a claim or a lead.</p>';
  return '<div class="tj-m" data-tjcard="' + esc(p.kind) + '">' + h + (/^(blank|ask|cancel|other)$/.test(p.kind) ? '<label class="tj-s">Put it on a claim<select class="gcbb-in" data-a="mailputsel" data-id="' + esc(x.id) + '"><option value=""></option>' + arr(G().visible()).map(function(c){ return '<option value="' + esc(c.id) + '">' + esc(G().ext.claimTitle(c)) + (s(c.claimNumber) ? ' · #' + esc(c.claimNumber) : '') + '</option>'; }).join('') + '</select></label>' : '') + '<div class="tj-r"><button type="button" class="tj-b" data-a="mailno" data-v="' + esc(x.id) + '">' + done + '</button></div></div>';
}

/* ── Integrations: what really arrived ── */
function settings(A){
  if (!admin()) return ''; css(); load(A); var P = arr(ST.v && ST.v.programs), at = function(x){ return x && x.at ? when(x.at) : ''; };
  var line = function(p){ var j = at(p.job) || at(p.via), h = Date.parse((p.held || {}).at) > Math.max(Date.parse((p.job || {}).at) || 0, Date.parse((p.test || {}).at) || 0, Date.parse((p.other || {}).at) || 0) ? at(p.held) : '';
    return '<div class="tj-p" data-tjprog="' + esc(p.name) + '"><b>' + esc(p.name) + '</b><span>Last job notice: <b>' + esc(j || 'none received yet') + '</b>' + (!at(p.job) && at(p.via) ? ' (through XactAnalysis)' : '') + '</span>' + (at(p.test) ? '<span>Test received: ' + esc(at(p.test)) + '</span>' : '') + (at(p.cancel) ? '<span>Last cancelled job: ' + esc(at(p.cancel)) + '</span>' : '') + (at(p.verify) ? '<span>“Confirm this address” received: ' + esc(at(p.verify)) + '</span>' : '') + (h ? '<span class="tj-h">A mail that names it waits since ' + esc(h) + ': the sender is not proven. Let it in from the claims mail if it is really them.</span>' : '') + '</div>'; };
  return '<div class="gcbb-panel" data-tj="settings"><h3>Program jobs by e-mail</h3><p class="tj-n">Accuserve, Sublynk and XactAnalysis can e-mail each new job to <b>claims@grayco-cs.com</b>. The CRM makes the claim and the lead from it. Add that address as the contact in each of them.</p>'
    + (P.length ? P.map(line).join('') : '<p class="tj-n">' + (ST.err ? esc(ST.err) : 'Looking…') + '</p>') + '<div class="tj-r"><button type="button" class="tj-b" data-a="mailmatch">Open the claims mail</button></div></div>';
}

/* ── the buttons ── */
function wire(){
  var X = G() && G().ext && G().ext.EXT_ACT; if (!X) return false;
  X.tjfill = function(A, v){ OPEN = s(v); if (!OPEN) forget(A); A.render(true); };
  X.tjlead = function(A, v){ try { G().close(); } catch (e) {} if (typeof W._setView === 'function') W._setView('leads'); if (W._gcLeadsHub && s(v)) W.setTimeout(function(){ W._gcLeadsHub.open(v); }, 300); };
  X.tjcopy = function(A, v){ var ok = function(){ A.toast('Copied: ' + v); }; try { return W.navigator.clipboard.writeText(s(v)).then(ok, ok); } catch (e) { ok(); } };
  X.tjsave = function(A, v){
    var c = G().get(v), f = A.root.querySelector('[data-tjform]'), o = {}; if (!c || !f) return; Array.prototype.forEach.call(f.querySelectorAll('[name^="tj-"]'), function(e){ var x = s(e.value); if (x) o[e.name.slice(3)] = x; });
    A.S.err = !Object.keys(o).length ? 'Fill in at least one line.' : o.phone && o.phone.replace(/\D/g, '').length < 10 ? 'That phone number is too short.' : o.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.email) ? 'That e-mail address is not complete.' : ''; if (A.S.err) { A.toast(A.S.err); return; }
    return save(c, o).then(function(){ OPEN = ''; forget(A); A.toast('Saved on the claim and the lead'); A.render(true); }, A.fail);
  };
  return true;
}
if (!wire()) D.addEventListener('DOMContentLoaded', wire);

var CSS = '.tj,.tj-m{color:#1f2937;font-size:15px;line-height:1.45}.tj{background:#fff;border:1px solid var(--line,#e2e5ee);border-radius:10px;padding:14px 16px;margin:0 0 12px}.tj h3{font-size:17px;margin:0 0 6px;color:#1f2937}.tj p,.tj-m p{margin:0 0 8px}.tj dl{margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px 18px}.tj dt{color:#5B5F75;font-size:13.5px}.tj dd{margin:0;font-weight:600;overflow-wrap:anywhere}'
  + '.tj-w{margin-top:12px;padding:10px 12px;border-left:4px solid #F2A51A;background:#fff8ea}.tj p.tj-w{margin:12px 0 0}.tj p.tj-x{margin:0 0 12px;padding:10px 12px;border-left:4px solid #b91c1c;background:#fef2f2;color:#7f1d1d}.tj-r{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}'
  + '.gcbb .tj-b{display:inline-flex;align-items:center;justify-content:center;min-height:44px;background:#fff;color:#1f2937;border:1px solid #c9ccd9;border-radius:8px;padding:6px 14px;font:600 14.5px Inter,Arial,sans-serif;text-decoration:none;cursor:pointer}.gcbb .tj-b:hover{border-color:#8b90a8}.gcbb .tj-b.gold{background:#F2A51A;border-color:#F2A51A}.gcbb .tj-b:focus-visible{outline:3px solid #166534;outline-offset:2px}'
  + '.tj-f{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-top:6px}.tj-f label,.tj-s{font-size:13.5px;color:#5B5F75;display:block}.tj-f .gcbb-in,.tj-s .gcbb-in{color:#1f2937;width:100%;min-height:44px;margin-top:3px}.tj-f .tj-r{grid-column:1/-1}.tj-code{font-size:22px;letter-spacing:2px}.tj-u{overflow-wrap:anywhere}.tj-m summary{cursor:pointer;min-height:36px}.tj-s{max-width:460px}'
  + '.tj-n{font-size:14px;color:#475569;margin:0 0 8px}.tj-p{display:flex;flex-direction:column;gap:2px;padding:10px 0;border-top:1px solid #eef0f5;font-size:14.5px}.tj-p>b{font-size:15.5px}.tj-h{color:#7a4b00}';
function css(){ if (D.getElementById('gc-tj-css')) return; var t = D.createElement('style'); t.id = 'gc-tj-css'; t.textContent = CSS; (D.head || D.documentElement).appendChild(t); }
W._gcTpaJobs = { claimHtml: claimHtml, card: card, settings: settings, isProgram: isProgram, gone: gone, _st: ST };
})(window, document);
