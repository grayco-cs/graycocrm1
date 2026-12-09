#!/usr/bin/env python3
"""EVE1208: the 12/8 evening device reports (phones and PCs on r144, since moved through r145-r151).

1. A start-up that waits on the sign-in renewal for ever. The bootwatch 'try' milestone is the moment the person pressed
   Sign in on the sign-in screen (the time before it is the person typing: the screen shows after the 8 h idle sign-out or
   with no saved sign-in, by design). What CAN hang on a phone is the warm open with a saved sign-in whose 1-hour token
   ran out: the CRM paints the last screen from this phone's copy at once, but every cloud read and save waits for the
   token renewal (mode 'none'), and that renewal had no time limit — a request that iOS leaves hanging after the app
   wakes held every save ("no answer in 20 s") and every read for as long as it hung (measured offline: > 60 s).
   Now the renewal has a hard cap (6 s); after a time-out it tries once more on a fresh request (6 s), and then works
   from this phone's copy ("offline", the same as no signal: saves kept on the phone, the existing 60 s renewal retry) —
   and it tries again at once when the browser says the connection is back or the app comes back to the front (events,
   no new timer).
2. The lead drawer's 📨 Sub bids box (bid-hub ?lead=): a CRM lead that is not a bid job yet — and a CRM lead that IS one
   (its bid job has its own id) — got a made-up job id, so ✉️ Invite subs / 📂 Manage there asked bid-hub about a job
   that does not exist: POST op invite → 404 "No such bid job." (the Owner's 2x 404 on Leads). The server now answers
   the lead's real bid job (and job: false when there is none); with none, Invite opens 📢 Put on bid portal (subs are
   ticked there and invited when it posts) — no failed call — and 📂 Manage is not offered.
3. ✅ Approvals (the Owner's 2.5 s tap): each row looked its job up by scanning every job (invoices, sub invoices, queue,
   expenses: rows x jobs). The lookup is now an index made once per jobs list.
"""
import sys

GROUPS = []

# 1. the sign-in renewal: a hard cap, one fresh retry, then this phone's copy; again on 'online' / back to the front
GROUPS.append(('/* EVE1208 cap */', [
  ("function authPost(path, body, token){\n"
   "  var h = { apikey: ANON, 'Content-Type': 'application/json' };\n"
   "  if (token) h.Authorization = 'Bearer ' + token;\n"
   "  return nativeFetch(SB_URL + '/auth/v1/' + path, { method: 'POST', headers: h, body: JSON.stringify(body || {}) })\n"
   "    .then(function(r){ return r.text().then(function(t){ var j = null; try { j = JSON.parse(t); } catch (e) {} return { ok: r.ok, status: r.status, json: j || {} }; }); },\n"
   "          function(){ return { ok: false, status: 0, net: true, json: {} }; });\n"
   "}\n",
   "function authPost(path, body, token, cap){\n"
   "  var h = { apikey: ANON, 'Content-Type': 'application/json' };\n"
   "  if (token) h.Authorization = 'Bearer ' + token;\n"
   "  /* EVE1208 cap */ /* cap (ms): a request still unanswered then is given up (an iPhone waking the app can leave one hanging for good) */\n"
   "  var o = { method: 'POST', headers: h, body: JSON.stringify(body || {}) }, ac = null, tm = null;\n"
   "  if (cap > 0 && typeof AbortController === 'function') { ac = new AbortController(); o.signal = ac.signal; tm = nST(function(){ try { ac.abort(); } catch (e) {} }, cap); }\n"
   "  var end = function(){ if (tm) { nCT(tm); tm = null; } };\n"
   "  var net = function(){ end(); return { ok: false, status: 0, net: true, timeout: !!(ac && ac.signal.aborted), json: {} }; };\n"
   "  return nativeFetch(SB_URL + '/auth/v1/' + path, o)\n"
   "    .then(function(r){ return r.text().then(function(t){ end(); var j = null; try { j = JSON.parse(t); } catch (e) {} return { ok: r.ok, status: r.status, json: j || {} }; }, net); }, net);\n"
   "}\n"
   "var RENEW_CAP = 6000;   /* EVE1208 cap: the sign-in renewal's hard limit per try */\n"),
  ("      var r = await authPost('token?grant_type=refresh_token', { refresh_token: S.refresh_token });\n",
   "      var r = await authPost('token?grant_type=refresh_token', { refresh_token: S.refresh_token }, null, RENEW_CAP);   /* EVE1208 cap */\n"
   "      if (r.timeout && S) r = await authPost('token?grant_type=refresh_token', { refresh_token: S.refresh_token }, null, RENEW_CAP);   /* one more try, a fresh request */\n"
   "      if (!S) return false;\n"),
  ("/* ── 4. idle sign-out, never over unsaved words ────────────────────────── */\n",
   "/* EVE1208 cap: working from this computer's copy after a renewal that did not answer → renewed again at once when the connection is back\n"
   "   or the app comes back to the front (events only; the 60 s retry stays as it was) */\n"
   "function renewAgain(){ try { if (S && mode === 'offline' && !refreshing && navigator.onLine !== false && document.visibilityState !== 'hidden') { if (refreshTimer) { nCT(refreshTimer); refreshTimer = null; } refresh(); } } catch (e) {} }\n"
   "window.addEventListener('online', renewAgain);\n"
   "document.addEventListener('visibilitychange', renewAgain);\n"
   "/* ── 4. idle sign-out, never over unsaved words ────────────────────────── */\n"),
]))

