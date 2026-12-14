/* netlify/functions/_lib/subauto.js — patch SUBAUTO (owner approved 12/9): the sub autopilot for expiring documents.
   Subs and suppliers only (the CRM's sub / supplier records and the bid site's sub / supplier accounts), never a customer.

   WHAT COUNTS: a sub's insurance (COI), workers' comp, contractor license or W-9 with an expiry date, from
     · the CRM sub record (the truth once GrayCo approved it: insExp / coiExp, wcExp unless exempt, licenseExp, w9Exp — _lib/care11.js PAPERS),
     · the bid site's My Documents (sp_rows subdocs): for a bid-site account with no CRM record its own papers count; for a linked one a
       newer paper not yet approved means "uploaded, waiting for GrayCo" (as does a sub-portal paper event not filed yet), and a paper GrayCo
       denied (SUBDOCDENY) never counts.

   THE E-MAILS (sub_doc_expiry, group 'sub', effect A, ON by default): 30, 14, 3 and 0 days before the date, then once a week while it stays
   expired (52 weeks at most). Each step goes once (gc_kv gc_sub_doc_expiry.done, keyed sub | paper | date | step). It stops as soon as a newer
   paper is approved (the date moves out of the window); while a new upload waits for GrayCo nothing is sent. ONE e-mail per sub per day at
   most (every paper due that day in it; a paper reminder from the older coi_requests run that day counts too), Monday–Friday 8 AM–5 PM
   Central only. English, or Spanish when the sub's language is Spanish. The link opens the bid site's My Documents on that paper.
   Sends are tagged 'subdoc' (custquiet.run): data-entry mode treats them as sub papers, not customer sends (_lib/pause.js PASS_TAGS) — the
   same rule as a denied COI. The ⚡ Automations switch holds them ("held: would have done N").

   STAFF: nothing is texted to staff. The run log is kept per sub (gc_sub_doc_expiry.log) for the CRM's line on the sub record
   ("Expiry reminders sent: …"). A sub on an active job whose COI has expired → one in-CRM To-Do for the job's PM and the office
   (id SUBAUTO_COI_<sub>_<job>), ticked off by itself once a current COI is on file or the sub is off the job.

   banner(sub, docs, pend, t) → the bid site's banner items (subportal.js action 'doc-expiry').

   patch SUBREVIEW (owner 12/14) — THE ONE expiry-reminder system (the older coi_requests run in care11-scheduled.js and the CRM page's
   own "insurance expiring" e-mail drafts are switched off):
     · 30 and 14 days before → a notice in the sub's portal only (the bid site's banner + the GrayCo Portal's notice), no e-mail;
     · 7 days before and on the day → an e-mail AND a text (the text only when Twilio is set up on Netlify; STOP honoured);
     · then once a week while it stays expired.
   Quiet hours: e-mails only Monday–Friday 8 AM–5 PM Central (this run); texts never in the 6 PM – 7 AM quiet hours (subnotify holds them
   for 7 AM). Each step once; an upload waiting for GrayCo stops it; one e-mail per sub per day. */
