// netlify/functions/field-auto.js — patch AUTO7: the field and insurance automations that run on a clock
// (netlify.toml: every 15 minutes; each part keeps its own once-a-day / once-ever marks in gc_kv "gc_field_auto").
//
//   • 7 AM DISPATCH (workdays, 7:00 Central): each superintendent (gc_staff profile "super", or a user whose role is
//     Superintendent) gets ONE e-mail (+ a phone push when set up) with today's jobs — address + Google Maps link,
//     the scheduled tasks, the customer's name and phone (never money), materials arriving today (supplier orders and
//     Site Book deliveries) and open punch items. Nobody with nothing scheduled gets mail.
//   • SUPPLEMENTS (patch INSEND, 9 AM Central): no answer after 14 days → ONE ✅ Approvals card for the claim's PM with the follow-up
//     mail ready (one tap sends it), again every 14 days. Nothing goes to an adjuster by itself (_lib/suppfu.js).
//   • FINAL INSURANCE CLOSEOUT FOLLOW-UPS (9 AM Central): once the depreciation packet has gone
//     out, the FIRST follow-up is an ✅ Approvals card for the PM (patch INSREVIEW); after a person approved it, a polite
//     follow-up goes to the adjuster every 7 days until the claim says received / denied, the adjuster replies
//     or the claim moves (claim.closeout, the CRM; the series exception lives in _lib/autoappr.js SERIES_AUTO). Each
//     follow-up is logged in gc_kv "gc_ins_closeout" (the CRM shows "follow-up 2 sent Oct 30").
//   • MORTGAGE CHECKS (9 AM Central): a check that has sat at one step 5 days or more → the job's PM gets one e-mail
//     listing them (then again every 5 days while it stays put).
//   • WARRANTY TICKETS: a ticket nobody answered in 48 hours → the admins, once.
//   • THE ONE-YEAR NOTE (10 AM Central): a job completed a year ago gets a friendly note from news@ (maintenance tip
//     for its type — editable, gc_kv "gc_anniv_tips" —, review link, "contact your PM about our referral program",
//     unsubscribe). Until the first one has been approved and sent, each waits on ✅ Approvals (kind "anniversary");
//     after that they go out by themselves. Never to an unsubscribed customer.
// Netlify does not let anyone call a scheduled function by its URL in production; any other call must be an admin
// ({ run: 'dispatch' | 'closeout' | 'mortgage' | 'tickets' | 'anniversary', force: true }).
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const portal = require('./portal.js');
const FA = require('./_lib/fa-core.js');
const C = portal._core;
const STATE = 'gc_field_auto', FOLLOW = 'gc_ins_closeout', TIPS = 'gc_anniv_tips', TICKETS = 'gc_warranty_tickets';
const TZ = 'America/Chicago';
const GC_SB_DEFAULT_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllZW9uaHBmYWhtd3dlY2l6ZHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNTU2MDgsImV4cCI6MjA4ODgzMTYwOH0.imxBPB0xD4LKy40smBWSUq27iwpCy6fEOMtVx8Cu8ls';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){ const n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function arr(v){ return FA.arr(v); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function clip(v, n){ const t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function hdr(event, name){ const h = (event && event.headers) || {}; const k = Object.keys(h).find(function(x){ return x.toLowerCase() === name; }); return k ? String(h[k] == null ? '' : h[k]) : ''; }
function central(d){
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', hour: 'numeric', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
  const o = {}; parts.forEach(function(p){ o[p.type] = p.value; });
  return { wd: o.weekday, hour: parseInt(o.hour, 10) % 24, ymd: o.year + '-' + o.month + '-' + o.day };
}
function site(){ return (process.env.CRM_URL || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function okEmail(e){ return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s(e)); }
function owners(data){ return Array.from(new Set(require('./_lib/owners.js').emailsNow(data && data.users).map(low).filter(okEmail).concat(C.adminEmails(data || {})))); }   /* NONAMES: by role */

/* the deps a test can swap */
const D = {
  now: function(){ return Date.now(); },
  /* patch INSREVIEW: the ✅ Approvals list (read) and a new card (the first adjuster follow-up) */
  aqList: async function(){ try { const r = await C.kvListRead(C.AQ_KEY); return r ? arr(r.list) : []; } catch (e) { return []; } },
  queue: async function(o){ try { return !!(await C.queueApproval(o)); } catch (e) { return false; } },
  mail: async function(o){
    const key = s(process.env.RESEND_API_KEY); if (!key) return { ok: false, why: 'RESEND_API_KEY is not set' };
    try { const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(o) }); return { ok: r.ok, status: r.status }; }
    catch (e) { return { ok: false, why: 'no answer' }; }
  },
  push: function(emails, p){ return C.pushTo(emails, p).catch(function(){ return { sent: 0 }; }); },
  staff: async function(){
    try { const r = await fetch(C.sbUrl() + '/rest/v1/gc_staff?select=email,name,role,profile,active', { headers: C.keyHeaders(C.svcKey()) }); return r.ok ? arr(await r.json()) : []; } catch (e) { return []; }
  },
  news: function(o){ return require('./_lib/news.js').sendNews(o); }
};
function frame(head, body){
  return '<div style="font:14px Arial;color:#1b1640;max-width:640px"><div style="background:#241968;color:#fff;padding:14px 18px;font-weight:700;font-size:16px">' + esc(head) + '</div><div style="padding:6px 18px 18px">' + body + '</div></div>';
}
async function stateUpdate(fn){
  return C.kvListUpdate(STATE, function(l){
    const st = l.find(function(x){ return x.id === 'state'; }) || { id: 'state' };
    const before = JSON.stringify(st); const r = fn(st);
    if (r === false || JSON.stringify(st) === before) return null;
    st.updatedAt = new Date().toISOString();
    return { list: l.filter(function(x){ return x.id !== 'state'; }).concat([st]), check: function(a){ return a.some(function(x){ return x.id === 'state' && x.updatedAt === st.updatedAt; }); } };
  });
}
async function stateGet(){ const r = await C.kvListRead(STATE); return (r && r.list.find(function(x){ return x.id === 'state'; })) || { id: 'state' }; }
/* once per key: claims it first (two runs at once never both send) */
async function claimOnce(k){
  let mine = false; const cut = new Date(Date.now() - 90 * 864e5).toISOString();
  const r = await stateUpdate(function(st){ st.done = st.done || {}; if (st.done[k]) return false; Object.keys(st.done).forEach(function(x){ if (s(st.done[x]) < cut) delete st.done[x]; }); st.done[k] = new Date().toISOString(); mine = true; });
  return mine && r.ok;
}
async function unclaim(k){ await stateUpdate(function(st){ if (!st.done || !st.done[k]) return false; delete st.done[k]; }); }

