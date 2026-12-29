#!/usr/bin/env python3
"""patch MKTEITHER (owner 12/28: "I want to eventually auto post our marketing posts but for now admin reviews and so does marketing manager
anyone that approves sends it in" and "The customers do not have to ok us posting pics. We will post pics").
The page half: one card for every marketing post that waits (tools/mkteither_block.js, word for word at the end of index.html), shown to the
Admins and the Marketing Manager in Approvals, To-Do, the phone and Marketing; the "Post by itself without a review" switch (Admins); no screen
asks for a customer's OK any more. Server half: netlify/functions/_lib/mktpost.js. Run it again: "already patched"."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(f): return open(os.path.join(R, f), encoding='utf-8', newline='').read()
def wr(f, t): p = os.path.join(R, f); open(p + '.new', 'w', encoding='utf-8', newline='').write(t); os.replace(p + '.new', p)
def ed(t, a, b, what, n=1):
    if not b: return t.replace(a, '')
    if b in t and (a not in b or t.count(a) == t.count(b) * b.count(a)): return t
    if t.count(a) != n: sys.exit('MKTEITHER: anchor "%s" found %d times' % (what, t.count(a)))
    return t.replace(a, b)
f = 'index.html'; t = t0 = rd(f)

# ── the approvals list: a post waits on every Admin, the Marketing Manager and the office, at once ──
P = "window._gcPostCard && window._gcPostCard.is(x)"
t = ed(t, "function waitingOnMe(x){\n", "function waitingOnMe(x){\n  if(" + P + ") return x.status === 'waiting' && window._gcPostCard.may();   /* patch MKTEITHER: a post waits on the Admins and the Marketing Manager at once; the first yes sends it */\n", 'waitingOnMe')
t = ed(t, "function canAct(x){ return x.status === 'waiting' && x.fieldOk !== false /* APPRSAFE */ && (isAdmin()", "function canAct(x){ if(" + P + ") return x.status === 'waiting' && window._gcPostCard.may(); return x.status === 'waiting' && x.fieldOk !== false /* APPRSAFE */ && (isAdmin()", 'canAct')
t = ed(t, "function visible(x){ return isAdmin() || pmIsMe(x) || officeMe(); }", "function visible(x){ return isAdmin() || pmIsMe(x) || officeMe() || !!(" + P + " && window._gcPostCard.him()); }", 'visible')
t = ed(t, "return isAdmin() || isPmPerson() || list.some(pmIsMe); }", "return isAdmin() || isPmPerson() || !!(window._gcPostCard && window._gcPostCard.him()) || list.some(pmIsMe); }", 'showButton')
t = ed(t, "if(v){ list = merge(list, v); loadedAt = Date.now(); } } paint(); try{ obReplay(); }catch(e){} return list; })", "if(v){ list = merge(list, v); loadedAt = Date.now(); } } paint(); try{ window.dispatchEvent(new Event('gc-appr')); }catch(e){} /* patch MKTEITHER */ try{ obReplay(); }catch(e){} return list; })", 'load')
t = ed(t, "        notes[id] = j.scheduled ? (window._gcCQSay ? window._gcCQSay(j) : '⏰ Scheduled') /* patch CUSTQUIET: approved 7 PM–7 AM → 7:00 AM */ : j.sent ?", "        notes[id] = j.say ? s(j.say) /* patch MKTEITHER: what really happened to a post */ : j.scheduled ? (window._gcCQSay ? window._gcCQSay(j) : '⏰ Scheduled') /* patch CUSTQUIET: approved 7 PM–7 AM → 7:00 AM */ : j.sent ?", 'act0 note')
t = ed(t, "function stepLabel(x){\n  if(x.status === 'sent')", "function stepLabel(x){\n  if(x.status !== 'waiting' && x.status !== 'sending' && " + P + ") return '<span style=\"color:#374151\">' + esc(window._gcPostCard.past(x)) + '</span>';   /* patch MKTEITHER */\n  if(x.status === 'sent')", 'stepLabel')
t = ed(t, "function card(x){\n  var id = esc(x.id), act1 = canAct(x), lastStep", "function card(x){\n  if(x.status === 'waiting' && " + P + ") return window._gcPostCard.html(x);   /* patch MKTEITHER */\n  var id = esc(x.id), act1 = canAct(x), lastStep", 'APPR card')

t = ed(t, "KIND[k] || (/^mkt|social|post/i.test(k)", "KIND[k] || (/^mkt|^soc_|social|post/i.test(k)", 'list kind words')   # patch POSTCARDS: never "Soc week"
t = ed(t, "function kindOf(x){ return KIND[x.kind] || s(x.kind).replace(/_/g, ' '); }", "KIND.social_post = 'Post for our pages'; KIND.soc_week = 'A week of posts for our pages'; KIND.mkt_postretry = 'A post to try again';   /* patch POSTCARDS */\nfunction kindOf(x){ return KIND[x.kind] || s(x.kind).replace(/_/g, ' '); }", 'APPR kind words')

# ── the ✅ queue (To-Do, the phone's Approvals) ──
t = ed(t, "function isPost(x){ return !!x && /^(social_post|soc_week)$/.test(x.kind); }", "function isPost(x){ return !!x && /^(social_post|soc_week|mkt_postretry)$/.test(x.kind); }", 'isPost')
t = ed(t, "function card(x){\n  var id = esc(x.id), b = busy[x.id], last = lastStep(x);", "function card(x){\n  if (isPost(x) && x.status === 'waiting' && window._gcPostCard) return window._gcPostCard.html(x);   /* patch MKTEITHER: the picture, the words, where and when, two buttons */\n  var id = esc(x.id), b = busy[x.id], last = lastStep(x);", 'AP2 card')
t = ed(t, "    if(j.ok) notes[id] = j.scheduled ? (window._gcCQSay", "    if(j.ok) notes[id] = j.say ? s(j.say) /* patch MKTEITHER */ : j.scheduled ? (window._gcCQSay", 'AP2 note')
t = ed(t, "function openPreview(id){\n  var c = C(); var x = ((c && c.all) || []).filter(function(y){ return y.id === id; })[0]; if(!x) return;\n", "function openPreview(id){\n  var c = C(); var x = ((c && c.all) || []).filter(function(y){ return y.id === id; })[0]; if(!x) return;\n  if (isPost(x) && x.status === 'waiting' && window._gcPostCard && window._gcPostCard.open(id)) return;   /* patch MKTEITHER */\n", 'openPreview')

t = ed(t, "[x.id, x.status, x.step, x.updatedAt]; }), notes, busy, isAdmin()]);", "[x.id, x.status, x.step, x.updatedAt]; }), notes, busy, isAdmin(), !!window._gcPostCard /* patch MKTEITHER: a page opened before the last script had come draws its posts again */]);", 'AP2 sig')

t = ed(t, "window._gcAp2Refresh = function(){ return (window._gcApprovalsRefresh ?", "window.addEventListener('gc-appr', function(){ paintAll(false); });   /* patch MKTEITHER: what somebody else decided leaves this list when the next look comes in (no extra call) */\nwindow._gcAp2Refresh = function(){ return (window._gcApprovalsRefresh ?", 'AP2 follow')

t = ed(t, "if(ov.__aps && window._gcApprPhoneSec){ window._gcApprPhoneSec.refresh(); return; }", "if(ov.__aps && window._gcApprPhoneSec){ var old = ov.querySelector('.' + SEC); if(old) old.remove(); /* patch MKTEITHER: a plain list drawn while the page still loaded stayed on top and never changed */ window._gcApprPhoneSec.refresh(); return; }", 'phone leftover list')

t = ed(t, 'if (!sec && KEEP.sec && KEEP.page === p && !KEEP.sec.isConnected) {', 'if (!sec && KEEP.sec && KEEP.page === p && !KEEP.sec.isConnected && !p.__aps /* patch MKTEITHER: the page in sections has every card itself; an old plain list put back here never changed again */) {', 'APPRSMOOTH keep')   # tools/apprsmooth_block.js too

# ── the computer's Approvals ──
t = ed(t, "function afTick(r){ return !!(r && r.mine", "function afTick(r){ if (r && r.src === 'queue' && W._gcPostCard && W._gcPostCard.is(r)) return false; /* patch MKTEITHER: a post is looked at, never ticked in a pile */ return !!(r && r.mine", 'afTick')
t = ed(t, "function rowHtml(r, now, where){\n", "function rowHtml(r, now, where){\n  if (r.src === 'queue' && W._gcPostCard && W._gcPostCard.is(r)) { var px = queue().filter(function(y){ return s(y.id) === s(r.id); })[0]; if (px && px.status === 'waiting') return '<div class=\"apx-row\" data-k=\"' + esc(r.key) + '\" style=\"padding:0;border:0;background:none;box-shadow:none\">' + W._gcPostCard.html(px) + '</div>'; }   /* patch MKTEITHER */\n", 'rowHtml')
t = ed(t, "    if (!j.alreadySay) toast(j.ok ? (j.scheduled ?", "    if (!j.alreadySay) toast(j.ok ? (j.say ? s(j.say) /* patch MKTEITHER */ : j.scheduled ?", 'APX toast')
t = ed(t, "    if (x.status === 'sent') chain.push('📤 sent ' + when(x.sentAt));\n", "    if (x.status === 'sent') chain.push(W._gcPostCard && W._gcPostCard.is(x) ? s((x.post || {}).say) || 'approved' /* patch MKTEITHER */ : '📤 sent ' + when(x.sentAt));\n", 'recent')
t = ed(t, "W._gcCanApproveInPlace = function(id){ var r = rowByKey(s(id)); return", "W._gcCanApproveInPlace = function(id){ var r = rowByKey(s(id)); if (r && r.src === 'queue' && W._gcPostCard && W._gcPostCard.is(r)) return false; /* patch MKTEITHER: opens the card with the picture */ return", 'inPlace can')
t = ed(t, "W._gcApproveInPlace = function(id){ var r = rowByKey(s(id)); if (!r ||", "W._gcApproveInPlace = function(id){ var r = rowByKey(s(id)); if (r && r.src === 'queue' && W._gcPostCard && W._gcPostCard.is(r)) return false; if (!r ||", 'inPlace do')

# ── the phone ──
t = ed(t, "function apprCount(){ try {", "function apprCount(){ try { if (W._gcPostCard && W._gcPostCard.him()) return W._gcPostCard.count();   /* patch MKTEITHER */", 'phone count', 2)   # the phone's home and the phone's menu
t = ed(t, "  var x = apprItems().filter(function(y){ return y.id === id; })[0]; if (!x) { openAllAppr(); return; }\n", "  var x = apprItems().filter(function(y){ return y.id === id; })[0]; if (!x) { openAllAppr(); return; }\n  if (/^ap2:/.test(x.id) && W._gcPostCard && W._gcPostCard.open(x.id.slice(4))) return;   /* patch MKTEITHER: the post, big */\n", 'phone openAppr')
t = ed(t, "    if (k === 'appr') { openAllAppr(); return; }\n", "    if (k === 'appr' && W._gcPostCard && W._gcPostCard.him()) { closeHome(); if (W._setView) W._setView('mmt_appr'); return; }   /* patch MKTEITHER: his posts, one tap */\n    if (k === 'appr') { openAllAppr(); return; }\n", 'phone bar')

# ── data-entry mode: a post a person approved does go out (owner 12/23), so its approval does not say "nothing was sent" ──
t = ed(t, r'''(/\/\.netlify\/functions\/portal\b/.test(url) && /"op"\s*:\s*"approve"/.test(body));''', r'''(/\/\.netlify\/functions\/portal\b/.test(url) && /"op"\s*:\s*"approve"/.test(body) && !(W._gcPostCard && W._gcPostCard.asks(body)));   /* patch MKTEITHER */''', 'pause note')

# ── Marketing: the data door carries the words and the picture ──
t = ed(t, "return call({ op: 'mm_approve', id: id, decision: decision || 'approve', reason: (extra && extra.reason) || '' }); };", "return call(Object.assign({}, extra || {}, { op: 'mm_approve', id: id, decision: decision || 'approve', reason: (extra && extra.reason) || '' })); };   /* patch MKTEITHER: + postId, text, photoRef */", 'approve call')
t = ed(t, "  if (W._gcMMData) return W._gcMMData.photosOf(pid);   /* patch MM: only jobs whose customer said yes */", "  if (W._gcMMData) return W._gcMMData.photosOf(pid);   /* patch MKTEITHER: every job's photos */", 'photosOf note')
t = ed(t, "function finishedJobs(days){\n", """/* patch MKTEITHER: the one rule on the page (owner 12/28: "The customers do not have to ok us posting pics"). No OK is needed for any job. askedNot =
   it is recorded that this customer asked us not to post: the person who approves sees one line, nothing is blocked. */