'use strict';
const KEY = 'gc_sub_doc_expiry';
const AUTO_KEY = 'sub_doc_expiry';
const STEP_DAYS = [30, 14, 7, 0];   /* patch SUBREVIEW: 30 / 14 portal · 7 / 0 e-mail + text · weekly after */
const PORTAL_STEPS = { d30: 1, d14: 1 };
const MAX_WEEKS = 52;
const PAPERS = [
  { k: 'coi', type: 'insurance_general', en: 'insurance', es: 'seguro', tag: 'COI' },
  { k: 'wc', type: 'insurance_workers_comp', en: 'workers’ comp insurance', es: 'seguro de compensación al trabajador', tag: 'WC' },
  { k: 'license', type: 'license', en: 'contractor license', es: 'licencia de contratista', tag: 'License' },
  { k: 'w9', type: 'w9', en: 'W-9', es: 'W-9', tag: 'W-9' }
];
const BY_TYPE = {}; PAPERS.forEach(function(p){ BY_TYPE[p.type] = p; });

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function ymd(v){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); return m ? m[0] : ''; }
function env(k){ return s(process.env[k]); }
function todayCentral(t){ return new Date(t == null ? Date.now() : t).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); }
function daysUntil(day, t){ return Math.round((Date.parse(day + 'T12:00:00Z') - Date.parse(todayCentral(t) + 'T12:00:00Z')) / 864e5); }
function bidsBase(){ const v = env('BIDS_URL').replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : 'https://bids.grayco-cs.com'; }
function niceDay(d, es){ try { return new Date(ymd(d) + 'T12:00:00Z').toLocaleDateString(es ? 'es-US' : 'en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); } catch (e) { return ymd(d); } }

/* Monday–Friday, 8:00 AM to 5:00 PM Central */
function businessHours(t){
  const d = new Date(t == null ? Date.now() : t);
  const wd = d.toLocaleDateString('en-US', { timeZone: 'America/Chicago', weekday: 'short' });
  const h = +d.toLocaleString('en-US', { timeZone: 'America/Chicago', hour: '2-digit', hour12: false }) % 24;
  return wd !== 'Sat' && wd !== 'Sun' && h >= 8 && h < 17;
}
/* the step for a date `days` away: d30 / d14 / d7 / d0, then w1, w2 … once a week after it ran out; null = nothing due */
function stepOf(days){
  if (days == null || !isFinite(days) || days > 30) return null;
  if (days > 14) return 'd30';
  if (days > 7) return 'd14';
  if (days > 0) return 'd7';
  if (days === 0) return 'd0';
  const w = Math.floor(-days / 7);
  if (w === 0) return 'd0';
  return w > MAX_WEEKS ? null : 'w' + w;
}
function stepLabel(st){ return st === 'd30' ? '30 days before (portal)' : st === 'd14' ? '14 days before (portal)' : st === 'd7' ? '7 days before' : st === 'd3' ? '3 days before' : st === 'd0' ? 'on the day' : /^w\d+$/.test(st) ? 'expired, week ' + st.slice(1) : st; }

/* ── who: CRM subs / suppliers, and bid-site sub / supplier accounts with no CRM record ── */
function isSupplier(v){ return /supplier|material/i.test(s(v && v.cat) + ' ' + s(v && v.type)) || (v && v.isSupplier === true); }
function isTrade(v){ return !!(v && (v.isSub === true || /^sub/i.test(s(v.cat)) || /subcontract/i.test(s(v.cat) + ' ' + s(v.type)) || isSupplier(v))) && !/customer|client|homeowner/i.test(s(v.cat) + ' ' + s(v.type)) && v.isCustomer !== true; }
function gone(v, merges){ return !v || v.deleted === true || v.archived === true || v.active === false || v.inactive === true || !!s(v.mergedInto) || v.merged === true || !!(merges && merges[s(v.id)]); }
function care(){ return require('./care11.js'); }
function crmExp(v, k){ const P = care().PAPERS.find(function(p){ return p.k === k; }); return P ? ymd(P.exp(v)) : ''; }
/* a paper's state for one sub: { paper, type, exp (approved), days, pending (date of a newer upload waiting for GrayCo) } */
function papersOf(crm, docs, pend, t){
  const now = t == null ? Date.now() : t, out = [];
  PAPERS.forEach(function(P){
    const mine = arr(docs).filter(function(d){ return d.type === P.type && !d.rejected && ymd(d.expirationDate); });
    let exp = crm ? crmExp(crm, P.k) : '';
    if (!crm) mine.forEach(function(d){ const e = ymd(d.expirationDate); if (e > exp) exp = e; });
    if (!exp) return;
    let pending = '';
    if (crm) mine.forEach(function(d){ const e = ymd(d.expirationDate), up = Date.parse(s(d.uploadedAt || d.at)); if (e > exp && (!isFinite(up) || now - up < 45 * 864e5) && e > pending) pending = e; });   /* uploaded, not approved yet (45 days at most) */
    if (pend && pend[P.k]) pending = pending || ymd(pend[P.k]) || exp;
    out.push({ paper: P.k, type: P.type, tag: P.tag, exp: exp, days: daysUntil(exp, now), pending: pending });
  });
  return out;
}
/* the bid site's banner for a signed-in sub: every paper that runs out within 30 days or has run out, until a newer one is approved */
function banner(crm, docs, pend, t){
  return papersOf(crm, docs, pend, t).filter(function(p){ return p.days <= 30; }).map(function(p){
    return { paper: p.paper, type: p.type, exp: p.exp, days: p.days, state: p.pending ? 'pending' : p.days < 0 ? 'expired' : 'expiring', pending: p.pending || undefined };
  });
}

/* ── the e-mail ── */
const W = {
  en: { subj: function(x){ const i = x.items[0], late = i.days < 0; return 'GrayCo: your ' + i.label + (late ? ' expired on ' : ' expires on ') + niceDay(i.exp, false) + (x.items.length > 1 ? ' (+' + (x.items.length - 1) + ' more)' : '') + ' — upload the new one'; },
    hi: function(n){ return 'Hi ' + (n || 'there') + ','; }, line: function(i){ return 'Your ' + i.label + (i.days < 0 ? ' expired on ' : ' expires on ') + niceDay(i.exp, false) + '.'; },
    why: 'To keep bidding and working with GrayCo, upload the new one on the bid portal. It goes straight to your GrayCo file.',
    btn: 'Upload the new one', foot: 'Questions? Call GrayCo at 901-585-0944.' },
  es: { subj: function(x){ const i = x.items[0], late = i.days < 0; return 'GrayCo: su ' + i.label + (late ? ' venció el ' : ' vence el ') + niceDay(i.exp, true) + (x.items.length > 1 ? ' (+' + (x.items.length - 1) + ' más)' : '') + ' — suba el nuevo'; },
    hi: function(n){ return 'Hola' + (n ? ' ' + n : '') + ','; }, line: function(i){ return 'Su ' + i.label + (i.days < 0 ? ' venció el ' : ' vence el ') + niceDay(i.exp, true) + '.'; },
    why: 'Para seguir licitando y trabajando con GrayCo, suba el nuevo en el portal de licitaciones. Llega directo a su archivo en GrayCo.',
    btn: 'Subir el nuevo', foot: '¿Preguntas? Llame a GrayCo al 901-585-0944.' }
};
function linkFor(type){ return bidsBase() + '/?go=docs&paper=' + encodeURIComponent(type || 'insurance_general'); }
function mail(x){
  const T = W[x.lang === 'es' ? 'es' : 'en'], link = linkFor(x.items[0].type);
  const logo = (env('LOGO_BASE_URL') || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/grayco-logo-wide.jpg';
  const html = '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1f2937">' +
    '<div style="background:#ffffff;padding:16px 20px 12px;text-align:center;border:1px solid #E5E7EB;border-bottom:4px solid #D4A017;border-radius:12px 12px 0 0">' +
    '<img src="' + esc(logo) + '" alt="GrayCo Construction Services" width="200" style="display:block;margin:0 auto;border:0;max-width:200px;height:auto"></div>' +
    '<div style="background:#ffffff;border:1px solid #E5E7EB;border-top:none;padding:20px;border-radius:0 0 12px 12px">' +
    '<p style="font-size:15px;line-height:1.5;margin:0 0 10px">' + esc(T.hi(x.name)) + '</p>' +
    x.items.map(function(i){ return '<p style="font-size:15px;line-height:1.5;margin:0 0 8px;font-weight:bold">' + esc(T.line(i)) + '</p>'; }).join('') +
    '<p style="font-size:15px;line-height:1.5;margin:10px 0 0">' + esc(T.why) + '</p>' +
    '<p style="text-align:center;margin:22px 0"><a href="' + esc(link) + '" style="background:#D4A017;color:#1f2937;font-weight:bold;text-decoration:none;padding:13px 22px;border-radius:10px;display:inline-block">' + esc(T.btn) + '</a></p>' +
    '<p style="font-size:13px;color:#6B7280;margin:0">' + esc(T.foot) + '</p></div></div>';
  return { subject: T.subj(x), html: html, link: link };
}

/* the subs to look at: [{ key, subId, bidId, name, email, lang, crm, docs, supplier }] */
function people(data, bidUsers, subdocs, crmSubOf, merges){
  const out = [], seenCrm = {}, byCrm = {};
  arr(bidUsers).forEach(function(u){
    if (u.role !== 'sub' && u.role !== 'supplier') return;
    if (u.signinDisabled === true || u.approved === false && u.role === 'sub' && !s(u.crmSubId)) return;
    let c = null; try { c = crmSubOf ? crmSubOf(data, u) : null; } catch (e) { c = null; }
    if (c && isTrade(c) && !gone(c, merges)) { byCrm[s(c.id)] = byCrm[s(c.id)] || u; return; }
    if (c) return;   /* linked to a CRM record that is gone / not a sub → nothing */
    out.push({ key: 'bid:' + s(u.id), subId: '', bidId: s(u.id), name: s(u.company || u.name), email: low(u.email), lang: u.lang === 'es' ? 'es' : 'en', crm: null, docs: arr(subdocs[s(u.id)]), supplier: u.role === 'supplier' });
  });
  arr(data.vendors).concat(arr(data.subs)).forEach(function(v){
    if (!isTrade(v) || gone(v, merges) || seenCrm[s(v.id)] || !s(v.id)) return;
    seenCrm[s(v.id)] = 1;
    const u = byCrm[s(v.id)] || null;
    out.push({ key: s(v.id), subId: s(v.id), bidId: s(u && u.id), name: s(v.company || v.name || v.contact), email: okEmail(v.email) ? low(v.email) : low(u && u.email), phone: s(v.cell || v.mobile || v.phone || (u && u.phone)),
      lang: v.lang === 'es' || (u && u.lang === 'es') ? 'es' : 'en', crm: v, docs: u ? arr(subdocs[s(u.id)]) : [], supplier: isSupplier(v) });
  });
  return out;
}
/* who gets an e-mail now: [{ key, subId, name, email, lang, items: [{ paper, type, label, exp, days, step, dkey }] }] */
function due(list, state, pend, t, otherToday){
  state = obj(state); const done = obj(state.done), last = obj(state.lastMail), today = todayCentral(t), out = [];
  list.forEach(function(x){
    if (!okEmail(x.email)) return;
    if (last[x.key] === today || (otherToday && (otherToday[x.key] || (x.subId && otherToday[x.subId])))) return;   /* one e-mail per sub per day */
    const items = [];
    papersOf(x.crm, x.docs, pend && pend[x.subId], t).forEach(function(p){
      if (p.pending) return;   /* a new paper waits for GrayCo — nothing to ask */
      const st = stepOf(p.days); if (!st) return;
      const dkey = x.key + '|' + p.paper + '|' + p.exp + '|' + st;
      if (done[dkey]) return;
      const P = PAPERS.find(function(q){ return q.k === p.paper; });
      items.push({ paper: p.paper, type: p.type, label: x.lang === 'es' ? P.es : P.en, exp: p.exp, days: p.days, step: st, dkey: dkey });
    });
    if (items.length) out.push({ key: x.key, subId: x.subId, bidId: x.bidId, name: x.name, email: x.email, phone: s(x.phone), lang: x.lang, items: items.sort(function(a, b){ return a.days - b.days; }) });
  });
  return out;
}

/* ── the PM / office To-Do for an expired COI on an active job ── */
function activeJob(p){ return !!p && p.deleted !== true && !/complete|closed|lost|cancel|dead|archived|lead|bidding|estimat|prospect/i.test(s(p.status)); }
function onJob(p, sub){
  const id = s(sub.id), n = low(sub.company || sub.name);
  return arr(p.subs).some(function(r){
    if (r.deleted === true || /^(removed|declined|cancel|done|complete)/i.test(s(r.status))) return false;
    return (id && (s(r.subId) === id || s(r.vendorId) === id)) || (n && (low(r.name) === n || low(r.sub) === n || low(r.company) === n));
  });
}
function staffOf(data, p){
  const users = arr(data.users).filter(function(u){ return u.active !== false && okEmail(u.email); });
  const pmN = low(p.pm || p.projectManager || p.pmName), pmE = low(p.pmEmail);
  const pm = users.filter(function(u){ return (pmE && low(u.email) === pmE) || (pmN && low(u.name) === pmN); })[0] || null;
  const office = users.filter(function(u){ return /office/i.test(s(u.role)); });
  const all = (pm ? [pm] : []).concat(office.filter(function(u){ return !pm || low(u.email) !== low(pm.email); }));
  return { emails: all.map(function(u){ return low(u.email); }), names: all.map(function(u){ return s(u.name) || low(u.email); }) };
}
function coiTodos(data, list, pend, t){
  const out = [];
  list.forEach(function(x){
    if (!x.crm) return;
    const coi = papersOf(x.crm, x.docs, pend && pend[x.subId], t).find(function(p){ return p.paper === 'coi'; });
    if (!coi || coi.days >= 0) return;
    arr(data.projects).forEach(function(p){
      if (!activeJob(p) || !onJob(p, x.crm)) return;
      const who = staffOf(data, p), title = s(p.name || p.title) || 'a job';
      out.push({ id: 'SUBAUTO_COI_' + x.subId + '_' + s(p.id), kind: 'sub_coi_expired', label: '🛡 COI expired: ' + x.name + ' — on ' + title, prio: 'high',
        note: x.name + '’s insurance (COI) expired on ' + coi.exp + ' and they are on ' + title + '. Get a current COI before they work or are paid.' + (coi.pending ? ' A new one was uploaded — confirm it in ✅ Approvals.' : ' The sub is reminded by e-mail.') + ' This ticks itself off when a current COI is on file.',
        assignees: who.emails, assignee: who.names.join(', '), shared: who.emails.length !== 1, personal: who.emails.length === 1, go: { pid: s(p.id) }, subId: x.subId, pid: s(p.id), addedBy: 'Sub autopilot' });
    });
  });
  return out;
}

/* ── the run (scheduled; deps for tests) ── */
function L(){ return require('../bid-inbox.js')._lib; }
function core(){ return require('../portal.js')._core; }
function HUB(){ return require('../subportal.js')._hub; }
function subdoc(fn){ try { return require('./custquiet.js').run('subdoc', fn); } catch (e) { return fn(); } }
function defaults(){
  return {
    now: function(){ return Date.now(); },
    crm: async function(){ const PA = require('../portal-access.js')._acct; const d = await PA.crmData(true); let m = {}; try { m = obj((await core().kvRead(['gc_sub_merges'])).gc_sub_merges); } catch (e) {} return { data: d, merges: m }; },
    crmSubOf: function(data, u){ return require('../portal-access.js')._acct.crmSubOf(data, u); },
    bidUsers: async function(){ return (await HUB().listRows([HUB().eq('collection', 'users')])).map(function(r){ return r.data || {}; }); },
    subdocs: async function(){ const o = {}; (await HUB().listRows([HUB().eq('collection', 'subdocs')])).forEach(function(r){ o[s(r.id)] = arr(r.data && r.data.items); }); return o; },
    pending: async function(ids){
      if (!ids.length) return {};
      const r = await L().sb('gc_sub_event?select=sub_id,data&kind=eq.paper&applied_at=is.null&sub_id=in.(' + ids.map(function(x){ return '"' + String(x).replace(/"/g, '') + '"'; }).join(',') + ')');
      const out = {}; if (!r.ok) return out;
      (await r.json() || []).forEach(function(e){ const k = s(e && e.data && e.data.paper); if (k) { out[s(e.sub_id)] = out[s(e.sub_id)] || {}; out[s(e.sub_id)][k] = ymd(e.data.exp) || 'yes'; } });
      return out;
    },
    state: async function(){ return L().kvGet(KEY); },
    cas: function(fn){ return L().kvCas(KEY, fn); },
    coiToday: async function(t){   /* the older coi_requests run's sends today (one message per sub per day across both) */
      const st = obj(await L().kvGet('gc_coi_req_state')), d = todayCentral(t), o = {};
      Object.keys(obj(st.done)).forEach(function(k){ const x = st.done[k]; if (x && todayCentral(Date.parse(x.at)) === d) o[k.split('|')[0]] = 1; });
      return o;
    },
    send: async function(to, subject, html){ return HUB().sendMail(to, subject, html); },
    gate: function(n){ return require('./subnotify.js').send(n); },   /* patch SUBQUIET */
    isOn: function(k){ return require('./automations.js').isOn(k); },
    held: function(k, n, sample){ return require('./automations.js').held(k, n, sample); },
    todos: async function(items, keepIds, subIds){
      const at = new Date().toISOString(); let added = 0, closed = 0;
      await core().kvListUpdate('gc_office_tasks', function(l){
        added = 0; closed = 0;
        items.forEach(function(it){ if (!l.some(function(x){ return x && s(x.id) === it.id; })) { l.push(Object.assign({ addedAt: at, updatedAt: at, done: false }, it)); added++; } });
        l.forEach(function(x){ const m = x && !x.done && /^SUBAUTO_COI_/.test(s(x.id)) ? s(x.id) : ''; if (m && !keepIds[m] && subIds[s(x.subId)]) { x.done = true; x.doneAt = at; x.autoDone = true; x.doneNote = 'A current COI is on file, or the sub is off the job.'; x.updatedAt = at; closed++; } });
        return added || closed ? { list: l } : null;
      });
      return { added: added, closed: closed };
    }
  };
}
async function run(deps){
  const D = Object.assign(defaults(), deps || {}), t = D.now(), out = { at: new Date(t).toISOString(), due: 0, sent: 0, failed: 0, held: 0, todos: null };
  const C = await D.crm(), data = obj(C.data), mm = obj(obj(C.merges).merges), merges = {};
  Object.keys(mm).forEach(function(k){ if (mm[k] && !mm[k].undone) merges[k] = 1; });
  const list = people(data, await D.bidUsers().catch(function(){ return []; }), await D.subdocs().catch(function(){ return {}; }), D.crmSubOf, merges);
  const pend = await D.pending(list.filter(function(x){ return x.subId; }).map(function(x){ return x.subId; })).catch(function(){ return {}; });
  /* 1. staff: the PM / office To-Do (records only — never a text) */
  try {
    const items = coiTodos(data, list, pend, t), keep = {}, subIds = {};
    items.forEach(function(i){ keep[i.id] = 1; }); list.forEach(function(x){ if (x.subId) subIds[x.subId] = 1; });
    out.todos = await D.todos(items, keep, subIds);
  } catch (e) { out.todos = { error: s(e && e.message) }; }
  /* 2. the sub e-mails */
  if (!businessHours(t)) { out.outside = true; return out; }
  const st = obj(await D.state().catch(function(){ return {}; }));
  let other = {}; try { other = obj(await D.coiToday(t)); } catch (e) { other = {}; }
  const list2 = due(list, st, pend, t, other); out.due = list2.length;
  if (!list2.length) return out;
  if (!(await D.isOn(AUTO_KEY))) { await D.held(AUTO_KEY, list2.length, list2.map(function(x){ return x.name + ': ' + x.items.map(function(i){ return PAPERS.find(function(p){ return p.k === i.paper; }).tag + ' ' + i.exp; }).join(', '); })); out.held = list2.length; return out; }
  const today = todayCentral(t), done = {}, lastMail = {}, log = {};
  for (const x of list2) {
    const m = mail(x);
    /* patch SUBQUIET: through the sub-notice gate — the bid site's banner already says it (portal); the e-mail only once a paper has
       actually run out (paper_expired, urgent); "expiring in N days" stays portal-only. Either way the step is done. */
    const minDays = Math.min.apply(null, x.items.map(function(i){ return i.days; }));
    /* patch SUBREVIEW: 30 / 14 days → portal only; 7 days, the day and weekly after → e-mail + text (text only with Twilio set up) */
    const loud = x.items.some(function(i){ return !PORTAL_STEPS[i.step]; });
    const txt = loud && twilioOn() ? textOf(x) : '';
    let g = null; try { g = await D.gate({ kind: loud ? 'paper_expired' : 'paper_expiring', ctx: { days: loud ? Math.min(minDays, 7) : minDays }, to: x.email, phone: txt ? x.phone : '', text: txt, subject: m.subject, html: m.html, link: m.link, portalDone: true, subId: x.subId, userId: x.bidId, lang: x.lang,
      ref: 'subauto|' + x.items.map(function(i){ return i.dkey; }).join(','), send: function(to, sj, h){ return subdoc(function(){ return D.send(to, sj, h); }); } }); } catch (e) { g = null; }
    if (!g || !require('./subnotify.js').handled(g)) { out.failed++; continue; }
    if (g.mail === 'sent') out.sent++; else if (g.mail === 'queued') out.queued = (out.queued || 0) + 1; else out.portalOnly = (out.portalOnly || 0) + 1;
    const at = new Date(t).toISOString();
    if (g.mail === 'sent' || g.mail === 'queued') lastMail[x.key] = today;
    x.items.forEach(function(i){ done[i.dkey] = { at: at, paper: i.paper, exp: i.exp, step: i.step }; });
    log[x.key] = { at: at, to: x.email.replace(/^(.).*@/, '$1…@'), lang: x.lang, how: g.mail === 'sent' ? 'e-mail' : g.mail === 'queued' ? 'e-mail (morning)' : 'portal', papers: x.items.map(function(i){ return { paper: i.paper, exp: i.exp, step: i.step }; }) };
  }
  if (Object.keys(done).length) {
    await D.cas(function(v){
      const y = obj(v); y.done = Object.assign(obj(y.done), done); y.lastMail = Object.assign(obj(y.lastMail), lastMail); y.log = obj(y.log);
      Object.keys(log).forEach(function(k){ y.log[k] = arr(y.log[k]).concat([log[k]]).slice(-12); });
      const cut = new Date(t - 400 * 864e5).toISOString(); Object.keys(y.done).forEach(function(k){ if (s(y.done[k] && y.done[k].at) < cut) delete y.done[k]; });
      Object.keys(y.lastMail).forEach(function(k){ if (y.lastMail[k] < todayCentral(t - 30 * 864e5)) delete y.lastMail[k]; });
      y.last = new Date(t).toISOString(); return y;
    });
  }
  return out;
}
/* patch SUBREVIEW: texts only when Twilio is set up (the keys stay in Netlify's settings — only their presence is checked) */
function twilioOn(){ return !!(env('TWILIO_ACCOUNT_SID') && env('TWILIO_AUTH_TOKEN')); }
function textOf(x){
  const i = x.items[0], es = x.lang === 'es', late = i.days < 0;
  return (es ? 'GrayCo: su ' + i.label + (late ? ' venció el ' : ' vence el ') + niceDay(i.exp, true) + '. Suba el nuevo: ' : 'GrayCo: your ' + i.label + (late ? ' expired on ' : ' expires on ') + niceDay(i.exp, false) + '. Upload the new one: ') + linkFor(i.type) + (es ? ' Responda STOP para no recibir textos.' : ' Reply STOP to opt out.');
}
/* the bid site: the signed-in sub's own banner items (deps from subportal.js) */
async function forBidSite(who, deps){
  if (!who || who.isAdmin || !who.isSub || !who.profile) return { ok: true, items: [] };
  const P = who.profile;
  let crm = null; try { crm = P.role === 'sub' ? deps.crmSubOf(await deps.crmData(), P) : null; } catch (e) { crm = null; }
  let docs = []; try { const r = await deps.getRow('subdocs', P.id); docs = arr(r && r.data && r.data.items); } catch (e) { docs = []; }
  let pend = {}; try { pend = crm && deps.pending ? obj((await deps.pending([s(crm.id)]))[s(crm.id)]) : {}; } catch (e) { pend = {}; }
  return { ok: true, items: banner(crm, docs, pend, deps.now ? deps.now() : Date.now()) };
}
module.exports = { KEY, AUTO_KEY, PAPERS, STEP_DAYS, PORTAL_STEPS, twilioOn, textOf, stepOf, stepLabel, businessHours, papersOf, banner, people, due, mail, linkFor, coiTodos, activeJob, onJob, run, forBidSite, todayCentral, daysUntil, isTrade };