# 2. the lead drawer's sub bids box: Invite / Manage only for a real bid job; none → 📢 Put on bid portal
GROUPS.append(('/* EVE1208 lead */', [
  ("        + (canInvite() ? '<button type=\"button\" class=\"b\" data-sys=\"manage\" data-job=\"' + esc(r.jobId) + '\">📂 Manage</button><button type=\"button\" class=\"b\" data-sys=\"invite\" data-job=\"' + esc(r.jobId) + '\" data-title=\"' + esc(k.title) + '\">✉️ Invite subs</button>' : '')\n",
   "        + (canInvite() ? (r.job === false ? '' : '<button type=\"button\" class=\"b\" data-sys=\"manage\" data-job=\"' + esc(r.jobId) + '\">📂 Manage</button>') + '<button type=\"button\" class=\"b\" data-sys=\"invite\" data-job=\"' + esc(r.job === false ? '' : r.jobId) + '\" data-title=\"' + esc(k.title) + '\">✉️ Invite subs</button>' : '')   /* EVE1208 lead: not a bid job yet → no job id (no call that can only 404) */\n"),
  ("  if (a === 'invite') { if (!BP.jobs) BP.jobs = [];",
   "  if (a === 'invite' && !job) {   /* EVE1208 lead: not a bid job yet — 📢 Put on bid portal (the subs ticked there are invited when it posts) */\n"
   "    var lo0 = ''; try { lo0 = s(W._gcLeadsHub && W._gcLeadsHub.ui && W._gcLeadsHub.ui().open); } catch (e) {}\n"
   "    if (lo0 && W._gcBidPost && W._gcBidPost.open) { W._gcBidPost.open({ leadId: lo0 }); toast('Not on the bid portal yet — 📢 put it on here and tick the subs to invite (they are invited when it posts)'); return; }\n"
   "    return toast('Put it on the bid portal first (📢 Put on bid portal), then invite.', true);\n"
   "  }\n"
   "  if (a === 'invite') { if (!BP.jobs) BP.jobs = [];"),
]))

# 3. ✅ Approvals: the job lookup behind every row (invoices, sub invoices, queue, expenses) — an index, not a scan of every job per row
GROUPS.append(('/* EVE1208 apx */', [
  ("function proj(pid){ pid = s(pid); if (!pid) return null; return projects().filter(function(p){ return p && s(p.id) === pid; })[0] || null; }\n",
   "/* EVE1208 apx */ /* the job by id: an index made once per jobs list (rebuilt when the list or its length changes); a hit is checked against\n"
   "   the list itself, so a job replaced in place is never answered stale — the same first match as before */\n"
   "var PIX = { a: null, n: -1, m: null };\n"
   "function proj(pid){ pid = s(pid); if (!pid) return null; var a = projects();\n"
   "  if (PIX.a !== a || PIX.n !== a.length) { var m = Object.create(null); for (var i = 0; i < a.length; i++) { var k = a[i] && s(a[i].id); if (k && !(k in m)) m[k] = i; } PIX = { a: a, n: a.length, m: m }; }\n"
   "  var j = PIX.m[pid]; if (j !== undefined && a[j] && s(a[j].id) === pid) return a[j];\n"
   "  if (j !== undefined) PIX.a = null;   /* changed in place: made again next time */\n"
   "  return a.filter(function(p){ return p && s(p.id) === pid; })[0] || null; }\n"),
]))


def fix(path, groups):
    t = open(path, encoding='utf-8').read()
    done = 0
    for mark, reps in groups:
        if reps[0][1] in t:
            print(path, mark, 'already patched'); continue
        for a, b in reps:
            n = t.count(a)
            assert n == 1, (path, mark, a[:70], n)
        for a, b in reps:
            t = t.replace(a, b)
        done += 1; print(path, mark, 'patched')
    if done:
        open(path, 'w', encoding='utf-8').write(t)


if __name__ == '__main__':
    fix(sys.argv[1] if len(sys.argv) > 1 else 'index.html', GROUPS)