function askedNot(pid){ if (!s(pid)) return false; var r = MK.get('perms', 'job_' + pid), p = projects().filter(function(x){ return s(x.id) === s(pid); })[0]; if (r && typeof r.asked === 'boolean') return r.asked; if (r && typeof r.marketing === 'boolean') return r.marketing === false; return !!(p && (p.askedNot === true || p.marketingOptOut === true || p.noMarketing === true || p.mktOptOut === true || p.marketingOk === false || p.mktPhotoOk === false)); }
var ASKED = 'This customer asked us not to post their job.';
function finishedJobs(days){
""", 'askedNot')
t = ed(t, "W._gcMktExt = { SECS: SECS,", "W._gcMktExt = { askedNot: askedNot, ASKED: ASKED, SECS: SECS,", 'export')
t = ed(t, "toast('Stage 3 (Autopilot): approved — it posts after the 24-hour veto window. Pause it in 🗓 Week plan if needed.');", "toast('It goes out by itself in 24 hours. Pause it before then if you need to.');", 'auto toast')

# ── Marketing > Approvals (Admins, the office) ──
t = ed(t, "(adm ? 'Approve and it goes out at its time.' : 'Owner 1 or Owner 2 approve these (the office may after 24 hours).')", "'A post waits for an Admin or the Marketing Manager. The first yes sends it.' + (adm ? '' : ' Campaigns and ads need an Admin.')", 'approvals words')
t = ed(t, "    (l.length ? l.slice(0, 40).map(function(x){ var w = x.status === 'waiting', img = x.meta && x.meta.image;\n", "    (l.length ? l.slice(0, 40).map(function(x){ var w = x.status === 'waiting', img = x.meta && x.meta.image, PC = W._gcPostCard && W._gcPostCard.is(x) ? W._gcPostCard : null;\n      if (PC) return w ? PC.html(x) : '<div class=\"gmt-card\"><b>' + esc(x.title || 'Post') + '</b><div class=\"gmt-muted\">' + esc(PC.past(x)) + '</div></div>';   /* patch MKTEITHER */\n", 'approvals card')

# ── no screen asks for a customer's OK ──
t = ed(t, "Use a finished job photo (customer OK) or a tip from the Ad library.", "Use a finished job photo or a tip from the Ad library.", 'coach')
t = ed(t, "a short branded slideshow video from job photos (customer OK required)", "a short branded slideshow video from job photos", 'reels tile')
a = t.find("function permOk(pid){ var r = MK.get('perms', 'job_' + pid); var p = proj(pid);"); z = t.find("function setPerm(pid, on){")
if a >= 0 and z > a: t = t[:a] + t[t.index('\n', z) + 1:]
t = ed(t, "var t = TPL[f.tpl] || TPL.working, pOk = f.pid && permOk(f.pid);", "var t = TPL[f.tpl] || TPL.working;", 'flyer ok')
a = t.find("    (f.pid ? '<label style=\"display:flex;gap:6px;align-items:center;font-weight:600\"><input type=\"checkbox\" id=\"fl-perm\"")
if a >= 0: t = t[:a] + "    (f.pid ? '<label style=\"display:flex;gap:6px;align-items:center;font-weight:600\"><input type=\"checkbox\" id=\"fl-photo\"' + (f.photo ? ' checked' : '') + '> Put a photo of this job on it</label>' + (X.askedNot(f.pid) ? '<div class=\"gmt-warn\">' + X.ASKED + '</div>' : '') : '') +   /* patch MKTEITHER */\n" + t[t.index('\n', a) + 1:]
a = t.find("ACT['fl-perm'] = function(b){")
if a >= 0: t = t[:a] + t[t.index('\n', a) + 1:]
t = ed(t, "  if (f.photo && f.pid && permOk(f.pid)) { var ph", "  if (f.photo && f.pid) { var ph", 'flyer print')
t = ed(t, "never the house number or the name; a photo only with the customer\\'s OK). Each draft waits on ✅ Approvals, then posts", "never the house number or the name). Each draft waits on ✅ Approvals, then posts", 'gbp words')
t = ed(t, "done.map(function(p){ var ok = permOk(p.id), has =", "done.map(function(p){ var no = X.askedNot(p.id), has =", 'gbp ok')
t = ed(t, "(ok ? '<span class=\"gmt-chip approved\">photo OK</span>' : '<span class=\"gmt-muted\">no photo OK</span>')", "(no ? '<span class=\"gmt-muted\">Asked us not to post</span>' : '')", 'gbp chip')
t = ed(t, "gbpDraft: true }); if (permOk(p.id)) { var ph = X.photosOf(p.id)[0]; if (ph) f.photoRef = ph.ref; } go('social', f); };", "gbpDraft: true }), ph = X.photosOf(p.id)[0]; if (ph) f.photoRef = ph.ref; go('social', f); };", 'gbp draft')
t = ed(t, "  var ok = RL.pid && permOk(RL.pid), ph = RL.pid ?", "  var ph = RL.pid ?", 'reel ok')
t = ed(t, "Pick a job, check the customer said OK, pick 3–8 photos", "Pick a job, pick 3–8 photos", 'reel words')
a = t.find("    (RL.pid ? '<label style=\"display:flex;gap:6px;align-items:center;font-weight:600\"><input type=\"checkbox\" data-a=\"rl-perm\"")
if a >= 0: t = t[:a] + "    (RL.pid && X.askedNot(RL.pid) ? '<div class=\"gmt-warn\" style=\"margin-top:8px\">' + X.ASKED + '</div>' : '') + '</div>';   /* patch MKTEITHER */\n" + t[t.index('\n', a) + 1:]
a = t.find("  if (RL.pid && !ok) return h + '<div class=\"gmt-warn\">No video without the customer\\'s OK.</div>';\n")
if a >= 0: t = t[:a] + t[t.index('\n', a) + 1:]
a = t.find("ACT['rl-perm'] = function(b){")
if a >= 0: t = t[:a] + t[t.index('\n', a) + 1:]
t = ed(t, "note: 'Customer OK for marketing recorded', n: 1,", "note: '', n: 1,", 'reel note')
t = ed(t, "'no-ok': 'Needs the customer\\'s OK for marketing',", "'no-ok': 'This customer asked us not to post',", 'BA_L')

# ── the stage words, the week plan (SC = netlify/functions/_lib/soc-content.js word for word) ──
S = rd('netlify/functions/_lib/soc-content.js'); sa = S.index('var ASTAGES = ['); sz = S.index('];', sa)
ta = t.find('var ASTAGES = ['); tz = t.index('];', ta)
if t.count('var ASTAGES = [') != 1: sys.exit('MKTEITHER: ASTAGES')
t = t[:ta] + S[sa:sz] + t[tz:]
t = ed(t, "Nothing goes out until the week is approved (stage ' + SC.stageCfg(c).stage + ').</div>", "Nothing goes out until an Admin or the Marketing Manager approves the week.</div>", 'week words')
a = t.find("office() ? (W._gcMMData && +((STATE.st || {}).stage || 1) < 2 && w.status === 'waiting' ? '<span class=\"gmt-muted\">")
if a >= 0:
    z = t.index("/* patch MKTFIX8 */ : '') +\n", a)
    t = t[:a] + "office() ? '<button class=\"gmt-btn g\" data-a=\"soc-approve-week\" data-id=\"' + esc(w.id) + '\"' + (STATE.busy === 'week' ? ' disabled' : '') + '>✅ Approve the week</button>'   /* patch MKTEITHER: an Admin or the Marketing Manager, whatever the stage */ : '') +\n" + t[z + len("/* patch MKTFIX8 */ : '') +\n"):]
t = ed(t, "toast('Stage 3: approved by Autopilot — posts after the 24-hour veto.');", "toast('The week goes out by itself in 24 hours. Pause a post before then if you need to.');", 'week auto')
t = ed(t, "toast(r && r.ok ? '✅ The week is approved — each post goes out on its day.' :", "toast(r && r.ok ? s(r.say) || 'The week is approved. Each post goes out on its day.' :", 'week yes')

# ── the media library ──
a = t.find("function permOk(pid){ var r = MK.get('perms', 'job_' + pid), p = proj(pid);")
if a >= 0: t = t[:a] + "/* patch MKTEITHER: only the PUBLIC WEBSITE still goes by a recorded yes from the customer; a post does not */\nfunction webOk(pid){ var r = MK.get('perms', 'job_' + pid), p = proj(pid); return !!((r && r.marketing === true) || (p && (W._gcMMData ? p.webOk === true : p.marketingOk === true || p.mktPhotoOk === true))); }\n" + t[t.index('\n', a) + 1:]
t = ed(t, "out.forEach(function(x){ x.perm = x.permAlways || (x.jobId ? permOk(x.jobId) :", "out.forEach(function(x){ x.asked = !!x.jobId && X.askedNot(x.jobId); x.web = x.permAlways || (x.jobId ? webOk(x.jobId) :", 'library flag')
t = ed(t, "    if (f.perm === 'ok' && !x.perm) return false; if (f.perm === 'no' && x.perm) return false;\n", "", 'library filter')
t = ed(t, "<div class=\"gmt-kpi\"><b>' + all.filter(function(x){ return x.perm; }).length + '</b><span>OK to use publicly</span></div>", "<div class=\"gmt-kpi\"><b>' + all.filter(function(x){ return x.kind === 'photo'; }).length + '</b><span>photos</span></div>", 'library count')
a = t.find("    '<select data-soc-f=\"perm\"><option value=\"\">Any permission</option>")
if a >= 0: t = t[:a] + t[t.index('\n', a) + 1:]
t = ed(t, "(x.perm ? '<span style=\"color:#166534\">✓ OK to post</span>' : '<span style=\"color:#9a3412\">✗ no customer OK</span>') + (x.tags.length ? ' · <span", "(x.asked ? '<span style=\"color:#92400e\">Asked us not to post</span>' : '') + (x.tags.length ? (x.asked ? ' · ' : '') + '<span", 'library label')
t = ed(t, "Job photos show up here by themselves once the office ticks “The customer said OK to use photos of this job in marketing” on the job (🗞 Neighborhood flyers or 🎬 Reel kit).", "Job photos show up here by themselves.", 'library empty')
a = t.find("  var bad = l.filter(function(x){ return !x.perm; }); if (bad.length) { toast('No customer OK for ' + bad.length + ' of them — only photos")
if a >= 0: t = t[:a] + t[t.index('\n', a) + 1:]
t = ed(t, "return !x.perm; }); if (bad.length) { toast('No customer OK for ' + bad.length + ' of them — they cannot go on the website.', true); return; }", "return !x.web; }); if (bad.length) { toast(bad.length + ' of them cannot go on the website: it shows only jobs whose customer agreed to that. You can post them.', true); return; }", 'library web')

# ── the Marketing Manager's own screens ──
t = ed(t, "' waiting for my OK — <a href=\"#\"", "' waiting for a yes: <a href=\"#\"", 'todo words')
t = ed(t, "d: 'The marketing drafts waiting — the ones I may approve are marked'", "d: 'Posts that wait for a yes, and the other drafts'", 'mmappr words')
a = t.find("function loadAppr(){ W._gcMMData.loadApprovals()"); z = t.find("ACT['mm-yes'] = function(b){")
if a < 0: a = t.find('function loadAppr(){ if (!W._gcMMData)')
if a >= 0 and z > a:
    t = t[:a] + """function loadAppr(){ if (!W._gcMMData) { ST.appr = []; if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); return; } W._gcMMData.loadApprovals().then(function(l){ ST.appr = l; if (UI.sec === 'mmappr') draw(); }); }
