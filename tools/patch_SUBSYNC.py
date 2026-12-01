# patch PORTALSUBS (tools/patch_SUBSYNC.py) — owner 12/1: "all these new subs signed in the portal — all their info should be in my Subs tab,
# all documents, phone numbers etc, it's not" + "now the subs are on here … took a minute or 2" + (🛡 Sub compliance table) "shouldn't be
# overlapping when I move column".
# The cause: the Subs sync (patch BIDSUBS / SUBSYNC, window._gcBidSubs — the one writer of the Subs list) only read bid-hub ?subs=1:
# APPROVED role 'sub' accounts, a few fields and the sign-up papers copied at approval. Pending sign-ups, suppliers, suspended accounts,
# team members, papers uploaded later (My Documents / subdocs), last sign-in and bids never came; and it ran 25 s after a load, then every
# 10 minutes — nothing told it a sub had signed up (the 1–2 minute wait).
# Now the same sync also reads sub-accounts.js crm-feed (every account) and merges it with sub-match.js portalApply (fill blanks, never a
# person's value: "portal says X" beside it; papers linked, signed on demand; compliance fields from the papers), runs 6 s after a load,
# the moment the Subs tab opens and when the server's marker gc_kv gc_portal_subs_sig changes (live feed), + "↻ Bring in portal subs".
p = 'index.html'; s = open(p, encoding='utf-8').read()
assert 'PORTALSUBS' not in s
def sub(a, b):
    global s
    assert s.count(a) == 1, (a[:80], s.count(a)); s = s.replace(a, b)

# ── the sync (gc-patch-bidsubs): + the portal feed, sooner ──
sub("""later(function(){ run({ why: 'load' }); }, 25000);""",
    """later(function(){ run({ why: 'load' }); }, 6000);   /* patch PORTALSUBS: was 25 s (part of the "minute or 2"); the Subs tab and the server's marker run it too */""")
sub("""  var M = SM(), n = low(v.source) === 'bid portal' ? fill(v, x) : 0;   /* what they typed first, then the papers */""",
    """  var M = SM(), n = /^(bid )?portal$/.test(low(v.source)) ? fill(v, x) : 0;   /* what they typed first, then the papers */   /* patch PORTALSUBS: + a record made from a portal sign-up */""")
sub("""function apply(list, why){
  if (!ready()) return { skipped: 'the Subs list is not loaded yet' };""",
    """function apply(list, why, feed){   /* patch PORTALSUBS: + feed (sub-accounts crm-feed: every portal account) */
  if (!ready()) return { skipped: 'the Subs list is not loaded yet' };""")
sub("""    var lost = (s(r.bidPortalUserId) && !s(c.bidPortalUserId)) ||""",
    """    var lost = (s(r.bidPortalUserId) && !s(c.bidPortalUserId)) || (r.portal && !c.portal) ||   /* patch PORTALSUBS */""")
sub("""  save(add, upd);
  var names = add.map(function(a){ return a.name; });""",
    """  /* patch PORTALSUBS: every portal account (pending / approved / suspended, subs and suppliers) — the shared portalApply on the newest
     copies (this run's own changes included); what it adds / changes goes out in the same save */
  var PR = null;
  if (Array.isArray(feed) && SM() && SM().portalApply) {
    try {
      var base = cur.map(function(r){ return (r && upd[s(r.id)]) || r; }).concat(add);
      PR = SM().portalApply(feed, base, { tomb: tomb, decisions: decOf(), at: at });
      PR.add.forEach(function(r){ add.push(r); });
      Object.keys(PR.upd).forEach(function(k){ var i = -1; add.forEach(function(a, j){ if (s(a.id) === k) i = j; }); if (i > -1) add[i] = PR.upd[k]; else upd[k] = PR.upd[k]; });
      LAST.portal = { at: Date.now(), added: PR.add.length, updated: PR.changes.filter(function(c){ return !c.isNew; }).length, changes: PR.changes, review: PR.review, accounts: feed.length, why: why || '' };
    } catch (e) { warn(e); }
  }
  save(add, upd);
  var names = add.map(function(a){ return a.name; });""")
sub("""  if (add.length) { try { if (W._gcToast) W._gcToast('🏗 ' + add.length + ' new sub' + (add.length === 1 ? '' : 's') + ' from the bid portal added to Subs: ' + names.slice(0, 4).join(', ') + (add.length > 4 ? '…' : '')); } catch (e) {} }""",
    """  if (add.length) { try { if (W._gcToast) W._gcToast('🏗 ' + add.length + ' new from the portal added to Subs: ' + names.slice(0, 4).join(', ') + (add.length > 4 ? '…' : '')); } catch (e) {} }""")
