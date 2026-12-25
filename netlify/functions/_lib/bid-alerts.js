/* ============================================================================
   GrayCo — ADMIN ALERTS FOR NEW LEADS AND BIDS DUE.   netlify/functions/_lib/bid-alerts.js
   (patch LD2, changed by patch LA)

   Owner (10/21): "When new bids get to our bid email or on our lead list we need a notification …
   I don't want 1 e-mail every hour from this. I just want one when I get a new lead, and 1 hour before
   a lead/bid is due if possible. Always mark down when the bid is due on these leads."

   Who: every ACTIVE admin on gc_staff (role 'admin' — the same list the CRM's sign-in uses, SEC2),
        plus OWNER_EMAILS (default Owner 1 and Owner 2, by role), plus BID_ALERT_TO (optional extra addresses).
   What (an e-mail, and a phone push when patch TD's push piece is set up):
     1. NEW LEAD — one message per new lead, the moment it arrives (notifyNew):
          · the bids@ inbox (bid-inbox.js): one message per e-mail — an e-mail that brings several bids
            gives ONE message listing them all;
          · the public bid watchers / BuildingConnected API (bid-watch.js): one per new bid;
          · RoofScout → GrayCo lead (bid-alerts.js, every 10 minutes, sweepRoofScout);
          · website / lead-source leads (lead-intake.js).
        (Leads typed into the CRM by hand are not e-mailed: the person adding one already knows.)
        Subject: the title and "Bid due Tue Oct 28 2:00 PM", or "Bid due date: NOT FOUND — add it".
        Each lead is e-mailed once; a send that failed is tried again on the next 10-minute run (24 h).
     2. ONE HOUR BEFORE THE BID IS DUE (remind, bid-alerts.js every 10 minutes): "⏰ Bid due in 1 hour: …"
        for every lead whose bid is due 50–70 minutes from now; a lead with a date and no time gets
        "⏰ Bid due TODAY: …" at 8:00 AM Central that day. Never twice for the same due date (a date
        edited in the CRM is a new due date). Not for leads that are won, lost, deleted, converted or
        marked not bidding (or dismissed in the Lead Inbox). Time zone: America/Chicago.
   There is NO hourly digest any more.
     3. WHO IT IS DUE TO, AND WHO DOES IT (owner, later on 10/21): every message says when the bid is due AND who it
        is due to (the GC / company / agency, contact, how to submit). The lead's assigned estimator / PM (pm, or the
        Senior Estimator for commercial bids — the Estimator role / Leads ⚙) gets the new-lead message, the 1-hour /
        "today" reminder, "⏰ Bid due tomorrow" at 8 AM the day before, "Assigned to you" when a lead is given to
        them (notifyAssigned: the CRM's ?notify=1, and the 10-minute sweep), and once a day "⚠️ Missing due info"
        for bids assigned to them marked "Unknown yet".
     4. SPEED TO LEAD (owner, 10/21: "the admin will assign the lead to a PM, then we get a notification to reach out
        to our lead … after 4 hours and 24 hours if we haven't by then") — for GrayCo's own inbound leads (the website
        form, the instant roof price, leads@grayco-cs.com, Roof Ignite and the other lead sources; never a commercial
        bid), every 10 minutes (speedToLead):
          · not assigned 4 hours after it came in → the admins: "👤 Assign this lead"; still not at 24 hours → again;
          · assigned and nobody has reached out 4 hours after it was assigned → the assigned PM: "⏰ Reach out";
            24 hours → the PM AND the admins.
        "Reached out" = the lead's stage moved past New Lead, the ✅ Contacted button on the Lead Pipeline (patch STL:
        contactedAt), or a call / follow-up / comment logged on it. Each reminder once per lead (and per PM). Quiet
        hours: nothing between 9 PM and 7 AM Central — what came due overnight goes at 7 AM. Leads more than 7 days
        old, and those already waiting when this started, are left alone.
   Nothing here ever writes to a customer or a sub. It sends only to GrayCo staff.
   patch ALERTTO (owner 10/26: "I only want notifications and bids going to leads and then office"): the new-lead / new-bid,
   bid-due and 4 h / 24 h assign messages go to Leads ⚙ "Lead & bid alert e-mails go to:" (default office@grayco-cs.com), plus
   the assigned estimator / PM. They no longer go to every admin / OWNER_EMAILS / BID_ALERT_TO. The 🚨 emergency alert is
   changed by patch OWNER4: general emergency = on-call PM + office setting (+ the CRM lead); mitigation emergency (water / fire) = office + "Mitigation emergencies also go to:" (default Owner 1 + Owner 2, by role) + mitigation manager + on-call PM.
   ========================================================================== */
'use strict';

const BD = require('./bid-due.js');
function HOLD(){ return require('./lead-hold.js'); }   /* patch LEADHOLD */
function LM(){ return require('./leadmsg.js'); }
function LW(){ return require('./lead-watch.js'); }   /* patch LEADWATCH: what a lead is, its clock */   /* patch LEADMAILMSG: "💬 What the customer said" + call / text buttons */
const KA = 'gc_lead_inbox_alerts';
const RETRY_H = 24, REMIND_EARLY = 50, REMIND_LATE = 70, TODAY_AT = '08:00';
const NAG_FROM = '07:00', NAG_TO = '11:00', NAG_MAX_AGE_D = 30;   /* patch DUENAG */
const STL_FIRST_H = 4, STL_SECOND_H = 24, STL_OWNER_H = 48, STL_MAX_DAYS = 7, QUIET_FROM = '21:00', QUIET_TO = '07:00';

