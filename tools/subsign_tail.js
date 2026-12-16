/* __GC_PATCH_SUBSIGN__ — patch SUBSIGN (owner 12/16: "documents for approval for sub to sign have to go in their portal too, that's like
   davis bacon papers scopes etc."). A "Put in the customer portal" card (kind portal_publish) whose paper a SUB signs — "FOR <name> TO SIGN"
   naming a sub on the job, a sub attached, or a sub kind of paper (Davis-Bacon, certified payroll, WH-347, prevailing wage, sub scope,
   subcontract, W-9, COI; subsign-core.js window.GCSubSign) — reads "✅ Put in <Sub>’s portal". Approving it (the one approval door,
   _gcApprovalAct) sends the sub's id (subPick); the portal server puts the paper in THAT sub's portal to view, download and sign (_lib/subsign.js,
   portal only — nothing e-mailed or texted, data-entry mode or not) and never in the customer's. No sub matched → a picker of the job's subs
   (this page's own sheet — never alert / confirm / prompt). A customer's paper is unchanged.
   Console: window._gcSubSign.plan(<approval id>) */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_SUBSIGN__) return; W.__GC_PATCH_SUBSIGN__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC SUBSIGN]', e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function itemOf(id){ try { var q = W._gcCustApprovals ? W._gcCustApprovals() : null; return q ? arr(q.all).filter(function(x){ return x && s(x.id) === s(id); })[0] || null : null; } catch (e) { return null; } }