sub("""  return { added: add.length, names: names, merged: merged, papers: Object.keys(upd).length, same: Object.keys(SAME) };
}""", """  return { added: add.length, names: names, merged: merged, papers: Object.keys(upd).length, same: Object.keys(SAME), portal: PR ? LAST.portal : null };
}""")
# run(): the portal feed beside bid-hub's list (one run, one save); a failed feed never stops the rest
sub("""  BUSY = p.then(function(x){
    LAST.status = x.status; LAST.n++;
    if (x.err || !x.j || !Array.isArray(x.j.subs)) {
      LAST.err = x.err || 'no list'; LAST.at = Date.now();
      if (x.status !== 403) retryLater();   /* 403 = this person may not see the sub list: nothing to retry */
      return { error: LAST.err, status: x.status };
    }
    RETRY = 0; LAST.err = ''; LAST.okAt = Date.now();
    return apply(x.j.subs, opts.why || 'sync');
  })""", """  var fp = feedGet();   /* patch PORTALSUBS */
  BUSY = Promise.all([p, fp]).then(function(xx){
    var x = xx[0], fd = xx[1] || {};
    LAST.status = x.status; LAST.n++; LAST.feedErr = fd.err || ''; if (!fd.err) LAST.feedAt = Date.now();
    if (x.err || !x.j || !Array.isArray(x.j.subs)) {
      LAST.err = x.err || 'no list'; LAST.at = Date.now();
      if (x.status !== 403) retryLater();   /* 403 = this person may not see the sub list: nothing to retry */
      if (Array.isArray(fd.list)) { var r0 = apply([], opts.why || 'sync', fd.list); return Object.assign({ error: LAST.err, status: x.status }, r0 && r0.portal ? { portal: r0.portal } : {}); }   /* patch PORTALSUBS: the portal accounts still come */
      return { error: LAST.err, status: x.status };
    }
    RETRY = 0; LAST.err = ''; LAST.okAt = Date.now();
    return apply(x.j.subs, opts.why || 'sync', fd.list);
  })""")
sub("""/* ✅ Approve: the sub goes on the Subs list now, from what they signed up with; the sync after it adds the address, licenses and papers */""",
    """/* patch PORTALSUBS: every portal account (sub-accounts.js crm-feed — staff only, read only), 45 s at most; an error is { err } */
function feedGet(){
  var done = false;
  return new Promise(function(res){
    var t = later(function(){ if (!done) { done = true; res({ err: 'no answer in 45 s' }); } }, 45000);
    Promise.resolve().then(function(){ return F().call(W, '/.netlify/functions/sub-accounts', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'crm-feed' }) }); })
      .then(function(r){ return r.json().catch(function(){ return null; }).then(function(j){ return r.ok && j && Array.isArray(j.accounts) ? { list: j.accounts } : { err: s(j && j.error) || ('the server answered ' + r.status) }; }); },
        function(e){ return { err: s(e && e.message) || 'no connection' }; })
      .then(function(x){ if (!done) { done = true; try { clearTimeout(t); } catch (e) {} res(x); } });
  });
}
/* ✅ Approve: the sub goes on the Subs list now, from what they signed up with; the sync after it adds the address, licenses and papers */""")
sub("""  same: function(){ return Object.keys(SAME).map(function(k){ return SAME[k]; }); }, decideSame: decideSame,""",
    """  same: function(){ return Object.keys(SAME).map(function(k){ return SAME[k]; }); }, decideSame: decideSame, portal: function(){ return LAST.portal ? Object.assign({}, LAST.portal) : null; },   /* patch PORTALSUBS */""")

# ── the Subs tab (🛡 Sub compliance component) ──
sub("""e.jsx("button",{style:ht,onClick:()=>te(!g),children:"+ Add Sub"}),""",
    """e.jsx("button",{style:ht,onClick:()=>te(!g),children:"+ Add Sub"}),window._gcPortalSub?e.jsx("span",{"data-gcps-host":"1",dangerouslySetInnerHTML:{__html:window._gcPortalSub.button()}}):null/* patch PORTALSUBS */,""")
sub("""children:e.jsx("b",{style:{cursor:"pointer",color:u.acc2},onClick:()=>_(w.id),children:w.name})})""",
    """children:[e.jsx("b",{style:{cursor:"pointer",color:u.acc2},onClick:()=>_(w.id),children:w.name}),window._gcPortalSub&&(w.portal||w.source==="portal")?e.jsx("div",{dangerouslySetInnerHTML:{__html:window._gcPortalSub.chips(w)}}):null/* patch PORTALSUBS */]})""")
sub("""e.jsx("td",{style:{padding:"5px 8px"},children:w.trade||"—"})""",
    """e.jsx("td",{style:{padding:"5px 8px"},children:window._gcPortalSub?e.jsx("div",{dangerouslySetInnerHTML:{__html:window._gcPortalSub.trades(w.trade)}}):(w.trade||"—")})/* patch PORTALSUBS: 2 lines + "+N more" */""")
sub("""L.length===0?e.jsx(Zn,{t:"No subs",d:"Add subcontractors to track compliance"}):e.jsxs("table",{style:{width:"100%",borderCollapse:"collapse",fontSize:12,border:`1px solid ${u.bdr}`,borderRadius:6},children:[""",
    """L.length===0?e.jsx(Zn,{t:"No subs",d:"Add subcontractors to track compliance"}):e.jsx("div",{className:"gc-subcomp-wrap",children:e.jsxs("table",{className:"gc-subcomp",style:{width:"100%",borderCollapse:"collapse",fontSize:12,border:`1px solid ${u.bdr}`,borderRadius:6},children:[""")
sub("""children:"Edit"})})]},w.id)})})]})""", """children:"Edit"})})]},w.id)})})]})})/* patch PORTALSUBS: the table in its own sideways-scrolling box */""")
sub("""children:"No files attached — upload COI, W-9, or other docs"})]})""",
    """children:"No files attached — upload COI, W-9, or other docs"})]}),window._gcPortalSub&&w.portal?e.jsx("div",{"data-gcps-host":"detail",dangerouslySetInnerHTML:{__html:window._gcPortalSub.detail(w)}}):null/* patch PORTALSUBS: the portal account + its papers */""")

# ── the UI block, after the sync ──
tail = open('tools/portalsubs_tail.js', encoding='utf-8').read()
sub("""<script id="gc-patch-subacct">""", tail + """<script id="gc-patch-subacct">""")
open(p, 'w', encoding='utf-8').write(s); print('PORTALSUBS (SUBSYNC) applied')