function make(d){
  const { env, s, low, arr, nowIso, sb, kvCas, kvGet } = d;
  const now = () => (typeof d.now === 'function' ? d.now() : Date.now());
  const off = () => env('BID_ALERTS_OFF') === '1';
  const site = () => (env('CRM_URL') || 'https://crm.grayco-cs.com').replace(/\/$/, '');
  function esc(v){ return s(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  const fmtDue = due => BD.fmtDue(due);
  const dueTxt = due => due ? 'Bid due ' + fmtDue(due) : 'Bid due date: NOT FOUND — add it';
  /* "Bid due Thu Nov 5 2:00 PM to Montgomery Martin Contractors" (LA: when it is due AND who it is due to) */
  const dueLine = x => (x.dueDoubt && x.bidDue ? 'Bid date needs checking — confirm it on the lead' : dueTxt(x.bidDue) + (x.bidDue && x.dueToCompany ? ' to ' + x.dueToCompany : ''));   /* patch BIDDATE: a doubtful date is not stated as fact */
  const doubt = it => { try { return require('../../../biddate-core.js').check(it || {}, { now: now() }).flag; } catch (e) { return false; } };
  const METHOD = { email: 'by e-mail', portal: 'on the portal', sealed: 'sealed bid, delivered', in_person: 'in person', other: '' };
  function cap(t){ t = s(t); return t ? t[0].toUpperCase() + t.slice(1) : ''; }
  /* one lead as the alerts see it */
  function entry(it, o){
    o = o || {};
    const id = s(it.id), key = s(it.key || it.leadId) || (/^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id);
    const assignee = s(it.pm) || s(it.estimator), assigneeEmail = low(s(it.pm) && s(it.pm) !== s(it.estimator) ? it.pmEmail : (it.pmEmail || it.estimatorEmail));
    return { id, key, title: s(it.title || it.name).slice(0, 200) || 'New lead', source: s(it.source || o.source), type: s(it.type || it.leadKind),
      bidDue: s(it.bidDue), dueDoubt: doubt(it), city: s(it.city), state: s(it.state), gc: s(it.gc), detail: s(it.detail).slice(0, 300),   /* patch BIDDATE */
      dueToCompany: s(it.dueToCompany), dueToContact: s(it.dueToContact), dueToEmail: s(it.dueToEmail), dueToPhone: s(it.dueToPhone), submitMethod: s(it.submitMethod), submitWhere: s(it.submitWhere),
      dueUnknown: !!it.dueUnknown, assignee, assigneeEmail: GONE[low(assignee)] || (assigneeEmail && GONE[assigneeEmail]) ? '' : (assigneeEmail || emailOf(assignee)), assignedBy: s(it.assignedBy),   /* patch PMG: never to someone who has left */
      coEmails: require('./lead-roles.js').coList(it).map(c => low(c && c.email)).filter(e => e && !GONE[e]),   /* patch HOT2: the second person on the lead; patch SPAMROLE: the Senior Roofing PM only on a roofing bid */
      link: s(it.link) || (arr(it.plansLinks)[0] || {}).url || '', files: arr(it.files).length,
      /* patch WEB: a lead from the website form / instant roof price (no bid due date, no "due to") */
      website: isWebsite(it), partner: isPartner(it), lsa: /google\s*lsa|local\s*services/i.test([it.source, it.leadSource, it.leadExtra && it.leadExtra.leadSource].map(s).join(' ')) || s(it.leadExtra && it.leadExtra.lsaCheck) === 'pending', lsaCall: !!(it.lsaCall || (it.leadExtra && it.leadExtra.lsaCall)),   /* LSAOFFICE */ form: s(it.websiteForm || (it.leadExtra && it.leadExtra.websiteForm)), contact: it.contact && typeof it.contact === 'object' ? it.contact : null,
      said: LM().collect(it), call: LM().contactOf(it),   /* patch LEADMAILMSG */
      said2: (() => { try { return require('./leadinfo.js').short(it, 170); } catch (e) { return ''; } })(),   /* LEADINFO: what they said, for the phone push */
      asg: (() => { try { return require('./pmlsa.js').asgOf(it); } catch (e) { return {}; } })() };   /* patch PMLSA: who gave the lead to its PM (the alerts ask pmlsa.verdict) */
  }
  /* LEADINFO: one lead's push body = its title + what they said (≤ 240) */
  function pb(list, body){ const x = list.length === 1 ? list[0] : null; return x && s(x.said2) ? (s(x.title).slice(0, 70) + '\n' + s(x.said2)).slice(0, 240) : s(body).slice(0, 180); }
  function isWebsite(l){ return !!(l && (s(l.origin) === 'website' || l.websiteLead || (l.leadExtra && l.leadExtra.websiteLead) || /^website\b/i.test(s(l.source)) || isPartner(l))); }
  /* patch API: a lead a partner posted with its GrayCo code (partner-api.js) — handled like a website lead */
  function isPartner(l){ return !!(l && (s(l.origin) === 'partner' || l.partnerLead || (l.leadExtra && l.leadExtra.partnerLead))); }
  /* the people: name → e-mail (the CRM's people list in gc_kv "users", and gc_staff) */
  const PEOPLE = {}, GONE = {};   /* patch PMG: GONE — people turned off / offboarded (by name and by e-mail) */
  function emailOf(name){ return PEOPLE[low(name)] || ''; }
  async function loadPeople(users){
    if (users == null) {   /* the CRM's people list, when the caller did not bring it */
      try { const r = await sb('gc_kv?select=value&key=eq.users'); if (r.ok) { let v = (arr(await r.json())[0] || {}).value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; users = arr(v); } } catch (e) {}
    }
    arr(users).forEach(u => { if (!u || !u.name) return; if (require('./people.js').isActive(u)) { if (u.email) PEOPLE[low(u.name)] = low(u.email); } else { GONE[low(u.name)] = 1; if (u.email) GONE[low(u.email)] = 1; } });
    try { const r = await sb('gc_staff?select=email,name,active'); if (r.ok) arr(await r.json()).forEach(x => { if (x && x.name && x.email && x.active !== false && !PEOPLE[low(x.name)]) PEOPLE[low(x.name)] = low(x.email); }); } catch (e) {}
    return PEOPLE;
  }
  function loadState(v){
    const st = Object.assign({ sent: [], retry: [], reminded: {} }, v || {});
    /* the hourly digest's queue (LD2) is gone: what waited in it is not sent now as a late batch */
    if (Array.isArray(st.pending)) { st.sent = arr(st.sent).concat(st.pending.filter(x => x && x.id).map(x => ({ id: x.id, at: nowIso(), how: 'digest-retired' }))); delete st.pending; delete st.lastDigestAt; }
    st.sent = arr(st.sent); st.retry = arr(st.retry); st.reminded = st.reminded && typeof st.reminded === 'object' ? st.reminded : {};
    return st;
  }

  /* patch ALERTTO: Leads ⚙ "Lead & bid alert e-mails go to:" (gc_lead_inbox_settings.alertTo) — default office@ only */
  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/;
  let MAIL_OFF = false;
  async function alertList(){
    let v = await gcKvVal('gc_lead_inbox_settings'); if (v && !Array.isArray(v) && v.v && typeof v.v === 'object' && !v.alertTo) v = v.v;
    MAIL_OFF = !!(v && Array.isArray(v.alertTo) && v.alertTo.some(x => low(x) === 'none'));
    if (MAIL_OFF) return [];   /* PMBID: "No e-mails (leads are in the CRM)" */
    const l = v && Array.isArray(v.alertTo) ? v.alertTo.map(x => low(x && typeof x === 'object' ? x.email : x)).filter(x => EMAIL_RE.test(x)) : [];
    return Array.from(new Set(l.length ? l : ['office@grayco-cs.com']));
  }
  /* patch OWNER4: Leads ⚙ "Mitigation emergencies also go to:" (gc_lead_inbox_settings.mitigationTo) — default Owner 1 + Owner 2 (by role); the admin adds the mitigation manager. NONAMES: a saved address of someone no longer active is dropped */
  async function mitigationList(){
    let v = await gcKvVal('gc_lead_inbox_settings'); if (v && !Array.isArray(v) && v.v && typeof v.v === 'object' && !v.mitigationTo && !v.alertTo) v = v.v;
    const l = v && Array.isArray(v.mitigationTo) ? v.mitigationTo.map(x => low(x && typeof x === 'object' ? x.email : x)).filter(x => EMAIL_RE.test(x)) : [];
    const R = await roleOwners(), live = R.users.length ? require('./owners.js').activeIn(l, R.users, R.staff) : l;
    return Array.from(new Set(live.length ? live : R.owners));
  }
  /* NONAMES: Owner 1 / Owner 2 — OWNER_EMAILS (a setting), else by role from the people list (gc_kv "users" + gc_staff admins), else
     every gc_staff admin, else owners.js's own lookup (last known owners / office@). Never a name in code. */
  async function roleOwners(){
    const O = require('./owners.js'), em = x => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(x);
    let users = [], staff = [];
    try { const r = await sb('gc_kv?select=value&key=eq.users'); if (r.ok) { let v = (arr(await r.json())[0] || {}).value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; users = arr(v); } } catch (e) {}
    try { const r = await sb('gc_staff?select=email,name,role,active'); if (r.ok) staff = arr(await r.json()); } catch (e) {}
    const set = s(env('OWNER_EMAILS')).split(',').map(low).filter(em);
    if (set.length) return { users, staff, owners: set };
    let saved = null; try { const r = await sb('gc_kv?select=value&key=eq.' + O.KEY); if (r.ok) saved = (arr(await r.json())[0] || {}).value || null; } catch (e) {}
    let o = O.everyone(users, staff, saved).map(x => x.email);   /* Owner 1 / Owner 2 (saved Team roles / title); a slot not set → every active admin */
    if (!o.length) o = staff.filter(x => x && x.active !== false && low(x.role) === 'admin' && em(low(x.email))).map(x => low(x.email));   /* every gc_staff admin (no order, no guess) */
    if (!o.length) o = await O.emails();
    return { users, staff, owners: o };
  }
  /* patch OWNER4: Leads ⚙ "Emergencies also go to:" (gc_lead_inbox_settings.emergenciesTo) — default EMPTY; every emergency (general and mitigation) also goes to these */
  async function emergencyList(){
    let v = await gcKvVal('gc_lead_inbox_settings'); if (v && !Array.isArray(v) && v.v && typeof v.v === 'object' && !v.emergenciesTo && !v.alertTo) v = v.v;
    const l = v && Array.isArray(v.emergenciesTo) ? v.emergenciesTo.map(x => low(x && typeof x === 'object' ? x.email : x)).filter(x => EMAIL_RE.test(x)) : [];
    return Array.from(new Set(l));
  }
  /* new-lead / bid-due / assign-reminder messages: the setting (+ the assigned people in `extra`) */
  async function recipients(extra){
    return Array.from(new Set((await alertList()).concat(arr(extra).map(low).filter(x => EMAIL_RE.test(x)))));
  }
  /* the OLD list (every active admin + OWNER_EMAILS + BID_ALERT_TO). patch OWNER4: NO LONGER used by the 🚨 emergency alert; kept exported for other callers */
  async function adminRecipients(extra){
    const out = [];
    try {
      const r = await sb('gc_staff?select=email,name,role,active&role=eq.admin');
      if (r.ok) arr(await r.json()).forEach(x => { if (x && x.active !== false && low(x.role) === 'admin' && x.email) out.push(low(x.email)); });
    } catch (e) {}
    (await roleOwners()).owners.concat(env('BID_ALERT_TO').split(','))   /* NONAMES: OWNER_EMAILS, else Owner 1 / Owner 2 by role */
      .concat(arr(extra)).map(low).filter(x => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(x)).forEach(x => out.push(x));
    return Array.from(new Set(out));
  }

  /* ── the messages ─────────────────────────────────────────────────────────── */
  function rowHtml(x){
    if (x.website) return webRowHtml(x);   /* patch WEB */
    const late = x.bidDue && BD.wallToEpoch(x.bidDue.length === 10 ? x.bidDue + 'T23:59' : x.bidDue) - now() < 72 * 3600000;
    return '<tr><td style="padding:8px 10px;border-bottom:1px solid #eee"><b>' + esc(x.title) + '</b>' + (x.said && !x.gc && !x.bidDue ? LM().boxHtml(x.said) : '') + '<br><span style="color:#555;font-size:13px">'   /* patch LEADMAILMSG */
      + esc([cap(x.type), 'from ' + (x.source || 'the Lead Inbox'), [x.city, x.state].filter(Boolean).join(', '), x.gc && 'GC ' + x.gc].filter(Boolean).join(' · ')) + '</span>'
      + (x.detail ? '<br><span style="color:#555;font-size:13px">' + esc(x.detail) + '</span>' : '')
      + '<br><span style="font-size:13px;color:' + (x.dueToCompany ? '#1b1640' : '#b45309') + '"><b>Due to:</b> ' + (x.dueToCompany ? esc([x.dueToCompany, x.dueToContact, x.dueToEmail, x.dueToPhone].filter(Boolean).join(' · ')) + (x.submitMethod ? ' — ' + esc([METHOD[x.submitMethod] || x.submitMethod, x.submitWhere].filter(Boolean).join(': ')) : '') : 'NOT FOUND — add it') + '</span>'
      + (x.assignee ? '<br><span style="font-size:13px;color:#555"><b>Assigned to:</b> ' + esc(x.assignee) + '</span>' : '')
      + (x.link ? '<br><a href="' + esc(x.link) + '" style="font-size:13px;color:#241968">Plans / details</a>' : '') + '</td>'
      + '<td style="padding:8px 10px;border-bottom:1px solid #eee;white-space:nowrap;font-weight:700;color:' + (!x.bidDue ? '#b45309' : late ? '#b91c1c' : '#333') + '">'
      + (x.bidDue && x.dueDoubt ? 'Bid date:<br>⚠ needs checking' : x.bidDue ? 'Bid due<br>' + esc(fmtDue(x.bidDue)) : 'Bid due date:<br>NOT FOUND — add it') + '</td></tr>';
  }
  /* patch WEB: a website lead — who, how to reach them, what they asked for; no bid-due column */
  function webRowHtml(x){
    const c = x.contact || {};
    return '<tr><td colspan="2" style="padding:8px 10px;border-bottom:1px solid #eee"><b>' + esc(x.title) + '</b>' + (x.said ? LM().boxHtml(x.said) : '') + '<br><span style="color:#555;font-size:13px">'   /* patch LEADMAILMSG */
      + esc([x.form || cap(x.type), 'from ' + (x.source || 'the website'), [x.city, x.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')) + '</span>'
      + ((c.name || c.phone || c.email) ? '<br><span style="font-size:13px"><b>Contact:</b> ' + esc([c.name, c.phone, c.email].filter(Boolean).join(' · ')) + '</span>' : '')
      + (x.detail ? '<br><span style="color:#555;font-size:13px">' + esc(x.detail) + '</span>' : '')
      + '<br><span style="font-size:13px;color:#b45309"><b>Not assigned yet</b> — an admin assigns it to a PM on Leads → 📥 Lead Inbox (Assign PM).</span></td></tr>';
  }
  /* patch HOT1: a link that opens THIS lead in the CRM (#leads&lead=<id>), the button names it */
  function leadLink(key){ return site() + '/#leads&lead=' + encodeURIComponent(s(key)); }
  function linkify(m){
    if (!m || !s(m.leadKey) || m.__hot1) return m;
    const base = site() + '/#leads', ln = leadLink(m.leadKey), out = Object.assign({}, m, { __hot1: true });
    if (out.html) out.html = String(out.html).split(esc(base) + '"').join(esc(ln) + '"').split('>Open Leads in the CRM<').join('>Open this lead in the CRM<');
    if (out.text) out.text = String(out.text).replace(/(https?:\/\/[^\s]*\/#leads)(?![&\w])/g, function(u){ return u === base ? ln : u; });
    if (out.push) out.push = Object.assign({}, out.push, { link: ln });
    return out;
  }
  function frame(head, intro, rows, foot, top){   /* patch LEADMAILMSG: top = the 📞 Call / 💬 Text / ✉️ E-mail buttons, right under the headline */
    return '<div style="font:14px Arial;color:#1b1640;max-width:640px"><div style="background:#241968;color:#fff;padding:14px 18px;font-weight:700;font-size:16px">' + esc(head) + '</div><div style="padding:6px 18px 18px">'
      + (top || '') + '<p>' + intro + '</p><table style="width:100%;border-collapse:collapse;font:14px Arial">' + rows + '</table>'
      + '<p style="margin-top:18px"><a href="' + esc(site()) + '/#leads" style="background:#d4a017;color:#1b1640;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:700">Open Leads in the CRM</a></p>'
      + '<p style="color:#777;font-size:12px">' + foot + '</p></div></div>';
  }
  const FOOT = 'Sent to the lead-alert address list (Leads ⚙ settings): one e-mail when a new lead arrives, and one an hour before its bid is due (8 AM Central on the day when only the date is known). The bid due date can be changed on the lead in the CRM (Leads → Bid due).';
  function soonest(list){ return list.filter(x => x.bidDue).sort((a, b) => BD.wallToEpoch(a.bidDue) - BD.wallToEpoch(b.bidDue))[0]; }
  function mailNew(list){
    if (list.length && (list.every(x => x.website) || list.every(x => x.lsa))) return mailWeb(list);   /* patch WEB */
    const n = list.length, first = soonest(list);
    const subject = (n === 1 ? 'New lead: ' + list[0].title + ' — ' + dueLine(list[0])
      : n + ' new leads: ' + list.map(x => x.title).join(' · ').slice(0, 140) + ' — ' + (first ? dueLine(first) + (list.some(x => !x.bidDue) ? ' (some: NOT FOUND — add it)' : '') : dueTxt(''))).slice(0, 250);
    const src = Array.from(new Set(list.map(x => x.source).filter(Boolean))).join(', ');
    const html = frame('GrayCo — new lead' + (n === 1 ? '' : 's'), (n === 1 ? 'A new lead came in' : n + ' new leads came in together') + (src ? ' (' + esc(src) + ')' : '') + '. It is on the Leads tab in the CRM.'
      + (list.some(x => !x.bidDue) ? ' <b>No bid due date was found' + (n === 1 ? '' : ' for some') + ' — add it on the lead so the 1-hour reminder can go out.</b>' : ''), list.map(rowHtml).join(''), FOOT, n === 1 ? LM().buttons(list[0].call) : '');
    const text = subject + '\n\n' + (n === 1 && !list[0].gc && !list[0].bidDue ? LM().boxText(list[0].said) + '\n' : '') + list.map(x => '- ' + x.title + ' (' + [x.type, x.source, [x.city, x.state].filter(Boolean).join(', ')].filter(Boolean).join(', ') + ') — ' + dueLine(x) + (x.assignee ? ' — assigned to ' + x.assignee : '') + (x.link ? '\n  ' + x.link : '')).join('\n') + '\n\nOpen Leads: ' + site() + '/#leads';
    const push = { title: (n === 1 ? 'New lead: ' + list[0].title : n + ' new leads: ' + list[0].title + ' + ' + (n - 1) + ' more').slice(0, 100),
      body: pb(list, list.slice(0, 3).map(x => x.title.slice(0, 60) + ' — ' + dueLine(x)).join('\n')), tag: 'lead-new-' + list[0].id };   /* LEADINFO */
    return { subject, html, text, push, leadKey: n === 1 ? list[0].key : '' };
  }
  function mailRemind(x, kind){
    const clock = fmtDue(x.bidDue).replace(/^\w+ \w+ \d+ /, ''), to = x.dueToCompany ? ' to ' + x.dueToCompany : '';
    const when = kind === 'today' ? 'today (' + fmtDue(x.bidDue) + ', no time given)' : kind === 'eve' ? 'tomorrow, ' + fmtDue(x.bidDue) + (x.bidDue.length > 10 ? ' Central' : '') : 'at ' + clock + ' Central (' + fmtDue(x.bidDue) + ')';
    const subject = (x.dueDoubt ? '⚠ (bid date needs checking) ' : '') + (kind === 'today' ? '⏰ Bid due TODAY: ' + x.title + to : kind === 'eve' ? '⏰ Bid due tomorrow: ' + x.title + ' — ' + fmtDue(x.bidDue) + to : '⏰ Bid due in 1 hour: ' + x.title + ' — ' + clock + to).slice(0, 250);
    const html = frame('GrayCo — bid due ' + (kind === 'today' ? 'today' : kind === 'eve' ? 'tomorrow' : 'in 1 hour'), 'The bid for this lead is due <b>' + esc(when) + '</b>' + (to ? ' <b>' + esc(to) + '</b>' : '') + '.', rowHtml(x), FOOT);
    const text = subject + '\n\n' + x.title + ' — bid due ' + when + (x.source ? '\nFrom ' + x.source : '') + (x.link ? '\n' + x.link : '') + '\n\nOpen Leads: ' + site() + '/#leads';
    return { subject, html, text, leadKey: x.key, push: { title: subject.slice(0, 100), body: (x.title + ' — ' + dueTxt(x.bidDue)).slice(0, 180), tag: 'lead-due-' + x.key } };
  }

  async function sendMail(to, m){
    const key = env('RESEND_API_KEY'); if (!key) return { ok: false, why: 'RESEND_API_KEY is not set' };
    if (!to.length) return { ok: false, why: 'no alert e-mail addresses' };
    try {
      const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ from: env('BID_ALERT_FROM') || 'GrayCo Leads <leads@grayco-cs.com>', reply_to: env('REPLY_TO_ADMIN') || 'replies@grayco-cs.com', to, subject: require('./mailtag.js').tag(m.subject, to, m.area || 'bid lead'), html: m.html, text: m.text, headers: { 'X-GrayCo-CRM': 'lead-alert' } }, /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s(m.replyTo)) ? { reply_to: s(m.replyTo) } : {})) });
      return r.ok ? { ok: true } : { ok: false, why: 'Resend answered ' + r.status };
    } catch (e) { return { ok: false, why: 'Resend unreachable' }; }
  }
  /* patch TD's push piece: present when its keys are set and web-push is installed */
  function loadWebPush(){ try { return require('web-push'); } catch (e) { try { return require('./staffpush.js').compat(); } catch (x) { return null; } } }   /* AWAY: web-push is not installed — Node's own crypto */
  async function push(to, p){
    const pub = env('VAPID_PUBLIC_KEY'), priv = env('VAPID_PRIVATE_KEY');
    if (!pub || !priv) return { sent: 0, why: 'phone push is not set up (patch TD)' };
    const wp = d.webPush || loadWebPush(); if (!wp) return { sent: 0, why: 'web-push is not installed' };
    try { wp.setVapidDetails(env('VAPID_SUBJECT') || 'mailto:office@grayco-cs.com', pub, priv); } catch (e) { return { sent: 0, why: 'bad VAPID keys' }; }
    const payload = JSON.stringify({ title: p.title, body: p.body, link: s(p.link) || site() + '/#leads', tag: p.tag });
    let sent = 0;
    for (const email of to) {
      let subs = [];
      try { const r = await sb('gc_kv?select=value&key=eq.' + encodeURIComponent('gc_push_subs__' + email)); const rows = r.ok ? await r.json() : []; let v = rows && rows[0] ? rows[0].value : []; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } subs = arr(v).filter(x => x && x.endpoint && x.keys); } catch (e) {}
      for (const sub of subs) { try { await wp.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload, { TTL: 86400 }); sent++; } catch (e) {} }
    }
    return { sent };
  }
  /* patch WEB: the new-lead message for website leads (no "Bid due date: NOT FOUND") */
  function mailWeb(list){
    const n = list.length;
    if (list.every(x => x.form === 'Missed call')) {   /* patch AUTO6: the missed-call text-back */
      const subj = (n === 1 ? '📞 Missed call — auto-text sent: ' + list[0].title : '📞 ' + n + ' missed calls — auto-texts sent').slice(0, 250);
      const h = frame('GrayCo — missed call', (n === 1 ? 'Someone called GrayCo and nobody answered' : n + ' calls were not answered') + '. They got the automatic text ("Sorry we missed your call…"). It is a GrayCo lead on the Leads tab, <b>not assigned to anyone yet</b> — assign it to a PM and call them back.', list.map(rowHtml).join(''),
        'Sent to the lead-alert address list (Leads ⚙ settings) for every missed call that is not an existing customer.', n === 1 ? LM().buttons(list[0].call) : '');
      const t = subj + '\n\n' + (n === 1 ? LM().boxText(list[0].said) + '\n' : '') + list.map(x => { const c = x.contact || {}; return '- ' + x.title + (c.phone ? ' · ' + c.phone : '') + (x.detail ? '\n  ' + x.detail : ''); }).join('\n') + '\n\nAssign it to a PM: ' + site() + '/#leads';
      return { area: 'area:Leads', leadKey: n === 1 ? list[0].key : '', replyTo: '', subject: subj, html: h, text: t, push: { title: subj.slice(0, 100), body: pb(list, list.slice(0, 3).map(x => x.title.slice(0, 80)).join('\n')), tag: 'lead-new-' + list[0].id } };
    }
    if (list.every(x => x.lsa)) {   /* LSAOFFICE: a Google Local Services lead / call is not "a website form" */
      const call = list.every(x => x.lsaCall), subj = ((call ? '📞 Google LSA call: ' : '🔎 Google LSA lead: ') + (n === 1 ? list[0].title : n + ' leads')).slice(0, 250);
      const h = frame('GrayCo — Google LSA ' + (call ? 'call to the office' : 'lead'), (call ? 'Someone called the office (585) through Google Local Services. The owners (Owner 1 / Owner 2) already got it by text. <b>Office: fill in the lead</b> — in the CRM: Leads → <b>📞 Google calls</b> → <b>📝 Fill in the lead</b>: 👍 / 👎 / ❓, what they need, then <b>➡ Send to PM</b> (or send it to an admin to assign).' : 'A Google Local Services lead came in. Owner 1 and Owner 2 got it by text (they answer GOOD / BAD there). It is on the Leads tab.'), list.map(rowHtml).join(''),
        'Office copy of a Google LSA lead.', n === 1 ? LM().buttons(list[0].call) : '');
      const tx = subj + '\n\n' + (n === 1 ? LM().boxText(list[0].said) + '\n' : '') + list.map(x => { const c = x.contact || {}; return '- ' + x.title + (c.phone ? ' · ' + c.phone : ''); }).join('\n') + '\n\n' + site() + '/#leads';
      return { area: 'area:Leads', leadKey: n === 1 ? list[0].key : '', replyTo: '', subject: subj, html: h, text: tx, push: { title: subj.slice(0, 100), body: pb(list, list.slice(0, 3).map(x => x.title.slice(0, 80)).join('\n')), tag: 'lead-new-' + list[0].id } };
    }
    const api = list.every(x => x.partner), from = api ? Array.from(new Set(list.map(x => x.source).filter(Boolean))).join(', ') : '';   /* patch API */
    const subject = (api ? (n === 1 ? '🔌 New lead from ' + from + ': ' + list[0].title : '🔌 ' + n + ' new leads from ' + from + ': ' + list.map(x => x.title).join(' · '))
      : (n === 1 ? '🌐 New website lead: ' + list[0].title : '🌐 ' + n + ' new website leads: ' + list.map(x => x.title).join(' · '))).slice(0, 250);
    const html = frame('GrayCo — new ' + (api ? 'lead' : 'website lead') + (n === 1 ? '' : 's'), (api ? esc(from) + ' sent ' + (n === 1 ? 'a lead' : n + ' leads') + ' through the GrayCo partner API' : list.every(x => x.form === 'Text message') ? (n === 1 ? 'Someone texted the GrayCo number' : n + ' people texted the GrayCo number') : n === 1 ? 'Someone filled in a form on grayco-cs.com' : n + ' forms came in from grayco-cs.com') + '. It is a GrayCo lead on the Leads tab, <b>not assigned to anyone yet</b> — assign it to a PM.', list.map(rowHtml).join(''),
      'Sent to the lead-alert address list (Leads ⚙ settings) for every ' + (api ? 'lead a partner sends' : 'website lead') + '.', n === 1 ? LM().buttons(list[0].call) : '');
    const text = subject + '\n\n' + (n === 1 ? LM().boxText(list[0].said) + '\n' : '') + list.map(x => { const c = x.contact || {}; return '- ' + x.title + ' (' + [x.form || x.type, x.source].filter(Boolean).join(', ') + ')' + ((c.phone || c.email) ? '\n  ' + [c.name, c.phone, c.email].filter(Boolean).join(' · ') : '') + (x.detail ? '\n  ' + x.detail : ''); }).join('\n') + '\n\nNot assigned yet — assign it to a PM: ' + site() + '/#leads';
    return { area: 'area:Leads', leadKey: n === 1 ? list[0].key : '', replyTo: n === 1 ? s((list[0].contact || {}).email) : '', subject, html, text, push: { title: subject.slice(0, 100), body: pb(list, list.slice(0, 3).map(x => x.title.slice(0, 80)).join('\n')), tag: 'lead-new-' + list[0].id } };
  }
  /* extra: the assigned estimator / PM; only: just these people (not the admins) */
  /* TEXTFIRST (owner 11/10: "I don't want a million notifications … one or the other, and text is the easiest for lead notifications and
     CRM notifications, but not e-mails"): `texted` = the people who just got this same alert by text — no e-mail or push for them too */
  /* NOTIFYPROF (owner 12/1: "steven gets emails from commercial leads he shouldnt get those"): pk = { kind, assigned, always } — every
     staff address is kept only when that person's 🔔 e-mail switch for this kind is on (_lib/notifyprefs.js; a Project Manager: only
     what is assigned to them by default; an Estimator: + commercial bids; admins / office / others: as before). A mailbox (office@) or an
     outside address is never filtered. */
  async function deliver(m, extra, only, texted, pk){
    m = linkify(m);   /* patch HOT1 */
    if (m && m.html) { try { m = Object.assign({}, m, { html: LM().telify(m.html) }); } catch (e) {} }   /* patch LEADMAILMSG: every phone number is a tel: link */
    const tx = (Array.isArray(texted) ? texted : []).map(low);
    let to = (only ? Array.from(new Set(arr(only).map(low).filter(Boolean))) : (await recipients(extra)).filter(x => x !== 'office@grayco-cs.com')).filter(x => tx.indexOf(x) < 0);   /* LEADROUTE2 (owner 11/9): lead / bid e-mails never go to office@ — the routed estimator / PM gets them */   /* TEXTFIRST */
    let prefDropped = [];
    /* PMTEXTONLY (owner 12/18: "He should only be getting texts if we assign them to him only … I do not want to bombard my team"): a PM /
       APM / estimator / field person (by position, _lib/pmtextonly.js) gets no lead / bid e-mail or push — new lead, bid due in 1 hour /
       today / tomorrow, missing due date, reach out, "assigned to you" for an automatic assignment: the CRM has them (To-Do, 🔔). The one
       exception: a person's admin / office assignment that could not be texted (pk.asgOk). The 🚨 emergency alert is unchanged (safety). */
    if (to.length && !(pk && (pk.kind === 'emerg' || pk.asgOk))) { try { const SA = require('./smsalert.js'), pp = await SA._D.people(); try { await SA.loadOwners(pp); } catch (e) {}
      const tm = require('./pmtextonly.js').teamOf(pp, SA.ownerEmails(), to); if (tm.length) { to = to.filter(e => tm.indexOf(low(e)) < 0); prefDropped = prefDropped.concat(tm); } } catch (e) {} }
    /* MYSCOPE (owner 12/8): an Estimator / PM / field person on the lead-alert list gets only the leads / bids that are theirs — the people
       this call names (extra / only: the assignee, the co-assignee, the on-call list); never the company-wide copy */
    const theirs = [].concat(arr(extra), arr(only), arr(pk && pk.theirs)).map(low).filter(Boolean);
    if (to.length) { try { const f = await require('./notifyprefs.js').filterScope(to, Object.assign({}, pk || {}, { theirs }), pk && pk.kind); to = f.keep; prefDropped = f.dropped; } catch (e) {} }
    if (pk && pk.kind && to.length) { try { const f = await require('./notifyprefs.js').filterMail(to, pk.kind, Object.assign({}, pk, { theirs })); to = f.keep; prefDropped = prefDropped.concat(f.dropped); } catch (e) {} }   /* NOTIFYPROF */
    /* OWNWEEK (owner 12/9: "Estimators get far fewer e-mails — stop new-lead and new-bid-invite e-mails, LSA lead e-mails, 'new bid' notices
       for bids they aren't assigned to"): an Estimator (by role) never gets a new-lead / bid / LSA / missed-call e-mail or push unless the
       call names them (their own bid: extra / only / theirs) — whatever a switch says. "Assigned to you" is its own path (notifyAssigned). */
    if (pk && /^(bids|resi|lsa|newAll|missed)$/.test(s(pk.kind)) && to.length) { try { const W = await require('./notifyprefs.js').duties();
      if (W) { const est = to.filter(e => W.role(e) === 'estimator' && theirs.indexOf(low(e)) < 0); if (est.length) { to = to.filter(e => est.indexOf(e) < 0); prefDropped = prefDropped.concat(est); } } } catch (e) {} }
    if (prefDropped.length && !to.length) return { ok: true, why: 'their notification settings (no e-mail of this kind)', to, pushed: 0, prefDropped };
    if (only && !to.length && tx.length) return { ok: true, why: 'sent by text', to, texted: tx, pushed: 0 };   /* TEXTFIRST: everyone got it by text */
    /* QUIET (owner 11/16: "From 9 [PM] – 6 [AM] only call-outs and emergency notifications go through; all else wait until 7 AM"): a
       lead / bid e-mail + push is held for the 7 AM bundle (_lib/staffquiet.js); the 🚨 emergency alert goes now */
    try { const SQ = require('./staffquiet.js'); if (to.length && !SQ.emergency({ subject: m.subject, title: m.push && m.push.title }) && await SQ.isQuiet(now())) { await SQ.hold(to, { kind: 'mail', title: m.push && m.push.title || m.subject, body: m.push && m.push.body, subject: m.subject, html: m.html, url: m.link || '' }); return { ok: true, why: 'quiet hours — held until 7 AM', to, pushed: 0, held: true }; } } catch (e) {}
    const r = (!only && !to.length && (MAIL_OFF || true)) ? { ok: true, why: 'lead e-mails are off' } : await sendMail(to, m);   /* PMBID */
    const p = await push(to.length ? to : (MAIL_OFF ? ['office@grayco-cs.com'] : to), m.push);   /* the push goes out even when the e-mail could not */
    return { ok: r.ok, why: r.why, to, pushed: p.sent, pushWhy: p.why, prefDropped };
  }
  /* NOTIFYPROF: the e-mail kind of a group of new leads */
  function mailKind(g, raw0, isLsaL){
    if (g.some(isLsaL)) return 'lsa';
    const bid = x => { const it = Object.assign({}, (raw0 || {})[x.id] || {}, x); try { if (LW().kindOf(Object.assign({}, it.leadExtra || {}, it)) === 'bid') return true; } catch (e) {} try { return require('./lead-roles.js').classify(it) === 'bid'; } catch (e) { return false; } };
    if (g.some(bid)) return 'bids';
    if (g.every(x => x.form === 'Missed call')) return 'missed';
    return 'resi';
  }
  function isBidLead(l){ try { if (LW().kindOf(Object.assign({}, (l && l.leadExtra) || {}, l || {})) === 'bid') return true; } catch (e) {} try { return require('./lead-roles.js').classify(l || {}) === 'bid'; } catch (e) { return false; } }
  async function note(last){ try { await kvCas(KA, v => { const st = loadState(v); st.last = last; return st; }); } catch (e) {} }

  /* ── 1. new leads ──────────────────────────────────────────────────────────── */
  /* items: leads just stored. o.group: one message for all of them (one e-mail that brought several bids);
     otherwise one message per lead. Each lead id is alerted once, ever. */
  /* patch EMERG (owner 10/24): an emergency lead from ANY source → the on-call PM (else the Senior Insurance PM) + every admin +
     the office, every time: a 🚨 e-mail + phone push, a 🔴 ASAP to-do, and the lead assigned to the on-call PM when nobody
     picked it (or the lead roles only gave it to the Senior Insurance PM). Once per lead. */
  async function gcKvVal(k){ try { const r = await sb('gc_kv?select=value&key=eq.' + encodeURIComponent(k)); if (!r.ok) return null; let v = (arr(await r.json())[0] || {}).value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; } catch (e) { return null; } }
  async function emergency(mine, raw){
    const E = require('./emergency.js'), X = require('./x10.js');
    let em = mine.filter(x => E.isEmergency(Object.assign({}, raw[x.id] || {}, x)));
    if (!em.length) return { n: 0 };
    /* patch MAINTTAB (owner 10/30): an emergency from a ⭐ PRIORITY CUSTOMER (every commercial maintenance-plan customer, every
       winter snow sign-up) is marked in the alert e-mail / push / to-do / the lead card and the escalation calls, and goes first.
       Nothing changes for anyone else. */
    const PRI = {};
    try { const MT = require('./maint.js'), d = await Promise.all(['gc_maint', 'gc_maint_plans', 'projects'].map(gcKvVal));
      const projs = Array.isArray(d[2]) ? d[2] : (d[2] && Array.isArray(d[2].v) ? d[2].v : []), list = MT.priorityList(Array.isArray(d[0]) ? d[0] : [], projs, MT.settingsOf(d[1]));
      if (list.length) em.forEach(x => { const m = MT.matchPriority(list, Object.assign({}, raw[x.id] || {}, x)); if (m) PRI[x.id] = m; });
      if (Object.keys(PRI).length) em = em.filter(x => PRI[x.id]).concat(em.filter(x => !PRI[x.id]));
    } catch (e) {}
    const STAR = '⭐ PRIORITY CUSTOMER — ';
    let oncall = null; try { const c = X.oncallCfg(await kvGet('gc_x10_oncall')); if (c.on && c.rotation.length) oncall = X.onCallNow(now(), c); } catch (e) {}
    let users = await gcKvVal('users'); if (users && !Array.isArray(users) && Array.isArray(users.v)) users = users.v; users = arr(users);
    const team = await gcKvVal('gc_team_settings');
    let ins = null; try { const h = require('./lead-roles.js').holder('insurance', team, users); if (h && (h.email || h.name)) ins = { name: s(h.name), email: low(h.email) || emailOf(h.name) }; } catch (e) {}
    /* patch OWNER4 (owner 10/26): GENERAL emergency → the on-call PM + the office ("Lead & bid alert e-mails go to:", default office@) [+ the CRM lead, already in the Lead Inbox];
       MITIGATION emergency (water / flood / leak / burst pipe / sewage / mold / fire / smoke / storm-damage dry-out — E.isMitigation; a tree alone is general) →
       the office + the "Mitigation emergencies also go to:" setting (default Owner 1 + Owner 2, by role) + the mitigation manager (role / title) + the on-call PM. No longer every admin / OWNER_EMAILS. */
    const officeTo = (await alertList()).concat(await emergencyList()).concat(await mitigationList()).concat(E.mitigationMgrs(users));   /* LEADROUTE2: every emergency → mitigation + the admins at once */   /* office + the "Emergencies also go to:" list (empty by default) */
    const mitTo = (await mitigationList()).concat(E.mitigationMgrs(users));
    const planFor = x => E.people({ oncall, insurance: ins, office: officeTo, mitigation: E.isMitigation(Object.assign({}, raw[x.id] || {}, x)) ? mitTo : null });
    const plan = E.people({ oncall, insurance: ins, office: officeTo });
    const out = { n: 0, to: plan.to, lead: plan.lead, byLead: {} };
    for (let x of em) {
      let claim = false;
      await kvCas(KA, v => { const st = loadState(v); st.emerg = st.emerg && typeof st.emerg === 'object' ? st.emerg : {}; if (st.emerg[x.id]) return undefined; st.emerg[x.id] = nowIso();
        const ks = Object.keys(st.emerg); if (ks.length > 600) ks.sort((a, b) => s(st.emerg[a]).localeCompare(s(st.emerg[b]))).slice(0, ks.length - 600).forEach(k => { delete st.emerg[k]; }); claim = true; return st; }).catch(() => { claim = true; });
      if (!claim) continue;
      /* patch EMERGCALL: nobody acknowledges in 15 min → the CRM phones on call, then the 📞 Call order (_lib/emergcall.js, x10-scheduled) */
      const pri = PRI[x.id] || null; if (pri) x = Object.assign({}, x, { title: STAR + x.title, priorityCustomer: true });
      /* PMTEXTONLY (owner 12/18: "a fake emergency must NEVER ring anyone, not even once"): BEFORE: every keyword emergency was registered
         here for the automated EMERGCALL phone calls. AFTER: nothing at intake rings anyone — only a VETTED emergency (emergladder.js
         canStartEmergency: TPA-flagged, staff-verified, LSA-screened) is called, by the emergency chain of command itself. An unvetted one
         keeps the e-mail / push / To-Do below and the CRM's "⚠ Possible emergency — verify". (emergcall.js stays for calls already registered.) */
      const px = planFor(x); out.byLead[x.id] = px.to;
      const c = x.contact || {}, who = plan.lead ? plan.lead.name || plan.lead.email : 'the office';
      const m = mailNew([x]);
      m.subject = ('🚨 EMERGENCY lead — call now: ' + x.title).slice(0, 250);
      m.html = frame('🚨 Emergency lead — call them now', 'An emergency came in' + (x.source ? ' (' + esc(x.source) + ')' : '') + '. <b>' + esc(who) + '</b> ' + (plan.lead && plan.lead.why === 'on call' ? 'is on call and has it' : 'has it (' + esc(plan.lead ? plan.lead.why : 'nobody on call') + ')') + '; ' + (px.mitigation ? 'this is a mitigation emergency (water / fire): the office, Owner 1, Owner 2 and the mitigation manager are told too.' : 'the office is told too.'), rowHtml(x), px.mitigation ? 'Mitigation emergencies (water, leak, flood, burst pipe, sewage, mold, fire, smoke, storm-damage dry-out) go to the on-call PM, the office, Owner 1, Owner 2 and the mitigation manager.' : 'General emergencies go to the on-call PM and the office; the lead is in the Lead Inbox.', LM().buttons(x.call));
      if (pri) m.html = '<p style="font-family:Arial,sans-serif;background:#fef3c7;border:1px solid #f59e0b;border-radius:8px;padding:10px 12px"><b>⭐ PRIORITY CUSTOMER</b> — ' + esc(pri.name || pri.job) + ' has a GrayCo maintenance plan (' + esc(pri.plans.join(', ')) + '): priority snow + emergency. Their Emergency Ready file (shutoffs, contacts): <a href="' + site() + '/#maint">' + site() + '/#maint</a></p>' + m.html;
      m.text = m.subject + '\n\n' + LM().boxText(x.said) + '\n' + [c.name, c.phone, c.email].filter(Boolean).join(' · ') + (x.detail ? '\n' + x.detail : '') + '\n\nOn it: ' + who + '\nOpen it: ' + site() + '/#leads' + (pri ? '\n⭐ PRIORITY CUSTOMER (maintenance plan: ' + pri.plans.join(', ') + ') — Emergency Ready file: ' + site() + '/#maint' : '');
      m.push = { title: ('🚨 Emergency: ' + x.title).slice(0, 100), body: ([c.name, c.phone].filter(Boolean).join(' · ') + (x.detail ? ' — ' + x.detail : '')).slice(0, 180) || 'Call them now', tag: 'lead-emerg-' + x.id };
      m.area = 'area:Leads';
      /* OWNWEEK (owner 12/9: "Emergency e-mail, push and red To-Do sent to Owners at once → in-app only for Owners; Owners are reached only
         at the end of escalation"): the Owner tier is taken off the 🚨 e-mail / push (the on-call PM, the office, the Mitigation Manager, the
         Executive tier keep it); an Owner who is on call / given the lead still gets it (own work). The calls (emergcall.js) are unchanged. */
      const ownT = (() => { try { return require('./ownweek.js').ownerTier(users, []); } catch (e) { return []; } })(), mineE = [x.assigneeEmail, plan.lead && plan.lead.email].concat(x.coEmails || []).map(low).filter(Boolean);
      const emTo = px.to.concat([x.assigneeEmail].concat(x.coEmails || [])).filter(Boolean).filter(e => ownT.indexOf(low(e)) < 0 || mineE.indexOf(low(e)) >= 0);
      out.ownersInApp = (out.ownersInApp || []).concat(px.to.map(low).filter(e => ownT.indexOf(e) >= 0 && mineE.indexOf(e) < 0));
      const r = await deliver(m, null, emTo, null, { kind: 'emerg', always: [x.assigneeEmail, plan.lead && plan.lead.email].filter(Boolean) });   /* + whoever the lead roles gave it to */   /* NOTIFYPROF: on call + the assignee always (safety) */
      /* the 🔴 ASAP to-do (the on-call PM + the shared office list) */
      try {
        const tid = 'EMERG_' + s(x.key || x.id).replace(/[^A-Za-z0-9_:-]/g, '').slice(0, 80), at = nowIso();
        await require('../portal.js')._core.kvListUpdate('gc_office_tasks', l => l.some(t => t && t.id === tid) ? null : { list: l.concat([{ id: tid, label: '🚨 Emergency — call now: ' + x.title,
          note: [c.name, c.phone, c.email].filter(Boolean).join(' · ') + (x.detail ? ' — ' + x.detail : '') + (x.source ? ' (' + x.source + ')' : ''), phone: s(c.phone), leadKey: x.key,
          assignees: plan.lead && plan.lead.name ? [plan.lead.name] : [], office: true, prio: 'urgent', urgency: 'asap', kind: 'emergency_lead', due: at.slice(0, 10), addedBy: 'Emergency lead', addedAt: at, createdAt: at, updatedAt: at, done: false }]), check: l2 => l2.some(t => t && t.id === tid) });
      } catch (e) {}
      if (pri) { try { await kvCas('gc_lead_inbox', v => { const l = arr(v), it = l.find(y => y && s(y.id) === s(x.id)); if (!it || it.priorityCustomer) return undefined; it.priorityCustomer = true; it.priorityPid = s(pri.pid); if (s(it.title).indexOf(STAR) !== 0) it.title = STAR + s(it.title); return l; }); } catch (e) {} }
      /* LEADSADM (owner 12/9: "All leads go through admin"): the on-call person is only SUGGESTED on the lead (the call chain above / emergcall
         pages them as before); an Owner assigns it (text or CRM) */
      if (plan.lead && plan.lead.why === 'on call') {
        try { await kvCas('gc_lead_inbox', v => { const l = arr(v), it = l.find(y => y && s(y.id) === s(x.id)); if (!it) return undefined;
          if (it.pm || it.estimator) return undefined; if (it.hold && it.hold.state === 'held' && low(it.hold.email) === plan.lead.email) return undefined;
          it.hold = require('./leadsadm.js').suggestion({ field: 'pm', name: plan.lead.name, email: plan.lead.email, label: 'On call', k: 'emergency' }, Date.now(), 'on call this week (emergency)'); it.emergency = true; return l; }); } catch (e) {}
      }
      out.n++; out.sent = (out.sent || 0) + (r.ok ? 1 : 0); out.pushed = (out.pushed || 0) + (r.pushed || 0);
    }
    return out;
  }
  async function notifyNew(items, o){
    o = o || {};
    if (off()) return { sent: 0, off: true };
    let fresh = arr(items).filter(it => it && it.id).map(it => entry(it, o));
    if (!fresh.length) return { sent: 0 };
    /* patch SALESBLOCK: a sales pitch or a blocked sender never alerts, pages, texts or calls anyone (any source) — it waits in
       Leads → 🧹 Sales & spam (_lib/salesguard.js); a night "emergency" without real words is logged and alerted as a normal lead */
    const SGm = require('./salesguard.js').make({ kvGet, kvCas, now });
    let sgDrop = null;
    try { const sg = await SGm.screenLeads(items, { inboxKey: 'gc_lead_inbox' }); if (sg.drop.length) { sgDrop = sg.why; fresh = fresh.filter(x => !sg.why[s(x.id)]); } } catch (e) {}
    if (!fresh.length) return { sent: 0, salesblock: sgDrop };
    try { const E0 = require('./emergency.js'), G = require('./salesguard.js'); for (const x of fresh) { const it = Object.assign({}, arr(items).find(y => y && s(y.id) === s(x.id)) || {}, x);
      if (env('EMERG_OFF') !== '1' && E0.baseEmergency(it)) { const g = G.emergencyGate(it); if (!g.ok) await SGm.record({ decision: 'night', via: 'lead', id: s(x.id), phone: G.senderOf(it).phone, email: G.senderOf(it).email, why: 'not paged: ' + g.why, text: G.ownText(it) }); } } } catch (e) {}
    let mine = [];
    /* claim them first (two runs at once never both send) */
    await kvCas(KA, v => {
      const st = loadState(v);
      const known = {}; st.sent.forEach(x => { if (x && x.id) known[x.id] = 1; }); st.retry.forEach(g => arr(g.list).forEach(x => { known[x.id] = 1; }));
      mine = fresh.filter(x => { if (known[x.id]) return false; known[x.id] = 1; return true; });
      if (!mine.length) return undefined;
      st.sent = st.sent.concat(mine.map(x => ({ id: x.id, at: nowIso(), how: 'claimed' }))).slice(-1500);
      return st;
    });
    if (!mine.length) return { sent: 0, already: fresh.length, salesblock: sgDrop };
    /* patch EMERG: an emergency lead gets the 🚨 alert (on call + office [+ mitigation people], patch OWNER4) + its assignee INSTEAD of the normal one */
    const raw0 = {}; arr(items).forEach(it => { if (it && it.id) raw0[s(it.id)] = it; });
    const isEm = x => { if (env('EMERG_OFF') === '1') return false; try { return require('./emergency.js').isEmergency(Object.assign({}, raw0[x.id] || {}, x)); } catch (e) { return false; } };
    const all0 = mine; if (o.onlyUrgent) mine = mine.filter(isEm);   /* patch CLAIMSTRAIGHT: a claim given to the insurance PM — the emergency alarm as always, the ordinary new-lead text / e-mail not */
    /* claims@ (owner 12/24): a new claim is told by its own app notice (_lib/claimmail.js): no second e-mail or text from here. An emergency keeps its alarm. */
    const byClaims = x => { const l = raw0[x.id] || x; return s(l.sourceKind) === 'claims-email' && !isEm(x); };
    const urgentL = mine.filter(isEm), normalL = mine.filter(x => !isEm(x) && !byClaims(x));
    const groups = !normalL.length ? [] : o.group ? [normalL] : normalL.map(x => [x]);
    const out = { sent: 0, messages: 0, failed: 0, to: [] }; if (sgDrop) out.salesblock = sgDrop;
    /* TEXTFIRST: the lead texts go out FIRST; whoever got the text gets no lead e-mail / push for it (the 🚨 emergency path keeps its e-mail + calls) */
    try { out.cell = await require('./smsalert.js').leads(mine.filter(x => !(raw0[x.id] && raw0[x.id].emergPortal) && !byClaims(x)) /* patch PMCARE: a property manager's 🚨 is texted by the emergency chain (emergladder), never a second time here */, raw0, isEm); } catch (e) { out.cell = { error: s(e && e.message) }; }   /* patch SMSALERT: text alerts to staff cells */
    /* patch GCINVITE (owner 12/23): a GC's invitation to bid → the Admins' text, a few minutes later (_lib/gcinvite.js) */
    try { out.gcInvite = await require('./gcinvite.js').arrive(normalL.map(x => raw0[s(x.id)]).filter(Boolean), { released: !!o.released, first: !!o.first }); } catch (e) { out.gcInvite = { error: s(e && e.message) }; }
    const texted = Array.from(new Set([].concat.apply([], arr(out.cell).map(c => Array.isArray(c && c.to) ? c.to : [])).map(low)));
    for (const g of groups) {
      /* patch LSAMAIL (owner 11/10: "LSA e-mails need to go to Nick and Wesley, both admins, so they can state whether it's a good lead or
         not, also office gets those e-mails"): a Google Local Services lead → the assignee + the admins (OWNER_EMAILS, default Owner 1 and
         Owner 2 by role) + office@ — even while lead e-mails are off for everything else */
      const isLsaL = x => { const it = Object.assign({}, raw0[x.id] || {}, x), ex = it.leadExtra || {}; return it.lsaCheck === 'pending' || ex.lsaCheck === 'pending' || /google\s*lsa|local\s*services/i.test([it.source, it.leadSource, ex.leadSource, ex.mkSource === 'Google LSA' ? 'google lsa' : ''].join(' ')); };
      const asg = [].concat.apply([], g.map(x => [x.assigneeEmail].concat(x.coEmails || [])));
      /* LSAOFFICE (owner 11/10: "I don't want the e-mails going to Wesley — I want the leads from LSA all to go through the GrayCo number"):
         Owner 1 and Owner 2 (by role) get the LSA lead by TEXT only; the e-mail goes to the office (+ an assignee who was not texted) */
      const lsaTo = g.some(isLsaL) ? Array.from(new Set(asg.concat(['office@grayco-cs.com']).map(low).filter(e => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e)))) : null;
      const pk = { kind: mailKind(g, raw0, isLsaL), assigned: g.map(x => x.assigneeEmail).filter(Boolean) };   /* NOTIFYPROF: the second person on a bid (coEmails) is not "assigned" */
      const r = lsaTo ? await deliver(Object.assign({}, mailNew(g), { subject: '🔎 Google LSA lead — good or bad? ' + s(mailNew(g).subject).replace(/^🔎 Google LSA lead — good or bad\? /, '') }), [], lsaTo, texted, pk)
        : await deliver(mailNew(g), asg, null, texted, pk);   /* patch HOT2: + coAssignees */   /* TEXTFIRST */
      out.messages++; out.to = r.to; out.pushed = (out.pushed || 0) + (r.pushed || 0); if (r.pushWhy) out.pushWhy = r.pushWhy;
      if (r.ok) out.sent += g.length; else { out.failed += g.length; out.why = r.why; }
      const at = nowIso();
      await kvCas(KA, v => {
        const st = loadState(v);
        const ids = {}; g.forEach(x => { ids[x.id] = 1; });
        st.sent.forEach(x => { if (x && ids[x.id]) { x.how = r.ok ? 'new' : 'failed'; x.at = at; } });
        st.assigned = st.assigned || {}; g.forEach(x => { if (x.assigneeEmail) st.assigned[x.key + '|' + x.assigneeEmail] = at; });
        if (!r.ok) st.retry = st.retry.filter(x => !arr(x.list).some(y => ids[y.id])).concat([{ at, list: g, tries: 1, why: r.why || '' }]).slice(-100);
        st.last = { at, kind: 'new', n: g.length, ok: r.ok, why: r.why || '', to: r.to.length, pushed: r.pushed || 0, pushWhy: r.pushWhy || '' };
        return st;
      }).catch(() => {});
    }
    if (urgentL.length) { try { out.emergency = await emergency(urgentL, raw0); out.sent += out.emergency.sent || 0; } catch (e) { out.emergency = { error: s(e && e.message) }; } }   /* patch EMERG */
    /* patch X10: an after-hours emergency (water / fire) pages the person on call (_lib/oncall.js) — never blocks the alert */
    if (env('ONCALL_OFF') !== '1') { try { out.oncall = await require('./oncall.js').make({ env: env, kvGet: kvGet, kvCas: kvCas, now: now, push: push }).maybePage(all0); } catch (e) { out.oncall = { error: s(e && e.message) }; } }
    return out;
  }
  /* patch BIDMERGE (owner 11/02): another trade or another GC for a project we already have is NOT a new lead and sends nothing —
     except when it brings the project's earliest bid due SOONER: then one short note, once per project and new date */
  function mailSooner(x, was, why){
    if (why) {   /* patch DUEFIX: a new addendum moved the date (sooner or later) */
      const subject = ('📅 Bid due date changed (' + why.split(' — ')[0] + '): ' + x.title + ' — now ' + fmtDue(x.bidDue) + (was ? ' (was ' + fmtDue(was) + ')' : '')).slice(0, 250);
      const html = frame('GrayCo — bid due date changed', '<b>' + esc(x.title) + '</b> is now due <b>' + esc(fmtDue(x.bidDue)) + '</b>' + (was ? ' (was ' + esc(fmtDue(was)) + ')' : '') + ' — ' + esc(why) + '.', rowHtml(x), FOOT);
      const text = subject + '\n\n' + x.title + ' — ' + dueLine(x) + (was ? ' (was ' + fmtDue(was) + ')' : '') + ' — ' + why + '\n\nOpen Leads: ' + site() + '/#leads';
      return { subject, html, text, leadKey: x.key, push: { title: subject.slice(0, 100), body: (x.title + ' — now ' + fmtDue(x.bidDue)).slice(0, 180), tag: 'lead-due-' + x.key } };
    }
    const subject = ('📅 Bid due date moved sooner: ' + x.title + ' — now ' + fmtDue(x.bidDue) + (was ? ' (was ' + fmtDue(was) + ')' : '')).slice(0, 250);
    const gcs = arr(x.gcs).length > 1 ? ' It is on ' + arr(x.gcs).length + ' GCs\' invitations; the lead lists them all.' : '';
    const html = frame('GrayCo — bid due date moved sooner', 'A new invitation for <b>' + esc(x.title) + '</b> is due <b>' + esc(fmtDue(x.bidDue)) + '</b>' + (was ? ' — sooner than ' + esc(fmtDue(was)) : '') + '.' + esc(gcs), rowHtml(x), FOOT);
    const text = subject + '\n\n' + x.title + ' — ' + dueLine(x) + (was ? ' (was ' + fmtDue(was) + ')' : '') + '\n\nOpen Leads: ' + site() + '/#leads';
    return { subject, html, text, leadKey: x.key, push: { title: subject.slice(0, 100), body: (x.title + ' — now ' + fmtDue(x.bidDue)).slice(0, 180), tag: 'lead-sooner-' + x.key } };
  }
  async function notifySooner(items){
    if (off()) return { sent: 0, off: true };
    let mine = [];
    await kvCas(KA, v => {
      const st = loadState(v); st.sooner = st.sooner && typeof st.sooner === 'object' ? st.sooner : {};
      mine = arr(items).filter(it => it && it.id && s(it.bidDue) && !st.sooner[s(it.id) + '|' + s(it.bidDue)]);
      if (!mine.length) return undefined;
      mine.forEach(it => { st.sooner[s(it.id) + '|' + s(it.bidDue)] = nowIso(); });
      const keys = Object.keys(st.sooner); if (keys.length > 400) keys.sort((a, b) => st.sooner[a] < st.sooner[b] ? -1 : 1).slice(0, keys.length - 400).forEach(k => { delete st.sooner[k]; });
      return st;
    });
    const out = { sent: 0, messages: 0 };
    for (const it of mine) {
      const x = Object.assign(entry(it), { gcs: arr(it.gcs) });
      /* OWNWEEK (owner 12/9): the due date changed on an Estimator's bid → his batched e-mail (_lib/estmail.js (e)), not a separate one */
      let asg = [x.assigneeEmail].concat(x.coEmails || []).filter(Boolean);
      try { const q = await require('./estmail.js').add({ id: 'due:' + s(x.key) + ':' + s(x.bidDue), kind: 'gc', est: low(x.assigneeEmail), bid: s(x.key), title: x.title, line: (s(it.dueWhy) ? 'Bid due date changed (' + s(it.dueWhy).split(' — ')[0] + '): ' : 'Bid due date moved sooner: ') + fmtDue(x.bidDue) + (it.dueWas ? ' (was ' + fmtDue(it.dueWas) + ')' : ''),   /* + patch DUEFIX */ due: s(x.bidDue).slice(0, 10) }); if (q && q.est) asg = asg.filter(e => low(e) !== low(x.assigneeEmail)); } catch (e) {}
      const r = await deliver(mailSooner(x, s(it.dueWas), s(it.dueWhy)), asg, null, null, { kind: 'bids', assigned: [x.assigneeEmail].filter(Boolean) });   /* NOTIFYPROF */
      out.messages++; if (r.ok) out.sent++; else out.why = r.why;
    }
    return out;
  }
  /* a new-lead message that could not be sent: tried again on each 10-minute run, for 24 hours */
  async function retry(){
    if (off()) return { sent: 0, off: true };
    const raw = (await kvGet(KA)) || {}, st = loadState(raw);
    const due = st.retry.filter(g => g && now() - Date.parse(g.at || 0) < RETRY_H * 3600000);
    let sent = 0;
    for (const g of due) {
      const r = await deliver(mailNew(arr(g.list)), arr(g.list).map(x => x.assigneeEmail), null, null, { kind: arr(g.list).some(x => x.lsa) ? 'lsa' : arr(g.list).some(x => isBidLead(x)) ? 'bids' : 'resi', assigned: arr(g.list).map(x => x.assigneeEmail).filter(Boolean) });   /* NOTIFYPROF */
      await kvCas(KA, v => {
        const cur = loadState(v);
        const i = cur.retry.findIndex(x => x && x.at === g.at && arr(x.list).length && arr(g.list).length && x.list[0].id === g.list[0].id);
        if (r.ok) { if (i >= 0) cur.retry.splice(i, 1); const ids = {}; g.list.forEach(x => { ids[x.id] = 1; }); cur.sent.forEach(x => { if (x && ids[x.id]) x.how = 'new (retried)'; }); }
        else if (i >= 0) { cur.retry[i].tries = (cur.retry[i].tries || 1) + 1; cur.retry[i].why = r.why || ''; }
        cur.last = { at: nowIso(), kind: 'retry', n: g.list.length, ok: r.ok, why: r.why || '', to: r.to.length };
        return cur;
      }).catch(() => {});
      if (r.ok) sent += g.list.length;
    }
    /* older than a day: given up (still on the Leads tab) */
    if (st.retry.length !== due.length || Array.isArray(raw.pending)) await kvCas(KA, v => { const cur = loadState(v); cur.retry = cur.retry.filter(g => g && now() - Date.parse(g.at || 0) < RETRY_H * 3600000); return cur; }).catch(() => {});
    return { sent, waiting: due.length };
  }

  /* ── 2. before the bid is due: the day before (8 AM), 1 hour before, "today" (8 AM) ── */
  const CLOSED = /^(won|lost|dead|deleted|converted|declined|not\s*bidding|no\s*bid|pass(ed)?|archived|cancell?ed|closed|dismissed|merged|submitted)$/i;
  function closed(l){
    if (!l) return true;
    if (l.deleted || l._deleted || l.converted || l.notBidding || l.noBid) return true;
    return [l.stage, l.status, l.inboxState, l.bidStatus].some(v => CLOSED.test(s(v)));
  }
  function addDays(day, n){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day); const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n)); return d.toISOString().slice(0, 10); }
  /* which reminders are due now for this bid due date: '1h' (50–70 minutes before), 'today' (a date alone, from
     8 AM Central that day), 'eve' (the day before, from 8 AM Central — for the assigned estimator / PM) */
  function reminderKinds(due, t){
    due = s(due); const out = [], w = BD.epochToWall(t), day = w.slice(0, 10), after8 = w.slice(11) >= TODAY_AT;
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(due)) {
      const mins = (BD.wallToEpoch(due) - t) / 60000;
      if (mins >= REMIND_EARLY && mins <= REMIND_LATE) out.push('1h');
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(due) && day === due && after8) out.push('today');
    if (/^\d{4}-\d{2}-\d{2}/.test(due) && after8 && day === addDays(due.slice(0, 10), -1) && BD.wallToEpoch(due.length > 10 ? due : due + 'T23:59') > t) out.push('eve');
    return out;
  }
  function reminderKind(due, t){ return reminderKinds(due, t).filter(k => k !== 'eve')[0] || ''; }
  /* leads: the CRM's lead list (gc_kv "leads": edits made in the CRM, the due date someone typed);
     items: the Lead Inbox (a bid no CRM has collected yet still gets its reminder) */
  function candidates(leads, items, tombs){
    const out = [], have = {}, haveInbox = {};
    arr(leads).forEach(l => { if (l && l.id) { have[l.id] = 1; if (l.inboxId) haveInbox[l.inboxId] = 1; } });
    arr(leads).forEach(l => {
      if (!l || !l.id || !s(l.bidDue) || closed(l)) return;
      out.push(Object.assign(entry(Object.assign({}, l, { key: l.id, title: l.name || l.title, type: l.leadKind || l.type })), { lwBid: LW().isBid(l), prio: require('./bidremind.js').prioOf(l), bidRole: low(l.bidRole) || (() => { try { return require('./bid-role.js').role(l); } catch (e) { return ''; } })() }));   /* LEADWATCH */
    });
    arr(items).forEach(it => {
      if (!it || it.stub || !s(it.bidDue) || haveInbox[it.id]) return;
      const lid = 'LEADIN-' + s(it.id).replace(/^LI-/, '');
      if (have[lid] || (tombs && tombs['leads:' + lid]) || closed(it) || !/^(new|imported)$/.test(s(it.status) || 'new')) return;
      out.push(Object.assign(entry(Object.assign({}, it, { key: lid })), { lwBid: LW().isBid(Object.assign({}, it.leadExtra || {}, it)), prio: require('./bidremind.js').prioOf(it), bidRole: low(it.bidRole) || (() => { try { return require('./bid-role.js').role(it); } catch (e) { return ''; } })() }));   /* LEADWATCH */
    });
    return out;
  }
  async function remind(src){
    if (off()) return { sent: 0, off: true };
    src = src || {};
    const t = now();
    await loadPeople(src.users);
    const want = [];
    candidates(src.leads, src.items, src.tombs).forEach(x => { reminderKinds(x.bidDue, t).forEach(k => {
      if (k === 'eve' && !x.assigneeEmail && !(x.coEmails || []).length) return;   /* the day-before reminder is the assigned person's */
      want.push(Object.assign({}, x, { kind: k }));
    });
      /* TEXTRULES 4 (owner 12/11): a Priority 10 bid due today AT A TIME gets its one morning text too (7 AM on, before it is due) — the text
         only (no new e-mail); a date-only bid's text rides on the 8 AM "today" step */
      if (x.lwBid && +x.prio === 10 && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s(x.bidDue)) && BD.wallToEpoch(s(x.bidDue)) > t && require('./textrules.js').bidDayText({ prio: x.prio, due: s(x.bidDue), step: 'today', now: t })) want.push(Object.assign({}, x, { kind: 'p10day' }));
    });
    let mine = [];
    if (want.length) await kvCas(KA, v => {
      const st = loadState(v);
      mine = want.filter(x => { const k = x.key + '|' + x.bidDue + '|' + x.kind; if (st.reminded[k]) return false; st.reminded[k] = nowIso(); return true; });
      /* forget reminders older than 45 days */
      const cut = new Date(t - 45 * 86400000).toISOString(); Object.keys(st.reminded).forEach(k => { if (s(st.reminded[k]) < cut) delete st.reminded[k]; });
      return mine.length ? st : undefined;
    });
    const out = { sent: 0, failed: 0, list: [] };
    let pmc = null; if (mine.length) { try { pmc = await require('./pmlsa.js').ctx(); } catch (e) { pmc = null; } }
    for (const x of mine) {
      /* 1 hour / today: the admins and the assigned person; the day before: the assigned person */
      let who = [x.assigneeEmail].concat(x.coEmails || []).filter(Boolean);   /* patch HOT2: + coAssignees */
      if (pmc) { try { const ok2 = require('./pmlsa.js').allowed(Object.assign({}, x, x.asg), who, pmc); if (ok2.length < who.length) { x.pmlsaOff = who.filter(e => ok2.indexOf(low(e)) < 0); who = who.filter(e => ok2.indexOf(low(e)) >= 0); } } catch (e) {} }   /* patch PMLSA: no e-mail to a PM automation put on it */
      /* LEADWATCH: a bid invite's own due reminder by text to the Estimator role (the e-mail as before; whoever got the text gets no e-mail) */
      if (x.kind === 'p10day') { let bt = null; try { bt = await require('./smsalert.js').bidDueText('today', x); } catch (e) { bt = { error: s(e && e.message) }; } out.list.push({ key: x.key, kind: x.kind, ok: true, text: bt && bt.sent, to: bt && bt.to }); continue; }   /* TEXTRULES 4: the text only */
      let bc = null; if (x.lwBid) { try { bc = await require('./smsalert.js').bidDueText(x.kind, x); } catch (e) { bc = null; } }
      if (x.kind === 'eve' && !who.length && x.pmlsaOff) { out.list.push({ key: x.key, kind: x.kind, ok: true, why: 'the person on it was set by automation (PMLSA)', to: [] }); continue; }   /* patch PMLSA */
      const btx = bc && Array.isArray(bc.to) ? bc.to : [];
      const rpk = { kind: 'bids', assigned: [x.assigneeEmail].filter(Boolean) };   /* NOTIFYPROF: the second person (coEmails) only with their commercial-bid e-mails on */
      const r = x.kind === 'eve' ? await deliver(mailRemind(x, x.kind), null, who, btx, rpk) : await deliver(mailRemind(x, x.kind), who, null, btx, rpk);
      out.list.push({ key: x.key, kind: x.kind, ok: r.ok, why: r.why || '', to: r.to });
      if (r.ok) out.sent++; else out.failed++;
      await kvCas(KA, v => {
        const st = loadState(v);
        const k = x.key + '|' + x.bidDue + '|' + x.kind;
        if (!r.ok) delete st.reminded[k];   /* the next run (10 minutes) tries again while it is still in the window */
        st.last = { at: nowIso(), kind: x.kind === 'today' ? 'due-today' : x.kind === 'eve' ? 'due-tomorrow' : 'due-1h', n: 1, ok: r.ok, why: r.why || '', to: r.to.length, pushed: r.pushed || 0 };
        return st;
      }).catch(() => {});
    }
    try { out.nag = await nag(src, t); } catch (e) { out.nag = { error: s(e && e.message) }; }
    if (env('ESTMAIL_OFF') !== '1') { try { out.estMail = await require('./estmail.js').tick({ now: t }); } catch (e) { out.estMail = { error: s(e && e.message) }; } }   /* OWNWEEK: the estimator's batched e-mail (a, b, c, e) */
    try { out.assigned = await sweepAssigned(src, t); } catch (e) { out.assigned = { error: s(e && e.message) }; }
    try { out.overnight = await require('./smsalert.js').flushHeld(); } catch (e) { out.overnight = { error: s(e && e.message) }; }
    try { out.signedTexts = await require('./signtext.js').flushDue(); } catch (e) { out.signedTexts = { error: s(e && e.message) }; }   /* patch BULKSIGN: "customer signed" PM texts held over a weekend / night */
    try { out.lsa25 = await require('./smsalert.js').lsaAgeCheck(); } catch (e) { out.lsa25 = { error: s(e && e.message) }; }
    try { out.lsaRate = await require('./lsarate.js').tick(); } catch (e) { out.lsaRate = { error: s(e && e.message) }; }   /* LSAMM: not rated in Google LSA in 24 h → the Marketing Manager's turn (open hours only; no Marketing Manager → the admins); LSADUE: Google's 48-h deadline reminders (PM 8/6/4/2 h, Owners 4 h, everyone 1 h) */
    try { out.lsaCall = await require('./lsacall.js').tick(); } catch (e) { out.lsaCall = { error: s(e && e.message) }; }   /* patch LSACALLRATE: called LSA leads — bad by 7 PM, callbacks, 8 AM reminders, the 44 h warning */
    try { out.lsaEsc = await require('./smsalert.js').lsaEscTick(); } catch (e) { out.lsaEsc = { error: s(e && e.message) }; }   /* LEADWATCH: the BAD-lead dispute ladder, 1 hour a step */   /* LSAFLOW2: a Google LSA lead 25 days old and not qualified → the owners + the office, once */
    try { out.emq = await require('./smsalert.js').emqDue(); } catch (e) { out.emq = { error: s(e && e.message) }; }   /* EMQ: emergency questions 15 min after we answered */   /* OVERNIGHT: overnight lead texts go out when the office opens (this run is every 10 minutes) */
    try { out.spam2 = await salesMove(src); } catch (e) { out.spam2 = { error: s(e && e.message) }; }   /* patch SPAM2: the one-time re-screen (12/8), before the clock */
    try { out.subs = await subMove(src); } catch (e) { out.subs = { error: s(e && e.message) }; }   /* patch SUBSEEK: before the clock */
    try { out.speed = await speedToLead(src, t); } catch (e) { out.speed = { error: s(e && e.message) }; }
    try { out.results = await resultsAsk(src, t); } catch (e) { out.results = { error: s(e && e.message) }; }
    return out;
  }

  /* ── patch AUTO8: "Bid results?" — 7 days after a SUBMITTED bid's due date, still not won / lost: one e-mail from
     the estimator (BID_RESULTS_FROM, else the Senior Estimator — EST4, the Estimator role) to whoever the bid was due
     to (dueToEmail), asking how it came out. The estimator gets a copy (bcc); replies go to them AND to
     results+<lead>@in.grayco-cs.com, where bid-inbox.js files the answer for the CRM (gc_kv gc_bid_results → the lead
     and the estimator's dashboard). A staff member's own e-mail
     to a GC — not a customer — so it goes straight out (no approval), weekdays 9 AM – 4 PM Central only, once per
     lead and due date. BID_RESULTS_OFF=1 turns it off. ─────────────────────────────────────────────────────── */
  const RESULTS_DAYS = 7;
  function resultsWanted(l, t){
    if (!l || !l.id || !isBid(l) || l.deleted || l._deleted || l.converted || l.notBidding || l.noBid) return false;
    if (l.importedHistory === true || l.noSend === true || l.historyOnly === true || l.archived === true) return false;   /* patch LCLEAN-H: history / archived bids get no "Bid results?" e-mail */
    if (/^(won|lost|no\s*bid|not\s*bidding|dead|deleted|converted|declined|archived|cancell?ed|closed|dismissed)$/i.test(s(l.bidStatus))) return false;
    if (/^(won|lost|dead|deleted|converted|declined|archived|closed|dismissed)$/i.test(s(l.stage)) || /^(won|lost)$/i.test(s(l.status))) return false;
    if (!(/^submitted$/i.test(s(l.bidStatus)) || s(l.submittedAt))) return false;   /* only a bid GrayCo actually sent in */
    if (!/^\d{4}-\d{2}-\d{2}/.test(s(l.bidDue))) return false;
    const dueAt = BD.wallToEpoch(s(l.bidDue).length > 10 ? s(l.bidDue) : s(l.bidDue) + 'T17:00');
    if (!isFinite(dueAt) || t - dueAt < RESULTS_DAYS * 86400000 || t - dueAt > 60 * 86400000) return false;
    return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s(l.dueToEmail));
  }
  function resultsToken(id){ return s(id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60); }
  function resultsMail(l, fromName){
    const title = s(l.name || l.title) || 'the project', who = s(l.dueToContact).split(/\s+/)[0];
    const due = fmtDue(s(l.bidDue));
    const html = '<div style="font:14px Arial,Helvetica,sans-serif;color:#1b1640;max-width:600px">'
      + '<p>Hi ' + esc(who || 'there') + ',</p>'
      + '<p>Thank you for the chance to bid <b>' + esc(title) + '</b> (bid due ' + esc(due) + '). When you have a moment, could you share the bid results — '
      + 'was it awarded, and if so, where did GrayCo Construction Services land? Any feedback on our number helps us sharpen our next bid for you.</p>'
      + '<p>Thanks again — we appreciate being on your bid list.</p>'
      + '<p>' + esc(fromName) + '<br>Estimator · GrayCo Construction Services<br>' + require('./brand.js').companyAddress() + ' · 901-585-0944</p></div>';
    const text = 'Hi ' + (who || 'there') + ',\n\nThank you for the chance to bid ' + title + ' (bid due ' + due + '). When you have a moment, could you share the bid results — was it awarded, and if so, where did GrayCo Construction Services land? Any feedback on our number helps us sharpen our next bid for you.\n\nThanks again — we appreciate being on your bid list.\n\n' + fromName + '\nEstimator · GrayCo Construction Services\n' + require('./brand.js').companyAddress() + ' · 901-585-0944';
    return { subject: ('Bid results — ' + title).slice(0, 200), html, text };
  }
  /* patch BIDSEND: a lead with a "Bidding to" list (gc_kv gc_bid_bidders, the CRM's 📤 Send bid) is asked PER GC —
     one e-mail to each GC the bid was sent to, 7 days after THAT GC's due date, naming only that GC's contact and due
     date; From "<the estimator's own name> <bids@grayco-cs.com>", Reply-To bids@ (the Google Group: the estimator, the
     admins, the office and the CRM — _lib/bid-replies.js files the answer). Leads without a list: as before. */
  function biddersFor(src, l){ const m = src && src.bidders && typeof src.bidders === 'object' ? src.bidders : {}; const r = m['lead:' + s(l && l.id)]; return arr(r && r.list).filter(b => b && b.id); }
  function gcWanted(l, b, t){
    if (!l || !l.id || !b || l.deleted || l._deleted || l.converted || l.notBidding || l.noBid) return false;
    if (/^(won|lost|no\s*bid|not\s*bidding|dead|deleted|converted|declined|archived|cancell?ed|closed|dismissed)$/i.test(s(l.bidStatus))) return false;
    if (/^(won|lost|dead|deleted|converted|declined|archived|closed|dismissed)$/i.test(s(l.stage)) || /^(won|lost)$/i.test(s(l.status))) return false;
    if (!/^(sent|opened)$/i.test(s(b.status))) return false;
    const due = s(b.due) || s(l.bidDue); if (!/^\d{4}-\d{2}-\d{2}/.test(due)) return false;
    const dueAt = BD.wallToEpoch(due.length > 10 ? due : due + 'T17:00');
    if (!isFinite(dueAt) || t - dueAt < RESULTS_DAYS * 86400000 || t - dueAt > 60 * 86400000) return false;
    return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s(b.email));
  }
  async function resultsAsk(src, t){
    if (off() || env('BID_RESULTS_OFF') === '1') return { sent: 0, off: true };
    const w = BD.epochToWall(t), wd = new Date(w.slice(0, 10) + 'T12:00:00Z').getUTCDay(), hm = w.slice(11, 16);
    if (wd === 0 || wd === 6 || hm < '09:00' || hm >= '16:00') return { sent: 0, quiet: true };
    src = src || {};
    if (src.bidders == null) { try { const r = await sb('gc_kv?select=value&key=eq.gc_bid_bidders'); if (r.ok) { const rows = await r.json(); let v = rows && rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } src = Object.assign({}, src, { bidders: v && typeof v === 'object' ? v : {} }); } } catch (e) {} }
    const live = arr(src.leads).filter(l => l && l.id && !(src.tombs && src.tombs['leads:' + l.id]));
    const gcs = [];
    live.forEach(l => { biddersFor(src, l).forEach(b => { if (gcWanted(l, b, t)) gcs.push({ l, b, due: s(b.due) || s(l.bidDue) }); }); });
    const want = live.filter(l => !biddersFor(src, l).length && resultsWanted(l, t));
    if (!want.length && !gcs.length) return { sent: 0 };
    /* patch AUTOPANEL: "Bid-result e-mails to GCs" is an ⚡ Automations switch (default OFF): nothing is marked or sent */
    { const AUTO = require('./automations.js'); if (!(await AUTO.isOn('bid_result_emails'))) return AUTO.held('bid_result_emails', want.length + gcs.length, want.map(l => s(l.name || l.title || l.id)).concat(gcs.map(x => s(x.l.name || x.l.id))).slice(0, 3)); }
    let mine = [], mineGc = [];
    const gk = x => 'results|' + x.l.id + '|' + x.b.id + '|' + x.due;
    await kvCas(KA, v => { const st = loadState(v); mine = want.filter(l => { const k = 'results|' + l.id + '|' + s(l.bidDue); if (st.reminded[k]) return false; st.reminded[k] = nowIso(); return true; });
      mineGc = gcs.filter(x => { if (st.reminded[gk(x)]) return false; st.reminded[gk(x)] = nowIso(); return true; }); return mine.length || mineGc.length ? st : undefined; });
    const key = env('RESEND_API_KEY'); const out = { sent: 0, failed: 0, list: [] };
    /* patch EST4: from the Senior Estimator (the Estimator role / Leads ⚙), never a name in the code */
    let est = { name: '', email: '' }; try { if (typeof d.estimatorOf === 'function') est = (await d.estimatorOf()) || est; } catch (e) {}
    const fromEmail = low(env('BID_RESULTS_FROM') || est.email || 'leads@grayco-cs.com');
    const fromName = s(env('BID_RESULTS_NAME')) || (est.email && low(est.email) === fromEmail && s(est.name)) || (Object.keys(PEOPLE).filter(n => PEOPLE[n] === fromEmail)[0] || 'GrayCo Estimating').replace(/\b\w/g, c => c.toUpperCase());
    for (const l of mine.slice(0, 10)) {
      const m = resultsMail(l, fromName);
      let ok = false;
      if (key) {
        try {
          const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
            body: JSON.stringify({ from: fromName + ' — GrayCo Construction Services <' + fromEmail + '>', to: [low(l.dueToEmail)], bcc: [fromEmail],
              reply_to: [fromEmail, 'results+' + resultsToken(l.id) + '@in.grayco-cs.com'], subject: m.subject, html: m.html, text: m.text, headers: { 'X-GrayCo-CRM': 'bid-results' } }) });
          ok = r.ok;
        } catch (e) {}
      }
      out.list.push({ id: l.id, ok });
      if (ok) out.sent++; else { out.failed++; await kvCas(KA, v => { const st = loadState(v); delete st.reminded['results|' + l.id + '|' + s(l.bidDue)]; return st; }).catch(() => {}); }
      if (ok) await kvAppendResult({ id: 'ask_' + resultsToken(l.id) + '_' + s(l.bidDue).slice(0, 10), kind: 'asked', leadId: s(l.id), at: nowIso(), to: low(l.dueToEmail), by: fromEmail }).catch(() => {});
    }
    /* patch BIDSEND: one per GC — only that GC's contact and due date, never another GC or how many bid */
    const bidsFrom = low(env('BID_SEND_FROM') || 'bids@grayco-cs.com');
    for (const x of mineGc.slice(0, 20)) {
      const m = resultsMail(Object.assign({}, x.l, { dueToContact: s(x.b.contact), bidDue: x.due }), fromName);
      let ok = false;
      if (key) {
        try {
          const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
            body: JSON.stringify({ from: fromName.replace(/[<>"|,;]/g, ' ').trim() + ' <' + bidsFrom + '>', to: [low(x.b.email)], bcc: /@grayco-cs\.com$/.test(fromEmail) && fromEmail !== bidsFrom ? [fromEmail] : undefined,
              reply_to: bidsFrom, subject: m.subject, html: m.html, text: m.text, headers: { 'X-GrayCo-CRM': 'bid-results' } }) });
          ok = r.ok;
        } catch (e) {}
      }
      out.list.push({ id: x.l.id, gc: x.b.id, ok });
      if (ok) out.sent++; else { out.failed++; await kvCas(KA, v => { const st = loadState(v); delete st.reminded[gk(x)]; return st; }).catch(() => {}); }
      if (ok) await kvAppendResult({ id: 'ask_' + resultsToken(x.l.id) + '_' + s(x.b.id) + '_' + x.due.slice(0, 10), kind: 'asked', leadId: s(x.l.id), bidderId: s(x.b.id), gc: s(x.b.company), at: nowIso(), to: low(x.b.email), by: fromEmail }).catch(() => {});
    }
    return out;
  }
  /* the CRM reads gc_kv "gc_bid_results" (asked / answered), newest 500 */
  async function kvAppendResult(item){
    const r = await sb('gc_kv?select=value&key=eq.gc_bid_results'); if (!r.ok) return false;
    const rows = await r.json(); let v = rows && rows[0] ? rows[0].value : []; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } }
    const list = arr(v).filter(x => x && x.id !== item.id).concat([item]).slice(-500);
    const w = await sb('gc_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: 'gc_bid_results', value: JSON.stringify(list), updated_at: nowIso() }) });
    return w.ok;
  }

  /* ── "Missing due info": the assigned person, once a day from 8 AM Central, for each open bid marked
     "Unknown yet" (or a bid with no due date / no "due to" company) ─────────────────────────────────── */
  function missingDue(l){ return !s(l.bidDue) || !s(l.dueToCompany); }
  function isBid(l){ if (isWebsite(l)) return false;   /* patch WEB: a website lead is not a bid (no "Missing due info") */
    return !!(l.inboxId || l.estimator || l.bidStatus || l.dueUnknown || /commercial|government/i.test(s(l.leadKind || l.type))); }
  async function nag(src, t){
    /* patch DUENAG: the morning digest only (Mon–Fri 7–11 AM Central), bids received in the last 30 days, once per bid ever */
    const w = BD.epochToWall(t), hm = w.slice(11, 16), wd = new Date(w.slice(0, 10) + 'T12:00:00Z').getUTCDay();
    if (wd === 0 || wd === 6 || hm < NAG_FROM || hm >= NAG_TO) return { sent: 0, notNow: true };
    const by = {};
    arr(src.leads).forEach(l => {
      if (!l || !l.id || closed(l) || l.archived || l.mergedInto || l.expired) return;
      if (!(l.dueUnknown || (isBid(l) && missingDue(l)))) return;
      const got = Date.parse(s(l.receivedAt || l.inboxAt || l.createdAt || l.created || l.dateAdded || l.date)) || 0;
      if (!got || t - got > NAG_MAX_AGE_D * 864e5) return;
      const x = entry(Object.assign({}, l, { key: l.id, title: l.name || l.title, type: l.leadKind || l.type }));
      if (!x.assigneeEmail) return;
      (by[x.assigneeEmail] = by[x.assigneeEmail] || []).push(x);
    });
    const people = Object.keys(by); if (!people.length) return { sent: 0 };
    let todo = {};
    await kvCas(KA, v => { const st = loadState(v); let any = false; todo = {};
      people.forEach(e => { const fresh = by[e].filter(x => !st.reminded['nagLead|' + x.key]); if (!fresh.length) return; fresh.forEach(x => { st.reminded['nagLead|' + x.key] = nowIso(); }); todo[e] = fresh; any = true; });
      return any ? st : undefined; });
    let sent = 0;
    for (const e of Object.keys(todo)) {
      const list = todo[e], n = list.length;
      const line = x => x.title + (x.gc || x.source ? ' (' + (x.gc ? 'invited by ' + x.gc : '') + (x.gc && x.source ? ' on ' : '') + (x.source ? (x.gc ? '' : 'from ') + x.source : '') + ')' : '');
      const subject = n === 1 ? 'This bid has no due date yet: ' + list[0].title : n + ' new bids have no due date yet';
      const html = frame('GrayCo — bids with no due date yet', (n === 1 ? 'This bid has no due date yet: <b>' + esc(line(list[0])) + '</b>.' : 'These new bids have no due date yet.') + ' Add the due date on the lead, or archive it if you\'re not bidding. (You get this once per bid.)', list.map(rowHtml).join(''), FOOT);
      const r = await deliver({ subject, html, text: subject + '\n\n' + list.map(x => '- ' + line(x)).join('\n') + '\n\nAdd the due date on the lead, or archive it if you\'re not bidding.\n' + site() + '/#leads',
        push: { title: subject.slice(0, 100), body: list.slice(0, 3).map(x => x.title).join('\n').slice(0, 180), tag: 'lead-nag-' + e } }, null, [e], null, { kind: 'assigned', assigned: [e] });   /* NOTIFYPROF */
      if (r.ok) sent++; else await kvCas(KA, v => { const st = loadState(v); list.forEach(x => { delete st.reminded['nagLead|' + x.key]; }); return st; }).catch(() => {});
    }
    return { sent, people: people.length };
  }

  /* ── "Assigned to you": a lead given to an estimator / PM (in the CRM, or entered by hand for them) ── */
  function mailAssigned(x){
    const subject = ('Assigned to you: ' + x.title + ' — ' + dueLine(x)).slice(0, 250);
    const html = frame('GrayCo — a lead assigned to you', 'This lead is assigned to you' + (x.assignedBy ? ' by ' + esc(x.assignedBy) : '') + '. ' + (x.bidDue && x.dueDoubt ? '<b>⚠ The bid date needs checking</b> — confirm or correct it on the lead' : x.bidDue ? 'The bid is due <b>' + esc(fmtDue(x.bidDue)) + '</b>' + (x.dueToCompany ? ' to <b>' + esc(x.dueToCompany) + '</b>' : '') + '.' : '<b>No bid due date yet — add it on the lead.</b>'), rowHtml(x), FOOT);
    return { leadKey: x.key, subject, html, text: subject + '\n\n' + x.title + ' — ' + dueLine(x) + '\n' + site() + '/#leads', push: { title: subject.slice(0, 100), body: x.said2 ? pb([x], '') : (x.title + ' — ' + dueLine(x)).slice(0, 180), tag: 'lead-asg-' + x.key } };   /* LEADINFO */
  }
  async function notifyAssigned(lead, o){
    o = o || {};
    if (off()) return { sent: 0, off: true };
    if (!Object.keys(PEOPLE).length) await loadPeople(o.users);
    const x = entry(Object.assign({}, lead, { key: s(lead.id), title: lead.name || lead.title, type: lead.leadKind || lead.type }));
    if (!x.assignee) return { sent: 0, why: 'not assigned' };
    /* ASGTEXT: the CRM's assign on a bid writes the estimator's NAME and may leave the e-mail of the one before — the person named wins */
    { const byName = emailOf(x.assignee); if (byName && x.assigneeEmail && byName !== x.assigneeEmail && !GONE[byName]) x.assigneeEmail = byName; }
    if (!x.assigneeEmail) return { sent: 0, why: 'no e-mail for ' + x.assignee };
    if (o.by && low(o.by) === x.assigneeEmail) return { sent: 0, why: 'assigned to themselves' };
    /* patch NOTMINE (owner 12/23): the save carries only a name ("Pat Smith (text)") → the same person is still himself: no text, e-mail or notice */
    if (!/@/.test(s(o.by))) { const n = low(s(o.byName) || (/^auto$/i.test(s(o.by)) ? '' : s(o.by)) || x.assignedBy).replace(/\s*\((?:by )?text[^)]*\)\s*$/, '').trim(); if (n && n === low(x.assignee)) return { sent: 0, why: 'assigned to themselves' }; }
    if (lead && lead.lsaVia === 'text' && low(lead.lsaDecidedBy || '').replace(/\s*\(text[^)]*\)\s*$/, '') === low(x.assignee)) return { sent: 0, why: 'assigned to themselves (by text)' };   /* NODUP */
    if (closed(lead)) return { sent: 0, why: 'closed' };
    /* patch PMLSA (owner 12/18: "no pms get automatic leads"): automation put him on it (Auto · …, the 5 PM rule, a released hold) → no "assigned to you" */
    if (!o.manual) { try { const PL = require('./pmlsa.js'), rec = Object.assign({}, lead, x.asg); if (!s(rec.assignedBy) && /@/.test(s(o.by)) && low(o.by) !== 'auto') rec.assignedBy = s(o.by);   /* the caller says who assigned it */
      if (PL.autoMarks(rec).length) { const v = PL.verdict(rec, x.assigneeEmail, await PL.ctx()); if (!v.ok) return { sent: 0, why: 'set by automation — ' + v.why }; } } catch (e) {} }
    const k = x.key + '|' + x.assigneeEmail; let claim = false;
    /* ASGTEXT (owner 12/8: "when I assign leads to people the PM should get a text"): a person's own assignment (o.manual — the CRM's
       assign / approve / Lead Inbox / co-assign, a text command) texts the assignee whoever it is, once per lead and assignee: st.asgText[lead]
       = the last person the lead was given to ({ e, texted }). Reassigned to someone else → that person is texted; the same person again
       (a re-import re-stamping assignedAt, a second computer, a re-render) → nothing. The automatic paths keep their once-per-person rule. */
    const manual = o.manual === true, asgAt = s(lead.assignedAt);
    /* NOTIFYPROF: the second person on a commercial bid (the CRM tells them with pm = them) is not its owner — a commercial-bid notice for them */
    const coBid = !!(lead && arr(require('./lead-roles.js').coList(lead)).some(c => c && low(c.email) === x.assigneeEmail) && low(lead.estimatorEmail) !== x.assigneeEmail && isBidLead(lead));
    const ak = coBid ? x.key + '|co' : x.key;
    const asgRole = !!s(lead && lead.estimator) && (low(lead.estimatorEmail) === x.assigneeEmail || !s(lead && lead.pm)) ? 'est' : 'pm';   /* ASSIGNTEXT2: as jobassign.leadNotice */   /* ASGTEXT: the second person's text has its own record (never the estimator's) */
    await kvCas(KA, v => { const st = loadState(v); st.assigned = st.assigned || {}; st.asgText = st.asgText && typeof st.asgText === 'object' ? st.asgText : {};
      const last = st.asgText[ak];
      if (manual) {
        if (last && last.e === x.assigneeEmail && last.texted) return undefined;
        if (!last && st.assigned[k] && isFinite(Date.parse(st.assigned[k])) && !(Date.parse(asgAt) > Date.parse(st.assigned[k]) + 5000)) return undefined;   /* before ASGTEXT: told already for this assignment */
      } else if (st.assigned[k]) return undefined;
      st.assigned[k] = nowIso(); st.asgText[ak] = { e: x.assigneeEmail, at: nowIso(), asgAt, texted: manual, manual: manual || undefined, role: asgRole }; claim = true;   /* ASSIGNTEXT2: + role (the linked bid job's text checks it) */
      const cut = Date.now() - 60 * 864e5; Object.keys(st.asgText).forEach(id => { if (!(Date.parse((st.asgText[id] || {}).at) > cut)) delete st.asgText[id]; });
      return st; });
    if (!claim) { let nc = false; try { nc = !(await require('./smsalert.js').cellOf(x.assigneeEmail)); } catch (e) {} return { sent: 0, already: true, noCell: nc || undefined, noCellName: nc ? x.assignee : undefined }; }   /* NOTIFYPROF: the page still says "no cell" */
    let cell = null;
    /* ASSIGNTEXT2: the linked bid portal job's new-lead text already reached this person in this role → no second text (nor the e-mail) */
    let viaBid = false; if (manual && !coBid) { try { viaBid = await require('./jobassign.js').bidTextedLead(x.key, asgRole, x.assigneeEmail); } catch (e) { viaBid = false; } }
    if (viaBid) cell = { sent: 0, already: true, viaBidJob: true, to: [x.assigneeEmail] };
    else { try { cell = await require('./smsalert.js').assigned(x, lead, { coBid, manual, by: o.by, byName: o.byName });   /* PMTEXTONLY: who did it (a person's own save) */ } catch (e) {} }
    try { await require('./jobassign.js').leadNotice(lead, x.assigneeEmail, { by: o.by, byName: o.byName || x.assignedBy }); } catch (e) {}   /* patch ASSIGNNOTE: the 🔔 For you notice too (every assignment; the text stays ASGTEXT's above) */
    /* ASGTEXT: what the text did (sent / held to 7 AM / not) — a manual assignment that could not text (no cell) may be tried again */
    { const texted = !!(cell && (cell.sent > 0 || (cell.skipped && arr(cell.skipped.held).length) || cell.already || cell.held));
      if (texted !== manual) await kvCas(KA, v => { const st = loadState(v); const r0 = st.asgText && st.asgText[ak]; if (!r0 || r0.e !== x.assigneeEmail) return undefined; r0.texted = texted; return st; }).catch(() => {}); }   /* patch SMSALERT */   /* LEADWATCH: + the lead, for the PM's GrayCo lead text */   /* TEXTFIRST: the text first — texted → no e-mail too */
    const asgOk = !!(cell && cell.pmTextOnly && !cell.crmOnly);   /* PMTEXTONLY: an admin / office assignment — the e-mail only when the text could not go (no cell) */
    const r = await deliver(mailAssigned(x), null, [x.assigneeEmail], cell && Array.isArray(cell.to) ? cell.to : [], coBid ? { kind: 'bids', asgOk } : { kind: 'assigned', assigned: [x.assigneeEmail], asgOk });   /* NOTIFYPROF */
    if (!r.ok) await kvCas(KA, v => { const st = loadState(v); if (st.assigned) delete st.assigned[k]; return st; }).catch(() => {});
    try { await require('./smsalert.js').lsaPmText(lead, x); } catch (e) {}   /* CUSTTEXT2: "a PM will reach out shortly" (lead_good_text, ON; the PM's name only with lead_good_text_pm) */   /* NOCUSTTEXT (owner 11/19): off unless switched on */   /* patch LSAFLOW: the LSA customer gets the PM's name and number */
    return { sent: r.ok ? 1 : 0, to: r.to, why: r.why || '', cell, noCell: !!(cell && cell.noCell), noCellName: cell && cell.noCell ? x.assignee : undefined, coBid: coBid || undefined };
  }
  /* every 10 minutes: an assignment nobody's page reported (a phone offline, …). The first run only takes note. */
  async function sweepAssigned(src, t){
    const st0 = loadState(await kvGet(KA));
    const open = arr(src.leads).filter(l => l && l.id && !closed(l)).map(l => ({ l, x: entry(Object.assign({}, l, { key: l.id, title: l.name || l.title })) })).filter(o => o.x.assignee && o.x.assigneeEmail);
    if (!st0.assignedBoot) {
      await kvCas(KA, v => { const st = loadState(v); st.assigned = st.assigned || {}; open.forEach(o => { const k = o.x.key + '|' + o.x.assigneeEmail; if (!st.assigned[k]) st.assigned[k] = 'boot'; }); st.assignedBoot = nowIso(); return st; });
      return { first: true, sent: 0 };
    }
    const asg = st0.assigned || {}; let sent = 0;
    for (const o of open) {
      if (asg[o.x.key + '|' + o.x.assigneeEmail]) continue;
      const when = Date.parse(o.l.assignedAt || o.l.updatedAt || o.l.createdAt || 0);
      if (!isFinite(when) || t - when > 3 * 86400000) continue;
      if (o.x.assignedBy && low(o.x.assignedBy).replace(/\s*\((text|by text)[^)]*\)\s*$/, '') === low(o.x.assignee)) continue;   /* NODUP: "Wesley Johnson (text)" assigned himself by text — no e-mail to himself */
      const r = await notifyAssigned(o.l, {}); sent += r.sent || 0;
    }
    return { sent };
  }

  /* ── 4. speed to lead: assign it, then reach out (4 hours, 24 hours) ─────────── */
  const LEAD_SOURCES = /referral|roof\s*ignite|contractor\s*connection|alacrity|sedgwick|leads@|homeadvisor|angi|thumbtack|google\s*(lsa|local)|facebook\s*lead/i;
  function inbound(l){
    if (!l) return false;
    if (l.softLead || (l.leadExtra && l.leadExtra.softLead)) return false;   /* patch MKT2: a guide download is a soft lead — no reach-out clock */
    /* LEADWATCH (owner 11/19): EVERY customer lead is on the clock — a phone / missed-call / text lead, one the office typed in, a referral,
       Google LSA, the website, a lead source — not only the website and the listed sources; never a bid invite, a permit or a RoofScout prospect */
    const x = Object.assign({}, l.leadExtra || {}, l);
    return LW().isCustomer(x) && LW().needsContact(x);   /* patch NCFIX (owner 12/4): never a commercial bid as a sub under a GC, a bid site / plan room / bids@ invitation */
  }
  function inbound0(l){   /* the rule before LEADWATCH (kept for reference; not used) */
    if (!l) return false;
    if (isWebsite(l)) return true;
    if (/commercial|government/i.test(s(l.leadKind || l.type))) return false;
    const src = [s(l.source), s(l.leadSource), s(l.subSource)].join(' ');
    if (!LEAD_SOURCES.test(src)) return false;
    /* a "Referral" typed into the CRM by hand is not inbound; one from the portal / website / referral program is (it came through the Lead Inbox) */
    if (!LEAD_SOURCES.test(src.replace(/referral/ig, ''))) return !!(l.inboxId || l.leadExtra || l.referredById || l.refMember || l.origin);
    return true;
  }
  function ms(v){ if (!v) return NaN; const x = Date.parse(/^\d{4}-\d\d-\d\d$/.test(s(v)) ? s(v) + 'T12:00:00Z' : s(v)); return isFinite(x) ? x : NaN; }
  function bornAt(l){ for (const f of ['createdAt', 'receivedAt', 'created', 'dateAdded']) { const x = ms(l[f]); if (isFinite(x)) return x; } const r = ms(l.leadExtra && l.leadExtra.receivedAt); return isFinite(r) ? r : ms(l.date); }
  const SYS_BY = /lead inbox|system|website|server|crm|auto/i, SYS_KIND = /creat|assign|import|added|system|auto/i;
  /* somebody reached out: the stage moved on, ✅ Contacted, or a person logged a call / follow-up / comment */
  function contacted(l){ return LW().contacted(l); }   /* LEADWATCH: + a Google LSA lead's 👍 / 👎 from its PM */
  function contacted0(l){
    const st = low(l.stage);
    if (st && !/^(new|new lead|lead|unassigned)$/.test(st)) return true;
    for (const f of ['contactedAt', 'lastContact', 'lastContacted', 'lastContactAt', 'followUpDone', 'firstContactAt']) if (s(l[f])) return true;
    for (const f of ['calls', 'followUps', 'activity', 'activities', 'log', 'comments', 'history', 'contactLog']) {
      if (arr(l[f]).some(c => c && typeof c === 'object' && !SYS_BY.test(s(c.by || c.who || c.author)) && !SYS_KIND.test(s(c.type || c.kind || c.action)))) return true;
    }
    return false;
  }
  function quiet(t){ const hm = BD.epochToWall(t).slice(11); return hm >= QUIET_FROM || hm < QUIET_TO; }
  function agoTxt(h){ return h >= 24 ? (Math.floor(h / 24) === 1 ? '1 day' : Math.floor(h / 24) + ' days') : h + ' hours'; }
  function contactLine(x){ const c = x.contact || {}; return [x.contactName || c.name, x.phone || c.phone, x.email || c.email].filter(Boolean).join(' · '); }
  function mailSpeed(x, kind){
    const who = contactLine(x), h = kind === 'pm48' ? STL_OWNER_H : kind === 'unasg24' || kind === 'pm24' ? STL_SECOND_H : STL_FIRST_H;
    let subject, head, intro;
    if (kind === 'unasg' || kind === 'unasg24') {
      subject = '👤 Assign this lead: ' + x.title + ' — came in ' + agoTxt(h) + ' ago, no PM yet';
      head = 'GrayCo — a new lead has no PM'; intro = 'This lead came in <b>' + agoTxt(h) + ' ago</b> and is <b>not assigned to anyone</b>. Assign it to a PM on Leads (📥 Lead Inbox → Assign PM, or the lead\'s PM field) so they can reach out.';
    } else {
      subject = '⏰ Reach out: ' + x.title + ' — assigned ' + agoTxt(h) + ' ago, not contacted yet';
      head = 'GrayCo — reach out to your new lead'; intro = 'This lead was assigned to <b>' + esc(x.assignee) + '</b> ' + agoTxt(h) + ' ago and nobody has reached out yet. Call or e-mail them, then press <b>✅ Contacted</b> on the lead (or move its stage to Contacted).'
        + (kind === 'pm48' ? ' <b>The owners are told too.</b>' : '');
    }
    subject = subject.slice(0, 250);
    const row = '<tr><td style="padding:8px 10px;border-bottom:1px solid #eee"><b>' + esc(x.title) + '</b>' + (who ? '<br><span style="font-size:13px"><b>Contact:</b> ' + esc(who) + '</span>' : '')
      + (x.address ? '<br><span style="font-size:13px;color:#555">' + esc(x.address) + '</span>' : '') + '<br><span style="font-size:13px;color:#555">' + esc([x.form || cap(x.type), x.source && 'from ' + x.source].filter(Boolean).join(' · ')) + '</span>'
      + (x.assignee ? '<br><span style="font-size:13px"><b>Assigned to:</b> ' + esc(x.assignee) + '</span>' : '<br><span style="font-size:13px;color:#b45309"><b>Not assigned yet</b></span>') + '</td></tr>';
    const html = frame(head, intro, row, 'Speed to lead: the owners are texted when a new lead has no PM after 4 and 24 hours; the PM when nobody has reached out 4 hours (e-mail) and 24 hours (text) after it was assigned. Nothing between 9 PM and 7 AM Central.');
    const text = subject + '\n\n' + x.title + (who ? '\n' + who : '') + (x.address ? '\n' + x.address : '') + '\n\nOpen Leads: ' + site() + '/#leads';
    return { area: 'area:Leads', leadKey: x.key, replyTo: s(x.email || (x.contact || {}).email), subject, html, text, push: { title: subject.slice(0, 100), body: (x.title + (who ? ' — ' + who : '')).slice(0, 180), tag: 'lead-stl-' + kind + '-' + x.key } };
  }
  /* LEADSADM: the in-CRM "assign this lead" To-Do (Owners + the office; closed by the LWASG_ sweep once it has a person) */
  async function unasgTodo(x){
    const SA = require('./smsalert.js'); let owners = []; try { owners = (await SA.loadOwners()).map(o => low(o.email)).filter(Boolean); } catch (e) {}
    const raw = x.raw || {}, h = raw.hold && raw.hold.state === 'held' ? raw.hold : null;
    return SA._D.officeTask({ id: 'LWASG_' + s(x.key), kind: 'lead_assign', leadId: s(x.key), pid: '', assignees: owners.concat(['office']), prio: 'high', addedBy: 'Leads — not assigned',
      label: '👤 Assign this lead: ' + s(x.title).slice(0, 80) + ' — no one on it yet',
      note: 'New leads are assigned by an Owner (or the office) — from the lead text or Leads → Assign ▾.' + (h ? ' Suggested: ' + s(h.name) + (h.label ? ' (' + s(h.label) + ')' : '') + ' — not applied.' : '') });
  }
  function speedCandidates(leads, items, tombs, moved){
    const out = [], haveInbox = {}, have = {}, gone = moved && typeof moved === 'object' ? moved : {};   /* patch SPAM2: moved to 🧹 Sales & spam */
    arr(leads).forEach(l => { if (l && l.id) { have[l.id] = 1; if (l.inboxId) haveInbox[l.inboxId] = 1; } });
    arr(leads).forEach(l => {
      if (!l || !l.id || gone[s(l.id)] || closed(l) || LW().closed(l) || !inbound(l)) return;
      if (typeof LW().cleared === 'function' && LW().cleared(l)) return;   /* patch LEADRISK: an owner's ✕ Clear on 🚨 Leads at risk — no reminder, no text about it, until something new happens on the lead */   /* LEADWATCH: a held lead is still unassigned — the owners hear at 4 h that it goes to the suggested PM at 5 PM */
      const x = entry(Object.assign({}, l, { key: l.id, title: l.name || l.title, type: l.leadKind || l.type }));
      if (x.assignee && low(l.createdBy) === low(x.assignee)) return;   /* a PM's own lead, typed in after talking to them */
      out.push(Object.assign(x, { born: bornAt(l), asgAt: LW().asgAt(l), contacted: contacted(l), contactName: s(l.contactName), phone: s(l.phone), email: s(l.email), address: s(l.address), raw: l }));
    });
    /* a website lead no CRM has collected yet: it is unassigned all the same */
    arr(items).forEach(it => {
      if (!it || it.stub || haveInbox[it.id] || !inbound(it) || closed(it) || !/^(new|imported)$/.test(s(it.status) || 'new')) return;
      const lid = 'LEADIN-' + s(it.id).replace(/^LI-/, ''); if (have[lid] || gone[lid] || (tombs && tombs['leads:' + lid])) return;
      const x = entry(Object.assign({}, it, { key: lid }));
      out.push(Object.assign(x, { born: bornAt(it), asgAt: LW().asgAt(it), contacted: false, address: [s(it.address), s(it.city)].filter(Boolean).join(', '), raw: Object.assign({}, it.leadExtra || {}, it, { id: lid, inboxId: it.id, name: s(it.title) }) }));
    });
    return out;
  }
  /* which reminders are due for one lead now (the later one wins when both are: one message, not two) */
  function speedKinds(x, t){
    if (x.contacted || !isFinite(x.born) || t - x.born > STL_MAX_DAYS * 86400000) return [];
    const H = 3600000;
    if (!x.assignee) { const a = (t - x.born) / H; return a >= STL_SECOND_H ? ['unasg24', 'unasg'] : a >= STL_FIRST_H ? ['unasg'] : []; }
    if (!x.assigneeEmail) return [];
    const from = isFinite(x.asgAt) ? x.asgAt : x.born, a = (t - from) / H;
    return a >= STL_SECOND_H ? ['pm24', 'pm4'] : a >= STL_FIRST_H ? ['pm4'] : [];   /* QUIETSAT (owner 11/22: "I don't want that notification at all ever"): the 48 h "<PM> has not contacted …" alert to the owners is gone (text and e-mail) */
  }
  /* patch SUBSEEK (owner 11/19: "he is a sub trying to find work, we like that … That message can go in somewhere else"): an OPEN lead —
     the CRM's list or the Lead Inbox, any source (website form, Google LSA, text, call, e-mail, a lead source), however old — that is a sub /
     supplier looking for work (lead-watch.js subWhy: the salesguard words) is moved, once, to Leads → 🤝 Subs & suppliers (the Sales &
     spam store, status 'sub', with the reason); its Lead Inbox item is dismissed ("Sales & spam filter" — kept, never deleted, "Actually a
     customer lead" brings it back), its office "👤 Assign a PM" To-Do is closed and its PM reply ladder stopped. The CRM page archives its
     copy of the lead (leadwatch_block.html subSweep). The clock (speedToLead), the 5 PM assign and the lead texts already skip it
     (kindOf 'sub'). Nothing is sent to anyone. */
  async function subMove(src){
    const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    if (off()) return { moved: 0, off: true };
    src = src || {};
    const st0 = loadState(await kvGet(KA)), done = obj(st0.subMoved), cand = [], seen = {};
    const tomb = id => !!(src.tombs && src.tombs['leads:' + id]);
    arr(src.leads).forEach(l => {
      if (!l || !l.id || tomb(l.id) || l.deleted || l._deleted || s(l.mergedInto)) return;
      const lw = Object.assign({}, l.leadExtra || {}, l), why = LW().subWhy(lw);
      if (l.inboxId) seen[s(l.inboxId)] = 1;
      if (!why || done[s(l.id)] || l.archived || /^subs?$/i.test(s(l.sgKind))) return;
      cand.push({ key: s(l.id), inboxId: s(l.inboxId), why, l });
    });
    arr(src.items).forEach(it => {
      if (!it || !it.id || it.stub || seen[s(it.id)] || !/^(new|imported)$/.test(s(it.status) || 'new')) return;
      const key = 'LEADIN-' + s(it.id).replace(/^LI-/, ''), why = LW().subWhy(Object.assign({}, it.leadExtra || {}, it));
      if (!why || done[key] || tomb(key)) return;
      cand.push({ key, inboxId: s(it.id), why, l: Object.assign({}, it.leadExtra || {}, it, { id: key, inboxId: s(it.id) }) });
    });
    if (!cand.length) return { moved: 0 };
    const G = require('./salesguard.js'), SGm = G.make({ kvGet, kvCas, now }), out = { moved: 0, list: [] };
    for (const c of cand) {
      const l = c.l, who = G.senderOf(l), tag = 'sub / supplier: ' + c.why, at = nowIso();
      try { await SGm.hold({ via: 'lead', kind: 'sub', why: c.why, phone: who.phone, email: who.email, name: who.name || s(l.contactName), company: who.company || s(l.company), text: G.ownText(l), leadId: c.inboxId || c.key }); } catch (e) {}
      if (c.inboxId) { try { await kvCas('gc_lead_inbox', v => { const list = arr(v), x = list.find(y => y && s(y.id) === c.inboxId); if (!x || x.status === 'dismissed') return undefined;
        x.status = 'dismissed'; x.dismissedBy = 'Sales & spam filter'; x.dismissReason = tag.slice(0, 200); x.leadExtra = Object.assign({}, x.leadExtra, { sgKind: 'sub' }); x.updatedAt = at; return list; }); } catch (e) {} }
      try { await require('./smsalert.js')._D.tasksDone(['LWASG_' + c.key], 'a sub / supplier — moved to 🤝 Subs & suppliers'); } catch (e) {}
      try { const SA = require('./smsalert.js'); if (typeof SA.escClose === 'function') for (const k of ['reply', 'bad', 'good']) await SA.escClose(c.inboxId || c.key, k); } catch (e) {}
      await kvCas(KA, v => { const st = loadState(v); st.subMoved = obj(st.subMoved); st.subMoved[c.key] = at; return st; }).catch(() => {});
      out.moved++; out.list.push({ key: c.key, why: c.why });
    }
    return out;
  }
  /* patch SPAM2 (owner 12/8: "We shouldn't see these leads ever"): ONCE, on the server — every OPEN Lead Inbox item (any age) and every CRM
     lead from the last 60 days that the new screen (_lib/salesguard.js judge: the rules, the AI helper when unsure) marks as SELLING to us
     is moved to Leads → 🧹 Sales & spam with the reason "screened later (12/8): …" — kept (never deleted), logged in the Sales & spam log;
     its Lead Inbox item is dismissed ("Sales & spam filter", "Actually a lead" brings it back with the normal alerts), its "👤 Assign a PM"
     To-Do closed, its reply ladders stopped and the speed-to-lead clock skips it. Nobody is told. Each lead is looked at once (spam2Seen);
     when a full pass is done, spam2Done ends it for good. The AI helper is asked at most SPAM2_AI_PER_RUN times a run (the rest waits for
     the next 10-minute run). A bid invitation / bid board item, a sub / supplier (subMove), an owner's "not spam" are never touched. */
  const SPAM2_TAG = 'screened later (12/8)', SPAM2_DAYS = 60, SPAM2_AI_PER_RUN = 12;
  function bornMs(l){ const ex = l && l.leadExtra || {}; for (const v of [l.createdAt, l.created, l.receivedAt, ex.receivedAt, l.inboxAt, l.addedAt, l.date]) { const t = Date.parse(s(v)); if (isFinite(t)) return t; } return NaN; }
  async function salesMove(src){
    const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    if (off() || env('SPAM2_SWEEP_OFF') === '1') return { moved: 0, off: true };
    src = src || {};
    const st0 = loadState(await kvGet(KA));
    if (st0.spam2Done) return { moved: 0, done: s(st0.spam2Done) };
    const seenK = obj(st0.spam2Seen), cand = [], linked = {}, t = now();
    const tomb = id => !!(src.tombs && src.tombs['leads:' + id]);
    const board = x => { const ex = obj(x.leadExtra); return /bids@|bid\s*board|planhub|buildingconnected|isqft/i.test(s(x.source)) || !!(s(x.gc) || s(x.bidRole || ex.bidRole) || s(x.bidDue) || s(x.origin) === 'watch' || x.fromBidBoard); };
    const skip = x => { const ex = obj(x.leadExtra); return x.notSpam === true || ex.notSpam === true || !!s(x.sgKind || ex.sgKind) || board(x); };
    const openIn = {}; arr(src.items).forEach(it => { if (it && it.id && !it.stub && /^(new|imported)$/.test(s(it.status) || 'new')) openIn[s(it.id)] = 1; });
    arr(src.leads).forEach(l => {
      if (!l || !l.id) return; if (l.inboxId) linked[s(l.inboxId)] = 1;
      if (seenK[s(l.id)] || tomb(l.id) || l.deleted || l._deleted || l.archived || l.converted || s(l.pid) || s(l.mergedInto) || closed(l) || skip(l)) return;
      const b = bornMs(l); if (!openIn[s(l.inboxId)] && (!isFinite(b) || t - b > SPAM2_DAYS * 86400000)) return;   /* an open Lead Inbox item: any age */
      cand.push({ key: s(l.id), inboxId: s(l.inboxId), l });
    });
    arr(src.items).forEach(it => {
      if (!it || !it.id || it.stub || linked[s(it.id)] || !/^(new|imported)$/.test(s(it.status) || 'new')) return;
      const key = 'LEADIN-' + s(it.id).replace(/^LI-/, '');
      if (seenK[key] || tomb(key) || skip(it)) return;
      cand.push({ key, inboxId: s(it.id), l: Object.assign({}, it.leadExtra || {}, it, { id: key, inboxId: s(it.id) }) });
    });
    const G = require('./salesguard.js'), SGm = G.make({ kvGet, kvCas, now }), out = { moved: 0, looked: 0, waiting: 0, list: [] };
    let aiLeft = SPAM2_AI_PER_RUN; const seenNow = [];
    for (const c of cand) {
      const l = c.l, who = G.senderOf(l), text = G.ownText(l);
      if (!s(text)) { seenNow.push(c.key); continue; }
      const sc = G.score(text, who);
      if (!sc.hit && sc.unsure && G.classify(text, who).kind === '') { if (aiLeft <= 0) { out.waiting++; continue; } aiLeft--; }
      let v = { kind: '' }; try { v = await G.judge(text, who); } catch (e) { out.waiting++; continue; }
      out.looked++; seenNow.push(c.key);
      if (v.kind !== 'sales') continue;
      const why = SPAM2_TAG + ': ' + s(v.why), at = nowIso();
      let held = ''; try { held = await SGm.hold({ via: 'lead', kind: 'sales', why, phone: who.phone, email: who.email, name: who.name || s(l.contactName), company: who.company || s(l.company), text, leadId: c.inboxId || '', later: '12/8' }); } catch (e) { held = ''; }
      if (!held) continue;   /* an allowed ("not spam") sender */
      if (c.inboxId) { try { await kvCas('gc_lead_inbox', v2 => { const list = arr(v2), x = list.find(y => y && s(y.id) === c.inboxId); if (!x || x.status === 'dismissed') return undefined;
        x.status = 'dismissed'; x.dismissedBy = 'Sales & spam filter'; x.dismissReason = ('sales: ' + why).slice(0, 200); x.leadExtra = Object.assign({}, x.leadExtra, { sgKind: 'sales' }); x.updatedAt = at; return list; }); } catch (e) {} }
      try { await require('./smsalert.js')._D.tasksDone(['LWASG_' + c.key], 'a sales pitch — moved to 🧹 Sales & spam'); } catch (e) {}
      try { const SA = require('./smsalert.js'); if (typeof SA.escClose === 'function') for (const k of ['reply', 'bad', 'good']) await SA.escClose(c.inboxId || c.key, k); } catch (e) {}
      await kvCas(KA, v2 => { const st = loadState(v2); st.spam2Moved = obj(st.spam2Moved); st.spam2Moved[c.key] = at; if (c.inboxId) st.spam2Moved['LEADIN-' + c.inboxId.replace(/^LI-/, '')] = at; return st; }).catch(() => {});
      try { console.log('[spam2] moved ' + c.key + ' · ' + why.slice(0, 160)); } catch (e) {}
      out.moved++; out.list.push({ key: c.key, why });
    }
    await kvCas(KA, v2 => { const st = loadState(v2); st.spam2Seen = obj(st.spam2Seen); seenNow.forEach(k => { st.spam2Seen[k] = 1; }); if (!out.waiting) st.spam2Done = nowIso(); return st; }).catch(() => {});
    if (!out.waiting) out.done = true;
    return out;
  }
  function stlKey(x, k){ return 'stl|' + k + '|' + x.key + (/^pm/.test(k) ? '|' + x.assigneeEmail : ''); }
  async function speedToLead(src, t){
    if (off() || env('SPEED_TO_LEAD_OFF') === '1') return { sent: 0, off: true };
    src = src || {}; t = t == null ? now() : t;
    const st0 = loadState(await kvGet(KA));
    const list = speedCandidates(src.leads, src.items, src.tombs, st0.spam2Moved);
    /* the first run only takes note: leads already waiting when this was switched on are not e-mailed all at once.
       LEADWATCH: the same once more when the texts and the 48-hour step start (stlBoot2) — a lead already late then is on the 🚨 Leads at
       risk card, not texted to everyone at once */
    if (!st0.stlBoot || !st0.stlBoot2) {
      await kvCas(KA, v => { const st = loadState(v); if (st.stlBoot && st.stlBoot2) return undefined; list.forEach(x => speedKinds(x, t).forEach(k => { st.reminded[stlKey(x, k)] = nowIso(); })); st.stlBoot = st.stlBoot || nowIso(); st.stlBoot2 = nowIso(); return st; });
      return { first: true, sent: 0 };
    }
    /* LEADWATCH: the office's "👤 Assign a PM" To-Do closes once the lead has a PM (or is closed) */
    const asgOpen = Object.keys((st0.lwasg && typeof st0.lwasg === 'object') ? st0.lwasg : {});
    if (asgOpen.length) {
      const byKey = {}; arr(src.leads).forEach(l => { if (l && l.id) byKey[s(l.id)] = l; });
      const fin = asgOpen.filter(k => { const l = byKey[k]; return !l || LW().assignee(l) || LW().closed(l); });
      if (fin.length) { try { await require('./smsalert.js')._D.tasksDone(fin.map(k => 'LWASG_' + k), 'a PM was assigned'); } catch (e) {}
        await kvCas(KA, v => { const st = loadState(v); st.lwasg = st.lwasg || {}; fin.forEach(k => { delete st.lwasg[k]; }); return st; }).catch(() => {}); }
    }
    if (quiet(t)) return { sent: 0, quiet: true };
    const want = [];
    list.forEach(x => { const ks = speedKinds(x, t); if (ks.length) want.push({ x, kind: ks[0], all: ks }); });
    let mine = [];
    if (want.length) await kvCas(KA, v => {
      const st = loadState(v);
      mine = want.filter(w => { if (st.reminded[stlKey(w.x, w.kind)]) return false; w.all.forEach(k => { st.reminded[stlKey(w.x, k)] = nowIso(); }); return true; });
      return mine.length ? st : undefined;
    });
    const out = { sent: 0, failed: 0, list: [] };
    /* patch CLAIMSTRAIGHT (owner 12/24: few reminders for insurance PMs): the 4 h / 24 h "not contacted yet" is no text and no e-mail for the insurance positions — it is a line in their 7 AM list (insmorning.js) */
    let ppI = null; if (mine.some(w => /^pm/.test(w.kind))) { try { ppI = await require('./smsalert.js')._D.people(); } catch (e) { ppI = null; } }
    const insPm = x => { try { return require('./inspos.js').isInsurance(x.assigneeEmail, ppI); } catch (e) { return false; } };
    for (const w of mine) {
      if (/^pm/.test(w.kind) && insPm(w.x)) { out.list.push({ key: w.x.key, kind: w.kind, ok: true, inApp: true, to: [] }); continue; }
      const x = w.x, m = mailSpeed(x, w.kind);
      /* LEADWATCH (owner 11/19): the TEXT first — no PM 4 h / 24 h → the owners (Owner 1 / Owner 2, by role); not contacted 24 h after it was
         assigned → the PM; 48 h → the owners. The e-mail as before (unassigned: the alert list; 4 h / 24 h: the PM; 48 h: the PM and the list),
         never to whoever got the text */
      /* LEADSADM (owner 12/9): "not assigned yet" is in the CRM only — one "👤 Assign this lead" To-Do for the Owners and the office (the
         Owners' badge counts it); no text, no e-mail, no push. The lead's own new-lead text already carried the assign choices. */
      if (w.kind === 'unasg' || w.kind === 'unasg24') {
        let todo = null; try { todo = await unasgTodo(x); } catch (e) { todo = { error: s(e && e.message) }; }
        const okT = !!(todo && todo.ok);
        out.list.push({ key: x.key, kind: w.kind, ok: okT, crmOnly: true }); if (okT) out.sent++; else out.failed++;
        await kvCas(KA, v => { const st = loadState(v); if (!okT) delete st.reminded[stlKey(x, w.kind)]; else { st.lwasg = st.lwasg || {}; st.lwasg[x.key] = st.lwasg[x.key] || nowIso(); } return st; }).catch(() => {});
        continue;
      }
      let cell = null; if (w.kind !== 'pm4') { try { cell = await require('./smsalert.js').speedText(w.kind, x); } catch (e) { cell = { error: s(e && e.message) }; } }
      const tx = cell && Array.isArray(cell.to) ? cell.to : [];
      const spk = { kind: 'resi', assigned: [x.assigneeEmail].filter(Boolean) };   /* NOTIFYPROF */
      /* OWNWEEK (owner 12/9): no PM 4 h / 24 h → an Office To-Do only (speedText) — no e-mail to the alert list, no text to anyone */
      const asgOnly = /^unasg/.test(w.kind);
      const r = asgOnly ? { ok: false, to: [], crmOnly: true } : w.kind === 'pm4' || w.kind === 'pm24' ? await deliver(m, null, [x.assigneeEmail], tx, spk) : w.kind === 'pm48' ? await deliver(m, [x.assigneeEmail], null, tx, spk) : await deliver(m, null, null, tx, spk);
      if (cell) r.cell = cell;
      const okAny = r.ok || !!(cell && (cell.sent || (cell.skipped && cell.skipped.held) || (cell.todo && cell.todo.ok)));
      out.list.push({ key: x.key, kind: w.kind, ok: okAny, why: r.why || '', to: r.to, texted: tx });
      if (okAny) out.sent++; else out.failed++;
      await kvCas(KA, v => {
        const st = loadState(v);
        if (!okAny) delete st.reminded[stlKey(x, w.kind)];
        if (/^unasg/.test(w.kind) && cell && cell.todo && cell.todo.ok) { st.lwasg = st.lwasg || {}; st.lwasg[x.key] = nowIso(); }   /* LEADWATCH: the office To-Do to close later */   /* the next run tries again */
        st.last = { at: nowIso(), kind: 'speed-' + w.kind, n: 1, ok: r.ok, why: r.why || '', to: r.to.length, pushed: r.pushed || 0 };
        return st;
      }).catch(() => {});
    }
    return out;
  }

  /* ── RoofScout → GrayCo lead: new rs_leads rows since the last look ───────── */
  async function sweepRoofScout(){
    if (off()) return { sent: 0, off: true };
    const st = loadState(await kvGet(KA));
    if (!st.rsSince) { await kvCas(KA, v => { const c = loadState(v); if (!c.rsSince) c.rsSince = nowIso(); return c; }); return { first: true, sent: 0 }; }
    let rows = [];
    try {
      const r = await sb('rs_leads?select=id,data,created_at&created_at=gt.' + encodeURIComponent(st.rsSince) + '&order=created_at.asc&limit=200');
      if (!r.ok) return { sent: 0, why: 'rs_leads answered ' + r.status };
      rows = arr(await r.json());
    } catch (e) { return { sent: 0, why: 'rs_leads unreachable' }; }
    if (!rows.length) return { sent: 0 };
    const last = rows.map(x => s(x.created_at)).sort().pop();
    const list = rows.filter(x => { const dd = (x && x.data) || {}; return x && x.id && !(dd.demo === true || /^DEMO\s/.test(s(dd.name)) || dd.doNotContact === true || dd.dnc === true); })
      .map(x => { const dd = x.data || {}; const cs = /,\s*([^,]+),\s*([A-Z]{2})\b/.exec(s(dd.address)) || [];
        return { id: 'rs:' + x.id, key: 'LEAD_RS_' + x.id, title: s(dd.name) || s(dd.address) || 'RoofScout lead', source: 'RoofScout', type: s(dd.kind) || 'roofing', bidDue: s(dd.bidDue),
          city: s(cs[1]), state: s(cs[2]), detail: [s(dd.address), dd.areaSqft ? Math.round(+dd.areaSqft).toLocaleString('en-US') + ' ft² roof' : '', dd.owner && dd.owner.company ? 'Owner ' + s(dd.owner.company) : ''].filter(Boolean).join(' · '),
          link: site() + '/roofscout/#lead=' + encodeURIComponent(x.id) }; });
    await kvCas(KA, v => { const c = loadState(v); if (!c.rsSince || last > c.rsSince) c.rsSince = last; return c; });
    /* a scan that saved many at once is one message, not a flood */
    return notifyNew(list, { source: 'RoofScout', group: list.length > 3 });
  }

  async function state(){
    const st = loadState(await kvGet(KA));
    return { mode: 'instant', retrying: st.retry.length, reminders: Object.keys(st.reminded).length, last: st.last || null, remindMinutes: [REMIND_EARLY, REMIND_LATE], todayAt: TODAY_AT };
  }

  return { deliver /* patch SENDPM: the office's 📤 Send to PM e-mail (per the person's 🔔 settings) */, _emergency: emergency, mitigationList, emergencyList, notifyNew, notifySooner, _mailSooner: mailSooner, notifyAssigned, sweepAssigned, nag, retry, remind, sweepRoofScout, speedToLead, resultsAsk, resultsWanted, gcWanted, kvAppendResult, subMove, salesMove /* patch SPAM2 */, speedKinds, speedCandidates, contacted, inbound, recipients, adminRecipients, alertList, state, candidates, reminderKind, reminderKinds, closed, loadPeople, _mailNew: mailNew, _mailRemind: mailRemind, KA,
    /* LD2's name for "a new opportunity was stored": now one message per call (bid-inbox: one e-mail) */
    enqueue: (items, o) => notifyNew(items, o) };
}
module.exports = { make, KA };
/* patch LOGOALL (owner 10/23: "should have our logo on it"): every customer / sub / GC e-mail this file sends
   straight to Resend gets the GrayCo shell (centered logo, office line, licenses). Internal @grayco-cs.com mail is untouched. */
try { require('./brand.js').installResend(); } catch (e) {}
