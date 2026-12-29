/* ── __GC_PATCH_TODOOPEN__ (owner 12/28: "everything on to-do I need to be able to click it so I can see what the to-do is and do it") ──
   A click / tap anywhere on a To-Do row opens the very thing it is about (targetOf); several reminders → a small panel with each one;
   no certain target → the panel with the full words and one main button. Only the circle marks it done. Nothing is sent by itself:
   what an action button DOES (call, request papers, mark complete …) stays behind its button in the panel.
   Word for word in index.html (tools/patch_TODOOPEN.py). */
function dec(v){ return s(v).replace(/&(amp|lt|gt|quot|apos|#0?39|#x27);/gi, function(m, k){ return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", '#039': "'", '#x27': "'" }[k.toLowerCase()]; }); }   /* old imports saved "Q&amp;A": read once here, escaped once at the paint */
/* words only: "Ask <a bid's title> to sign" / "in <the job>'s portal" → "the customer" (the job's customer box holds the bid's title) */
function say(t, o){
  var m = /^(✍️\s*)?Ask (.+?) to sign: /.exec(t) || /to sign in (.+?)['’]s portal/.exec(t); if (!m) return t;
  var nm = m[m.length - 1], p = o.pid && proj(o.pid), n = norm(nm), tail = norm(t.split(' — ').slice(1).join(' — '));
  if (/^the customer$/i.test(nm)) return t;
  if (/\b(RFP|RFQ|RFB|RFI|ITB|IFB|solicitation|bid (no|number|#))\b/i.test(nm) || (tail && n === tail) || (p && (n === norm(p.name) || n === norm(p.address)))) return t.replace(nm, function(){ return 'the customer'; });
  return t;
}
function itemOf(k){ if (ITEMS[k]) return ITEMS[k]; var hit = null; arr(STATE && STATE.all).some(function(g){ hit = g.key === k ? g : arr(g.children).filter(function(c){ return c.key === k; })[0]; return hit; }); return hit || null; }
function noMoney(){ try { return !!(W._gcJobUpdates && W._gcJobUpdates.noMoney && W._gcJobUpdates.noMoney()); } catch (e) { return false; } }
function leadOf(id){ return arr(crm().leads).filter(function(l){ return l && s(l.id) === s(id) && !l.deleted; })[0] || null; }
function openLead(id){ if (!call('_gcOpenLead', s(id))) { go('leads'); later(function(){ try { if (W._gcLA && W._gcLA.edit) W._gcLA.edit(s(id)); } catch (e) {} }, 450); } }
/* the record an id names: "portal_link_<job>", "LSACALLBACK_<lead>_…", "arcall_<invoice>_…" — the longest known id inside it */
function named(id, list){
  var h = '_' + s(id) + '_', best = null;
  arr(list).forEach(function(x){ var k = x && !x.deleted && s(x.id); if (k && k.length > 3 && h.indexOf('_' + k + '_') >= 0 && (!best || k.length > s(best.id).length)) best = x; });
  return best;
}

/* ── approvals: that very card, where Approve / Don't approve is ── */
function apprOf(t){ var m = /^appr_(?:esc|todo)_(.+)$/.exec(s(t && t.id)); return t ? s(t.apprId) || (m ? m[1] : '') : ''; }
function apprItem(id){ var c = null; try { c = W._gcCustApprovals ? W._gcCustApprovals() : null; } catch (e) {} return { x: arr(c && c.all).filter(function(y){ return y && s(y.id) === id; })[0] || null, ready: !!(c && (c.loadedAt || arr(c.all).length)) }; }
function decided(x){ return !!x && /^(approved|sent|rejected|declined|cancell?ed|done|expired|skipped|merged|dismissed|archived)$/i.test(s(x.status)); }
/* the row only repeats a card that waits on ✅ Approvals (owner 12/28: "I want to get rid of notification") → no row: the one line "n approvals waiting" says it */
function repeatsAppr(g){
  if (!g || g.children) return false; var ms = arr(g.members).length ? g.members : [g];
  return ms.every(function(m){ var a = m.rec && apprOf(m.rec); if (!a) return false; var x = apprItem(a).x; return !!x && !decided(x); });
}
/* Clear and Delete (owner 12/28: "clear, open and delete", "clear means come back in 24 hours"). Clear: gone now, back 24 hours later by itself if it
   is still not done, only for the person who pressed it (gc_todo_meta, "clr|<person>|<item>" = { until }: phone and computer alike; looked at when the
   list is drawn, no timer). Delete: off the list for good for everybody it is for, kept in the archive. Both have Undo; neither approves, sends or publishes. */
function clrKey(k){ return 'clr|' + myKey() + '|' + k; }
function clearedTo(k){ var m = metaGet(clrKey(k)), u = m && s(m.until); return u && Date.parse(u) > Date.now() ? u : ''; }
function backAt(u){ var d = new Date(u), y = ymd(d), t0 = today(); return (y === t0 ? 'today' : y === addDays(t0, 1) ? 'tomorrow' : d.toLocaleDateString('en-US', { weekday: 'long' })) + ' at ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }
function many(it){ return arr(it && it.children).length > 2 ? ' all' : ''; }
function rmLabel(it){ return it && (it.personal || it.vis === 'who') ? 'Delete: off the list for good (kept in the archive)' : 'Delete: off the list for good, for everyone it is for (kept in the archive)'; }
/* rows of one kind (never the ones a person wrote): the same saved kind / paper / generated thing */
function kindKey(it){
  if (!it || it.children) return ''; var t = it.rec, m;
  if (t) {
    if (/^(quick|mention|admin_seed)$/.test(s(t.kind)) || t.self || t._deny) return '';
    if ((m = /^EPAHUD_(ESC_)?/.exec(s(t.id))) && t.pid) return 'paper:' + s(t.id).slice(m[0].length + s(t.pid).length + 1);
    m = /^([A-Za-z]{3,}(?:_[A-Za-z]{3,})*)/.exec(s(t.id)); return s(t.kind) && s(t.kind) !== 'crm' ? 'k:' + s(t.kind) : m && /_/.test(s(t.id)) ? 'i:' + low(m[1]) : '';
  }
  return it.src + ':' + s(it.thing).split('|')[0].split(':')[0];
}
function alike(it){ var k = kindKey(it); return k ? arr(noAppr(state()).items).filter(function(g){ return kindKey(g) === k; }) : []; }
function likeThis(l, attr, word, f){   /* after one of a kind: the rest of that kind in one tap */
  var t = D.getElementById('gc-td2-toast'); if (!t || l.length < 2) return;
  var b = D.createElement('button'); b.type = 'button'; b.setAttribute(attr, '1'); b.textContent = word + ' all ' + l.length + ' like this'; b.onclick = function(){ t.remove(); f(l); }; t.insertBefore(b, t.lastChild);
}
function others(l){ return l.length === 1 ? alike(l[0]).filter(function(g){ return g.key !== l[0].key; }) : []; }
function flat(l){ var o = []; arr(l).forEach(function(g){ if (g.children) o = o.concat(g.children); else o.push(g); }); return o; }
function nOf(l){ return l.length > 1 ? ' ' + l.length + ' to-dos' : ': ' + l[0].title.slice(0, 50); }
function removeRows(l){
  l = arr(l); if (!l.length || vasRefuse()) return;
  var more = others(l), all = flat(l); all.forEach(function(g){ notNeeded(g, true); }); paint(true);
  toast('Deleted' + nOf(all), function(){ all.forEach(function(g){ notNeeded(g, false); }); paint(true); });
  likeThis(more, 'data-rmall', 'Delete', removeRows);
}
function clearRows(l){
  l = arr(l); if (!l.length || vasRefuse()) return;
  var more = others(l), all = flat(l), u = new Date(Date.now() + 864e5).toISOString(); all.forEach(function(g){ metaSet(clrKey(g.key), { until: u }); }); paint(true);
  toast('Back ' + backAt(u) + nOf(all), function(){ all.forEach(function(g){ metaSet(clrKey(g.key), { until: '' }); }); paint(true); });
  likeThis(more, 'data-clrall', 'Clear', clearRows);
}
function onPhone(){ try { return !!(W._gcField && W._gcField.phone && W._gcField.phone() && W._gcField.eligible && W._gcField.eligible()); } catch (e) { return false; } }
function openAppr(id){
  if (!onPhone()) { if (!call('_gcApprOpenCard', 'ap2:' + id)) go('approvals'); return; }
  D.querySelectorAll('#_gcTD2Ov,#_gcOfficeToDoOv').forEach(function(e){ e.remove(); });   /* it lay over the cards */
  call('_gcOpenPmApprovals');
  var q = id.replace(/["\\]/g, '\\$&'), n = 0;
  (function find(){
    try { if (W._gcApprPhoneSec && n % 5 === 0) W._gcApprPhoneSec.reveal('[data-ap2="' + q + '"]'); } catch (e) {}
    var el = D.querySelector('._ap2Card[data-id="' + q + '"]');
    if (el) { try { el.scrollIntoView({ block: 'center' }); } catch (e) {} el.style.outline = '3px solid #f59e0b'; el.style.outlineOffset = '2px'; return; }
    if (++n < 30) later(find, 150);
  })();
}

/* ── the reminders folded into one row: each saved To-Do, and the ones folded into it when they were about different approvals ── */
function reminders(it){
  var out = [], ids = {}, ap = {};
  function add(t, n, merged){
    if (!t || ids[s(t.id)]) return; var a = apprOf(t); if (merged && (!a || ap[a])) return;
    ids[s(t.id)] = 1; if (a) ap[a] = 1;
    out.push({ key: 'st:' + n + ':' + s(t.id), src: 'st', store: { n: n, id: s(t.id) }, title: say(dec(t.label), { pid: s(t.pid) }), sub: dec(t.note), pid: s(t.pid), rec: t, merged: merged, act: (arr(it.members).filter(function(m){ return m.store && s(m.store.id) === s(t.id); })[0] || {}).act });
  }
  var ms = arr(it.members).filter(function(m){ return m.store; }); if (!ms.length && it.store) ms = [it];
  ms.forEach(function(m){ add(m.rec, m.store.n, false); });
  if (ms.some(function(m){ return apprOf(m.rec); })) [OT, AT].forEach(function(n){
    var l = storeList(n).filter(function(t){ return s(t.mergedInto); }), into = {}, grew = true; ms.forEach(function(m){ into[s(m.store.id)] = 1; });
    while (grew) { grew = false; l.forEach(function(t){ if (!into[s(t.id)] && into[s(t.mergedInto)]) { into[s(t.id)] = 1; grew = true; add(t, n, true); } }); }
  });
  return out;
}
/* every approval a saved To-Do stands for is decided → it closes itself (autoComplete) */
function apprAllDone(r){
  if (!apprOf(r.rec)) return false;
  return reminders({ members: [r] }).every(function(x){ var a = apprOf(x.rec); return a && decided(apprItem(a).x); });
}

/* ── what a To-Do is about → { l, f, sure } (sure: go straight there) · { gone } · { k: 'sign' | 'fix' } · {} = the panel alone ── */
var VIEWS = [[/^(mkt_|soc_)/, 'Open Marketing', 'marketing'], [/^(coi_pick_|subsign_|biddocs_)/, 'Open Subs', 'subs'], [/^(bankstmt_|ccphotos)/, 'Open card & bank charges', 'cctrans'], [/^supstmt_/, 'Open Suppliers', function(){ if (W._gcSupStmt && W._gcSupStmt.open) W._gcSupStmt.open(); else go('subs'); }],
  [/^(leadmail_|stafflead_|LQOFF_|planpick_|LSA|estin_|supq_|matreq_|planroom)/, 'Open Leads', 'leads'], [/^(portalpay_|autopay_)/, 'Open Payments', 'payments'], [/^(auto_loop_|auto_stopped_|mailguard|gmail_fwd_)/, 'Open Automations', function(){ if (W._gcAutoPanel && W._gcAutoPanel.open) W._gcAutoPanel.open(); else go('admin'); }],
  [/^(cust_|maint_|ref|portal_|warranty|welcome_|x10_)/, 'Open Customers', 'customers'], [/^(heldmail_|heldtext_|held_still_)/, 'Open Approvals', 'approvals'], [/^(teamjoin_|jobarchive_)/, 'Open Admin', 'admin']];
/* a button that DOES something (calls, asks a sub for papers, marks complete): never fired by a click on the row */
function does(it){ var l = s(it.act && it.act.l); return /^(📞|📨|🏁)|^Call$|^✓ (Confirm received|Paid)|Nudge|Take it back/.test(l) || (it.src === 'ext' && /^Remind/.test(l)); }
function targetOf(it){
  var t = it.rec || null, id = s(t && t.id), a, m, x, act = it.act && it.act.f ? it.act : null;
  if (t && t._deny && t._deny.key) return fixOf(it, t._deny);
  if ((a = apprOf(t))) {
    var q = apprItem(a);
    if (!q.x) return q.ready ? { gone: 'That approval is not waiting any more.' } : { l: 'Open Approvals', f: function(){ openAppr(a); }, sure: 1 };
    if (decided(q.x)) return { gone: /reject|declin/i.test(q.x.status) ? 'That was already decided: not approved.' : 'That was already decided: approved.' };
    return { l: 'Open the approval', f: function(){ openAppr(a); }, sure: 1, x: q.x };
  }
  if ((m = /^ENVDOCS_R_(.+)$/.exec(id)) && W._gcEnvDocs && W._gcEnvDocs.programsSheet) return { l: 'Open this program', sure: 1, f: function(){ openProgram(m[1]); } };
  if (/^portal_(sign|link)_/.test(id) || (t && t.kind === 'sign')) { var P = proj(t.pid) || named(id.replace(/_v\d+(?=_|$)/, ''), projects()); return P ? { k: 'sign', pid: s(P.id), link: /^portal_link_/.test(id) } : projects().length ? { gone: 'That job is not on your list any more.' } : {}; }
  var plain = !act || /^(Open job|Open lead)$/.test(act.l), lid = s(t && (t.leadId || t.linkLead)) || (it.src === 'lead' ? s(it.key).split(':')[1] : '');
  if (plain && lid && arr(crm().leads).length && !leadOf(lid)) return { gone: 'That lead is not on your list any more.' };
  if (plain && it.pid && projects().length && !proj(it.pid)) { if (leadOf(it.pid)) return { l: 'Open lead', sure: 1, f: function(){ openLead(it.pid); } }; return { gone: 'That job is not on your list any more.' }; }
  if (it.src === 'st' && plain) {   /* a written To-Do: its words first, then the job / lead */
    if (lid) return { l: 'Open lead', sure: isLeadKind(t), f: act && !leadOf(lid) ? act.f : function(){ openLead(lid); } };
    if (t && t.auto !== true && (x = named(id, invoices())) && x.pid) return { l: 'Open the invoice', f: function(){ if (!call('_gcOpenJobTab', s(x.pid), 'invoices')) go('invoices'); } };
    if (act) return { l: act.l, f: act.f };
    if ((x = named(id, projects()))) return { l: 'Open job', pid: s(x.id), f: actJob(x.id).f };
    if ((x = named(id, crm().leads))) return { l: 'Open lead', sure: 1, f: function(){ openLead(x.id); } };
    if ((x = named(id, crm().estimates))) return { l: 'Open the estimate', sure: 1, f: function(){ call('_gcOpenEstimateInBuilder', s(x.id)); } };
    var v = isCompany() && VIEWS.filter(function(r){ return r[0].test(id); })[0]; if (v) return { l: v[1], f: typeof v[2] === 'function' ? v[2] : function(){ go(v[2]); } };
    return {};
  }
  if (act) return does(it) ? { l: act.l, f: act.f } : { l: act.l, f: act.f, sure: 1 };
  if (it.pid) return { l: 'Open job', f: actJob(it.pid).f, sure: 1 };
  return {};
}
function isLeadKind(t){ return !!(t && (/^(LSACALLBACK_|LSADISPUTE_|LQOFF_)/.test(s(t.id)) || /^lead/i.test(s(t.kind)))) ? 1 : 0; }
function openProgram(id){
  try { W._gcEnvDocs.programsSheet(); } catch (e) { warn(e); return; }
  later(function(){
    var R = null; try { R = W._gcEnvComp.rules(); } catch (e) {} var i = arr(R && R.programs).map(function(p){ return s(p && p.id); }).indexOf(s(id));
    var el = i >= 0 && D.querySelector('[data-ed-programs] [data-ed-prog="' + i + '"]'); if (!el) return;
    try { el.scrollIntoView({ block: 'center' }); } catch (e) {} el.style.outline = '3px solid #f59e0b';
    var r = el.querySelector('[data-p="reviewed"]'); if (r && !r.disabled) { try { r.focus(); } catch (e) {} }
  }, 60);
}
/* "↩ Fix and resend": the denied thing itself, with the reason */
function fixOf(it, d){
  var key = s(d.key), m = /f941:(f941_\d{4}_Q\d)/.exec(key), base = { k: 'fix', d: d };
  if (m) {
    var can = false, has = false; try { can = !!(W._gcF941CanFile && W._gcF941CanFile()); } catch (e) {} arr(lsGet('gc_payroll_approvals')).forEach(function(x){ if (x && s(x.id) === m[1]) has = true; });
    if (can && has && W._gcF941OpenCard) return { sure: 1, l: 'Open Form 941', strip: d, f: function(){ W._gcF941OpenCard(m[1]); } };
    return Object.assign(base, can ? { gone: 'That Form 941 is not on this computer’s list any more.' } : {});
  }
  if (/^(exp|sub|inv|queue|eq)$/.test(s(d.src)) && W._gcApprFix) {
    if (noMoney() && s(d.src) !== 'queue') return base;
    var x = null; try { x = W._gcApprFix(d); } catch (e) { warn(e); }
    return x ? Object.assign(base, x) : base;
  }
  if (/^pay:/.test(key) && isAdmin()) return Object.assign(base, { l: 'Open payroll', f: function(){ if (!call('_gcOpenPayrollTab', 'approvals')) call('_gcOpenPayroll'); } });
  var k = key.replace(/^td:/, ''), hit = null; arr(STATE && STATE.all).forEach(function(g){ [g].concat(arr(g.members), arr(g.children)).forEach(function(c){ if (!hit && c.key === k && c.act && c.act.f) hit = c; }); });
  if (hit && hit.visible !== false) return Object.assign(base, { l: 'Open it', f: hit.act.f });
  if (s(d.pid) && proj(d.pid)) return Object.assign(base, { l: 'Open job', f: actJob(d.pid).f });
  return base;
}

/* ── opening ── */
function leave(it, root, tg){ closePanel(); closeHostOverlay(root); later(function(){ run(tg.f); if (tg.strip) strip(it, tg.strip); }, 30); }
function openItem(it, root){
  if (!it) return;
  if (it.children || arr(it.subs).length) { UI.open[it.key] = !UI.open[it.key]; paint(true); return; }
  var rem = reminders(it);
  if (rem.length > 1) {
    var live = rem.filter(function(r){ return !targetOf(r).gone; });
    if (live.length > 1) return panel(it, root, null, rem);
    if (live.length === 1) { var one = targetOf(live[0]); if (one.sure && one.f) return leave(it, root, one); if (live[0].merged || apprOf(live[0].rec)) return panel(it, root, one); }
  }
  var tg = targetOf(it);
  if (tg.sure && tg.f && !tg.gone) return leave(it, root, tg);
  panel(it, root, tg);
}
/* the reason stays in sight over the form it is about (Form 941) */
function strip(it, d){
  var o = D.getElementById('gc-td2-strip'); if (o) o.remove(); css();
  o = D.createElement('div'); o.id = 'gc-td2-strip'; o.setAttribute('data-gc-keep', '1');
  o.innerHTML = '<div><b>↩ Sent back by ' + esc(dec(d.by) || 'an admin') + ':</b> ' + esc(dec(d.reason) || 'no reason given') + '</div><button type="button" class="main">✓ Fixed — back to Approvals</button><button type="button" aria-label="Close">✕</button>';
  var b = o.querySelectorAll('button'); b[0].onclick = function(){ o.remove(); var c = D.getElementById('_gcF941Card'); if (c) c.remove(); complete(it, true); }; b[1].onclick = function(){ o.remove(); };
  D.body.appendChild(o);
}
function closePanel(){ var p = D.getElementById('gc-td2-panel'); if (p) { if (p.__off) p.__off(); p.remove(); } }
function niceDay(v){ var d = day10(v); if (!d) { var x = new Date(+v || v); d = isNaN(x) ? '' : ymd(x); } return d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' }) : ''; }
function remLines(r){
  var a = apprOf(r.rec), x = a && apprItem(a).x, u = x && x.meta && x.meta.dup;
  if (u && (u.aLine || u.bLine)) return '1. ' + dec(u.aLine) + '\n2. ' + dec(u.bLine);
  return r.title.replace(/^⏫ Approve: /, '') + (r.sub ? '\n' + r.sub : '');
}
function panel(it, root, tg, rem){
  closePanel(); css(); tg = tg || {};
  var o = D.createElement('div'), t = it.rec || {}, d = tg.d, seen = null; o.id = 'gc-td2-panel'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gc-pu-own', '1');   /* a phone keeps the whole title (its own page head cuts it) */
  var note = d ? '' : t.note && it.store ? dec(t.note) : it.sub, pid = it.pid || tg.pid || '', job = pid && proj(pid) ? jobName(pid) : '';
  var by = d ? '' : it.store ? 'Made by ' + (dec(it.addedBy || t.addedBy || t.by) || 'the CRM') : 'Made by the CRM', at = it.store ? niceDay(t.addedAt || t.at || t.createdAt) : '';
  var main = tg.k === 'sign' && !tg.gone ? '' : !tg.gone && tg.save ? 'Save — back to Approvals' : !tg.gone && tg.f && !tg.html ? s(tg.l) || 'Open it' : '';
  var h = '<div class="p" role="dialog" aria-label="To-do"><div class="hd"><div class="ti">' + esc(d ? dec(d.title) || it.title : it.title) + '</div><button type="button" class="x" data-p="x" aria-label="Close">✕</button></div>'
    + (d ? '<div class="why"><b>↩ Sent back by ' + esc(dec(d.by) || 'an admin') + (niceDay(d.at) ? ', ' + esc(niceDay(d.at)) : '') + '</b><br>' + esc(dec(d.reason) || 'No reason given.') + '</div>' : '')
    + (rem ? '' : note ? '<div class="no">' + esc(note) + '</div>' : '')
    + '<div class="me">' + esc([by + (at ? ', ' + at : ''), it.due ? 'Due ' + dueLabel(it.due) : ''].filter(function(z){ return s(z).replace(/^, /, ''); }).join(' · ').replace(/^, /, '')) + (job ? (by || at || it.due ? ' · ' : '') + '<button type="button" class="ln" data-p="job">🏗 ' + esc(job) + '</button>' : '') + '</div>'
    + (tg.gone ? '<div class="gn">' + esc(tg.gone) + ' You can mark this done.</div>' : '')
    + (rem ? '<div class="rs">' + rem.map(function(r, i){ var g = targetOf(r); return '<div class="r" data-i="' + i + '">' + (g.gone ? '<span class="ok">✓</span>' : '<input type="checkbox" class="td2-ck" data-p="tick" aria-label="Done" title="Done — for everyone it is for">') + '<div class="rt" data-p="ropen">' + esc(remLines(r)) + (g.gone ? '<i>' + esc(g.gone) + '</i>' : '') + '</div>' + (g.gone ? '' : '<button type="button" data-p="ropen">Open</button>') + '</div>'; }).join('') + '</div>' : '')
    + '<div class="bd"></div>'
    + '<div class="bs">' + (main ? '<button type="button" class="main" data-p="main">' + esc(main) + '</button>' : '') + (tg.html && tg.f ? '<button type="button" data-p="main2">' + esc(tg.l) + '</button>' : '')
    + (it.act2 && it.act2.f && !d ? '<button type="button" data-p="act2">' + esc(it.act2.l) + '</button>' : '')
    + '<button type="button" ' + (tg.gone ? 'class="main" ' : '') + 'data-p="done" title="Done, take it off the list">Mark done</button><button type="button" data-p="snz">Snooze</button><button type="button" data-p="give">Give it to</button><button type="button" data-p="clr" title="Clear: comes back in 24 hours">Clear</button><button type="button" data-p="na" title="' + esc(rmLabel(it)) + '">Delete</button>' + (!rem && !d && alike(it).length > 2 ? '<button type="button" data-p="rmall">Delete all ' + alike(it).length + ' like this</button>' : '') + '</div><div class="fo"></div></div>';
  o.innerHTML = h; D.body.appendChild(o);
  var bd = o.querySelector('.bd'), fo = o.querySelector('.fo');
  function poll(){ if (!o.isConnected || !tg.msg) return; var m = tg.msg(); if (m && m !== seen) { seen = m; if (m.bad || !m.t) bd.innerHTML = tg.html(); else { closePanel(); toast(m.t); dirty = true; paint(true); return; } } later(poll, 400); }
  if (tg.html && !tg.gone) { bd.innerHTML = tg.html(); bd.className = 'bd td2-apx'; if (tg.msg) { seen = tg.msg(); poll(); } }
  if (tg.k === 'sign' && !tg.gone) signBody(it, tg, bd, o);
  var off = function(e){ if (e.key !== 'Escape' || D.querySelector('.td2-menu')) return; var top = D.elementFromPoint(W.innerWidth / 2, W.innerHeight / 2); if (top && !o.contains(top)) return; e.stopPropagation(); closePanel(); };
  D.addEventListener('keydown', off, true); o.__off = function(){ D.removeEventListener('keydown', off, true); if (tg.end) tg.end(); };
  var down = null; o.addEventListener('pointerdown', function(e){ down = e.target; });
  o.addEventListener('change', function(e){
    var el = e.target, p = el.getAttribute && el.getAttribute('data-p');
    if (p === 'snzd' && el.value) { closePanel(); snooze(it, el.value); }
    if (p === 'tick' && el.checked) { var r = rem[+el.closest('.r').getAttribute('data-i')]; if (vasRefuse()) { el.checked = false; return; } storeDone(r.store.n, r.store.id, true, r.merged ? { mergedInto: '' } : null); if (r.rec) r.rec = Object.assign({}, r.rec, { done: true }); rem = rem.filter(function(y){ return y !== r; }); dirty = true; nextRem(); }
  });
  function nextRem(){ if (!rem.some(function(y){ return !targetOf(y).gone; })) { closePanel(); complete(it, true); return; } paint(true); panel(it, root, null, rem); }
  o.addEventListener('click', function(e){
    if (e.target === o) { if (down === o || !down) closePanel(); return; }
    var b = e.target.closest('[data-p]'); if (!b || b.tagName === 'INPUT') return; var a = b.getAttribute('data-p');
    if (a === 'x') return closePanel();
    if (a === 'ropen') { var r = rem[+b.closest('.r').getAttribute('data-i')], g = targetOf(r); if (g.gone) return; if (g.sure && g.f) return leave(r, root, g); r.who = it.who; return panel(r, root, g); }
    if (a === 'main') { if (tg.save) { if (vasRefuse()) return; tg.save(bd); closePanel(); complete(it, true); return; } return leave(it, root, tg); }
    if (a === 'main2') return leave(it, root, tg);
    if (a === 'act2') { closePanel(); closeHostOverlay(root); later(function(){ run(it.act2.f); }, 30); return; }
    if (a === 'job') { closePanel(); closeHostOverlay(root); later(function(){ run(actJob(pid).f); }, 30); return; }
    if (a === 'done') { closePanel(); if (rem) rem.forEach(function(y){ if (!y.merged) storeDone(y.store.n, y.store.id, true); }); complete(it, true); return; }
    if (a === 'na') { closePanel(); removeRows([it]); return; }
    if (a === 'clr') { closePanel(); clearRows([it]); return; }
    if (a === 'rmall') { var al = alike(it); closePanel(); removeRows(al); return; }
    if (a === 'snz' || a === 'give') { var same = fo.__a === a; fo.__a = same ? '' : a; fo.innerHTML = same ? '' : a === 'snz' ? snzHtml() : giveHtml(it); try { fo.scrollIntoView({ block: 'nearest' }); } catch (x) {} return; }
    if (a === 'snzv') { closePanel(); snooze(it, b.getAttribute('data-v')); return; }
    if (a === 'to') { closePanel(); reassign(it, b.getAttribute('data-v')); return; }
  });
}
function snzHtml(){ var t0 = today(); return '<div class="td2-mr">' + [['Tomorrow', addDays(t0, 1)], ['Next Monday', addDays(t0, ((8 - new Date().getDay()) % 7) || 7)], ['In a week', addDays(t0, 7)]].map(function(x){ return '<button type="button" data-p="snzv" data-v="' + x[1] + '">' + x[0] + '</button>'; }).join('') + '<input type="date" data-p="snzd" min="' + addDays(t0, 1) + '" aria-label="Snooze until"></div>'; }
function giveHtml(it){ return '<div class="td2-mr td2-ppl">' + team().filter(function(p){ return p.key !== (arr(it.who)[0] || ''); }).map(function(p){ return '<button type="button" data-p="to" data-v="' + esc(p.key) + '">' + avatar(p.key) + ' ' + esc(first(p.name)) + '</button>'; }).join('') + (arr(it.who).length ? '<button type="button" data-p="to" data-v="">🤝 Shared (office & admins)</button>' : '') + '</div>'; }

/* ── "Ask … to sign" / "Send the portal link": the paper, the customer's phone and e-mail when missing, then the send buttons the job page has ── */
function signReqs(it, pid){
  var l = []; try { l = arr(W._gcAuto5.requests()); } catch (e) {}
  var id = s(it.rec && it.rec.id).replace(/^portal_sign_/, ''), one = l.filter(function(r){ return s(r.id) === id; })[0];
  if (one) return { list: [one], known: true };
  var of = l.filter(function(r){ return s(r.pid) === pid; }); return { list: of.filter(function(r){ return s(r.status) === 'pending'; }), known: of.length > 0 && /^many_/.test(id) };
}
function signBody(it, tg, bd, o){
  var pid = tg.pid, p = proj(pid), q = tg.link ? { list: [], known: false } : signReqs(it, pid), can = false, card = null;
  try { can = !!(W._gcPortalEd && W._gcPortalEd.can(pid)); } catch (e) {}
  if (!tg.link && !q.known && !tg.asked && W._gcAuto5 && W._gcAuto5.pull) { tg.asked = 1; try { Promise.resolve(W._gcAuto5.pull(true)).then(function(){ if (o.isConnected && !o.querySelector('.bd input:focus')) signBody(it, tg, bd, o); }, function(){}); } catch (e) {} }
  var live = q.list.filter(function(r){ return s(r.status) === 'pending'; });
  if (q.known && !live.length) { bd.innerHTML = '<div class="gn">' + (q.list[0] && s(q.list[0].status) === 'signed' ? 'That paper is already signed.' : 'Nothing waits for a signature here any more.') + ' You can mark this done.</div>'; return; }
  var ph = p && s(p.clientPhone || p.customerPhone || p.phone), em = p && s(p.clientEmail || p.customerEmail || p.email);
  bd.innerHTML = live.map(function(r, i){ var est = r.kind === 'estimate', ok = s(r.docRef) || (est && !noMoney()) || r.kind === 'change_order'; return '<div class="r pp"><div class="rt">📄 ' + esc(dec(r.title) || 'Paper to sign') + '</div>' + (ok ? '<button type="button" data-pp="' + i + '">See the paper</button>' : '') + '</div>'; }).join('')
    + (can && (!ph || !em) ? '<div class="ct"><div>' + (!ph && !em ? 'No phone or e-mail on file for this customer. That is why it waits.' : !em ? 'No e-mail on file for this customer. That is why it waits.' : 'No phone on file for this customer.') + '</div><div class="ci">' + (ph ? '' : '<input type="tel" data-c="ph" placeholder="Phone" aria-label="Customer phone">') + (em ? '' : '<input type="email" data-c="em" placeholder="E-mail" aria-label="Customer e-mail">') + '<button type="button" data-c="save">Save</button></div><div class="er"></div></div>' : '')
    + (can ? '<details class="cd"><summary>More about their portal</summary></details>' : '<div class="gn">The job’s PM or the office sends the link.</div>');
  var bs = o.querySelector('.bs'), mb = bs.querySelector('[data-send]');
  if (can && !mb) { mb = D.createElement('button'); mb.type = 'button'; mb.className = 'main'; mb.setAttribute('data-send', '1'); bs.insertBefore(mb, bs.firstChild); }
  if (mb) { mb.style.display = ph || em ? '' : 'none'; mb.textContent = em ? '✉️ E-mail the link' : '💬 Text the link'; mb.onclick = function(){ var b = bd.querySelector('.gcq-card [data-q="' + (em ? 'mail' : 'sms') + '"]'); if (!b || b.disabled) { toast('The link is still being made — try again in a moment.'); return; } b.click(); var cd = bd.querySelector('.cd'); if (cd) cd.open = true; }; }
  if (can && W._gcPortal && W._gcPortal.card) { try { card = W._gcPortal.card(p, true); bd.querySelector('.cd').appendChild(card); } catch (e) { warn(e); } }
  if (can && !tg.link && !noMoney() && W._gcAuto5 && W._gcAuto5.openSign && !bs.querySelector('[data-sg]')) { var g = D.createElement('button'); g.type = 'button'; g.setAttribute('data-sg', '1'); g.textContent = '✍️ All signatures'; g.onclick = function(){ closePanel(); W._gcAuto5.openSign(pid); }; bs.insertBefore(g, bs.querySelector('[data-p="done"]')); }
  bd.onclick = function(e){
    var b = e.target.closest('[data-pp]'), c = e.target.closest('[data-c="save"]');
    if (b) { var r = live[+b.getAttribute('data-pp')]; if (r.kind === 'estimate' && s(r.refId) && !s(r.docRef)) { closePanel(); if (!call('_gcOpenEstimateInBuilder', s(r.refId))) actJob(pid).f(); } else if (s(r.docRef)) call('_gcOpenRef', s(r.docRef), dec(r.docName || r.title)); else { closePanel(); if (!call('_gcOpenJobTab', pid, 'changeorders')) actJob(pid).f(); } return; }
    if (c) {
      if (vasRefuse()) return;
      var pi = bd.querySelector('[data-c="ph"]'), ei = bd.querySelector('[data-c="em"]'), er = bd.querySelector('.er'), P = pi ? s(pi.value) : '', E = ei ? s(ei.value) : '';
      if ((P && P.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '').length !== 10) || (E && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(E)) || (!P && !E)) { er.textContent = 'A 10-digit phone or an e-mail, please.'; return; }
      if (typeof W._gcJobContactSave !== 'function') { er.textContent = 'Not saved — open the job and add it there.'; return; }
      W._gcJobContactSave(pid, P, E); er.className = 'er ok'; er.textContent = '✓ Saved';
      later(function(){ PJ = {}; PJX = null; dirty = true; if (o.isConnected) signBody(it, tg, bd, o); paint(true); }, 500);
    }
  };
}
CSS += '.td2-rm,.td2-cl{flex:0 0 auto;border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:8px;min-height:32px;padding:5px 10px;font:700 12.5px Inter,-apple-system,Arial,sans-serif;cursor:pointer;white-space:nowrap}.td2-rm{color:#b91c1c}.td2-rm:hover{background:#fee2e2}.td2-cl:hover{background:#f1f5f9}'
 + '.td2.compact .td2-row[data-k]:not(.snz){flex-wrap:wrap}.td2.compact .td2-row[data-k]:not(.snz)>.td2-tt{flex:1 1 calc(100% - 90px)}.td2.compact .td2-grp[data-k]>.td2-tt{flex-basis:calc(100% - 40px)!important}.td2.compact .td2-row[data-k]>.td2-due{order:2;flex:1 1 40px;min-width:0;max-width:none;text-align:left;margin-left:28px}.td2.compact .td2-row[data-k]:not(.snz)>.td2-act{order:3;margin-left:auto}.td2.compact .td2-row[data-k]>.td2-cl{order:4}.td2.compact .td2-row[data-k]>.td2-rm{order:5}.td2.compact .td2-row[data-k]>.td2-mo{order:6;min-width:36px}.td2.compact .td2-row[data-k]>.td2-act,.td2.compact .td2-cl,.td2.compact .td2-rm,.td2.compact .td2-mo{min-height:44px}'
 + '.td2 .td2-row[data-k]{cursor:pointer}@media (hover:hover){.td2 .td2-row[data-k]:hover{background:#f8fafc}}.td2-row.full .td2-tt{white-space:normal!important;overflow:visible;display:block!important}.td2-act.lt{background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe}'
 + '#gc-td2-panel{position:fixed;inset:0;z-index:2147482400;background:rgba(15,23,42,.35);display:flex;align-items:flex-start;justify-content:center;padding:max(6vh,16px) 12px 16px;overflow:auto;font:14.5px/1.45 Inter,-apple-system,Segoe UI,Arial,sans-serif;color:#0f172a;text-align:left}'
 + '#gc-td2-panel *{box-sizing:border-box}#gc-td2-panel .p{background:#fff;border-radius:14px;width:100%;max-width:600px;padding:16px 18px;box-shadow:0 18px 50px rgba(15,23,42,.28)}'
 + '#gc-td2-panel .hd{display:flex;gap:10px;align-items:flex-start}#gc-td2-panel .ti{flex:1;min-width:0;font-size:17px;font-weight:750;line-height:1.35;overflow-wrap:anywhere}#gc-td2-panel .x{border:0;background:#f1f5f9;border-radius:9px;width:40px;height:40px;font-size:16px;color:#334155;flex:none}'
 + '#gc-td2-panel .no{margin-top:8px;white-space:pre-wrap;overflow-wrap:anywhere;color:#334155}#gc-td2-panel .me{margin-top:8px;color:#64748b;font-size:13px}#gc-td2-panel .ln{border:0;background:none;color:#2563eb;font-weight:700;padding:4px 0;text-align:left}'
 + '#gc-td2-panel .why{margin-top:10px;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:9px 12px;overflow-wrap:anywhere}#gc-td2-panel .gn{margin-top:10px;background:#f1f5f9;border-radius:10px;padding:10px 12px;font-weight:600}'
 + '#gc-td2-panel button{font:inherit;cursor:pointer}#gc-td2-panel .bs{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}#gc-td2-panel .bs button,#gc-td2-panel .r>button,#gc-td2-panel .ci button{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:10px;padding:8px 13px;min-height:42px;font-weight:700}#gc-td2-panel .bs button.main{background:#16a34a;border-color:#16a34a;color:#fff;flex:1 1 100%;min-height:46px;font-size:15.5px}'
 + '#gc-td2-panel .rs{margin-top:10px;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden}#gc-td2-panel .r{display:flex;gap:10px;align-items:center;padding:10px 12px;border-top:1px solid #f1f5f9}#gc-td2-panel .rs .r:first-child{border-top:0}#gc-td2-panel .rt{flex:1;min-width:0;white-space:pre-wrap;overflow-wrap:anywhere}#gc-td2-panel .rs .rt{cursor:pointer}#gc-td2-panel .rt i{display:block;font-style:normal;color:#64748b;font-size:12.5px}#gc-td2-panel .ok{color:#16a34a;font-weight:900;width:20px;text-align:center}#gc-td2-panel .pp{border:1px solid #e2e8f0;border-radius:10px;margin-top:10px}'
 + '#gc-td2-panel .ct{margin-top:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px}#gc-td2-panel .ci{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}#gc-td2-panel .ci input{flex:1 1 170px;min-width:0;border:1px solid #cbd5e1;border-radius:9px;padding:9px 11px;font:16px Inter,Arial,sans-serif;background:#fff;color:#0f172a}#gc-td2-panel .er{color:#b91c1c;font-size:13px;font-weight:600;margin-top:4px}#gc-td2-panel .er.ok{color:#166534;width:auto;text-align:left}#gc-td2-panel .cd{margin-top:10px}#gc-td2-panel .cd summary{cursor:pointer;color:#475569;font-size:13px;font-weight:600;padding:8px 0}#gc-td2-panel .cd .gcq-card{margin:0!important}'
 + '#gc-td2-panel .fo{margin-top:8px}#gc-td2-panel .fo button,#gc-td2-panel .fo input{min-height:38px}#gc-td2-panel .td2-av{width:22px;height:22px;font-size:10px;margin:0}#gc-td2-panel .td2-apx .apx-edit>.apx-bs,#gc-td2-panel .td2-apx .apx-sb>div:first-child,#gc-td2-panel .td2-apx [data-apx-sb-x]{display:none}#gc-td2-panel .td2-apx{margin-top:10px}'
 + '#gc-td2-strip{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:2147483100;width:min(720px,calc(100vw - 20px));box-sizing:border-box;background:#fffbeb;color:#0f172a;border:1px solid #fcd34d;border-radius:12px;box-shadow:0 10px 30px rgba(15,23,42,.25);padding:10px 12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;font:14px/1.4 Inter,Arial,sans-serif}#gc-td2-strip div{flex:1 1 220px;min-width:0;overflow-wrap:anywhere}#gc-td2-strip button{font:inherit;font-weight:700;border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:9px;padding:8px 12px;min-height:40px;cursor:pointer}#gc-td2-strip .main{background:#16a34a;border-color:#16a34a;color:#fff}'
 + '@media (max-width:640px){#gc-td2-panel{padding:calc(14px + env(safe-area-inset-top,0px)) 8px calc(14px + env(safe-area-inset-bottom,0px))}#gc-td2-panel .p{padding:14px}}';
/* ── /TODOOPEN ── */