/* patch MKTEITHER: posts first, on the card everybody sees (the first yes sends it); then the other drafts, by the rules they had */
VIEWS.mmappr = function(){
  var PC = W._gcPostCard, first = !ST.appr; if (first) { ST.appr = 'loading'; loadAppr(); }
  var posts = PC ? PC.waiting() : [], l = W._gcMMData ? W._gcMMData.approvals().filter(function(x){ return !(PC && PC.is(x)); }) : [], wait = l.filter(function(x){ return x.status === 'waiting'; }), past = l.filter(function(x){ return x.status !== 'waiting'; }).slice(-15).reverse(), hist = PC ? PC.history(PC.list()) : '', h = '';
  if (ST.appr === 'loading' && !posts.length && !l.length) return '<div class="gmt-card"><div class="gmt-muted">Loading…</div></div>';
  h += '<style>@media(max-width:700px){.gmt-head{position:static}}</style><div style="max-width:820px;margin:0 0 12px"><h2 style="margin:0 0 2px;font-size:18px;color:#111827">' + (posts.length ? (function(n){ return n + (n === 1 ? ' post waits' : ' posts wait'); })(window._gcPostCard.posts(posts)) + ' for a yes' : 'No posts are waiting') + '</h2>' + (posts.length ? '<div class="gmt-muted">You and the Admins see the same ones. The first yes sends it.</div>' : '') + '</div>' + posts.map(PC ? PC.html : String).join('');
  if (wait.length) h += '<div class="gmt-card"><h2 style="color:#111827">Other drafts (' + wait.length + ')</h2><div class="gmt-muted">Replies, campaigns and ads. Anything that costs money goes to an Admin.</div>' + wait.map(function(x){ return '<div class="gmt-card" style="margin:8px 0" data-mm-appr="' + esc(x.id) + '"><div class="gmt-row" style="justify-content:space-between"><b>' + esc(x.title) + '</b>' + (x.mine ? X.chip('approved').replace(/>[^<]*</, '>I may approve<') : X.chip('waiting').replace(/>[^<]*</, '>Needs an admin<')) + '</div>' +
    '<div class="gmt-muted">' + esc(x.to || '') + (arr(x.flags).length ? ' · ' + esc(x.flags.map(function(f){ return SC.FLAG_L[f] || f; }).join(', ')) : '') + '</div>' + (x.html ? '<div style="margin-top:8px;max-height:320px;overflow:auto;border-top:1px solid #eef1f6;padding-top:8px">' + x.html + '</div>' : '') +
    (x.mine ? '<div class="gmt-row" style="margin-top:8px"><button class="gmt-btn g" data-a="mm-yes" data-id="' + esc(x.id) + '">✓ Approve</button><input id="mm-rj-' + esc(x.id) + '" placeholder="Why not (optional)"><button class="gmt-btn r" data-a="mm-no" data-id="' + esc(x.id) + '">Not now</button></div>' : '') + '</div>'; }).join('') + '</div>';
  if (hist || past.length) h += '<div class="gmt-card" style="max-width:820px"><h2 style="color:#111827">Decided lately</h2>' + hist + past.map(function(x){ return '<div class="gmt-muted" style="border-top:1px solid #e5e7eb;padding:10px 0">' + esc(x.title) + ': ' + esc(x.status) + (x.decidedBy ? ' (' + esc(x.decidedBy) + ')' : '') + '</div>'; }).join('') + '</div>';
  return h;
};
""" + t[z:]
t = ed(t, "> Marketing Manager approves at stage 2 (like the office; flagged drafts and paid ads still go to an admin)</label></div>';", "> Marketing Manager approves review replies and campaigns at stage 2 (flagged drafts and paid ads still go to an admin). Posts he can always approve.</label></div>' +\n    (admin() ? '<div class=\"gmt-card\"><label style=\"display:flex;gap:8px;align-items:center;font-weight:600\"><input type=\"checkbox\" data-a=\"mm-set\" data-k=\"autoPost\"' + (m.autoPost === true ? ' checked' : '') + '><span>Post by itself without a review: <b>' + (m.autoPost === true ? 'On' : 'Off') + '</b></span></label><div class=\"gmt-muted\">Off: every post waits for an Admin or the Marketing Manager. On: ordinary posts and week plans go out by themselves a day after they are made. A post with a price, a customer\\'s words or a holiday still waits.</div></div>' : '');   /* patch MKTEITHER */", 'the switch')

# ── two staff papers still said a customer has to agree first (owner 12/28: "The customers do not have to ok us posting pics") ──
t = ed(t, "The company\\'s marketing team posts only photos the customer agreed to in writing, with addresses and faces removed.", "The company\\'s marketing team picks the job photos the company posts, with addresses and faces removed.", 'photo policy')
t = ed(t, "'Post job photos only with the customer\\'s written consent and with addresses, faces and documents removed.'", "'Post job photos with addresses, faces and documents removed.'", 'marketing job description')

# ── the card itself: after the last script ──
B = '\n<script id="gc-patch-mkteither">\n' + rd('tools/mkteither_block.js') + '</script><!-- /MKTEITHER -->'
a = t.find('\n<script id="gc-patch-mkteither">')
if a >= 0: z = t.index('</script><!-- /MKTEITHER -->', a) + len('</script><!-- /MKTEITHER -->'); t = t[:a] + B + t[z:]
else: i = t.rindex('</script>') + 9; t = t[:i] + B + t[i:]
if t == t0: print('MKTEITHER: already patched')
else: wr(f, t); print('MKTEITHER: index.html patched')