/* ── 7 AM dispatch ── */
async function supers(data){
  const out = {}, add = function(name, email){ name = s(name); email = low(email); if (!name || !okEmail(email)) return; out[email] = { name: name, email: email }; };
  (await D.staff()).forEach(function(r){ if (r && r.active !== false && (low(r.profile) === 'super' || low(r.profile) === 'apm')) add(r.name || r.email.split('@')[0], r.email); });
  arr(data.users).forEach(function(u){ const r = require('./_lib/roles.js').gateText(u && u.role, data); if (u && u.active !== false && (/superintendent|^super$/i.test(r) || require('./_lib/apmrole.js').isApmRole(r))) add(u.name, u.email); });   /* + patch ROLEADMIN */   /* APMROLE: an APM is also a super */
  return Object.keys(out).map(function(k){ return out[k]; });
}
function dispatchHtml(who, jobs, today){
  const d = new Date(today + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
  return frame('GrayCo — your jobs today, ' + d, '<p>Good morning ' + esc(s(who.name).split(/\s+/)[0]) + ' — ' + jobs.length + ' job' + (jobs.length > 1 ? 's' : '') + ' today.</p>' + jobs.map(function(j){
    return '<div style="border:1px solid #e4e6ee;border-radius:8px;padding:10px 12px;margin:10px 0"><b style="font-size:15px">' + esc(j.job) + '</b>' + (j.po ? ' <span style="color:#777">PO ' + esc(j.po) + '</span>' : '') +
      '<div>' + esc(j.address) + (j.maps ? ' · <a href="' + esc(j.maps) + '">🧭 Directions</a>' : '') + '</div>' +
      '<div style="margin-top:6px"><b>Today:</b><ul style="margin:4px 0">' + j.tasks.map(function(t){ return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>' +
      (j.notes.length ? '<div><b>Notes:</b> ' + j.notes.map(esc).join(' · ') + '</div>' : '') +
      (j.materials.length ? '<div>🚚 <b>Materials arriving:</b> ' + j.materials.map(esc).join(' · ') + '</div>' : '') +
      (j.punch.length ? '<div>📋 <b>Open punch:</b> ' + j.punch.map(esc).join(' · ') + '</div>' : '') +
      '<div style="color:#555;margin-top:4px">Customer: ' + esc(j.customer.name || '—') + (j.customer.phone ? ' · <a href="tel:' + esc(j.customer.phone.replace(/[^0-9+]/g, '')) + '">' + esc(j.customer.phone) + '</a>' : '') + (j.pm ? ' · PM ' + esc(j.pm) : '') + '</div></div>';
  }).join('') + '<p><a href="' + site() + '/#sitebook" style="background:#d4a017;color:#1b1640;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:700">Open the Site Book</a></p>');
}
async function runDispatch(o){
  o = o || {}; const now = D.now(), c = central(new Date(now));
  if (!o.force && (/Sat|Sun/.test(c.wd) || c.hour !== 7)) return { notNow: true };
  const data = await C.crmData(true);
  const more = await C.kvRead(['schedule', 'gc_sitebook', 'gc_orders']);
  const sb = {}; arr(more.gc_sitebook).forEach(function(r){ if (r && r.id) sb[s(r.id)] = r; });
  const all = Object.assign({}, data, { schedule: more.schedule });
  const rep = { sent: 0, people: [] };
  for (const who of await supers(data)) {
    const jobs = FA.dispatchFor(who.name, all, c.ymd, { orders: arr(more.gc_orders), sitebook: sb });
    if (!jobs.length) continue;
    const k = 'dispatch|' + who.email + '|' + c.ymd;
    if (!o.force && !(await claimOnce(k))) continue;
    const subject = require('./_lib/mailtag.js').tag('🏗️ Today: ' + jobs.map(function(j){ return j.job; }).join(' · ').slice(0, 150), [who.email], 'area:Schedule');
    const r = await D.mail({ from: 'GrayCo CRM <noreply@grayco-cs.com>', to: [who.email], subject: subject, html: dispatchHtml(who, jobs, c.ymd), headers: { 'X-GrayCo-CRM': 'dispatch' } });
    if (!r.ok) { if (!o.force) await unclaim(k); continue; }
    await D.push([who.email], { title: '🏗️ ' + jobs.length + ' job' + (jobs.length > 1 ? 's' : '') + ' today', body: jobs.map(function(j){ return j.job; }).join(' · ').slice(0, 160), tag: 'dispatch-' + c.ymd });
    rep.sent++; rep.people.push({ email: who.email, jobs: jobs.length });
  }
  return rep;
}

/* ── insurance closeout follow-ups + mortgage reminders ── */
function adjusterTo(c){ const L = c.links || {}, d = c.deskAdjuster || {}, a = c.adjuster || {}; return s(d.email) || s(a.email) || s((L.email || {}).to) || s((L.dash || {}).email); }
/* when the packet / the supplement request went out: the claim's outbox (patch BB) says so */
function sentAt(outbox, claimId, test){ return arr(outbox).filter(function(x){ return s(x.claimId) === s(claimId) && x.status === 'sent' && test(x); }).map(function(x){ return s(x.sentAt); }).filter(Boolean).sort()[0] || ''; }
async function followRec(id){ const r = await C.kvListRead(FOLLOW); return (r && r.list.find(function(x){ return s(x.id) === s(id); })) || { id: id, dep: [], supp: [], mtg: {} }; }
async function followPut(id, fn){
  return C.kvListUpdate(FOLLOW, function(l){
    let r = l.find(function(x){ return s(x.id) === s(id); }); if (!r) { r = { id: id, dep: [], supp: [], mtg: {} }; l.push(r); }
    fn(r); r.updatedAt = new Date().toISOString();
    const at = r.updatedAt; return { list: l, check: function(a){ return a.some(function(x){ return s(x.id) === s(id) && x.updatedAt === at; }); } };
  });
}
function followHtml(c, p, kind, n, pmName){
  const what = 'the release of the recoverable depreciation';
  return '<p>Hello,</p><p>Following up on ' + what + ' for claim #' + esc(c.claimNumber || '—') + ' — ' + esc(c.insured || p.client || '') + ', ' + esc(c.address || p.address || '') + '. ' +
    'The work is complete; the certificate of completion and the final invoice were sent with our request.' +
    '</p><p>Could you let us know the status, or anything else you need from us? Thank you.</p><p>' + esc(pmName || 'GrayCo Construction Services') + '<br>GrayCo Construction Services · 901-585-0944 · TN #85034 BCB · AR #0486990627 · MS #27769</p>' +
    (n > 1 ? '<p style="color:#777;font-size:12px">Follow-up ' + n + '.</p>' : '');
}
/* patch INSREVIEW (owner decision 12/13 #5; supplements have their own 14-day card since INSEND): the FIRST depreciation follow-up per claim is an ✅ Approvals
   card for the claim's PM (kind adjuster_followup). Once a person approved and sent it, the later ones go every 7 days by themselves
   while the claim stays unanswered — the ONE allowlisted series in _lib/autoappr.js (SERIES_AUTO / seriesMaySend). They stop when the
   adjuster replies (a claims@ e-mail filed on the claim after our last send) or the claim moves (a phase change after our last send;
   the depreciation answered, which closeoutState already reads). Switch adjuster_followups: OFF until data-entry mode ends. */
function firstCardId(kind, claimId){ return 'appr_insfu_' + kind + '_' + s(claimId); }
function lastSendOf(sent, list){ return [s(sent)].concat(arr(list).map(function(x){ return s(x.at); })).filter(Boolean).sort().pop() || ''; }
/* the adjuster answered after `since`: a claims@ e-mail matched to this claim, not from GrayCo */
function repliedSince(inbox, claimId, since){
  return arr(inbox).some(function(x){ return x && x.match && s(x.match.claimId) === s(claimId) && x.status !== 'ignored' && s(x.at) > s(since) && !/@grayco-cs\.com$/i.test(s(x.from && x.from.email)); });
}
/* the claim moved after `since` (a phase change) */
function movedSince(c, since){ return arr(c && c.phaseHistory).some(function(h){ return h && s(h.at) > s(since); }); }
async function runCloseout(o){
  o = o || {}; const now = D.now(), c0 = central(new Date(now));
  if (!o.force && c0.hour !== 9) return { notNow: true };
  const AA = require('./_lib/autoappr.js');
  const data = await C.crmData(true), more = await C.kvRead(['gc_integration_outbox', 'gc_claim_inbox']), aq = await D.aqList();
  const outbox = arr(more.gc_integration_outbox), inbox = arr(more.gc_claim_inbox), rep = { dep: 0, queued: 0, stopped: 0, waiting: 0, skipped: [] };
  for (const c of arr(data.gc_claims)) {
    if (!c || c.deleted) continue;
    const p = C.findProject(data, c.projectId) || {}, co = c.closeout || {};
    if (c.importedHistory === true || c.noSend === true || c.historyOnly === true || p.importedHistory === true || p.noSend === true) { rep.skipped.push({ claim: c.id, why: 'history (back-entered) — never followed up' }); continue; }   /* patch LCLEAN */
    const depSent = sentAt(outbox, c.id, function(x){ return x.kind === 'final'; }) || s((co.dep || {}).sentAt);
    const fr = await followRec(c.id);
    const st = FA.closeoutState(Object.assign({}, c, { closeout: Object.assign({}, co, { dep: Object.assign({}, co.dep || {}, { sentAt: depSent }) }) }), p,
      { now: now, follow: fr });
    const to = adjusterTo(c), pmU = C.pmOf(data, p);
    for (const kind of ['dep']) {   /* patch INSEND: a supplement is never followed up by itself (runSupps) */
      const f = st.followDep;
      if (!f || !f.next || f.next > c0.ymd) continue;
      if (fr.stopped && fr.stopped[kind]) continue;   /* this series ended (the adjuster replied / the claim moved / the first card was stopped) */
      const since = lastSendOf(depSent, fr[kind]);
      if (repliedSince(inbox, c.id, since) || movedSince(c, since)) {
        await followPut(c.id, function(x){ x.stopped = Object.assign({}, x.stopped || {}); x.stopped[kind] = { at: new Date(now).toISOString(), why: repliedSince(inbox, c.id, since) ? 'the adjuster replied' : 'the claim moved' }; });
        rep.stopped++; continue;
      }
      if (!okEmail(to)) { rep.skipped.push({ claim: c.id, why: 'no adjuster e-mail' }); continue; }
      const n = f.count + 1;
      const subject = 'Claim #' + s(c.claimNumber || '—') + ' — ' + (kind === 'dep' ? 'depreciation release' : 'supplement request') + ' follow-up' + (n > 1 ? ' (' + n + ')' : '') + ' — ' + clip(c.address || p.address || c.insured, 80);
      let html = followHtml(c, p, kind, n, pmU && pmU.name);
      try { html = await require('./_lib/brand.js').shellFor(html, { email: pmU && pmU.email, name: pmU && pmU.name }); } catch (e) {}
      const fid = firstCardId(kind, c.id), first = aq.find(function(x){ return x && s(x.id) === fid; }) || null;
      if (f.count === 0) {
        /* follow-up 1: always a card for the PM */
        if (!first) {
          const ok = await D.queue({ id: fid, kind: 'adjuster_followup', pid: s(c.projectId), jobName: s(p.name || c.insured), pm: pmU ? { name: pmU.name, email: pmU.email } : null, to: to, subject: subject, html: html,
            title: '🛡 First adjuster follow-up — ' + (kind === 'dep' ? 'depreciation release' : 'supplement request') + ' — ' + clip(p.name || c.insured || c.claimNumber, 60),
            meta: { audience: 'customer', claimId: s(c.id), followKind: kind, n: 1, series: 'adjuster_followup', sourceAt: since,
              note: 'Only this first follow-up needs approval. After you approve it, the next ones go to the adjuster every 7 days by themselves while the claim stays unanswered — they stop when the adjuster replies or the claim moves.' } });
          if (ok) rep.queued++;
          continue;
        }
        if (first.status === 'sent') {
          await followPut(c.id, function(x){ if (arr(x[kind]).length) return; x[kind] = [{ at: s(first.sentAt) || new Date(now).toISOString(), to: s(first.to) || to, n: 1, how: AA.personApproved(first) ? 'approved' : 'sent' }]; });
          continue;
        }
        if (/^(rejected|denied|dismissed|removed)$/.test(s(first.status))) {
          await followPut(c.id, function(x){ x.stopped = Object.assign({}, x.stopped || {}); x.stopped[kind] = { at: new Date(now).toISOString(), why: 'the first follow-up was not approved' }; });
          rep.stopped++; continue;
        }
        rep.waiting++; continue;
      }
      /* follow-up 2+: by itself ONLY under the autoappr.js allowlist (a person approved the first card) */
      if (!AA.seriesMaySend('adjuster_followup', first)) { rep.skipped.push({ claim: c.id, why: 'the first follow-up was not approved by a person' }); continue; }
      const k = 'follow|' + kind + '|' + c.id + '|' + f.next;
      if (!(await claimOnce(k))) continue;
      const r = await D.mail({ from: require('./_lib/brand.js').billingFrom(), reply_to: C.replyToFor(pmU && pmU.email, 'claim'), to: [to], subject: subject, html: html, headers: { 'X-GrayCo-CRM': 'ins-followup' } });
      if (!r.ok) { await unclaim(k); continue; }
      await followPut(c.id, function(x){ x[kind] = arr(x[kind]).concat([{ at: new Date(now).toISOString(), to: to, n: n, how: 'auto (series approved)' }]); });
      rep[kind]++;
    }
  }
  return rep;
}
/* patch INSEND (owner 12/24): a supplement with no answer after 14 days → one card for the claim's PM, the mail to the adjuster ready; again every
   14 days while the last card is decided. The tap sends it; nothing here does. */
async function runSupps(o){
  o = o || {}; const now = D.now(), c0 = central(new Date(now)); if (!o.force && c0.hour !== 9) return { notNow: true };
  const SF = require('./_lib/suppfu.js'), data = await C.crmData(true), more = await C.kvRead(['gc_integration_outbox', 'gc_claim_inbox']), aq = await D.aqList(), rep = { queued: 0, waiting: 0, skipped: [] };
  for (const c of arr(data.gc_claims)) {
    if (!c || c.deleted) continue; const p = C.findProject(data, c.projectId) || {};
    if (c.importedHistory === true || c.noSend === true || c.historyOnly === true || p.importedHistory === true || p.noSend === true) continue;
    const l = SF.due(c, p, arr(more.gc_integration_outbox), arr(more.gc_claim_inbox), now); if (!l.length) continue;
    const to = adjusterTo(c), nm = low(c.pm), pmU = C.pmOf(data, p) || arr(data.users).filter(function(u){ return u && nm && low(u.name) === nm && u.active !== false; })[0] || null;
    for (const x of l) {
      const cards = aq.filter(function(q){ return q && s(q.id).indexOf(SF.cardId(x.id, '')) === 0; }), sent = cards.filter(function(q){ return q.status === 'sent' && s(q.sentAt); });
      if (sent.length) { const fr = await followRec(c.id), have = arr(fr.supp).map(function(y){ return s(y.card); }), more1 = sent.filter(function(q){ return have.indexOf(s(q.id)) < 0; }); if (more1.length) await followPut(c.id, function(y){ y.supp = arr(y.supp).concat(more1.map(function(q){ return { at: s(q.sentAt), to: s(q.to), card: s(q.id), how: 'approved' }; })); }); }
      if (cards.some(function(q){ return /^(waiting|sending|approved|scheduled|held)$/.test(s(q.status)); })) { rep.waiting++; continue; }
      if (cards.some(function(q){ return s(q.id) === SF.cardId(x.id, x.n); })) continue;
      if (!okEmail(to)) { rep.skipped.push({ claim: c.id, why: 'no adjuster e-mail' }); continue; }
      const subject = 'Claim #' + s(c.claimNumber || '—') + ' — supplement request follow-up — ' + clip(c.address || p.address || c.insured, 80);
      let html = suppHtml(c, p, x, pmU && pmU.name); try { html = await require('./_lib/brand.js').shellFor(html, { email: pmU && pmU.email, name: pmU && pmU.name }); } catch (e) {}
      if (await D.queue({ id: SF.cardId(x.id, x.n), kind: 'adjuster_followup', pid: s(c.projectId), jobName: s(p.name || c.insured), pm: pmU ? { name: pmU.name, email: pmU.email } : null, to: to, subject: subject, html: html,
        title: 'Ask the adjuster about the supplement: no answer for ' + x.days + ' days — ' + clip(p.name || c.insured || c.claimNumber, 60),
        meta: { audience: 'customer', claimId: s(c.id), followKind: 'supp', n: x.n, suppId: x.id, note: 'The mail is ready. It goes to the adjuster when you approve it, and only then. If the answer is already here, mark the supplement on the claim and reject this card.' } })) rep.queued++;
    }
  }
  return rep;
}
function suppHtml(c, p, x, pmName){
  const day = new Date(x.sentAt).toLocaleDateString('en-US', { timeZone: TZ, month: 'long', day: 'numeric', year: 'numeric' });
  return '<p>Hello,</p><p>Following up on the supplement request for claim #' + esc(c.claimNumber || '—') + ', ' + esc(c.insured || p.client || '') + ', ' + esc(c.address || p.address || '') + '. We sent it on ' + esc(day) + (x.items ? ' with ' + x.items + ' item' + (x.items === 1 ? '' : 's') : '') + (num(x.total) ? ', ' + esc(FA.money0(x.total)) : '') + ', and have no answer yet.</p>' +
    '<p>Could you let us know where it stands, or anything else you need from us? Thank you.</p><p>' + esc(pmName || 'GrayCo Construction Services') + '<br>GrayCo Construction Services · 901-585-0944 · TN #85034 BCB · AR #0486990627 · MS #27769</p>';
}
/* patch INSEND: an insurance project manager gets no e-mail about it; the claim's own list and his morning list have it */
function insurancePm(u){ return !!u && (/^(senior_)?insurance_pm$/.test(s(u.position)) || require('./_lib/pickroles.js').insPm(u.role)); }
async function runMortgage(o){
  o = o || {}; const now = D.now(), c0 = central(new Date(now));
  if (!o.force && c0.hour !== 9) return { notNow: true };
  const data = await C.crmData(true), byPm = {}, rep = { sent: 0 };
  for (const c of arr(data.gc_claims)) {
    if (!c || c.deleted) continue;
    const p = C.findProject(data, c.projectId) || {}, f = await followRec(c.id);
    FA.mtgChecks(c, now).forEach(function(k){
      if (!k.stuck) return;
      const last = s((f.mtg || {})[k.id]); if (last && FA.days(last, c0.ymd) < FA.MTG_REMIND_DAYS) return;
      /* OWNWEEK (owner 12/9): no PM → an Office To-Do (in the CRM), never an Owner's e-mail */
      const pmU = C.pmOf(data, p), to = pmU && okEmail(pmU.email) ? pmU.email : 'office'; if (insurancePm(arr(data.users).filter(function(u){ return u && pmU && low(u.email) === low(pmU.email); })[0])) return;
      (byPm[to] = byPm[to] || []).push({ c: c, p: p, k: k });
    });
  }
  for (const to of Object.keys(byPm)) {
    const l = byPm[to], key = 'mtg|' + to + '|' + c0.ymd;
    if (!(await claimOnce(key))) continue;
    if (to === 'office') {
      const lines = l.map(function(x){ return s(x.p.name || x.c.insured) + ' — ' + FA.money0(x.k.amount) + ': ' + x.k.stageName + ' for ' + x.k.daysStill + ' days' + (x.c.mortgageCo ? ' · ' + x.c.mortgageCo : ''); });
      const r0 = await require('./_lib/ownweek.js').officeTodo('mtg_' + c0.ymd, '🏦 Mortgage checks stuck (no PM): ' + l.map(function(x){ return s(x.p.name || x.c.insured); }).join(' · ').slice(0, 140), { note: lines.join('\n') + '\nCall the mortgage company (loss draft department), then move each one on the claim (🛡 Insurance → the claim → 🏁 Closeout).', link: site() + '/#insurance', kind: 'mortgage' });
      if (!(r0 && r0.ok !== false)) { await unclaim(key); continue; }
      for (const x of l) await followPut(x.c.id, function(f){ f.mtg = f.mtg || {}; f.mtg[x.k.id] = c0.ymd; });
      rep.sent++; continue;
    }
    const subject = require('./_lib/mailtag.js').tag('🏦 Mortgage checks stuck: ' + l.map(function(x){ return s(x.p.name || x.c.insured); }).join(' · ').slice(0, 140), [to], 'area:Insurance');
    const html = frame('GrayCo — insurance checks waiting on the mortgage company', '<p>These checks have not moved for ' + FA.MTG_REMIND_DAYS + ' days or more. Call the mortgage company (loss draft department), then move each one on the claim (🛡 Insurance → the claim → 🏁 Closeout).</p><ul>' +
      l.map(function(x){ return '<li><b>' + esc(x.p.name || x.c.insured) + '</b> — ' + esc(FA.money0(x.k.amount)) + (x.k.checkNo ? ' (check ' + esc(x.k.checkNo) + ')' : '') + ': <b>' + esc(x.k.stageName) + '</b> for ' + x.k.daysStill + ' days' + (x.c.mortgageCo ? ' · ' + esc(x.c.mortgageCo) + (x.c.loanNumber ? ' loan ' + esc(x.c.loanNumber) : '') : '') + '</li>'; }).join('') + '</ul>' +
      '<p><a href="' + site() + '/#insurance" style="background:#d4a017;color:#1b1640;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:700">Open Insurance</a></p>');
    const r = await D.mail({ from: 'GrayCo CRM <noreply@grayco-cs.com>', to: [to], subject: subject, html: html, headers: { 'X-GrayCo-CRM': 'mortgage' } });
    if (!r.ok) { await unclaim(key); continue; }
    for (const x of l) await followPut(x.c.id, function(f){ f.mtg = f.mtg || {}; f.mtg[x.k.id] = c0.ymd; });
    rep.sent++;
  }
  return rep;
}

/* ── warranty tickets: 48 hours with no answer → the admins, once ── */
async function runTickets(){
  const now = D.now(), t = await C.kvListRead(TICKETS); if (!t) return { sent: 0 };
  const late = t.list.filter(function(x){ return !x.deleted && FA.ticketState(x, now).late; });
  if (!late.length) return { sent: 0 };
  /* OWNWEEK (owner 12/9: "warranty … no e-mail to Owners; in the CRM for the office or PM"): the job's PM gets the e-mail + push; the office
     gets an Office To-Do (always); the Owners see it in the Friday update (and the 48 h stuck text if the To-Do sits) */
  const data = await C.crmData(false); let sent = 0;
  for (const x of late) {
    const k = 'ticket48|' + x.id; if (!(await claimOnce(k))) continue;
    const p = C.findProject(data, x.pid) || { name: x.job, address: x.address, autoPO: x.po };
    const pmU = C.findProject(data, x.pid) ? C.pmOf(data, p) : null, to = pmU && okEmail(pmU.email) ? [low(pmU.email)] : [];
    const td = await require('./_lib/ownweek.js').officeTodo('warranty48_' + x.id, '⏰ Warranty ticket not answered in 48 h: ' + clip(x.job, 60), { note: clip(x.text, 400) + (x.pm ? '\nPM: ' + x.pm : '') + '\nCall the customer, then answer the ticket in To-Do.', link: site() + '/#todo', kind: 'warranty', prio: 'high' });
    try { await require('./_lib/ownweek.js').stash('warranty', 'Warranty ticket waited 48 h', [clip(x.job, 80)]); } catch (e) {}
    if (!to.length) { if (td && td.ok === false) { await unclaim(k); continue; } sent++; continue; }
    const subject = require('./_lib/mailtag.js').tag(C.withJob('⏰ Warranty ticket not answered in 48 hours' + (x.pm ? ' (PM ' + x.pm + ')' : ''), p), to, 'area:Warranty');
    const html = frame('GrayCo — a customer has waited 48 hours', '<p><b>' + esc(x.job) + '</b>' + (x.address ? ' · ' + esc(x.address) : '') + '</p><p style="white-space:pre-wrap">' + esc(x.text) + '</p><p>Reported ' + esc(new Date(x.createdAt).toLocaleString('en-US', { timeZone: TZ })) + ' through the customer portal. ' + (x.pm ? 'PM: ' + esc(x.pm) + '. ' : 'No PM on the job. ') + (x.inWarranty === false ? 'Out of warranty.' : 'In warranty.') + '</p>' +
      '<p><a href="' + site() + '/#todo" style="background:#d4a017;color:#1b1640;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:700">Open To-Do</a></p>');
    const r = await D.mail({ from: 'GrayCo CRM <noreply@grayco-cs.com>', to: to, subject: subject, html: html, headers: { 'X-GrayCo-CRM': 'warranty-48h' } });
    if (!r.ok) { await unclaim(k); continue; }
    await D.push(to, { title: '⏰ Warranty ticket waiting 48 h', body: clip(x.job + ' — ' + x.text, 160), tag: 'wt-' + x.id });
    sent++;
  }
  return { sent: sent };
}

/* ── the one-year note ── */
function annivHtml(p, tip, pmU, cust){
  return '<p style="margin:0 0 4px;font-size:12px;font-weight:bold;letter-spacing:.06em;color:#D4A017">ONE YEAR WITH YOUR GRAYCO PROJECT</p>' +
    '<p>Hi ' + esc(require('./_lib/greetname.js').hi(p && (p.client || p.customer) ? p : s(cust))) + ',</p>' +
    '<p>It has been a year since we finished <b>' + esc(p.name) + '</b>' + (p.address ? ' at ' + esc(s(p.address).split(',')[0]) : '') + ' — thank you again for choosing GrayCo.</p>' +
    '<p><b>A quick maintenance tip:</b> ' + esc(tip) + '</p>' +
    '<p>Happy with the work? A short review helps a small Memphis business more than you know: <a href="' + esc(C.REVIEW_URL) + '">leave a Google review</a>.</p>' +
    '<p>Know someone who needs work done? <b>Contact your PM about our referral program</b>' + (pmU && pmU.name ? ' — ' + esc(pmU.name) + (pmU.phone ? ', ' + esc(pmU.phone) : '') : '') + '.</p>';
}
async function runAnniversary(o){
  o = o || {}; const now = D.now(), c0 = central(new Date(now));
  if (!o.force && c0.hour !== 10) return { notNow: true };
  const data = await C.crmData(true), more = await C.kvRead([TIPS]);
  const tips = more[TIPS] && typeof more[TIPS] === 'object' ? more[TIPS] : {};
  const due = FA.annivDue(arr(data.projects).filter(function(p){ return !(p && (p.importedHistory === true || p.noSend === true || p.historyOnly === true)); }), c0.ymd);   /* patch LCLEAN-H: no one-year note for history */
  if (!due.length) return { due: 0 };
  /* has one been approved and sent already? then they go by themselves */
  const q = await C.kvListRead(C.AQ_KEY), st = await stateGet();
  const approvedOnce = st.annivApproved === true || arr(q && q.list).some(function(x){ return x.kind === 'anniversary' && x.status === 'sent'; });
  if (approvedOnce && st.annivApproved !== true) await stateUpdate(function(x){ x.annivApproved = true; });
  const rep = { due: due.length, queued: 0, sent: 0, skipped: [] };
  for (const d of due) {
    const p = C.findProject(data, d.pid); if (!p) continue;
    /* patch AUTOFIX-ANNIV: the one-year note is a homeowner automation — it follows the job's ⚙ Automations
       "yearlyCheckup" switch (off by default on commercial jobs, off for history jobs), like the other customer e-mails */
    if (C.jaAllows && !C.jaAllows(data, p, 'yearlyCheckup')) { rep.skipped.push({ pid: d.pid, why: 'one-year note is off for this job (⚙ Automations; commercial jobs are off by default)' }); continue; }
    const cust = arr(data.customers).find(function(x){ return low(x.name || x.company) === low(p.client); }) || {};
    const email = low(p.clientEmail || p.customerEmail || cust.email);
    if (!okEmail(email)) { rep.skipped.push({ pid: d.pid, why: 'no customer e-mail' }); continue; }
    /* patch GOLIVE2: a job completed before the go-live cutoff never gets the one-year note (one_year_note is OFF from go-live too) */
    const GL = require('./_lib/golive.js'); try { await GL.loadCutoff(); } catch (e) {}
    const doneAt = GL.earliest(p.completedAt, p.completionDate, p.completedDate, /^\d{4}-\d{2}-\d{2}/.test(s(d.due)) ? (+s(d.due).slice(0, 4) - 1) + s(d.due).slice(4, 10) : '');
    if (GL.isOld(doneAt, now)) { rep.skipped.push({ pid: d.pid, why: 'completed before go-live' }); continue; }
    const k = 'anniv|' + d.pid + '|' + d.due;
    const qid = 'appr_anniv_' + s(d.pid).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) + '_' + d.due.slice(0, 4);
    if (arr(q && q.list).some(function(x){ return s(x.id) === qid; })) continue;
    if (!(await claimOnce(k))) continue;
    const users = arr(data.users), pmName = s(p.pm), pu = users.find(function(u){ return low(u.name) === low(pmName); }) || {};
    const pmU = pmName ? { name: pmName, email: low(pu.email || p.pmEmail), phone: s(pu.phone || pu.cell || pu.mobile) } : null;
    const claim = C.insClaim(data, p.id);
    const html = annivHtml(p, FA.annivTip(p, tips, claim), pmU, p.client || cust.name);
    const subject = 'One year with your GrayCo project — ' + clip(p.name, 80);
    if (!approvedOnce) {
      const ok = await C.queueApproval({ id: qid, kind: 'anniversary', pid: s(p.id), jobName: p.name, pm: pmU && okEmail(pmU.email) ? { name: pmU.name, email: pmU.email } : null, to: email, channel: 'email',
        title: '🎉 One-year note — ' + s(p.name), subject: subject, html: html, meta: { due: d.due, first: true, sourceAt: isFinite(doneAt) ? new Date(doneAt).toISOString() : '', note: 'The first one-year notes wait for approval; once one is approved, the next ones go out by themselves.' } });
      if (ok) rep.queued++; else await unclaim(k);
      continue;
    }
    let h = html; try { h = await require('./_lib/brand.js').shellFor(html, { email: pmU && pmU.email, name: pmU && pmU.name }); } catch (e) {}
    const r = await GL.withSource(doneAt, function(){ return D.news({ to: email, subject: subject, html: h }); }, 'completed job');
    if (!r.ok) { await unclaim(k); continue; }
    if (r.skipped) rep.skipped.push({ pid: d.pid, why: r.skipped }); else rep.sent++;
  }
  return rep;
}

async function isAdmin(event){
  const m = /^Bearer\s+(\S+)$/i.exec(hdr(event, 'authorization').trim()); if (!m) return false;
  try {
    const r = await fetch(C.sbUrl() + '/auth/v1/user', { headers: { apikey: process.env.SUPABASE_ANON_KEY || GC_SB_DEFAULT_ANON, Authorization: 'Bearer ' + m[1] } }); if (!r.ok) return false;
    const email = low((await r.json()).email); if (!email) return false;
    const q = await fetch(C.sbUrl() + '/rest/v1/gc_staff?select=role,active&email=eq.' + encodeURIComponent(email), { headers: C.keyHeaders(C.svcKey()) });
    const row = q.ok ? ((await q.json()) || [])[0] : null;
    return !!(row && row.active !== false && require('./_lib/staff-role.js').isAdmin({ role: row.role, email: email }));   /* patch AUTHFIX */
  } catch (e) { return false; }
}
const RUNS = { dispatch: runDispatch, closeout: runCloseout, supps: runSupps, mortgage: runMortgage, tickets: runTickets, anniversary: runAnniversary };
/* patch AUTOPANEL: the ⚡ Automations switch of each part (an admin's own "Run now" with force is a person's action) */
const AUTO_KEY = { dispatch: 'field_dispatch', closeout: 'adjuster_followups', supps: 'field_staff_nudges', mortgage: 'field_staff_nudges', tickets: 'field_staff_nudges', anniversary: 'one_year_note' };
async function runAll(o){
  const out = {};
  for (const k of Object.keys(RUNS)) { if (o.run && o.run !== k) continue; try { const h = o.force ? null : await require('./_lib/automations.js').gate(AUTO_KEY[k]); out[k] = h || await RUNS[k](o); } catch (e) { out[k] = { error: s(e && e.message || e) }; } }
  return out;
}
exports.handler = async function(event){
  event = event || {};
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) {}
  const sched = !!b.next_run;
  if (!sched && !(await isAdmin(event))) return { statusCode: 403, headers, body: JSON.stringify({ ok: false, error: 'Admins only.' }) };
  if (!C.svcKey()) return { statusCode: 500, headers, body: JSON.stringify({ ok: false, error: 'SUPABASE_SERVICE_KEY not set.' }) };
  const rep = await runAll(sched ? {} : { run: s(b.run), force: b.force === true });
  try { console.log('[field-auto]', JSON.stringify(rep).slice(0, 600)); } catch (e) {}
  return { statusCode: 200, headers, body: JSON.stringify({ ok: true, report: rep }) };
};
exports._test = { repliedSince: repliedSince, movedSince: movedSince, firstCardId: firstCardId, D: D, central: central, runDispatch: runDispatch, runCloseout: runCloseout, runSupps: runSupps, runMortgage: runMortgage, runTickets: runTickets, runAnniversary: runAnniversary, runAll: runAll, supers: supers, dispatchHtml: dispatchHtml, annivHtml: annivHtml, stateGet: stateGet, adjusterTo: adjusterTo };