var TITLE_RE = /^\s*📄\s*Put in (?:the customer|a sub’s|.+?’s) portal\s*—\s*(?:Document|Proposal \/ estimate|Link|Google Doc):\s*/;
/* the paper a portal card is about, and whose it is (subsign-core.js classify) */
function plan(x){
  if (typeof x === 'string') x = itemOf(x);
  var C = W.GCSubSign; if (!x || s(x.kind) !== 'portal_publish' || !C) return null;
  var m = x.meta || {}; if (s(m.type) !== 'd') return null;
  var c = crm(), doc = arr(c.projectDocs).filter(function(d){ return d && s(d.id) === s(m.refId); })[0] || null;
  if (!doc) doc = { name: s(x.title).replace(TITLE_RE, ''), pid: s(x.jobId || x.pid) };
  var pid = s(doc.pid || doc.projectId || doc.jobId || x.jobId || x.pid);
  var job = arr(c.projects).filter(function(p){ return p && s(p.id) === pid; })[0] || null;
  if (!job) return null;
  var r = C.classify(doc, job, { subs: c.subs, vendors: c.vendors });
  if (!r || !r.sub) return null;
  r.cands = arr(r.cands).filter(function(k){ return !!k.id; });
  if (!r.match && s(m.subId)) r.match = r.cands.filter(function(k){ return k.id === s(m.subId); })[0] || null;   /* the server's card named the sub */
  r.title = s(doc.name); r.pid = pid;
  return r;
}
/* the card's words (the ✅ Approvals card reads these when the paper is a sub's) */
function label(x){
  var r = plan(x); if (!r) return null;
  var nm = r.match ? r.match.name : '';
  return { l: nm ? '✅ Put in ' + nm + '’s portal' : '✅ Put in a sub’s portal', sub: nm,
    what: nm ? 'This puts it in ' + nm + '’s portal to view, download and sign — never the customer’s. Nothing is e-mailed or texted.' : 'You pick the sub next; it goes in that sub’s portal to view, download and sign — never the customer’s. Nothing is e-mailed or texted.' };
}
/* the card's own title: an older card (made before this patch) still says "Put in the customer portal" — shown as the sub's */
function title(x){ var l = label(x); return l ? s(x.title).replace(/Put in the customer portal/, l.sub ? 'Put in ' + l.sub + '’s portal' : 'Put in a sub’s portal') : ''; }
function say(x){ var l = label(x); return l ? (l.sub ? 'puts it in ' + l.sub + '’s portal to sign (a sub’s paper — never the customer’s; no e-mail)' : 'puts it in the sub’s portal you pick (a sub’s paper — never the customer’s; no e-mail)') : ''; }
var BTN = 'border:1px solid #cbd5e1;background:#fff;color:#14202E;border-radius:10px;padding:10px 12px;font-weight:700;font-size:14px;cursor:pointer;text-align:left';
/* the picker: the job's subs (+ "the customer's paper" only when no sub is named — a paper read as a sub's by its kind alone) */
function picker(o){
  return new Promise(function(done){
    var ov = D.createElement('div'); ov.setAttribute('data-gc-keep', '1'); ov.className = 'gcss-pick';
    ov.style.cssText = 'position:fixed;inset:0;z-index:99990;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box';
    var subs = arr(o.subs);
    var box = D.createElement('div'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Which sub signs this?');
    box.style.cssText = 'background:#fff;color:#14202E;border-radius:14px;max-width:520px;width:100%;max-height:calc(100vh - 32px);overflow:auto;padding:14px 16px;box-sizing:border-box;font-family:Inter,-apple-system,sans-serif';
    box.innerHTML = '<div style="font-weight:800;font-size:16px">✍️ Which sub signs this?</div>' +
      '<div style="font-size:13px;color:#475569;margin:4px 0 10px">' + esc(o.title) + (o.named ? ' — “' + esc(o.named) + '” is not a sub on this job' : '') + '. It goes in that sub’s portal to view, download and sign — never the customer’s. Nothing is e-mailed or texted.</div>' +
      (subs.length ? subs.map(function(k){ return '<button type="button" data-ss-sub="' + esc(k.id) + '" style="' + BTN + ';display:block;width:100%;margin:0 0 8px">👷 ' + esc(k.name) + (k.contact || k.trade ? '<span style="display:block;font-weight:500;font-size:12px;color:#64748b">' + esc([k.contact, k.trade].filter(Boolean).join(' · ')) + '</span>' : '') + '</button>'; }).join('')
        : '<div style="font-size:13px;color:#b45309;margin-bottom:10px">No subs on this job yet — add the sub on the job (👷 Subs), then approve again.</div>') +
      (o.allowCustomer ? '<button type="button" data-ss-sub="customer" style="' + BTN + ';display:block;width:100%;margin:4px 0 8px;font-weight:600">🏠 Not a sub’s paper — the customer’s portal</button>' : '') +
      '<div style="display:flex;justify-content:flex-end;margin-top:6px"><button type="button" data-ss-x style="' + BTN + '">Cancel</button></div>';
    ov.appendChild(box); D.body.appendChild(ov);
    var closed = false;
    function close(v){ if (closed) return; closed = true; ov.remove(); done(v); }
    ov.addEventListener('click', function(e){ if (e.target === ov) return close(null); var b = e.target.closest && e.target.closest('[data-ss-sub],[data-ss-x]'); if (!b) return; close(b.hasAttribute('data-ss-x') ? null : b.getAttribute('data-ss-sub')); });
  });
}
var NOT_YET = { ok: false, error: 'Not approved yet — pick the sub this paper goes to.' };
function wrapAct(){
  var f = W._gcApprovalAct; if (typeof f !== 'function' || f.__subsign) return;
  var w = function(id, op, extra){
    try {
      if (op === 'approve' && !(extra && s(extra.subPick))) {
        var it = itemOf(id);
        if (it && s(it.kind) === 'portal_publish') {
          var r = plan(it);
          var send = function(pick){ return Promise.resolve(f.call(W, id, op, Object.assign({}, extra || {}, pick ? { subPick: pick } : {}))); };
          var ask = function(o){ return picker(o).then(function(pick){ return pick ? send(pick) : NOT_YET; }); };
          var first = !r ? send('') : r.match ? send(r.match.id) : ask({ title: r.title, named: r.named, subs: r.cands, allowCustomer: r.why === 'kind' && !r.named });
          return first.then(function(j){   /* the server knows the job better (this device's copy may be behind): it asks → the picker, once */
            if (j && j.needSub) return ask({ title: s(j.title), named: s(j.named), subs: arr(j.subs), allowCustomer: j.allowCustomer === true });
            return j;
          });
        }
      }
    } catch (e) { warn(e); }
    return f.apply(W, arguments);
  };
  Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} });   /* other wrappers' marks stay */
  w.__subsign = true; W._gcApprovalAct = w;
}
W._gcSubSignLabel = label;
W._gcSubSignSay = say;
W._gcSubSignTitle = title;
W._gcSubSign = { plan: plan, label: label, title: title, picker: picker, wrap: wrapAct };
wrapAct();
setTimeout(wrapAct, 800);
setInterval(wrapAct, 1500);   /* local only: re-wraps the approval door if another block replaced it (no cloud call) */
})();
