/* __GC_PATCH_APPRSMOOTH__ — the phone ✅ Approvals tab feels like a page, not a pop-up (owner 12/8, iPhone Home-Screen app:
   "Feels glitchy and like a pop up, not smooth"). tools/patch_APPRSMOOTH.py · tools/apprsmooth_block.js (this text, word for word).
   Only the Field app on a phone (html.gc-pu-app), only the My Approvals page (body > [data-gc-ap2="green"]); a computer is unchanged.
   1. NO JUMPS. The page used to be drawn in steps: the cards first, then — up to 1.5 s later, each from its own delayed watcher —
      the "N to approve" line, "Approve all routine", the red "Escalated" badge, a third button, the "Open job" links. Each step
      pushed the list down. Now the browser's own MutationObserver (it reports before the screen is drawn) puts every piece in
      its final place in the same frame: the line and "Approve all routine" are made at once (the same elements their own code
      keeps up to date), and the late extras are kept out of the compact card (they show under "More").
      The approvals list is no longer rebuilt every refresh when nothing changed (a rebuild wiped the extras, which then came
      back one by one: the flashing); the scroll position and the focused button stay.
   2. COMPACT CARDS. One line each: the badges ("🔴 ASAP · 28 work hrs · ⏫ escalated · 👤 Admin"), the title
      ("First e-mail to new lead — <name>"), where it goes (e-mail / text / portal, once, small), what it says (2 lines, "More"
      opens the rest: what Approve does, attachments, Open job). The buttons are always in the card, above the tab bar:
      ✅ Approve · 🔕 Approve, don't send (records it, sends nothing — only where that is allowed) · ✕ Don't approve.
   3. ANSWER IN PLACE. A tap folds the card into one line — "✓ Approved · ↩ Undo" (5 s) — no pop-up, no "Are you sure",
      the list stays where it is. After 5 s (or when the app is closed) the decision goes through the same code as before.
   Console: __gcApprSmooth.state()   Off: localStorage gc_apprsmooth_off = '1'. */
