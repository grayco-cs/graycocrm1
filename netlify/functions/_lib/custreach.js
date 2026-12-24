/* ============================================================================
   GrayCo — "HOW THEY WANT TO HEAR FROM US" + ONE ROUTING RULE FOR EVERY CUSTOMER AUTOMATION (patch CUSTREACH).
   netlify/functions/_lib/custreach.js

   Owner 12/9: "As long as they are active on the portal they don't need email but some people don't do portal, some don't do
   email, some do text etc. … Ours is they do the portal but some don't."

   THE SETTING (one per customer): Portal (default) · Text · E-mail · Text + E-mail. Kept in the SAME store as the 🔕 switches
   (gc_kv gc_contact_prefs, _lib/contactpref.js: people["customer:<id>"].reach = { ch: ['text'|'email'…], by, byName, at }, every
   change also in that person's history). [] = Portal (default). Owners / admins, the office and the job's PM change it
   (contact-pref.js); nothing is sent from there.

   THE RULE — channelsFor(customer, kind), pure:
     1. lead-stage messages (lead_qualify_text, lead_good_text, text_auto_answers, appointment confirmations / reminders) go as
        they do today (no portal yet). 🔕 still applies (pause.js).
     2. ACTIVE on the portal = signed in within the last 30 days (gc_portal.last_viewed_at — stamped by portal.js each time the
        customer opens their portal, at most every 10 minutes, never a staff preview) OR the portal app's push is on (gc_kv
        gc_portal_app__<job>.subs — a phone that tapped "Turn on notifications"). Measured over ALL the customer's jobs.
        Active → a portal post + an app push only. No e-mail, no text.
     3. not active (never signed in, or stale) → their setting: Text = a short text with the portal link; E-mail = the e-mail as
        today; both = both. No setting (Portal): e-mail for money and paper items (invoice, final invoice, past-due), a text for
        short nudges (estimate follow-ups, we-need, thank-you). A channel they cannot get (no number / no address / 🔕 off) falls
        to the other one; when neither works the caller keeps its own "no e-mail on file" handling.
     4. the portal invite goes only while the customer has NEVER signed in, by their setting (a text invite when they prefer text;
        e-mail when none is set — as today).
     5. (owner 12/9) Portal chosen — or not set while active — means almost no texts or e-mails: everything goes as a portal post +
        app push except what is truly important. Here that is the past-due FINAL notice (the last step: day 30, commercial day 90),
        kind past_due_final — it goes by their text / e-mail setting (e-mail when none). The rest of the owner's list (appointment
        confirmations and day-before reminders, emergency replies, "your PM is <name>, calling shortly", sign-in / password resets
        they asked for) never passes this rule — those go as today. A setting can also come from the customer's own reply to the
        first lead text (PORTAL / TEXT / EMAIL — smsalert.js reachReply), saved on the lead and matched by their cell / e-mail.
   Approval-gated items stay gated: portal.js queueApproval shapes the card with shapeItem() (the card says which way it goes:
   "Portal (active)", "Text", "E-mail", "Text + E-mail") and aqSend sends it that way. The go-live cutoff (golive.js) is untouched.
   Any lookup failure → { route: 'asis' } — the automation runs exactly as it did before this patch (fail open, logged once).
   Tests swap _D.
   ========================================================================== */
'use strict';
const ACTIVE_DAYS = 30, DAY = 86400000;
const CH = ['text', 'email'];
/* owner 12/9: with Portal (chosen, or not set while active on the portal) nothing goes by text / e-mail except what is truly important.
   Of the automations routed here only the past-due FINAL notice (the last step) is such; the others on the owner's list —
   appointment confirmations / day-before reminders, emergency replies, "your PM is <name>, calling shortly", sign-in / password
   resets they asked for — are lead-stage or staff-run messages that never pass this rule (they go as today). */
const IMPORTANT = { past_due_final: 1 };
const LINK = '{{PORTAL_LINK}}';
const OFFICE_PHONE = '901-585-0944';

