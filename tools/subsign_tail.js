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
/* patch SUBSIGNADD (owner 12/21: "be able to add the sub from here to the job"): any sub in the Subs list, found by company, person or
   trade, goes on the job right here and the approval carries on. The one add (window._gcSubJobs.applyAdd) and the one save
   (_gcSubHub saveProjects); without the "You've been added" e-mail — this box says nothing is e-mailed or texted. */
function SJ(){ return W._gcSubJobs || null; }
function HUB(){ return W._gcSubHub || null; }
function jobOf(pid){ return arr(crm().projects).filter(function(p){ return p && s(p.id) === s(pid); })[0] || null; }
function addable(pid){
  var j = SJ(), p = jobOf(pid); if (!j || !p || !j.subs || !j.applyAdd) return [];
  var l = arr(j.subs()); try { if (W._gcSubsOk) l = arr(W._gcSubsOk(l)); } catch (e) {}
  var on = arr(p.subs).filter(function(r){ return j.isLive(r); }), out = [];
  l.forEach(function(x){
    if (!x || !s(x.id) || x.deleted === true || x.archived === true || !s(x.company || x.name)) return;
    if (on.some(function(r){ return j.rowIs(r, x); }) || out.some(function(y){ return j.sameSub(y, x); })) return;
    out.push(x);
  });
  return out;
}
function finds(x, q){ var t = [x.name, x.company, x.contact, x.contactName, x.owner, x.trade].concat(arr(x.trades), arr(x.contacts).map(function(c){ return c && (c.name || c.fullName); })).map(s).join(' ').toLowerCase(); return s(q).toLowerCase().split(/\s+/).every(function(w){ return t.indexOf(w) > -1; }); }
function addSub(pid, id){   /* → the id the job's row carries, or '' */
  var j = SJ(), h = HUB(), sb = j && j.subById(id), rid = ''; if (!sb || !h || !h.saveProjects) return Promise.resolve('');
  var o = {}; o[pid] = function(q){ j.applyAdd(q, sb, '', { via: 'paper to sign' }); var r = arr(q.subs).filter(function(r){ return j.rowIs(r, sb) && !j.isRemoved(r); })[0]; rid = r ? s(r.subId) || s(sb.id) : ''; };
  return Promise.resolve(h.saveProjects(o, { person: true })).then(function(){ return rid; }, function(e){ warn(e); return ''; });
}
/* the picker: the job's subs (+ "the customer's paper" only when no sub is named — a paper read as a sub's by its kind alone) */
function picker(o){
  return new Promise(function(done){
    var ov = D.createElement('div'); ov.setAttribute('data-gc-keep', '1'); ov.className = 'gcss-pick';
    ov.style.cssText = 'position:fixed;inset:0;z-index:99990;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box';
    var subs = arr(o.subs), more = o.pid ? addable(o.pid).filter(function(x){ return !subs.some(function(k){ return s(k.id) === s(x.id); }); }) : [];
    var box = D.createElement('div'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Which sub signs this?');
    box.style.cssText = 'background:#fff;color:#14202E;border-radius:14px;max-width:520px;width:100%;max-height:calc(100vh - 32px);overflow:auto;padding:14px 16px;box-sizing:border-box;font-family:Inter,-apple-system,sans-serif';
    box.innerHTML = '<div style="font-weight:800;font-size:16px">✍️ Which sub signs this?</div>' +
      '<div style="font-size:13px;color:#475569;margin:4px 0 10px">' + esc(o.title) + (o.named ? ' — “' + esc(o.named) + '” is not a sub on this job' : '') + '. It goes in that sub’s portal to view, download and sign — never the customer’s. Nothing is e-mailed or texted.</div>' +
      (subs.length ? subs.map(function(k){ return '<button type="button" data-ss-sub="' + esc(k.id) + '" style="' + BTN + ';display:block;width:100%;margin:0 0 8px">👷 ' + esc(k.name) + (k.contact || k.trade ? '<span style="display:block;font-weight:500;font-size:12px;color:#64748b">' + esc([k.contact, k.trade].filter(Boolean).join(' · ')) + '</span>' : '') + '</button>'; }).join('')
        : '<div style="font-size:13px;color:#b45309;margin-bottom:10px">No subs on this job yet' + (more.length ? '. Find the sub below to add them.' : ' — add the sub on the job (👷 Subs), then approve again.') + '</div>') +
      (more.length ? '<div style="font-weight:700;font-size:14px;margin:4px 0 6px">➕ Add a sub to this job</div><input type="search" data-ss-find autocomplete="off" aria-label="Find a sub to add to this job" placeholder="Company, person or trade" style="width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;font:500 16px inherit;font-family:inherit;color:#14202E;margin:0 0 8px"><div data-ss-list style="max-height:min(230px,30vh);overflow:auto"></div>' : '') +
      (o.allowCustomer ? '<button type="button" data-ss-sub="customer" style="' + BTN + ';display:block;width:100%;margin:4px 0 8px;font-weight:600">🏠 Not a sub’s paper — the customer’s portal</button>' : '') +
      '<div style="display:flex;justify-content:flex-end;margin-top:6px"><button type="button" data-ss-x style="' + BTN + '">Cancel</button></div>';
    ov.appendChild(box); D.body.appendChild(ov);
    var inp = box.querySelector('[data-ss-find]'), lst = box.querySelector('[data-ss-list]');
    function draw(){
      var q = s(inp.value), hit = q ? more.filter(function(x){ return finds(x, q); }) : [];
      lst.innerHTML = !q ? '' : hit.length ? hit.slice(0, 8).map(function(x){ var nm = s(x.company || x.name), sm = [s(x.contact || x.contactName || (x.name !== nm ? x.name : '')), s(x.trade)].filter(Boolean).join(' · ');
        return '<button type="button" data-ss-add="' + esc(x.id) + '" style="' + BTN + ';display:block;width:100%;margin:0 0 8px">➕ ' + esc(nm) + (sm ? '<span style="display:block;font-weight:500;font-size:12px;color:#64748b">' + esc(sm) + '</span>' : '') + '</button>'; }).join('') + (hit.length > 8 ? '<div style="font-size:12px;color:#64748b">' + (hit.length - 8) + ' more — keep typing.</div>' : '')
        : '<div style="font-size:13px;color:#64748b;margin-bottom:8px">No sub by that name. A new sub goes in Subs/Vendors first.</div>';
    }
    if (inp) { inp.addEventListener('input', draw); if (s(o.named) && more.some(function(x){ return finds(x, o.named); })) { inp.value = s(o.named); draw(); } }
    var closed = false;
    function close(v){ if (closed) return; closed = true; ov.remove(); done(v); }
    ov.addEventListener('click', function(e){ if (e.target === ov) return close(null); var b = e.target.closest && e.target.closest('[data-ss-sub],[data-ss-x],[data-ss-add]'); if (!b) return; if (b.hasAttribute('data-ss-add')) return close({ add: b.getAttribute('data-ss-add') }); close(b.hasAttribute('data-ss-x') ? null : b.getAttribute('data-ss-sub')); });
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
          var pid = (r && r.pid) || s(it.jobId || it.pid);
          /* just added: the server reads the job from the cloud, where the save lands a moment later — asked again, a few times, only on that answer */
          var sendNew = function(id, n){ return send(id).then(function(j){ return j && !j.ok && /not on this job/i.test(s(j.error)) ? (n < 8 ? new Promise(function(go){ setTimeout(go, 2000); }).then(function(){ return sendNew(id, n + 1); }) : { ok: false, error: 'The sub is on the job. The save is still going up — approve again in a minute.' }) : j; }); };
          var ask = function(o){ return picker(Object.assign({ pid: pid }, o)).then(function(pick){
            if (pick && pick.add) return addSub(pid, pick.add).then(function(id){ return id ? sendNew(id, 0) : { ok: false, error: 'Could not add the sub to the job — try again.' }; });
            return pick ? send(pick) : NOT_YET; }); };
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