(function(W, D){
'use strict';
if (W.__gcApprSmooth) return;
try { if (W.localStorage && W.localStorage.getItem('gc_apprsmooth_off') === '1') return; } catch (e) {}
var H = D.documentElement;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var CT = W.__GC_NATIVE_CLEARTIMEOUT__ || W.clearTimeout;
var UNDO_MS = 5000;
/* the browser's own MutationObserver (the page's governors hold every other observer's news for 120 ms – 1.5 s) */
var MO = (function(){
  try { var g = new W.MutationObserver(function(){}); var n = g && g._n ? g._n : g, C = n && n.constructor;
    for (var i = 0; i < 6 && C; i++) { if (/\[native code\]/.test(Function.prototype.toString.call(C))) return C; C = Object.getPrototypeOf(C); }
  } catch (e) {}
  return W.MutationObserver;
})();
var PEND = {}, OPEN = {}, FOCUS = null, KEEP = {};
var S = W.__gcApprSmooth = { settles: 0, kept: 0, cards: 0, decided: 0, undone: 0, committed: 0, errs: 0 };
function s(v){ return v == null ? '' : String(v).trim(); }
function warn(e){ S.errs++; try { console.warn('[GC APPRSMOOTH]', e && e.message || e); } catch (x) {} }
function page(){
  if (!H.classList.contains('gc-pu-app')) return null;
  var p = D.querySelector('body > [data-gc-ap2="green"]');
  return p && p.isConnected ? p : null;
}
/* "true" while the phone page is open: the approvals list is then redrawn only when something on it changed (patch AP2's paintAll) */
S.steady = function(){ return !!page(); };
function item(id){ try { var c = W._gcCustApprovals && W._gcCustApprovals(); var l = (c && c.all) || []; for (var i = 0; i < l.length; i++) if (l[i] && l[i].id === id) return l[i]; } catch (e) {} return null; }
function txt(e){ return String((e && e.textContent) || '').replace(/\s+/g, ' ').trim(); }
function plain(h){ return String(h || '').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<br\s*\/?>|<\/p>|<\/div>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim(); }
function el(tag, cls, t){ var e = D.createElement(tag); if (cls) e.className = cls; if (t != null) e.textContent = t; return e; }
function escalated(x){
  if (!x || x.status !== 'waiting' || x.step !== 'admin') return false;
  if (x.escalated) return true;
  var pa = (x.approvals || []).filter(function(a){ return a && a.step === 'pm'; }).slice(-1)[0];   /* patch APPRCLEAR: when it reached the admins (the server's clock) */
  var t = Date.parse(s(x.adminSince || (pa && pa.at) || x.createdAt)); return !!t && Date.now() - t >= 24 * 3600e3;
}
var LEADK = /lead|applicant/;
function leadName(x){
  var m = (x && x.meta) || {}, n = s(m.name);
  if (!n) n = s(x.jobName).replace(/^(website lead|new lead|job application|lead)\s*[—–-]\s*/i, '').replace(/\s*\([^)]*\)\s*$/, '');
  return n;
}
function titleOf(x, kindL, old){
  var t;
  if (LEADK.test(s(x.kind)) || /^(website lead|new lead)\b/i.test(s(x.jobName))) t = kindL.replace(/\bto a new lead\b/i, 'to new lead') + ' — ' + (leadName(x) || s(x.to));
  else if (s(x.title)) t = postOf(x) ? s(x.title).replace(/^\u{1F4E3}\s*/u, '') : s(x.title);
  else t = kindL + (s(x.jobName || x.jobId) ? ' — ' + s(x.jobName || x.jobId) : '');
  if (s(x.to)) t = t.split(' to ' + s(x.to)).join('');
  return t || old;
}
function postOf(x){ return /^(social_post|soc_week)$/.test(s(x && x.kind)); }   /* patch HOLCARD: a post for our pages, not an e-mail */
function whereOf(x){
  var m = (x && x.meta) || {}, out = [];
  if (postOf(x)) return '📣 ' + (s(x.to) || 'our pages');   /* patch HOLCARD */
  out.push(x.channel === 'sms' ? '💬 ' + (s(x.to) || 'text') : x.channel === 'portal' ? '📄 customer portal — no e-mail' : '✉️ ' + (s(x.to) || 'e-mail'));
  if (s(m.address)) out.push(s(m.address));
  else if (!LEADK.test(s(x.kind)) && s(x.jobName) && s(x.title)) out.push(s(x.jobName));
  return out.join(' · ');
}
function shortChip(t){
  return s(t).replace(/Customer waiting (\d+) work hours?/i, '$1 work hrs').replace(/Waiting over 24 ?h\b[^·]*/i, 'waiting 24 h+').replace(/\s+·\s*$/, '');
}
function whoChip(w){
  w = s(w);
  if (/^Needs an admin/i.test(w)) return '👤 Admin';
  var m = /^Needs PM (.*?) ?or the office/i.exec(w); if (m) return '👤 ' + (s(m[1]) ? 'PM ' + s(m[1]) : 'PM') + ' / office';
  return w ? '👤 ' + w.replace(/^Needs\s+/i, '') : '';
}

/* ── one card → compact, in place (AP2 draws the card; this only tags, shortens and adds) ── */
function compact(c){
  var id = c.getAttribute('data-id') || '';
  if (/^appr_(preq|psu)_/.test(id)) return;   /* the request / sign-up cards have their own buttons */
  var x = item(id); if (!x) return;
  if (c.__gcAs) { paintDone(c, id); return; }
  c.__gcAs = 1; S.cards++;
  c.classList.add('gc-as-card'); if (OPEN[id]) c.classList.add('gc-as-open');
  var kids = Array.prototype.slice.call(c.children), plainDivs = [], chips = null, acts = null, foot = null;
  kids.forEach(function(k){
    if (k.classList.contains('gcao-line')) { chips = k; return; }
    if (k.classList.contains('_ap2Note')) { k.classList.add('gc-as-keep'); return; }
    if (k.querySelector && k.querySelector('._ap2Yes, ._ap2No')) { acts = k; return; }
    if (k.querySelector && k.querySelector('._ap2Prev')) { foot = k; return; }
    if (k.tagName === 'DIV' && !k.className) plainDivs.push(k);
  });
  var title = plainDivs[0], sub = plainDivs[1], who = null, say = null;
  plainDivs.slice(2).forEach(function(d){
    var t = txt(d);
    if (!who && /^Needs (an admin|PM)/.test(t)) { who = d; d.classList.add('gc-as-who'); return; }
    if (!say && /f1f5f9|241, 245, 249/.test(d.getAttribute('style') || '')) { say = d; return; }
    if (/^Last try:|^✏️/.test(t) || (x.kind === 'dup_review' && /^For the office/.test(t))) d.classList.add('gc-as-keep');   /* patch TODOOPEN: a duplicate card names both jobs */
  });
  var kindL = sub ? txt(sub).split(' · ')[0] : s(x.kind).replace(/_/g, ' ');
  /* badges: one line */
  if (!chips) { chips = el('div', 'gcao-line'); c.insertBefore(chips, c.firstChild); }
  chips.classList.add('gc-as-chips');
  var main = chips.querySelector('.gcao-chip'), extra = [];
  if (main) main.textContent = shortChip(main.textContent);
  if (escalated(x) && !(main && /escalat/i.test(main.textContent))) extra.push(['gc-as-chip gc-as-esc', '⏫ escalated']);
  if (x.kind === 'final_reminder' && Number((x.meta || {}).reminders) === 1) extra.push(['gc-as-chip', '🔁 repeats every 15 days']);
  if (x.noSendAsk) extra.push(['gc-as-chip', '🔕 ' + s(x.noSendAsk.by) + ': don’t send']);
  var wc = who ? whoChip(txt(who)) : ''; if (wc) extra.push(['gc-as-chip gc-as-whoc', wc]);
  extra.forEach(function(e){ chips.appendChild(el('span', e[0], e[1])); });
  /* the title, once; where it goes, once */
  if (title) { var t0 = txt(title), ic = (/^(\S+)\s/.exec(t0) || [])[1] || '✉️'; title.classList.add('gc-as-title'); title.title = t0; title.textContent = ic + ' ' + titleOf(x, kindL, t0.replace(/^\S+\s/, '')); }
  if (sub) { sub.classList.add('gc-as-meta'); sub.textContent = whereOf(x); }
  /* what it says: 2 lines, "More" for the rest */
  var body = plain(x.text || x.html || ''), sj = postOf(x) ? '' : s(x.subject), prev = (sj ? '“' + sj + '”' : '') + (body ? (sj ? ' — ' : '') + body : '');
  if (say) {
    var why = el('div', 'gc-as-why', txt(say)); c.insertBefore(why, say.nextSibling);
    say.classList.add('gc-as-prev'); if (prev) say.textContent = prev.slice(0, 600);
  } else if (prev) {
    say = el('div', 'gc-as-prev', prev.slice(0, 600)); c.insertBefore(say, acts || foot || null);
  }
  if (say && postOf(x)) say.classList.add('gc-as-full');   /* patch HOLCARD: a post is read whole */
  /* the buttons */
  if (acts) {
    acts.classList.add('gc-as-acts');
    var yes = acts.querySelector('._ap2Yes'), no = acts.querySelector('._ap2No');
    if (yes) yes.textContent = '✅ Approve';
    if (no) no.textContent = '✕ Don’t approve';
    var ns = null; try { ns = W._gcApprNoSend && W._gcApprNoSend.ok && W._gcApprNoSend.ok(x); } catch (e) {}
    if (ns && yes) { var b = el('button', 'gc-as-nosend', '🔕 Approve, don’t send'); b.type = 'button'; b.title = 'Mark it approved and send nothing — not now, not later'; b.setAttribute('data-gc-keep', '1'); yes.insertAdjacentElement('afterend', b); }
    if (yes && yes.disabled) c.classList.add('gc-as-busy');
  }
  if (foot) {
    foot.classList.add('gc-as-foot');
    var mb = el('button', 'gc-as-morebtn', OPEN[id] ? 'Less ▴' : 'More ▾'); mb.type = 'button'; mb.setAttribute('aria-expanded', OPEN[id] ? 'true' : 'false');
    foot.insertBefore(mb, foot.firstChild.nextSibling);
  }
  paintDone(c, id);
}
/* a decided card: one line "✓ Approved · ↩ Undo" */
var SAY = { approve: '✓ Approved', reject: '✕ Not approved — nothing is sent', nosend: '🔕 Approved — nothing will be sent' };
function paintDone(c, id){
  var p = PEND[id], strip = c.querySelector(':scope > .gc-as-strip');
  if (!p) { if (strip) strip.remove(); c.classList.remove('gc-as-done', 'gc-as-no'); return; }
  var note = c.querySelector(':scope > ._ap2Note'), nt = txt(note);
  if (p.phase === 'sent' && /^⚠/.test(nt)) { delete PEND[id]; if (strip) strip.remove(); c.classList.remove('gc-as-done', 'gc-as-no'); return; }   /* it did not go through: the card is back, with why */
  var t = p.phase === 'wait' ? SAY[p.op] : (nt && !/^(Working|Not sending it)/.test(nt) ? nt : SAY[p.op] + ' — saving…');
  if (!strip) { strip = el('div', 'gc-as-strip'); strip.setAttribute('role', 'status'); strip.setAttribute('aria-live', 'polite'); strip.appendChild(el('span', 'gc-as-st')); c.insertBefore(strip, c.firstChild); }
  var sp = strip.firstChild; if (sp.textContent !== t) sp.textContent = t;
  var u = strip.querySelector('.gc-as-undo');
  if (p.phase === 'wait' && !u) { u = el('button', 'gc-as-undo', '↩ Undo'); u.type = 'button'; strip.appendChild(u); }
  if (p.phase !== 'wait' && u) u.remove();
  c.classList.add('gc-as-done'); c.classList.toggle('gc-as-no', p.op === 'reject');
}

/* ── the whole page, in one go, before it is drawn ── */
function settle(){
  var p = page();
  H.classList.toggle('gc-as-on', !!p);
  if (!p) return;
  S.settles++;
  try {
    /* the phone page look (white page, ‹ header under the status bar — patch PHONEUI) now, not one and two frames later: its first
       frame was the old dark pop-up, then the header arrived and pushed everything down */
    if (!p.__gcAsPu && !p.hasAttribute('data-gc-pu-bar') && W.__gcPhoneUI && typeof W.__gcPhoneUI.run === 'function') {
      p.__gcAsPu = 1;
      for (var k = 0; k < 2 && !p.hasAttribute('data-gc-pu-bar'); k++) { try { W.__gcPhoneUI.run(); } catch (e) { warn(e); } }
    }
    /* …and as the Approvals tab's own page (patch PHONETABS: no ‹ Back, no second status-bar inset) in the same frame */
    if (!p.hasAttribute('data-pt-tab') && W._gcPhoneTabs && typeof W._gcPhoneTabs.refresh === 'function') { try { W._gcPhoneTabs.refresh(); } catch (e) { warn(e); } }
    var card = p.querySelector(':scope > .gc-pu-card') || p.firstElementChild; if (!card) return;
    var intro = card.children[1];
    if (intro && !intro.classList.contains('gc-as-intro') && /^Everything on your jobs/.test(txt(intro))) intro.classList.add('gc-as-intro');
    /* "N to approve — …": the same element patch APPRSYNC keeps up to date, made now (it came ~1 s later and pushed everything down) */
    if (!card.querySelector('[data-gc-appr-total]') && typeof W._gcApprovalCurrent === 'function') {
      var set = null; try { set = W._gcApprovalCurrent(); } catch (e) {}
      if (set && set.total) {
        var head = el('div', '', set.total + ' to approve' + (set.tip ? ' — ' + set.tip : '')); head.setAttribute('data-gc-appr-total', String(set.total));
        head.style.cssText = 'background:#12291a;border:1px solid #166534;color:#86efac;border-radius:10px;padding:9px 12px;margin:0 0 12px;font-size:13px;font-weight:700;';
        var t1 = card.children[1]; card.insertBefore(head, t1 ? t1.nextSibling : card.firstChild);
      }
    }
    var sec = card.querySelector('._gcAp2Sec');
    /* the approval center redraws its whole card when the count changes (after every decision): that wiped the customer e-mails,
       and patch AP2 put them back up to a second later — the list vanished and came back. The same list goes back at once, where
       it was (AP2 then updates it in place, as for any change) */
    if (!sec && KEEP.sec && KEEP.page === p && !KEEP.sec.isConnected && !p.__aps /* patch MKTEITHER: the page in sections has every card itself; an old plain list put back here never changed again */) {
      var ref = KEEP.afterPill ? card.querySelector(':scope > [data-gc-appr-total]') : null;
      ref = ref ? ref.nextSibling : (card.children[2] || null);
      card.insertBefore(KEEP.sec, ref); sec = KEEP.sec; S.kept++;
    }
    if (sec) { var pv = sec.previousElementSibling; KEEP = { sec: sec, page: p, afterPill: !!(pv && pv.hasAttribute('data-gc-appr-total')) }; }
    if (sec) {
      sec.classList.add('gc-as-sec');
      var hd = sec.firstElementChild, all = sec.querySelector('._ap2All');
      if (hd && all && hd.contains(all)) {
        hd.classList.add('gc-as-hd');
        var h1 = hd.firstElementChild; if (h1 && h1 !== all) { var m = /\((\d+)\)\s*$/.exec(txt(h1)); var want = 'Waiting on you' + (m ? ' (' + m[1] + ')' : ''); if (txt(h1) !== want) h1.textContent = want; }
        /* "✅ Approve all routine (N)": the same button patch AUTO-DIGEST keeps up to date, made now */
        var rb0 = hd.querySelector('[data-gc-routine]'), rm = rb0 && /^✅ Approve all routine \((\d+)\)$/.exec(txt(rb0));
        if (rm) rb0.textContent = '✅ All routine (' + rm[1] + ')';   /* the same button, a shorter name on a phone */
        if (!hd.querySelector('[data-gc-routine]') && W._gcAutoDigest && typeof W._gcAutoDigest.routine === 'function') {
          var rl = []; try { rl = W._gcAutoDigest.routine() || []; } catch (e) {}
          if (rl.length) {
            var rb = el('button', '', '✅ All routine (' + rl.length + ')'); rb.title = 'Approve all routine (' + rl.length + ')'; rb.type = 'button'; rb.setAttribute('data-gc-routine', '1'); rb.setAttribute('data-n', String(rl.length));
            rb.style.cssText = 'margin-left:auto;margin-right:8px;background:#16a34a;color:#fff;border:none;border-radius:8px;padding:5px 10px;font-size:12px;font-weight:800;cursor:pointer';
            rb.onclick = function(e){ e.stopPropagation(); var l = W._gcAutoDigest.routine() || []; if (l.length && W._gcAutoDigest.confirmAll) W._gcAutoDigest.confirmAll(l); };
            hd.insertBefore(rb, all);
          }
        }
      }
    }
    /* patch APPRPHONESEC: the cards sit in groups by type there (no single list) */
    var cards = sec || card.querySelector('.aps-secs'); if (cards) Array.prototype.forEach.call(cards.querySelectorAll('._ap2Card[data-id]'), function(c){ try { compact(c); } catch (e) { warn(e); } });
    /* the focused button: back where it was after a redraw */
    if (FOCUS && (D.activeElement === D.body || !D.activeElement) && Date.now() - FOCUS.at < 60000) {
      var fc = p.querySelector('._ap2Card[data-id="' + FOCUS.id.replace(/["\\]/g, '\\$&') + '"]'), fb = fc && FOCUS.cls && fc.querySelector('.' + FOCUS.cls);
      if (fb && fb.getClientRects().length) { try { fb.focus({ preventScroll: true }); } catch (e) {} }
    }
  } catch (e) { warn(e); }
}

/* ── decisions: fold now, go through after 5 s (or when the app goes) ── */
function decide(id, op){
  if (!id || PEND[id]) return;
  var p = PEND[id] = { op: op, phase: 'wait', at: Date.now() };
  p.t = ST.call(W, function(){ commit(id); }, UNDO_MS);
  S.decided++;
  var c = cardOf(id); if (c) paintDone(c, id);
}
function undo(id){
  var p = PEND[id]; if (!p || p.phase !== 'wait') return;
  CT.call(W, p.t); delete PEND[id]; S.undone++;
  var c = cardOf(id); if (c) { paintDone(c, id); var b = c.querySelector('._ap2Yes'); if (b) { try { b.focus({ preventScroll: true }); } catch (e) {} } }
}
function cardOf(id){ var p = page(); if (!p) return null; var l = p.querySelectorAll('._ap2Card[data-id]'); for (var i = 0; i < l.length; i++) if (l[i].getAttribute('data-id') === id) return l[i]; return null; }
var PASS = false;
function commit(id){
  var p = PEND[id]; if (!p || p.phase !== 'wait') return;
  CT.call(W, p.t); p.phase = 'sent'; S.committed++;
  var c = cardOf(id);
  try {
    if (p.op === 'nosend') { if (W._gcApprNoSend && W._gcApprNoSend.go) W._gcApprNoSend.go(id, null, true); }
    else {
      var b = c && c.querySelector(p.op === 'reject' ? '._ap2No' : '._ap2Yes');
      if (b && !b.disabled) { PASS = true; try { b.click(); } finally { PASS = false; } }   /* the card's own button: the same code as before this patch */
      else if (typeof W._gcApprovalAct === 'function') {
        Promise.resolve(W._gcApprovalAct(id, p.op === 'reject' ? 'reject' : 'approve', p.op === 'reject' ? { reason: '' } : undefined))
          .then(function(){ try { if (W._gcAp2Refresh) W._gcAp2Refresh(); } catch (e) {} }, function(){});
      }
    }
  } catch (e) { warn(e); }
  c = cardOf(id); if (c) paintDone(c, id);
  ST.call(W, function(){ if (PEND[id] === p) delete PEND[id]; }, 60000);
}
function commitAll(){ Object.keys(PEND).forEach(function(id){ if (PEND[id] && PEND[id].phase === 'wait') commit(id); }); }
W.addEventListener('pagehide', commitAll);
D.addEventListener('visibilitychange', function(){ if (D.hidden) commitAll(); });

/* one listener for the page (capture: before the card's own buttons) */
D.addEventListener('click', function(ev){
  if (PASS) return;
  var t = ev.target && ev.target.closest ? ev.target : null; if (!t) return;
  var c = t.closest('.gc-as-card'); if (!c || !page() || !page().contains(c)) return;
  var id = c.getAttribute('data-id') || '', b;
  var stop = function(){ ev.preventDefault(); ev.stopPropagation(); if (ev.stopImmediatePropagation) ev.stopImmediatePropagation(); };
  if ((b = t.closest('.gc-as-undo'))) { stop(); undo(id); return; }
  if (c.classList.contains('gc-as-done')) { stop(); return; }
  if ((b = t.closest('.gc-as-morebtn'))) { stop(); OPEN[id] = !OPEN[id]; if (!OPEN[id]) delete OPEN[id]; c.classList.toggle('gc-as-open', !!OPEN[id]); b.textContent = OPEN[id] ? 'Less ▴' : 'More ▾'; b.setAttribute('aria-expanded', OPEN[id] ? 'true' : 'false'); return; }
  if ((b = t.closest('._ap2Yes'))) { stop(); if (!b.disabled) decide(id, 'approve'); return; }
  if ((b = t.closest('.gc-as-nosend'))) { stop(); decide(id, 'nosend'); return; }
  if ((b = t.closest('._ap2No'))) { stop(); if (!b.disabled) decide(id, 'reject'); return; }
}, true);
D.addEventListener('focusin', function(ev){
  var t = ev.target, c = t && t.closest && t.closest('.gc-as-card'); if (!c) return;
  var cls = ['_ap2Yes', '_ap2No', 'gc-as-nosend', '_ap2Prev', 'gc-as-morebtn', 'gc-as-undo'].filter(function(k){ return t.classList && t.classList.contains(k); })[0];
  FOCUS = cls ? { id: c.getAttribute('data-id') || '', cls: cls, at: Date.now() } : null;
}, true);

/* watch: a new page on the body, and anything drawn inside it (native observer → before the frame is painted) */
var pageMo = null, watched = null, busy = false;
function run(){ if (busy) return; busy = true; try { settle(); } finally { busy = false; } }
function watch(){
  var p = page();
  if (p !== watched) {
    if (pageMo) { try { pageMo.disconnect(); } catch (e) {} pageMo = null; }
    watched = p;
    if (p) { try { pageMo = new MO(function(){ run(); }); pageMo.observe(p, { childList: true, subtree: true }); } catch (e) { warn(e); } }
  }
  run();
}
try { new MO(watch).observe(D.body || H, { childList: true }); } catch (e) { warn(e); }
try { new MO(watch).observe(H, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
W.addEventListener('gc-approvals-changed', function(){ ST.call(W, run, 0); });
watch();

var CSS = (function(){
  var P = 'html.gc-pu-app body > [data-gc-ap2="green"]';
  return P + '{animation:none!important;transition:none!important}' +
    P + ' > .gc-pu-card{animation:none!important;transition:none!important;padding-bottom:28px!important}' +
    P + ' .gc-as-intro{display:none!important}' +
    P + ' [data-gc-appr-total]{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:7px 12px!important;margin:0 0 10px!important;font-size:13px!important;line-height:1.35!important}' +
    P + ' .gc-as-sec{padding:8px!important;margin:0 0 12px!important}' +
    P + ' .gc-as-hd{flex-wrap:nowrap!important;align-items:center!important;min-height:34px;margin:0 0 8px!important;gap:6px!important}' +
    P + ' .gc-as-hd > div:first-child{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14px!important}' +
    P + ' .gc-as-hd > button{flex:none;white-space:nowrap}' +
    P + ' .gc-as-hd > div:first-child{color:#14532d!important}' + P + ' .gc-as-hd ._ap2All{color:#2563eb!important}' +
    P + ' .gc-as-hd [data-gc-routine]{margin:0!important;padding:6px 9px!important;min-height:32px}' +
    P + ' .gc-as-card{padding:10px 12px!important;margin-bottom:8px!important;border-left-width:4px!important}' +
    /* the compact card: only its own parts; the rest (late extras of other patches) under "More" */
    P + ' .gc-as-card:not(.gc-as-open) > :not(.gc-as-chips):not(.gc-as-title):not(.gc-as-meta):not(.gc-as-prev):not(.gc-as-acts):not(.gc-as-foot):not(.gc-as-keep):not(.gc-as-strip){display:none!important}' +
    P + ' .gc-as-card ._gcEscNote,' + P + ' .gc-as-card .gc-as-who,' + P + ' .gc-as-card .gc-nosend,' + P + ' .gc-as-card .gc-nosend-ask{display:none!important}' +
    P + ' .gc-as-chips{display:flex!important;flex-wrap:nowrap!important;gap:5px;overflow:hidden;margin:0 0 5px!important;min-height:20px}' +
    P + ' .gc-as-chips > *{flex:none;white-space:nowrap}' +
    P + ' .gc-as-chips .gcao-chip{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}' +
    P + ' .gc-as-chip{display:inline-block;font:700 11.5px/1.3 Inter,-apple-system,Arial,sans-serif;border-radius:999px;padding:2px 8px;background:#f1f5f9;color:#334155;border:1px solid #e2e8f0}' +
    P + ' .gc-as-chip.gc-as-esc{background:#fee2e2;color:#991b1b;border-color:#fecaca}' +
    P + ' .gc-as-chip.gc-as-whoc{background:#fef3c7;color:#92400e;border-color:#fde68a}' +
    P + ' .gc-as-title{font-size:15px!important;line-height:1.3!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    P + ' .gc-as-meta{font-size:12px!important;color:#64748b!important;margin-top:1px!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    P + ' .gc-as-prev{display:-webkit-box!important;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden;font-size:13px!important;line-height:18px!important;max-height:36px;margin-top:6px!important;padding:0 8px!important;border-top:5px solid #f1f5f9;border-bottom:5px solid #f1f5f9;color:#334155!important}' +
    P + ' .gc-as-open .gc-as-prev,' + P + ' .gc-as-prev.gc-as-full{display:block!important;-webkit-line-clamp:unset;line-clamp:none;max-height:none}' +
    P + ' .gc-as-why{font-size:12.5px;color:#0f172a;margin-top:6px}' +
    P + ' .gc-as-acts{display:flex!important;gap:6px!important;margin-top:8px!important;flex-wrap:nowrap!important}' +
    P + ' .gc-as-acts > button{flex:1 1 0!important;min-width:0!important;height:46px;min-height:46px!important;padding:0 6px!important;font-size:14px!important;line-height:1.15!important;border-radius:10px!important;white-space:normal}' +
    P + ' .gc-as-acts > ._ap2Yes{flex:1.3 1 0!important}' +
    P + ' .gc-as-acts > .gc-as-nosend{border:1px solid #cbd5e1!important;background:#f8fafc!important;color:#334155!important;font-weight:700!important;font-size:12.5px!important;cursor:pointer}' +
    P + ' .gc-as-acts > ._ap2No{border-width:1.5px!important}' +
    P + ' .gc-as-foot{margin-top:4px!important;min-height:30px;gap:10px!important}' +
    P + ' .gc-as-foot > span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:right}' +
    P + ' .gc-as-foot ._ap2Prev{text-decoration:none!important;white-space:nowrap}' +
    P + ' .gc-as-morebtn{background:none;border:none;color:#2563eb;font:700 13px Inter,-apple-system,Arial,sans-serif;padding:4px 2px;cursor:pointer;white-space:nowrap;margin:0 auto 0 14px}' +
    P + ' .gc-as-card.gc-as-done{padding:6px 12px!important;cursor:default!important}' +
    P + ' .gc-as-card.gc-as-done > :not(.gc-as-strip){display:none!important}' +
    P + ' .gc-as-strip{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:36px;font:800 14px Inter,-apple-system,Arial,sans-serif;color:#166534}' +
    P + ' .gc-as-card.gc-as-no .gc-as-strip{color:#991b1b}' +
    P + ' .gc-as-st{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    P + ' .gc-as-undo{flex:none;border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:0 12px;min-height:36px;font:800 14px Inter,-apple-system,Arial,sans-serif;cursor:pointer}';
})();
function css(){ if (D.getElementById('gc-apprsmooth-css')) return; var st = D.createElement('style'); st.id = 'gc-apprsmooth-css'; st.textContent = CSS; (D.head || H).appendChild(st); }
css();
/* 4. "↩ BACK TO APPROVALS" (patch AP4's #apx-back, owner 12/9: the floating dark pill "is in the way" — it covered the job message
   box, the tag chips, the Accounting page). The same button (its tap still goes back to the approvals, AP4's own code) becomes a
   slim light bar at the TOP of the screen it opened — the first thing in that screen, in the flow, so it pushes the screen down
   instead of covering anything — and it goes away by itself once the person moves on (another screen, a tab, that screen closed). */
var BK = { el: null, host: null, at: 0 };
function vis(e){ try { if (!e || !e.isConnected) return false; var r = e.getBoundingClientRect(); var cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden'; } catch (x) { return false; } }
function bigFixed(k){
  try {
    if (!k || k.id === 'apx-back' || /^(SCRIPT|STYLE|LINK)$/.test(k.tagName)) return false;
    var cs = getComputedStyle(k); if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') return false;
    var r = k.getBoundingClientRect(); return r.width >= W.innerWidth * 0.8 && r.height >= W.innerHeight * 0.6;
  } catch (e) { return false; }
}
function scroller(e, stop){
  for (var n = e; n && n !== stop && n !== D.body; n = n.parentElement) {
    try { var o = getComputedStyle(n).overflowY; if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight + 4) return n; } catch (x) {}
  }
  return null;
}
function bkClear(){ var b = BK.el; BK.el = BK.host = null; if (b && b.isConnected) b.remove(); }
function bkPlace(b){
  if (b.__gcAsPlaced) return; b.__gcAsPlaced = 1;
  /* the screen it opened: the newest full-screen layer on top, else whatever is under the top of the screen */
  var host = null, kids = D.body.children;
  for (var i = kids.length - 1; i >= 0 && !host; i--) if (kids[i] !== b && bigFixed(kids[i])) host = kids[i];
  var top = 0; try { top = parseFloat(getComputedStyle(H).getPropertyValue('--gc-sat')) || 0; } catch (e) {}
  var under = null; try { b.style.display = 'none'; under = D.elementFromPoint(W.innerWidth / 2, top + 72); b.style.display = ''; } catch (e) {}
  if (!host && under) { host = under; while (host.parentElement && host.parentElement !== D.body) host = host.parentElement; }
  if (!host || host === b) { b.classList.add('gc-as-bk', 'gc-as-bk-top'); D.body.insertBefore(b, D.body.firstChild); BK.el = b; BK.host = D.body; BK.at = Date.now(); return; }
  var into = (under && host.contains(under) && scroller(under, host)) || host;
  /* the phone page's own white header stays the header: the bar goes right under it */
  var hd = into === host ? host.querySelector(':scope > .gc-pu-bar, :scope > [data-gc-pu-head]') : null;
  b.classList.add('gc-as-bk');
  into.insertBefore(b, hd ? hd.nextSibling : into.firstChild);
  BK.el = b; BK.host = host; BK.at = Date.now();
  bkUnder(); ST.call(W, bkUnder, 300); ST.call(W, bkUnder, 1200);
}
/* under the phone page's header (patch PHONEUI: it is the page's last child, drawn first with flex order -1, and sticks at the
   top): drawn right after it, and sticking just below it */
function bkUnder(){
  var b = BK.el; if (!b || !b.parentElement) return;
  var hd = b.parentElement.querySelector(':scope > .gc-pu-bar');
  b.classList.toggle('gc-as-bk-o', !!(hd && hd.compareDocumentPosition(b) & 4));
  var t = hd ? Math.round(hd.getBoundingClientRect().height) : 0; b.style.setProperty('top', t + 'px', 'important');
}
function bkCheck(){
  var b = D.getElementById('apx-back');
  if (b && b !== BK.el) { BK.el = null; bkPlace(b); return; }
  if (!BK.el) return;
  if (!BK.el.isConnected) { BK.el = BK.host = null; return; }
  /* moved on: the screen it opened is gone or hidden, or another full screen was opened on top of it */
  if (BK.host !== D.body && !vis(BK.host)) return bkClear();
  var kids = D.body.children;
  for (var i = kids.length - 1; i >= 0; i--) { var k = kids[i]; if (k === BK.host) break; if (bigFixed(k) && !k.contains(BK.el) && Date.now() - BK.at > 300) return bkClear(); }
}
try { new MO(function(){ bkCheck(); }).observe(D.body || H, { childList: true }); } catch (e) { warn(e); }
D.addEventListener('click', function(ev){
  var t = ev.target; if (!BK.el || !t || !t.closest || t.closest('#apx-back')) return;
  /* a tab, the ‹ back of a screen, or the main menu: the person is going somewhere else */
  var nv = t.closest('[data-pt-tab], .gc-pt-bar, #gc-pt-bar, .gc-pu-back, [data-gc-pu-back], .gc-pu-tabs, #gc-fh-tabs, nav, [data-view], .sidebar, #sidebar');
  if (nv && !(BK.host && BK.host !== D.body && BK.host.contains(nv))) { ST.call(W, bkClear, 0); return; }
  ST.call(W, bkCheck, 450);
}, true);
W.addEventListener('popstate', function(){ ST.call(W, bkCheck, 300); });
W.addEventListener('hashchange', function(){ ST.call(W, bkCheck, 300); });
bkCheck();
CSS += '#apx-back.gc-as-bk{position:sticky!important;top:0!important;left:auto!important;right:auto!important;bottom:auto!important;transform:none!important;' +
  'display:flex!important;align-items:center;width:100%!important;max-width:none!important;box-sizing:border-box;min-height:44px;margin:0!important;padding:0 16px!important;' +
  'background:#f0fdf4!important;color:#166534!important;border:none!important;border-bottom:1px solid #bbf7d0!important;border-radius:0!important;box-shadow:none!important;' +
  'font:700 15px Inter,-apple-system,Arial,sans-serif!important;text-align:left;cursor:pointer;z-index:5!important;flex:none!important;animation:none!important}' +
  '#apx-back.gc-as-bk-o{order:-1!important}' +
  '#apx-back.gc-as-bk-top{padding-top:var(--gc-sat,env(safe-area-inset-top,0px))!important;min-height:calc(44px + var(--gc-sat,env(safe-area-inset-top,0px)))}';
try { var cst = D.getElementById('gc-apprsmooth-css'); if (cst) cst.textContent = CSS; } catch (e) {}
S.state = function(){ return { on: !!page(), settles: S.settles, kept: S.kept, cards: S.cards, decided: S.decided, undone: S.undone, committed: S.committed, errs: S.errs, pending: Object.keys(PEND).map(function(k){ return k + ':' + PEND[k].op + ':' + PEND[k].phase; }) }; };
S.settle = run; S.undo = undo; S.commitAll = commitAll; S.back = function(){ return { on: !!BK.el, host: BK.host && (BK.host.id || BK.host.className || BK.host.tagName) }; };
try { console.log('[GC] patch APPRSMOOTH: the phone Approvals page — no jumps, compact cards, answer in place with ↩ Undo'); } catch (e) {}
})(window, document);