/* every customer automation → its group */
const GROUP = {
  lead_qualify_text: 'lead', lead_good_text: 'lead', text_auto_answer: 'lead', text_auto_answers: 'lead', appt_confirmation: 'lead', appt_confirmations: 'lead', appt_reminder: 'lead', welcome: 'lead',
  invoice: 'money', invoice_email_queue: 'money', final_invoice: 'money', final_reminder: 'money', final_invoice_reminders: 'money', past_due: 'money', past_due_final: 'money', payment_reminder: 'money', ar_reminders: 'money',
  estimate_followup: 'nudge', estimate_followups: 'nudge', we_need: 'nudge', cneeds_remind: 'nudge', we_need_reminders: 'nudge', thank_you: 'nudge', thank_you_queue: 'nudge',
  portal_invite: 'invite', portal_link: 'invite', portal_invite_email: 'invite',
  weekly_update: 'portal', customer_app_push: 'portal', app_push: 'portal'
};
/* an approval card's kind → the message kind above */
const CARD_KIND = { invoice: 'invoice', final_invoice: 'final_invoice', final_reminder: 'final_reminder', payment_reminder: 'past_due', cneeds_remind: 'we_need', thank_you: 'thank_you', portal_link: 'portal_invite' };
/* what the app push says for each (capp.js PUSH_KINDS) */
const PUSH_KIND = { invoice: 'invoice', past_due: 'invoice', past_due_final: 'invoice', final_invoice: 'final_invoice', final_reminder: 'final_invoice', estimate_followup: 'sign_request' };
const LABEL = { portal: 'Portal (active)', text: 'Text', email: 'E-mail', both: 'Text + E-mail', none: 'Not sent', lead: 'As today (lead)', asis: 'As today' };

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function ph10(v){ const d = s(v).replace(/\D/g, ''); const x = d.length === 11 && d[0] === '1' ? d.slice(1) : d; return /^[2-9]\d{9}$/.test(x) ? x : ''; }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function usd(n){ n = Number(typeof n === 'string' ? n.replace(/[$,\s]/g, '') : n) || 0;   /* "$5,000.00" is 5000, never $0.00 */
  return '$' + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function groupOf(kind){ return GROUP[s(kind)] || 'money'; }
/* the stored setting → a clean list ([] = Portal, the default) */
/* [] = not set (Portal, the default) · ['portal'] = Portal chosen · ['text'] · ['email'] · ['text','email'] */
function normPref(v){ const l = arr(v && !Array.isArray(v) && typeof v === 'object' ? v.ch : v).map(low); const c = CH.filter(function(x){ return l.indexOf(x) >= 0; }); return c.length ? c : (l.indexOf('portal') >= 0 ? ['portal'] : []); }
function prefLabel(v){ const p = normPref(v); return !p.length ? 'Portal (default)' : p[0] === 'portal' ? 'Portal' : p.length === 2 ? 'Text + E-mail' : p[0] === 'text' ? 'Text' : 'E-mail'; }
function routeOf(ch){ return ch.length === 2 ? 'both' : ch[0]; }

/* ── THE RULE (pure) ──
   cu: { pref: [], active, pushOn, everSignedIn, email, phone, emailOff, textOff }
   → { kind, group, route: 'lead'|'portal'|'text'|'email'|'both'|'none', channels: [...], label, why, pref } */
function channelsFor(cu, kind){
  cu = cu || {};
  const g = groupOf(kind), pref = normPref(cu.pref);
  const can = { text: !!ph10(cu.phone) && !cu.textOff, email: okEmail(cu.email) && !cu.emailOff };
  const out = function(route, channels, why){ return { kind: s(kind), group: g, route: route, channels: channels, label: LABEL[route] || route, why: why || '', pref: pref, active: !!cu.active }; };
  if (g === 'lead') return out('lead', [], 'a lead-stage message goes as it does today (no portal yet)');
  if (g === 'portal') return out('portal', ['portal'].concat(cu.pushOn ? ['push'] : []), 'portal only');
  if (g === 'invite' && cu.everSignedIn) return out('none', [], 'they have signed in to the portal already — no invite');
  const urgent = !!IMPORTANT[s(kind)], chosePortal = pref[0] === 'portal';
  if (g !== 'invite' && !urgent && cu.active) return out('portal', ['portal'].concat(cu.pushOn ? ['push'] : []), cu.pushOn ? 'active on the portal (app notifications on)' : 'active on the portal (signed in within ' + ACTIVE_DAYS + ' days)');
  if (g !== 'invite' && !urgent && chosePortal) return Object.assign(out('portal', ['portal'].concat(cu.pushOn ? ['push'] : []), 'they chose Portal — no text or e-mail'), { label: 'Portal' });
  const want = pref.length && !chosePortal ? pref : (g === 'nudge' ? ['text'] : ['email']);
  const why0 = urgent && (cu.active || chosePortal) ? 'important (the last past-due notice) — it goes even to a portal customer' : pref.length && !chosePortal ? 'their setting: ' + prefLabel(pref) : (g === 'nudge' ? 'no setting — a short nudge goes as a text' : g === 'invite' ? 'no setting — the invite goes by e-mail' : 'no setting — money and paper items go by e-mail');
  const have = want.filter(function(c){ return can[c]; });
  if (have.length) return out(routeOf(have), have, (g === 'invite' || (urgent && (cu.active || chosePortal)) ? '' : 'not active on the portal — ') + why0 + (have.length < want.length ? ' (' + want.filter(function(c){ return !can[c]; }).join(' / ') + ' not possible)' : ''));
  const alt = CH.filter(function(c){ return want.indexOf(c) < 0 && can[c]; });
  if (alt.length) return out(routeOf(alt), alt, why0 + ' — but there is no way to ' + (want[0] === 'text' ? 'text' : 'e-mail') + ' them, so ' + (alt[0] === 'text' ? 'a text' : 'an e-mail') + ' instead');
  return out(routeOf(want), want, why0 + ' — nothing on file to reach them');
}

/* ── the short words for a text / a portal post ── */
function words(kind, o){
  o = o || {};
  const job = clip(o.job || 'your project', 60), n = s(o.number), amt = o.amount != null && o.amount !== '' ? usd(o.amount) : '';
  const items = clip(arr(o.items).join(', '), 140);
  switch (s(kind)) {
    case 'invoice': return { text: 'GrayCo: invoice ' + (n ? '#' + n + ' ' : '') + 'for ' + job + (amt ? ' (' + amt + ')' : '') + ' is ready. See it and ways to pay: ' + LINK, post: '🧾 Invoice ' + (n ? '#' + n + ' ' : '') + (amt ? '(' + amt + ') ' : '') + 'is ready — it is on your Payments tab.' };
    case 'final_invoice': return { text: 'GrayCo: your final invoice for ' + job + (amt ? ' (' + amt + ')' : '') + ' is ready: ' + LINK, post: '🧾 Your final invoice' + (amt ? ' (' + amt + ')' : '') + ' is ready — it is on your Payments tab.' };
    case 'final_reminder': return { text: 'GrayCo: a friendly reminder — your invoice for ' + job + (amt ? ' has ' + amt + ' open' : ' is still open') + '. Details: ' + LINK + ' Questions? Call ' + OFFICE_PHONE + '.', post: '⏰ Friendly reminder: your final invoice' + (amt ? ' has ' + amt + ' open' : ' is still open') + ' — see the Payments tab. Questions? Call ' + OFFICE_PHONE + '.' };
    case 'past_due_final': return { text: 'GrayCo: FINAL NOTICE — invoice ' + (n ? '#' + n + ' ' : '') + 'for ' + job + (amt ? ' (' + amt + ' open)' : '') + ' is past due. Please pay or call us at ' + OFFICE_PHONE + ' to work out a plan. Details: ' + LINK, post: '⏰ Final notice: invoice ' + (n ? '#' + n + ' ' : '') + (amt ? 'has ' + amt + ' ' : '') + 'past due — see the Payments tab or call ' + OFFICE_PHONE + '.' };
    case 'past_due': return { text: 'GrayCo: a reminder — invoice ' + (n ? '#' + n + ' ' : '') + 'for ' + job + (amt ? ' (' + amt + ' open)' : '') + ' is past due. Details and ways to pay: ' + LINK + ' Questions? Call ' + OFFICE_PHONE + '.', post: '⏰ Reminder: invoice ' + (n ? '#' + n + ' ' : '') + (amt ? 'has ' + amt + ' ' : '') + 'past due — see the Payments tab. Questions? Call ' + OFFICE_PHONE + '.' };
    case 'we_need': return { text: 'GrayCo: we still need ' + (items || 'a few items') + ' for ' + job + '. You can send them in your portal: ' + LINK, post: '📎 We still need: ' + (items || 'a few items') + ' — see "We need from you".' };
    case 'estimate_followup': return { text: s(o.text) || ('GrayCo: just checking in on your estimate for ' + job + '. Review and sign it here: ' + LINK), post: '📝 Your ' + (s(o.what) || 'estimate') + ' for ' + job + ' is waiting for your review and signature.' };
    case 'thank_you': { const d = 'thank you for choosing GrayCo for ' + job + '! It was a pleasure working with you.' + (s(o.review) ? ' If you have a minute, a Google review helps us a lot: ' + s(o.review) : '');
      return { text: s(o.text) || ('GrayCo: ' + d), post: s(o.text) || ('🎉 Thank you — ' + d) }; }
    case 'portal_invite': return { text: 'GrayCo: your GrayCo Portal for ' + job + ' (progress, photos, documents, payments): ' + LINK + (s(o.pw) ? ' — ' + s(o.pw) : ''), post: '' };
    default: return { text: 'GrayCo: there is an update on ' + job + ': ' + LINK, post: 'There is an update on your project.' };
  }
}

/* ── deps (tests swap these) ── */
function CP(){ return require('./contactpref.js'); }
function core(){ return require('../portal.js')._core; }
const _D = {
  now: function(){ return Date.now(); },
  prefs: async function(){ const idx = await CP().load(); return (idx && idx.reach) || {}; },
  off: async function(email, phone){ try { const h = await CP().check({ emails: email ? [email] : [], phones: phone ? [phone] : [] }); return { email: h.some(function(x){ return x.what === 'email'; }), text: h.some(function(x){ return x.what === 'text'; }) }; } catch (e) { return { email: false, text: false }; } },
  /* the portal sign-ins (gc_portal.last_viewed_at) and the app's push (gc_portal_app__<job>.subs) for these jobs */
  activity: async function(pids){
    const C = core(), q = pids.map(function(p){ return '"' + s(p).replace(/"/g, '') + '"'; }).join(',');
    const r = await globalThis.fetch(C.sbUrl() + '/rest/v1/gc_portal?select=project_id,last_viewed_at&project_id=in.(' + encodeURIComponent(q) + ')', { headers: C.H() });
    if (!r.ok) throw new Error('gc_portal read ' + r.status);
    const rows = arr(await r.json());
    let last = 0; rows.forEach(function(x){ const t = Date.parse(s(x && x.last_viewed_at)); if (isFinite(t) && t > last) last = t; });
    let push = false;
    try {
      const capp = require('./capp.js'), keys = pids.map(function(p){ return '"' + capp.KEY_PRE + s(p).replace(/"/g, '') + '"'; }).join(',');
      const k = await globalThis.fetch(C.sbUrl() + '/rest/v1/gc_kv?select=key,value&key=in.(' + encodeURIComponent(keys) + ')', { headers: C.H() });
      const kr = k.ok ? arr(await k.json()) : [];
      push = kr.some(function(row){ let v = row && row.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return arr(v && v.subs).some(function(x){ try { return capp.okSub(x); } catch (e) { return false; } }); });
    } catch (e) { push = false; }
    return { lastSeen: last ? new Date(last).toISOString() : '', pushOn: push };
  }
};

/* ── who the customer is, for a job ── */
function custOf(data, p){
  const nm = low(p && (p.client || p.customer || p.clientName));
  return arr(data && data.customers).find(function(c){ return c && c.deleted !== true && ((s(c.id) && s(c.id) === s(p && p.customerId)) || (nm && low(c.name || c.company) === nm)); }) || null;
}
/* the keys the setting may be under (index.html writes customer:<id or name>; a job with no customer record: job:<id>) */
function keysFor(data, p){
  const c = custOf(data, p), pk = CP().pkey, out = [];
  if (c) { if (s(c.id)) out.push(pk('customer', c.id)); if (s(c.name || c.company)) out.push(pk('customer', c.name || c.company)); }
  if (s(p && p.client)) out.push(pk('customer', p.client));
  if (s(p && p.id)) out.push(pk('job', p.id));
  return out.filter(function(k, i, a){ return a.indexOf(k) === i; });
}
/* every job of this customer (activity counts across all of them) */
function jobsOf(data, p){
  const c = custOf(data, p), nm = low(p && (p.client || p.customer || p.clientName));
  const l = arr(data && data.projects).filter(function(x){ return x && x.deleted !== true && (s(x.id) === s(p.id) || (c && s(c.id) && s(x.customerId) === s(c.id)) || (nm && low(x.client || x.customer || x.clientName) === nm)); }).map(function(x){ return s(x.id); });
  if (l.indexOf(s(p.id)) < 0) l.unshift(s(p.id));
  return l.filter(Boolean).slice(0, 40);
}
function contactOf(data, p){
  const c = custOf(data, p) || {};
  const email = [p.clientEmail, p.customerEmail, p.email, c.email].map(s).find(okEmail) || '';
  const phone = [p.clientPhone, p.customerPhone, p.phone, c.phone, c.mobile, c.cell].map(ph10).find(Boolean) || '';
  return { email: low(email), phone: phone };
}
function isActive(lastSeen, pushOn, now){ const t = Date.parse(s(lastSeen)); return !!pushOn || (isFinite(t) && now - t <= ACTIVE_DAYS * DAY); }

/* ── for one job and one message kind: everything the caller needs ──
   o: { email, phone } override the job's own contact (e.g. the approval card's To) */
let warned = false;
async function routeFor(data, p, kind, o){
  o = o || {};
  if (!p) return { route: 'asis', label: LABEL.asis, why: 'no job' };
  if (groupOf(kind) === 'lead') return channelsFor({}, kind);
  /* patch NEWONLY: a customer from before January 4 (or anybody, before it) sees automatic things on the portal page only. hand = a person pressed Send */
  if (!o.hand && await require('./newcust.js').portalOnly(data, p, { hello: kind === 'portal_invite' })) { const c1 = contactOf(data, p); return { route: 'portal', only: true, label: 'Portal', why: 'portal only: a customer from before January 4', email: okEmail(o.email) ? low(o.email) : c1.email, phone: ph10(o.phone) || c1.phone }; }
  try {
    const ct = contactOf(data, p), email = okEmail(o.email) ? low(o.email) : ct.email, phone = ph10(o.phone) || ct.phone;
    const reach = await _D.prefs(), keys = keysFor(data, p);
    let k = keys.find(function(x){ return reach[x] && normPref(reach[x].ch).length; }) || keys.find(function(x){ return reach[x]; }) || '';
    if (!k) {   /* a setting saved on the lead (the customer's reply to the first text) — matched by their cell / e-mail, the newest */
      const m = Object.keys(reach).filter(function(x){ const r0 = reach[x] || {}; return normPref(r0.ch).length && ((phone && arr(r0.phones).map(ph10).indexOf(phone) >= 0) || (email && arr(r0.emails).map(low).indexOf(email) >= 0)); })
        .sort(function(a, b){ return s(reach[b].at).localeCompare(s(reach[a].at)); });
      k = m[0] || '';
    }
    const set = k ? reach[k] : null;
    const act = await _D.activity(jobsOf(data, p));
    const off = await _D.off(email, phone);
    const now = _D.now();
    const cu = { pref: set ? set.ch : [], active: isActive(act.lastSeen, act.pushOn, now), pushOn: !!act.pushOn, everSignedIn: !!s(act.lastSeen), email: email, phone: phone, emailOff: off.email, textOff: off.text };
    const r = qtMode(channelsFor(cu, kind), kind, cu, await qtSettings());   /* QUIETTEXT step B: ⚙ Admin → 📱 Texts & e-mails */
    return Object.assign(r, { email: email, phone: phone, lastSeen: s(act.lastSeen), pushOn: !!act.pushOn, prefKey: k, prefBy: set ? s(set.byName || set.by) : '', prefAt: set ? s(set.at) : '' });
  } catch (e) {
    if (!warned) { warned = true; try { console.log('[custreach] could not work out how to reach the customer — the automation goes as before (' + s(e && e.message).slice(0, 80) + ')'); } catch (e2) {} }
    return { route: 'asis', label: LABEL.asis, why: 'could not read the portal sign-ins / the setting' };
  }
}

/* ── an approval card: say which way it goes and shape it so (portal.js queueApproval). Mutates and returns item.
   r = routeFor(...), w = words(...). 'email' keeps the card as made (an e-mail card); 'text' turns it into a text card;
   'portal' into a portal card (no e-mail, no text); 'both' = the e-mail + a text after it (meta.reach.alsoText). ── */
function shapeItem(item, r, w, htmlOf){
  if (!item || !r || r.route === 'asis' || r.route === 'lead') return item;
  item.meta = item.meta || {};
  /* the thank-you's caller already picks text-first (an e-mail only with no cell — owner 12/4): with no setting and not active, keep its pick */
  if (s(item.kind) === 'thank_you' && !(r.pref || []).length && !r.active && (r.route === 'text' || r.route === 'email') && s(item.to)) {
    const ch = s(item.channel) === 'sms' ? 'text' : 'email';
    item.meta.reach = { route: ch, label: LABEL[ch], why: 'no setting — the thank-you goes as made (a text when there is a cell)', at: new Date(_D.now()).toISOString(), post: s(w && w.post), was: { channel: s(item.channel) || 'email', to: s(item.to) } };
    return item;
  }
  const was = { channel: s(item.channel) || 'email', to: s(item.to), html: s(item.html) };
  const reach = { route: r.route, label: r.label, why: r.why, at: new Date(_D.now()).toISOString(), post: s(w && w.post), was: { channel: was.channel, to: was.to } };
  const textHtml = typeof htmlOf === 'function' ? htmlOf : function(t){ return '<div style="white-space:pre-wrap">' + s(t).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }) + '</div>'; };
  if (r.route === 'portal') {
    item.channel = 'portal'; item.to = 'Customer portal' + (s(item.jobName) ? ' — ' + s(item.jobName) : '') + ' (+ app notification)';
    reach.emailHtml = was.channel === 'email' ? was.html : '';
    item.html = textHtml(reach.post || w.text); item.text = reach.post || s(w && w.text);
  } else if (r.route === 'text') {
    if (was.channel !== 'sms') { reach.emailHtml = was.html; item.html = textHtml(s(w && w.text)); item.text = s(w && w.text); }
    item.channel = 'sms'; item.to = s(r.phone) || (was.channel === 'sms' ? was.to : '');
  } else if (r.route === 'email' || r.route === 'both') {
    if (was.channel === 'sms') { item.channel = 'email'; item.to = s(r.email); item.html = textHtml(s(w && w.text) || s(item.text)); item.text = s(w && w.text) || s(item.text); if (!s(item.subject) || /text$/i.test(s(item.subject))) item.subject = 'A note from GrayCo Construction'; }
    if (r.route === 'both') reach.alsoText = { to: s(r.phone), text: s(w && w.text) || s(item.text) };
  } else if (r.route === 'none') {
    reach.skip = true;
  }
  item.meta.reach = reach;
  return item;
}

/* ── delivering one message that is NOT an approval card (estimate follow-ups, the day-7 we-need, the later final-invoice
   reminders, the direct portal invite). o: { pid, kind, post, id, text, email: async () => res, smsTo, ctx } → { ok, via, … } ── */
async function postPortal(pid, text, kind, id, quiet){   /* quiet: no phone push (PERSONWALL: a message that never got its turn) */
  const C = core();
  if (!s(pid) || !s(text)) return { ok: false, error: 'nothing to post' };
  const post = { id: 'pp_cr_' + s(id || (kind + '_' + _D.now().toString(36))).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 70), pid: s(pid), at: new Date(_D.now()).toISOString(), by: 'GrayCo', text: clip(text, 2000), files: [], src: 'custreach:' + s(kind) };
  const has = function(l){ return l.some(function(x){ return s(x && x.id) === post.id; }); };
  const w = await C.kvListUpdate('gc_portal_auto_posts', function(l){ return has(l) ? null : { list: l.concat([post]).slice(-3000), check: has }; });
  if (!w || !w.ok) return { ok: false, error: 'Could not put it on the portal page.' };
  if (quiet) return { ok: true, via: 'portal', posted: post.id };
  let push = null; try { push = await require('./capp.js').onPublished(C, { kind: PUSH_KIND[s(kind)] || 'portal_post', jobId: s(pid), id: post.id }); } catch (e) { push = { error: s(e && e.message).slice(0, 80) }; }
  return { ok: true, via: 'portal', posted: post.id, push: push };
}
async function sendText(ph, body, pid){
  const SA = require('./smsalert.js'), d = ph10(ph);
  if (!d) return { ok: false, why: 'no mobile number' };
  let opt = {}; try { opt = await SA._D.optouts(); } catch (e) {}
  if (opt[d]) return { ok: false, why: 'STOP' };
  let no = false; try { no = await SA._D.consentNo(d); } catch (e) {}
  if (no) return { ok: false, why: 'declined texts' };
  const CQ = require('./custquiet.js'), go = () => SA.sendC(d, clip(body, 900), 'customer', { kind: 'customer', pid: s(pid) });
  let r; try { r = await (CQ.tag() ? go() : CQ.run('customer', go)); }   /* patch TEXTWINDOW: a customer text is marked so the 9 AM–5 PM rule holds it */ catch (e) { r = { ok: false, why: s(e && e.message) }; }
  return r && r.ok ? Object.assign({ via: 'text' }, r) : { ok: false, why: s(r && (r.why || r.status)) || 'not sent' };
}
async function linkFor(pid, why){ const C = core(); try { return C.linkFor(null, await C.createFor(pid, why || 'auto: customer message')); } catch (e) { return ''; } }
/* QUIETTEXT step B: the kind's mode (auto = their setting as above · text · email · bell = portal only · off; a required kind —
   the past-due FINAL notice — is locked on auto) and the customer cap (1 a day, 3 a week; required kinds never count; over →
   a portal post instead). Fails open (as before) when the settings cannot be read. */
async function qtSettings(){ try { return await require('./stafftext.js').settings(); } catch (e) { return null; } }
function qtMode(r, kind, cu, set){
  if (!set || !r) return r;
  let ST; try { ST = require('./stafftext.js'); } catch (e) { return r; }
  const id = ST.custRow(kind); if (!id) return r;
  const m = ST.modeOf(set, id); r.qtKind = id; r.qtMode = m;
  if (m === 'auto') return r;
  if (m === 'off') return Object.assign(r, { route: 'none', label: LABEL.none, why: 'turned off in 📱 Texts & e-mails' });
  if (m === 'bell') return Object.assign(r, { route: 'portal', label: LABEL.portal, why: 'portal only (📱 Texts & e-mails)' });
  if (m === 'text') return cu && cu.phone && !cu.textOff ? Object.assign(r, { route: 'text', label: LABEL.text, why: 'text (📱 Texts & e-mails)' }) : r;
  if (m === 'email') return cu && cu.email && !cu.emailOff ? Object.assign(r, { route: 'email', label: LABEL.email, why: 'e-mail (📱 Texts & e-mails)' }) : r;
  return r;
}
async function qtCap(r){
  let ST; try { ST = require('./stafftext.js'); } catch (e) { return { ok: true }; }
  if (!r || !r.qtKind || ST.isLocked(r.qtKind)) return { ok: true };
  const key = ph10(r.phone) || low(r.email); if (!key) return { ok: true };
  return ST.claimAud('customer', key);
}
async function deliver(r, o){
  o = o || {};
  if (r && (r.route === 'text' || r.route === 'both' || (r.route === 'email' && r.qtKind))) {   /* QUIETTEXT step B: over the customer cap → the portal */
    const c = await qtCap(r); if (!c.ok) { const p0 = await postPortal(o.pid, o.post || s(o.text).split(LINK).join(''), o.kind, o.id); return Object.assign({ capped: c.why }, p0 || { ok: true }); }
  }
  if (!r || r.route === 'asis' || r.route === 'lead' || r.route === 'email') return o.email ? o.email() : { ok: false, why: 'no e-mail path' };
  if (r.route === 'none') return { ok: true, skipped: r.why || 'not sent' };
  if (r.route === 'portal') return postPortal(o.pid, o.post, o.kind, o.id);
  let text = s(o.text);
  if (text.indexOf(LINK) >= 0) { const l = await linkFor(o.pid, 'auto: ' + s(o.kind)); text = text.split(LINK).join(l || 'portal.grayco-cs.com'); }
  const t = await sendText(o.smsTo || r.phone, text, o.pid);
  if (r.route === 'text') return t;
  const e = o.email ? await o.email() : { ok: false };
  return { ok: !!(t.ok || (e && e.ok)), via: [t.ok ? 'text' : '', e && e.ok ? 'email' : ''].filter(Boolean).join('+') || 'none', text: t, email: e };
}

module.exports = { qtMode, qtCap, ACTIVE_DAYS, CH, IMPORTANT, LINK, GROUP, CARD_KIND, PUSH_KIND, LABEL, channelsFor, normPref, prefLabel, groupOf, words, routeFor, shapeItem, postPortal, sendText, deliver, linkFor, custOf, keysFor, jobsOf, contactOf, isActive, _D };
