/* ============================================================================
   GrayCo — THE EMERGENCY CHAIN OF COMMAND (patch PMTEXTONLY, owner 12/18).   netlify/functions/_lib/emergladder.js

   THE GATE — canStartEmergency(lead, ctx) is the ONLY way in (owner: "we cannot call it emergencies for no reason and piss my employees
   off for some jobs that aren't real — that cannot even happen one time"). A lead starts the chain only when ONE of these holds:
     (a) TPA: it came from an APPROVED TPA (the admin-managed list, gc_kv "gc_emerg_cfg".tpas = [{ name, domains: [...], portals: [...] }];
         empty by default) AND the sender is verified (the From domain equals a listed domain exactly — never a free-mail domain, never a
         look-alike; a Reply-To, when there is one, has the same domain; no failed SPF / DKIM / DMARC on record) — or it arrived through a
         listed portal host — AND the TPA's own STRUCTURED emergency / priority field says emergency (tpaPriority / tpaFields.priority …;
         never a word in the free text). Anything missing or unsure → no.
     (b) VERIFIED: a person with the Office, Admin or Mitigation Manager ROLE tapped "✅ Verified emergency" on the lead with a one-line note
         of what they confirmed with the customer (lead.emergVerified { email, name, role, note, at } — bid-inbox ?emerg=1 checks the role
         and the note; logged on the lead).
     (c) LSA SCREENED (⚙ "LSA emergency screening", gc_kv "gc_emerg_cfg".lsaScreen, default OFF): a Google LSA call whose recording's
         TRANSCRIPT a server-side classifier screened as an emergency with HIGH confidence under strict rules — damage happening NOW (active
         water / flooding / burst pipe / sewage backup / fire or smoke damage / roof open to the weather), the caller is at or responsible
         for the property, they want service now — AND the call came after hours (7 PM–7 AM Central or a weekend; decided here, not by the
         classifier). Not: "had a leak last week", price shopping, mold inspection, insurance questions, "it's urgent" with no active damage,
         anything ambiguous. The lead keeps { emergency, confidence, reason, quote } (lead.emergScreen).
     (d) PROPERTY MANAGER (patch PMCARE, owner 12/22: "if they have an emergency we get the emergency text"): a signed-in property manager
         tapped the 🚨 Emergency button in the portal (lead.emergPortal, written only by _lib/portalreq.js). The word "emergency" in an
         ordinary portal request is still not enough. The property's own maintenance person saying "on my way" (lead.emergHandled) stops it.
   Never: keywords, LSA calls that were not screened, ads, web / contact forms, ordinary customer-portal requests, inbound texts. Those only get the CRM badge
   "⚠ Possible emergency — verify" (possible()); the normal lead rules apply.

   ONE CHAIN OF COMMAND (owner: "admin doesn't want to answer these — we want to make everyone answer them in chains of command"), every
   vetted emergency, day and night — EMERG_CHAINS, by ROLE (never a name):
     1. Mitigation Manager → 2. Lead Insurance PM → 3. Foreman → 4. Admin (Owner 1 / Owner 2 in parallel — the last resort) →
     5. FINAL ROUND, all at once: everyone in 1–3 who did not answer + everyone marked ON CALL (⚙ Team roles → On call, gc_kv
        "gc_emerg_oncall") — a text and ONE call each, no wait. It fires when an Admin acknowledges ("GrayCo EMERGENCY — admin <first> is
        handling <lead> …"; the call: "GrayCo emergency, the owner is handling it, check your texts. Press 1 to confirm.") or when Admin's
        sequence ends unanswered ("GrayCo EMERGENCY — NOBODY has answered yet: …"; the call offers 1 connect / 2 details). Who confirmed is
        logged on the lead's timeline. It never escalates further.
     An empty role is skipped; nobody in 1–3 → Admin directly. An acknowledgement from 1–3 stops it (no Admin, no final round). The office
     gets an FYI text at the start during the day only (7 AM–6:59 PM Central); the office is not a step.
   EACH PERSON (steps 1–4): the text "GrayCo EMERGENCY: <lead name> · water|fire… · Reply anything for the number, or open: <link>" (no
     customer phone; an LSA-screened one says "LSA call screened as emergency", the one-line reason, the key quote and the ▶ recording
     link) → 2 minutes for a text back or a CRM 📞 Call / ✅ Accept → voice call #1 → not answered / not acknowledged (press 1 or 2) → voice
     call #2 at once (the status callback) → that fails too → the next step at once. Press 9 = pass. Voice not set up (TWILIO_ACCOUNT_SID /
     TWILIO_AUTH_TOKEN / TWILIO_FROM missing, or EMERG_VOICE=0) → after the 2 minutes "voice unavailable" is logged and the next step is
     texted. The 2-minute sweep (x10-scheduled), the 10-minute sweep and the Twilio status callbacks move it.
   THE CALL (emerg-voice.js, X-Twilio-Signature checked; only staff on this chain — signed token + the step record; ≤ 2 calls a person):
     "GrayCo emergency. Water damage lead, <first name | new customer>. Press 1 to be connected to the customer now. Press 2 to get the
     details by text. [Foreman: Press 3 to be connected to the owner.] Press 9 to pass." 1 → acknowledged ("via call"), <Dial> the
     customer (no digit is ever spoken); 2 → acknowledged, the number + CRM link by text; 3 (the Foreman) → acknowledged, bridged to the
     first owner-admin (by role) with a cell, Admin texted, logged "foreman escalated to admin"; a voicemail → hung up, nothing left on it.
   THE FOREMAN (or anyone on the chain) can bring Admin in: 3 on the call, "ADMIN" by text, 📞 Call admin on the emergency page.
   FALSE SCREEN: on an LSA-screened chain, "NOT" by text or ❌ Not a real emergency (the emergency page / the lead) stops it and counts a
   false screen (gc_kv "gc_emerg_stats" — Admin sees the rate). 🛑 Stop emergency (Admin only, the lead) ends any chain, logged.
   THE LINK is the person's own (HMAC-signed) emergency page: its script logs "seen" (a link preview runs no script); 📞 Call (acknowledged,
   dials), ✅ Accept (acknowledged, the lead is his), 📞 Call admin. ANY text back → acknowledged ("via text reply") + one answer with the
   numbers ("<lead name>: <phone> · CRM: <link>"). Nobody the chain did not text ever gets a number. It assigns nobody by itself. Every
   step is recorded (gc_kv "gc_emerg_ladder"); the lead's notes carry one 🚨 timeline line. Night texts go out despite the staff quiet
   hours. Leads older than 24 h (verified / screened: 24 h after that) are never started.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function d10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function uniq(l){ return arr(l).map(low).filter((e, i, a) => /@/.test(e) && a.indexOf(e) === i); }
function env(k){ return s(process.env[k]); }
const KEY = 'gc_emerg_ladder', ONCALL_KEY = 'gc_emerg_oncall', CFG_KEY = 'gc_emerg_cfg', STATS_KEY = 'gc_emerg_stats';
const MIN = 60e3, WAIT = 2 * MIN, MAX_AGE = 24 * 3600e3, KEEP_DAYS = 30, REPLY_MS = 12 * 3600e3, CALL_STALE = 3 * MIN;
/* THE chain of command (one list, every vetted emergency) + the final round */
const EMERG_CHAINS = ['mit', 'ins', 'foreman', 'admin'];
const EMERG_FINAL = { after: 'admin', who: ['unanswered', 'oncall'], text: true, calls: 1, wait: 0 };
const ROLE_LABEL = { mit: 'Mitigation Manager', ins: 'Lead Insurance PM', foreman: 'Foreman', admin: 'Admin', office: 'Office (FYI)', final: 'final round' };
const VERIFY_ROLES = ['admin', 'office', 'mitigation manager'];
function merged(l){ return Object.assign({}, obj(l && l.leadExtra), l || {}); }
function RA(){ try { return require('./roleassign.js'); } catch (e) { return null; } }
function PT(){ try { return require('./pmtextonly.js'); } catch (e) { return null; } }
const first = e => s(e).split('@')[0];

/* the time of day (Central): day 7:00–18:59 */
function hourOf(ms){ try { return parseInt(new Date(ms).toLocaleString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }), 10) % 24; } catch (e) { return new Date(ms).getUTCHours(); } }
function periodOf(ms){ const h = hourOf(ms); return h >= 7 && h < 19 ? 'day' : 'night'; }
function afterHours(ms){ if (!isFinite(ms)) return false; let wd = ''; try { wd = new Date(ms).toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short' }); } catch (e) { wd = ''; } return periodOf(ms) === 'night' || /^(Sat|Sun)/.test(wd); }
function voiceReady(){ return !!(env('TWILIO_ACCOUNT_SID') && env('TWILIO_AUTH_TOKEN') && env('TWILIO_FROM')) && !/^(0|false|off|no)$/i.test(env('EMERG_VOICE')); }

/* ── what kind of lead ── */
const DMG_FIELDS = ['damageType', 'damage', 'damageCategory', 'lossType', 'causeOfLoss', 'lossCause', 'category', 'claimType'];
const WATER_DMG = /water|flood|pipe|leak|sewage|sewer|plumb|moisture|overflow/i;
const WATER_WORDS = /\b(water|flood\w*|burst|pipes?|leak\w*|sewage|sewer|overflow\w*|drip\w*|soaked|backed up)\b/i;
const KINDS = [['fire', /fire|burn/i], ['smoke', /smoke|soot/i], ['storm', /storm|wind|hail|tornado|hurricane|tree/i], ['mold', /mou?ld/i]];
function dmgOf(l){ l = merged(l); for (const f of DMG_FIELDS) { const v = s(l[f]); if (v) return v; } return ''; }
function textOf(l){ l = merged(l); return [l.title, l.name, l.message, l.description, l.notesText, l.websiteForm, l.service, l.jobType, l.summary, l.lsaJob, obj(l.said).text].map(s).join(' \n '); }
function isWater(l){ const d = dmgOf(l); return d ? WATER_DMG.test(d) : WATER_WORDS.test(textOf(l)); }
function kindWord(l){ if (isWater(l)) return 'water'; const d = dmgOf(l), t = d || textOf(l); const k = KINDS.find(x => x[1].test(t)); return k ? k[0] : (d ? clip(low(d), 20) : 'emergency'); }
function isEmerg(l){ const m = merged(l); try { return !!require('./emergency.js').isEmergency(m); } catch (e) { return m.emergency === true; } }
function isLsa(l){ try { return !!require('./smsalert.js')._r.isLsaLead(l, l); } catch (e) { return /google\s*lsa|local\s*services/i.test(s(obj(l).source)); } }

/* ── THE GATE ── */
const FREE_MAIL = /^(gmail|googlemail|yahoo|ymail|rocketmail|hotmail|outlook|live|msn|aol|icloud|me|mac|proton|protonmail|pm|gmx|mail|zoho|yandex|comcast|att|sbcglobal|verizon|bellsouth|cox|charter|earthlink)\.[a-z.]+$/i;
/* a lead from a person / an ad / a form / the customer portal / a text is never a TPA lead, whatever it says */
const NOT_TPA = /\blsa\b|local services|google|facebook|\bfb\b|instagram|meta ads?|\bads?\b|angi|thumbtack|yelp|nextdoor|website|web ?form|contact form|missed call|phone call|voicemail|walk-?in|referral|customer portal|client portal|text message|\bsms\b|inbound text/i;
function addrOf(v){ const m = /<([^>]+)>/.exec(s(v)); return low(m ? m[1] : v); }
function domOf(v){ const a = addrOf(v), i = a.lastIndexOf('@'); return i > 0 ? a.slice(i + 1).replace(/[>\s].*$/, '') : ''; }
function hostOf(v){ v = low(v); if (!v) return ''; try { return new URL(/^https?:\/\//.test(v) ? v : 'https://' + v).hostname; } catch (e) { return ''; } }
function cleanTpas(l){ return arr(l).map(t => obj(t)).map(t => ({ name: clip(t.name, 80), domains: arr(t.domains).map(low).map(d => d.replace(/^@/, '')).filter(d => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d) && !FREE_MAIL.test(d)), portals: arr(t.portals).map(hostOf).filter(Boolean) })).filter(t => t.name && (t.domains.length || t.portals.length)); }
const TPA_EMERG = /^(emergency|emergent|emergency service|emergency services|emergency mitigation|e1|p1|priority 1|priority one|1 ?- ?emergency)$/i;
function tpaField(l){ l = merged(l); const f = Object.assign({}, obj(l.tpaFields), obj(obj(l.leadExtra).tpaFields));
  const vals = [l.tpaPriority, l.tpaEmergency, f.priority, f.emergency, f.severity, f.urgency, f.serviceLevel, f.lossSeverity];
  return vals.some(v => v === true || TPA_EMERG.test(s(v))); }
/* (a) → { ok, tpa, why } */
function tpaCheck(l, tpas){
  l = merged(l); const list = cleanTpas(tpas);
  if (!list.length) return { ok: false, why: 'no approved TPAs on the list' };
  if (l.lsa || l.lsaLead || s(l.lsaId) || s(l.lsaLeadId) || l.websiteLead || l.missedCall || l.portalLead || l.textLead || isLsa(l) || NOT_TPA.test([l.source, l.origin, l.channel, l.intakeChannel].map(s).join(' '))) return { ok: false, why: 'not a TPA source' };
  const auth = low([obj(l.mailAuth).spf, obj(l.mailAuth).dkim, obj(l.mailAuth).dmarc, l.spf, l.dkim, l.dmarc].map(s).join(' '));
  if (/fail|softfail|none|temperror|permerror/.test(auth)) return { ok: false, why: 'the sender did not pass mail checks' };
  const from = domOf(l.fromEmail || l.from || l.sender), rep = domOf(l.replyTo || l.reply_to), portal = hostOf(l.portalHost || l.viaPortal);
  let t = null, how = '';
  if (from) { if (FREE_MAIL.test(from)) return { ok: false, why: 'a free-mail sender' }; t = list.find(x => x.domains.indexOf(from) >= 0); how = 'mail'; if (t && rep && rep !== from) return { ok: false, why: 'From and Reply-To differ' }; }
  if (!t && portal) { t = list.find(x => x.portals.indexOf(portal) >= 0); how = 'portal'; }
  if (!t) return { ok: false, why: 'the sender is not an approved TPA (exact domain / portal)' };
  if (!tpaField(l)) return { ok: false, why: 'the TPA\'s own priority field does not say emergency' };
  return { ok: true, tpa: t.name, how };
}
function verifiedOf(l){ const v = obj(merged(l).emergVerified); return s(v.at) && /@/.test(s(v.email)) && VERIFY_ROLES.indexOf(low(v.role)) >= 0 && s(v.note).length >= 3 ? v : null; }
function screenOf(l){ const v = obj(merged(l).emergScreen); return v.emergency === true && low(v.confidence) === 'high' && v.afterHours === true && s(v.reason) ? v : null; }
function portalOf(l){ const v = obj(obj(l).emergPortal); return s(v.at) && /^PRQ-/.test(s(v.reqId)) && s(obj(merged(l).leadExtra).portalKind || merged(l).portalKind) === 'pm' ? v : null; }   /* patch PMCARE */
/* THE single gate. ctx = { tpas, lsaOn } (from gc_emerg_cfg) → { ok, how, why } */
function gate(l, ctx){
  ctx = obj(ctx); l = merged(l);
  if (verifiedOf(l)) return { ok: true, how: 'verified' };
  if (portalOf(l)) return { ok: true, how: 'portal' };   /* patch PMCARE */
  /* patch ASAPONLY (owner 12/22): water / a big leak, a tree, a tarp or fire — anything clearly else is a 24–48 hour job, not a page */
  try { if (l.notAsap === true || require('./emergency.js').other48([dmgOf(l), textOf(l)].join(' '))) return { ok: false, why: 'not water, tree, tarp or fire — a 24–48 hour job' }; } catch (e) {}
  if (isLsa(l)) return ctx.lsaOn === true && screenOf(l) ? { ok: true, how: 'lsa' } : { ok: false, why: ctx.lsaOn === true ? 'LSA call not screened as an emergency' : 'LSA emergency screening is off' };
  const t = tpaCheck(l, ctx.tpas); return t.ok ? { ok: true, how: 'tpa', tpa: t.tpa } : { ok: false, why: t.why };
}
function canStartEmergency(l, ctx){ return gate(l, ctx).ok; }
/* the CRM badge "⚠ Possible emergency — verify": emergency words / the emergency flag, not vetted */
function possible(l, ctx){ if (canStartEmergency(l, ctx)) return false; const m = merged(l); return isEmerg(m) || m.emergency === true || /\b(emergenc\w*|urgent|asap|911)\b/i.test(textOf(m) + ' ' + s(m.urgency)); }

/* ── LSA screening (server only): the transcript → the classifier → lead.emergScreen ── */
function transcriptOf(l){ const ex = obj(merged(l).leadExtra), m = merged(l); return s(obj(ex.callTranscript).text || obj(m.callTranscript).text); }
function callAtOf(l){ const m = merged(l), t = Date.parse(s(m.lsaCallAt || obj(m.leadExtra).lsaCallAt || m.callAt || m.receivedAt || m.createdAt)); return t; }
const SCREEN_SYSTEM = 'You screen recorded phone calls to a restoration company. Answer emergency=true ONLY when ALL are true: (a) damage is happening NOW — active water, flooding, a burst pipe, a sewage backup, fire or smoke damage, or a roof open to the weather; (b) the caller is at the property or responsible for it; (c) they are asking for service now. Answer emergency=false for: a leak or damage in the past ("had a leak last week"), price shopping or quotes, mold inspection, insurance questions, "it\'s urgent" with no active damage, and anything ambiguous. confidence is high only when the transcript plainly shows all three. Give a one-line reason and quote the key sentence exactly.';
const SCREEN_TOOL = { name: 'screen', description: 'The screening answer', input_schema: { type: 'object', properties: { emergency: { type: 'boolean' }, confidence: { type: 'string', enum: ['high', 'medium', 'low'] }, reason: { type: 'string' }, quote: { type: 'string' } }, required: ['emergency', 'confidence', 'reason', 'quote'] } };
async function classifyAI(text){
  const AI = require('./ai.js'); if (!AI.ready()) return { ok: false, why: 'the AI key is not set' };
  const r = await AI.ask({ system: SCREEN_SYSTEM, tool: SCREEN_TOOL, content: [{ type: 'text', text: 'Call transcript:\n' + clip(text, 6000) + '\n\nUse the screen tool.' }], maxTokens: 600 });
  const o = obj(r && r.out); return r && r.ok && typeof o.emergency === 'boolean' ? { ok: true, emergency: o.emergency, confidence: low(o.confidence), reason: clip(o.reason, 160), quote: clip(o.quote, 200) } : { ok: false, why: s(r && r.why) || 'no answer' };
}
/* → the emergScreen record (never throws) */
async function screen(l, classify, now){
  const at = isFinite(now) ? now : Date.now(), t = callAtOf(l), ah = afterHours(t), tx = transcriptOf(l);
  if (!tx) return { emergency: false, confidence: 'low', reason: 'no transcript', afterHours: ah, missing: 'transcript' };
  if (!ah) return { emergency: false, confidence: 'low', reason: 'daytime call — not after hours', afterHours: false, at: new Date(at).toISOString() };
  let c = null; try { c = await (classify || classifyAI)(tx); } catch (e) { c = { ok: false, why: 'classifier error' }; }
  if (!c || c.ok === false) return { emergency: false, confidence: 'low', reason: 'not screened (' + s(c && c.why) + ')', afterHours: ah, failed: true };
  return { emergency: c.emergency === true, confidence: low(c.confidence) === 'high' ? 'high' : low(c.confidence) === 'medium' ? 'medium' : 'low', reason: clip(c.reason, 160), quote: clip(c.quote, 200), afterHours: ah, at: new Date(at).toISOString() };
}

/* ── state helpers ── */
function ruleOnly(x){ x = obj(x); if (!/^(rule|position)$/.test(s(obj(x.pmAssign).role)) && !obj(x.roleRule).rule) return x;   /* position: a claims@ claim given to the insurance PM (CLAIMSTRAIGHT) does not stop the chain */
 
  return Object.assign({}, x, { pm: '', pmEmail: '', estimator: '', estimatorEmail: '', assignedBy: '', pmAssign: undefined, roleRule: undefined, hold: undefined }); }   /* a rule's assignment is not a person's */
function answered(r, it, c){
  r = obj(r); if (s(r.acceptedAt)) return 'accepted';
  const eh = obj(obj(it).emergHandled); if (s(eh.at)) return s(eh.by) + ' is on the way';   /* patch PMCARE */
  const ak = Object.keys(obj(r.acked)); if (ak.length) return 'acknowledged (' + s(obj(r.acked[ak[0]]).via) + ')';
  const has = x => !!x && (RA() ? RA().personHas(ruleOnly(x)) : !!s(ruleOnly(x).pm));
  return has(it) ? 'a person assigned it' : has(c) ? 'a person assigned it in the CRM' : '';
}
function bornOf(it){ const v = verifiedOf(it) || portalOf(it) || screenOf(it); if (v && s(v.at)) return Date.parse(v.at); let b = NaN; try { b = require('./lead-watch.js').bornAt(merged(it)); } catch (e) { b = NaN; } return b; }
function startable(it, c, now, ctx){
  if (!it || !it.id || it.stub) return false;
  if (!canStartEmergency(Object.assign({}, obj(c), it), ctx)) return false;   /* THE gate — nothing else starts it */
  const x = Object.assign({}, ruleOnly(it), { roleRule: undefined });
  const why = RA() ? RA().skipWhy(x, c ? ruleOnly(c) : c) : '';
  if (why && !/assign|has it|person|office pick/i.test(why)) return false;   /* an office pick waiting for an admin does not hold up a vetted emergency */
  if (answered({}, it, c)) return false;
  const born = bornOf(it);
  return isFinite(born) && now - born <= MAX_AGE && now >= born - 5 * MIN;
}

/* ── links ── */
function sig(v){ return crypto.createHmac('sha256', 'emerg-open|' + (s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) || 'dev')).update(v).digest('hex').slice(0, 24); }
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function token(id, email){ const v = s(id) + '|' + low(email); return v + '.' + sig(v); }
function openLink(id, email){ return site() + '/.netlify/functions/bid-inbox?emopen=' + encodeURIComponent(token(id, email)); }
function voiceUrl(op, id, email, step, n){ return site() + '/.netlify/functions/emerg-voice?op=' + op + '&t=' + encodeURIComponent(token(id, email)) + '&s=' + encodeURIComponent(s(step)) + '&n=' + (n || 1); }
function checkToken(tok){ const m = /^(.+)\.([a-f0-9]{24})$/.exec(s(tok)); if (!m) return null; const a = Buffer.from(sig(m[1])), b = Buffer.from(m[2]);
  if (!(a.length === b.length && crypto.timingSafeEqual(a, b))) return null; const p = m[1].split('|'); return p.length === 2 && p[0] && /@/.test(p[1]) ? { id: p[0], email: p[1] } : null; }
function crmId(id){ return 'LEADIN-' + s(id).replace(/^LI-/, ''); }
function crmLink(id){ return site() + '/#leads&lead=' + encodeURIComponent(crmId(id)); }
function nameOf(it){ return PT() ? PT().nameOf(it) : (clip(obj(it).contact && it.contact.name, 50) || 'New caller'); }
function phoneOf(it){ return PT() ? PT().phoneOf(it) : d10(obj(obj(it).contact).phone); }
function tidy(d){ d = d10(d); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : ''; }
/* the texts (no customer phone in any of them) */
function line(it, email){
  const sc = screenOf(it);
  if (sc && isLsa(it)) return 'GrayCo EMERGENCY (LSA call screened as emergency): ' + nameOf(it) + ' · ' + kindWord(it) + ' · ' + clip(sc.reason, 110) + ' · “' + clip(sc.quote, 110) + '” · ▶ ' + crmLink(it.id) + '&rec=1 · Reply anything for the number (NOT if it isn\'t real), or open: ' + openLink(it.id, email);
  return 'GrayCo EMERGENCY: ' + nameOf(it) + ' · ' + kindWord(it) + ' · Reply anything for the number, or open: ' + openLink(it.id, email);
}
function finalLine(it, email, adminFirst){ return adminFirst ? 'GrayCo EMERGENCY — admin ' + adminFirst + ' is handling ' + nameOf(it) + ' · ' + kindWord(it) + ' · CRM: ' + openLink(it.id, email)
  : 'GrayCo EMERGENCY — NOBODY has answered yet: ' + nameOf(it) + ' · ' + kindWord(it) + ' · Reply anything for the number, or open: ' + openLink(it.id, email); }
function detailLine(it, id, email){ const p = phoneOf(it); return nameOf(it) + ': ' + (p.length === 10 ? tidy(p) : 'no phone number yet') + ' · CRM: ' + openLink(id, email); }

/* ── the lead's 🚨 timeline line ── */
function hm(iso){ try { return new Date(iso).toLocaleTimeString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' }); } catch (e) { return s(iso).slice(11, 16); } }
function callBit(c, n){ if (!c || c.state === 'placing') return ''; if (c.state === 'unavailable') return ' · voice unavailable';
  return ' · called (auto) #' + n + ' ' + hm(c.at) + (c.key ? ' · pressed ' + c.key : c.result ? ' · ' + c.result : c.answeredAt ? ' · answered' : ''); }
/* one person's steps, oldest first (coordinator 12/19); the same moment → texted, seen, called, pressed, acknowledged, brought Admin in.
   A call's "pressed n" / result stays with its call. */
function steps1(e, r, p, a){
  const ev = [], add = (at, k, txt) => { if (txt) ev.push({ t: Date.parse(at) || 0, k, txt }); };
  add(obj(r.texted)[e] && r.texted[e].at, 0, 'texted ' + hm(obj(r.texted)[e] && r.texted[e].at));
  if (obj(r.seen)[e]) add(r.seen[e], 1, 'seen ' + hm(r.seen[e]));
  [[p.c1, 1], [p.c2, 2]].forEach(([c, n]) => { const b = callBit(c, n); if (b) add(c.at || (obj(r.texted)[e] || {}).at, 2 + n / 10, b.replace(/^ · /, '')); });
  if (a.at) add(a.at, 4, 'acknowledged ' + hm(a.at) + ' (' + s(a.via) + ')');
  if (obj(r.esc)[e]) add(r.esc[e].at, 5, 'brought Admin in ' + hm(r.esc[e].at));
  return ev.sort((x, y) => x.t - y.t || x.k - y.k).map(x => x.txt).join(' · ');
}
function timeline(r, who){
  r = obj(r); const ppl = {}; Object.keys(obj(r.steps)).forEach(k => Object.keys(obj(r.steps[k].ppl)).forEach(e => { ppl[e] = r.steps[k].ppl[e]; }));
  const name = e => who(e) || first(e);   /* who(e) = the person's FULL name (coordinator 12/19: two people can share a first name) */
  const parts = Object.keys(obj(r.texted)).map(e => name(e) + ' ' + steps1(e, r, obj(ppl[e]), obj(obj(r.acked)[e])));
  let out = '🚨 Emergency ' + (r.water ? 'water' : s(r.kind)) + ' ladder (' + ({ verified: 'verified', tpa: 'TPA', lsa: 'LSA screened' })[s(r.vetted)] + '): ' + (parts.join(' | ') || 'started') + (r.doneAt && !Object.keys(obj(r.acked)).length && !r.acceptedAt ? ' · ' + s(r.endWhy || 'ended') : '');
  if (r.falseScreen) out += ' · ❌ not a real emergency (' + (who(r.falseScreen.by) || first(r.falseScreen.by)) + ')';
  if (r.stoppedBy) out += ' · 🛑 stopped by ' + (who(r.stoppedBy) || first(r.stoppedBy));
  const f = obj(r.final);
  if (f.at) out += ' — Final round (' + (f.by ? 'admin ' + (who(f.by) || first(f.by)) + ' handling' : 'nobody answered') + '): ' + Object.keys(obj(f.people)).map(e => { const p = f.people[e]; return name(e) + (p.confirmedAt ? ' ✓ confirmed ' + hm(p.confirmedAt) + ' (' + s(p.via) + ')' : ' texted' + (p.callOk ? ' · called' : p.callAt ? ' · call not placed' : '')); }).join(' | ');
  return out;
}
function noteOn(x, line0){ const n = arr(x.notes).filter(v => !/^🚨 Emergency \S+ ladder/.test(s(v))); n.push(line0); x.notes = n.slice(-8); }

/* ── one record, one moment (pure — inside the compare-and-set) → the texts / calls to make ──
   r.H = { mit, ins, foreman, admin, office, oncall } who held each role when it started; r.steps[k] = { at, ppl: { email: { textAt, c1, c2, failAt } } } */
function contacted(r){ const o = {}; Object.keys(obj(r.steps)).forEach(k => Object.keys(obj(r.steps[k].ppl)).forEach(e => { o[e] = 1; })); return o; }
function nextRole(r){ const H = obj(r.H), had = contacted(r), steps = obj(r.steps);
  const k = EMERG_CHAINS.find(x => !steps[x] && uniq(H[x]).some(e => !had[e] || x === 'admin'));
  return k ? { k, to: uniq(H[k]).filter(e => !had[e] || k === 'admin') } : null; }
function isAdminOf(r, email){ return uniq(obj(r.H).admin).indexOf(low(email)) >= 0; }
/* the final round: everyone in 1–3 who did not answer + everyone on call (never an admin) — a text and one call each, at once */
function startFinal(r, now, adminEmail, adminFirst){
  if (obj(r.final).at) return [];
  const at = new Date(now).toISOString(), ppl = {}, ack = obj(r.acked), steps = obj(r.steps), unanswered = [];
  EMERG_CHAINS.filter(k => k !== EMERG_FINAL.after).forEach(k => Object.keys(obj(obj(steps[k]).ppl)).forEach(e => { if (!ack[e]) unanswered.push(e); }));
  uniq(unanswered.concat(arr(obj(r.H).oncall))).filter(e => !isAdminOf(r, e)).forEach(e => { ppl[e] = { at }; });
  r.final = { at, by: adminEmail ? low(adminEmail) : '', byFirst: s(adminFirst), people: ppl };
  r.log.push({ at, what: 'FINAL ROUND — ' + (adminEmail ? 'admin ' + first(adminEmail) + ' is handling it' : 'nobody answered') + ': ' + Object.keys(ppl).length + ' texted + called at once' });
  const acts = []; Object.keys(ppl).forEach(e => { acts.push({ kind: 'ftext', to: e }); acts.push({ kind: 'fcall', to: e }); });
  return acts;
}
function advance(r, now, acts){
  const at = new Date(now).toISOString(), log = what => r.log.push({ at, what });
  for (let guard = 0; guard < 8; guard++) {
    const cur = r.cur && obj(r.steps)[r.cur];
    if (cur) {
      let open = 0;
      Object.keys(obj(cur.ppl)).forEach(e => { const p = cur.ppl[e]; if (p.failAt) return; open++;
        if (!p.c1) { if (now < Date.parse(p.textAt) + WAIT) return;
          if (!voiceReady()) { p.c1 = { at, state: 'unavailable' }; p.failAt = at; log('voice unavailable — no call to ' + first(e) + ' (texted only); the next step'); open--; return; }
          p.c1 = { at, state: 'placing' }; acts.push({ kind: 'call', to: e, step: r.cur, n: 1 }); return; }
        if (!p.c2) { const end = p.c1.end || p.c1.state === 'unavailable' || now >= Date.parse(p.c1.at) + CALL_STALE;
          if (!end) return; if (p.c1.key === '9' || p.c1.state === 'unavailable') { p.failAt = at; open--; return; }
          p.c2 = { at, state: 'placing' }; acts.push({ kind: 'call', to: e, step: r.cur, n: 2 }); return; }
        const end2 = p.c2.end || p.c2.state === 'unavailable' || now >= Date.parse(p.c2.at) + CALL_STALE;
        if (end2) { p.failAt = at; log('no answer after 2 calls — ' + first(e)); open--; } });
      if (open > 0) return;
    }
    const n = nextRole(r);
    if (!n) { if (!r.doneAt) { r.doneAt = at; r.endWhy = 'nobody answered'; log('the chain ended — nobody answered'); startFinal(r, now, '', '').forEach(a => acts.push(a)); } return; }
    const ppl = {}; n.to.forEach(e => { ppl[e] = { textAt: at }; });
    r.steps[n.k] = { at, ppl }; r.cur = n.k; log('step ' + ROLE_LABEL[n.k] + ' → ' + n.to.length + (n.to.length === 1 ? ' person' : ' people') + ': text, 2 min, then 2 calls');
    n.to.forEach(e => acts.push({ kind: 'text', to: e, step: n.k }));
    if (!r.officeAt && periodOf(now) === 'day') { r.officeAt = at; const had = contacted(r); uniq(obj(r.H).office).filter(e => !had[e]).forEach(e => acts.push({ kind: 'text', to: e, step: 'office' })); }   /* FYI, day only */
  }
}

/* ── the I/O: deps = { kvGet, kvCas, inboxCas, items, item(id), crmLeads, now, cfg: async () => { tpas, lsaOn }, classify(text),
   holders: async () => { mit, ins, foreman, admin, office, oncall }, send(email, text, it, step) → { sent, held, phone },
   call(email, it, step, n) → { ok, sid, why, phone }, sms(phone, text, id), cell(email), who(email) } ── */
async function run(deps, acts, id){
  const out = { texted: 0, called: 0 }, res = [], cache = {};
  const itemOf = async x => { if (cache[x]) return cache[x]; let it = arr(deps.items).find(y => y && y.id === x) || null; if (deps.item) { try { it = (await deps.item(x)) || it; } catch (e) {} } cache[x] = it; return it; };
  let led = null;
  for (const a of acts) {
    const it = obj(await itemOf(a.id || id)); if (!it.id) continue;
    if (a.kind === 'text' || a.kind === 'ftext') {
      let txt = line(it, a.to);
      if (a.kind === 'ftext') { if (!led) led = obj(await deps.kvGet(KEY)); const f = obj(obj(led[it.id]).final); txt = finalLine(it, a.to, f.by ? (s(f.byFirst) || first(f.by)) : ''); }
      let r = null; try { r = await deps.send(a.to, txt, it, a.kind === 'ftext' ? 'final' : a.step); } catch (e) { r = null; }
      const ok = !!(r && (r.sent || r.held)); if (ok) out.texted++; res.push(Object.assign({}, a, { id: it.id, ok, phone: d10(r && r.phone) }));
    } else {
      let c = null; if (!voiceReady() || typeof deps.call !== 'function') c = { ok: false, why: 'voice not set up' };
      else { try { c = await deps.call(a.to, it, a.kind === 'fcall' ? 'final' : a.step, a.n || 1); } catch (e) { c = { ok: false, why: 'Twilio unreachable' }; } }
      if (c && c.ok) out.called++; res.push(Object.assign({}, a, { id: it.id, ok: !!(c && c.ok), sid: s(c && c.sid), why: s(c && c.why), phone: d10(c && c.phone) }));
    }
  }
  if (res.length) {
    const at = new Date(deps.now()).toISOString();
    await deps.kvCas(KEY, v => { const led2 = obj(v); res.forEach(d => { const r = led2[d.id]; if (!r) return; r.texted = obj(r.texted);
      if (d.kind === 'text') { if (d.ok && !r.texted[d.to]) r.texted[d.to] = { at, phone: d.phone }; if (!d.ok) r.log.push({ at, what: 'not texted (no cell / off): ' + first(d.to) }); }
      else if (d.kind === 'ftext') { const p = obj(obj(r.final).people)[d.to]; if (p) { p.at = at; if (d.phone) p.phone = d.phone; p.ok = d.ok; } }
      else if (d.kind === 'fcall') { const p = obj(obj(r.final).people)[d.to]; if (p) { p.callAt = at; p.callSid = d.sid; p.callOk = d.ok; if (d.phone && !p.phone) p.phone = d.phone; } r.log.push({ at, what: (d.ok ? 'final round: called (auto) ' : 'final round: voice unavailable (' + d.why + ') ') + first(d.to) }); }
      else { const p = obj(obj(obj(r.steps)[d.step]).ppl)[d.to], k = 'c' + (d.n || 1); if (!p) return;
        if (d.ok) { p[k] = Object.assign({}, p[k], { at, sid: d.sid, state: 'ringing' }); r.log.push({ at, what: 'called (auto) #' + (d.n || 1) + ' — ' + first(d.to) }); if (!r.texted[d.to] && d.phone) r.texted[d.to] = { at, phone: d.phone }; }
        else { p[k] = Object.assign({}, p[k], { at, state: 'unavailable', why: d.why, end: at }); r.log.push({ at, what: 'voice unavailable (' + d.why + ') — ' + first(d.to) }); } }
    }); return led2; });
  }
  return { out, res };
}
/* LSA screening of fresh LSA calls (the setting on): the transcript → emergScreen on the Lead Inbox item */
async function screenNew(deps, items, now){
  const want = items.filter(it => it && it.id && isLsa(it) && !obj(it.emergScreen).at && !obj(it.emergScreen).missing && transcriptOf(it) && isFinite(callAtOf(it)) && now - callAtOf(it) <= MAX_AGE);
  const done = [];
  for (const it of want.slice(0, 5)) { const r = await screen(it, deps.classify, now); r.at = r.at || new Date(now).toISOString(); done.push({ id: it.id, r }); it.emergScreen = r; }
  if (!done.length) return 0;
  if (deps.inboxCas) await deps.inboxCas(v => { const l = arr(v); let ch = false; done.forEach(d => { const x = l.find(y => y && y.id === d.id); if (x && !obj(x.emergScreen).at) { x.emergScreen = d.r; ch = true; } }); return ch ? l : undefined; }).catch(() => {});
  const yes = done.filter(d => screenOf({ emergScreen: d.r })).length;
  if (yes && deps.kvCas) await deps.kvCas(STATS_KEY, v => { const st = obj(v), l = obj(st.lsa); l.screened = (+l.screened || 0) + yes; st.lsa = l; return st; }).catch(() => {});
  return done.length;
}
async function tick(deps, o){
  o = obj(o); const now = deps.now(), idx = {}; arr(deps.crmLeads).forEach(l => { if (l && l.inboxId) idx[s(l.inboxId)] = l; });
  const items = arr(deps.items), led0 = obj(await deps.kvGet(KEY));
  let ctx = {}; try { ctx = obj(deps.cfg ? await deps.cfg() : {}); } catch (e) { ctx = {}; }
  if (ctx.lsaOn === true && !o.noStart) { try { await screenNew(deps, items.filter(it => !o.only || it.id === o.only), now); } catch (e) {} }
  const live = items.filter(it => it && it.id && (!o.only || it.id === o.only) && (led0[it.id] ? !led0[it.id].doneAt : (!o.noStart && startable(it, idx[s(it.id)], now, ctx))));
  if (!live.length) return { started: 0, texted: 0 };
  let H = {}; if (live.some(it => !led0[it.id])) { try { H = await deps.holders(); } catch (e) { H = {}; } }
  const out = { started: 0, texted: 0, called: 0, stopped: 0 }, acts = [], touched = [];
  await deps.kvCas(KEY, v => {
    const led = obj(v), at = new Date(now).toISOString(); acts.length = 0; touched.length = 0; let ch = false;
    live.forEach(it => {
      let r = led[it.id];
      if (!r) { const c = obj(idx[s(it.id)]), m = Object.assign({}, c, it), g = gate(m, ctx); if (!g.ok) return;   /* THE gate, again, inside the write */
        const water = isWater(m), h = {}; ['mit', 'ins', 'foreman', 'admin', 'office', 'oncall'].forEach(k => { h[k] = uniq(obj(H)[k]); });
        r = led[it.id] = { start: at, water, kind: kindWord(it), vetted: g.how, tpa: g.tpa || '', H: h, steps: {}, texted: {}, seen: {}, acked: {}, log: [{ at, what: 'started — ' + (water ? 'water' : kindWord(it)) + ' emergency (' + g.how + (g.tpa ? ': ' + g.tpa : '') + ')' }] }; ch = true; out.started++; }
      if (r.doneAt) return;
      const n0 = acts.length, l0 = r.log.length;
      const why = answered(r, it, idx[s(it.id)]);
      if (why) { r.doneAt = at; r.endWhy = why; r.log.push({ at, what: 'stopped — ' + why }); out.stopped++; }
      else if (now - Date.parse(r.start) > MAX_AGE) { r.doneAt = at; r.endWhy = 'expired'; r.log.push({ at, what: 'expired (24 h)' }); }
      else { const a = []; advance(r, now, a); a.forEach(x => { x.id = it.id; acts.push(x); }); }
      if (acts.length !== n0 || r.log.length !== l0) { ch = true; touched.push(it.id); }
      if (r.log.length > 80) r.log = r.log.slice(-80);
    });
    const cut = now - KEEP_DAYS * 864e5; Object.keys(led).forEach(k => { if (!(Date.parse(obj(led[k]).start) > cut)) { delete led[k]; ch = true; } });
    return ch ? led : undefined;
  });
  const rr = await run(deps, acts.slice());
  out.texted = rr.out.texted; out.called = rr.out.called;
  const ids = touched.concat(rr.res.map(x => x.id)).filter((x, i, a) => a.indexOf(x) === i); if (ids.length) await notes(deps, ids);
  return out;
}
/* patch PMCARE: the maintenance person said "on my way" and then "can't go" — the chain that stopped for them starts over (its log is kept) */
async function reopen(deps, id, why){
  const at = new Date(deps.now()).toISOString(); let hit = false;
  await deps.kvCas(KEY, v => { const led = obj(v), r = led[id]; if (!r || !r.doneAt || !/is on the way$/.test(s(r.endWhy))) return undefined; hit = true;
    delete r.doneAt; delete r.endWhy; r.start = at; r.steps = {}; r.texted = {}; r.seen = {}; r.acked = {}; r.log = arr(r.log).concat([{ at, what: 'started again — ' + s(why) }]); return led; });
  return hit;
}
async function notes(deps, ids){
  const led = obj(await deps.kvGet(KEY)), who = e => { try { return s((deps.whoFull || deps.who) && (deps.whoFull || deps.who)(e)); } catch (x) { return ''; } };   /* full names on the timeline */
  const want = {}; arr(ids).forEach(id => { if (led[id]) want[id] = timeline(led[id], who); });
  if (!Object.keys(want).length || !deps.inboxCas) return;
  await deps.inboxCas(v => { const l = arr(v); let ch = false; l.forEach(x => { if (x && want[x.id]) { noteOn(x, want[x.id]); x.updatedAt = new Date(deps.now()).toISOString(); ch = true; } }); return ch ? l : undefined; }).catch(() => {});
}
/* seen / acknowledged (who, how); an ADMIN's acknowledgement fires the final round */
async function mark(deps, id, email, what, via){
  const at = new Date(deps.now()).toISOString(), now = deps.now(); let hit = false, firstAck = false, fin = [];
  let adminFirst = ''; try { adminFirst = s(deps.who && deps.who(email)); } catch (e) { adminFirst = ''; }
  await deps.kvCas(KEY, v => { const led = obj(v), r = led[id]; if (!r || !obj(r.texted)[email]) return undefined; hit = true; firstAck = false; fin = [];
    r.seen = obj(r.seen); r.acked = obj(r.acked);
    if (!r.seen[email]) r.seen[email] = at;
    if (what === 'ack' && !r.acked[email]) { r.acked[email] = { at, via }; firstAck = true; if (!r.doneAt) { r.doneAt = at; r.endWhy = 'acknowledged (' + via + ')'; r.log.push({ at, what: 'stopped — acknowledged (' + via + ')' }); }
      if (isAdminOf(r, email) && obj(r.steps).admin && !obj(r.final).at && !r.falseScreen && !r.stoppedBy) fin = startFinal(r, now, email, adminFirst || first(email)); }
    r.log.push({ at, what: (what === 'ack' ? 'acknowledged (' + via + ')' : 'seen') + ' — ' + first(email) }); if (r.log.length > 80) r.log = r.log.slice(-80);
    return led; });
  if (fin.length) await run(deps, fin, id);
  if (hit) await notes(deps, [id]);
  return { hit, first: firstAck };
}
async function confirmFinal(deps, id, email, via){
  const at = new Date(deps.now()).toISOString(); let hit = false;
  await deps.kvCas(KEY, v => { const led = obj(v), r = led[id], p = r && obj(obj(r.final).people)[email]; if (!p || p.confirmedAt) return undefined; hit = true; p.confirmedAt = at; p.via = via; r.log.push({ at, what: 'final round: confirmed (' + via + ') — ' + first(email) }); return led; });
  if (hit) await notes(deps, [id]);
  return hit;
}
/* ❌ not a real emergency (an LSA-screened chain): stops it, counts a false screen */
async function notReal(deps, id, email, via){
  const at = new Date(deps.now()).toISOString(); let hit = false, why = '';
  await deps.kvCas(KEY, v => { const led = obj(v), r = led[id]; if (!r) { why = 'no emergency chain on this lead'; return undefined; } if (r.vetted !== 'lsa') { why = 'only an LSA-screened emergency can be marked not real'; return undefined; } if (r.falseScreen) { why = 'already marked'; return undefined; }
    hit = true; r.falseScreen = { by: low(email), at, via }; if (!r.doneAt) { r.doneAt = at; r.endWhy = 'not a real emergency (' + via + ')'; } r.log.push({ at, what: '❌ not a real emergency — false screen (' + via + ') — ' + first(email) }); return led; });
  if (hit) { await deps.kvCas(STATS_KEY, v => { const st = obj(v), l = obj(st.lsa); l.false = (+l.false || 0) + 1; st.lsa = l; return st; }).catch(() => {}); await notes(deps, [id]); }
  return hit ? { ok: true } : { ok: false, code: 409, error: why };
}
/* 🛑 Stop emergency (an Admin — the caller checks the role) */
async function stop(deps, id, email){
  const at = new Date(deps.now()).toISOString(); let hit = false;
  await deps.kvCas(KEY, v => { const led = obj(v), r = led[id]; if (!r || r.doneAt && r.stoppedBy) return undefined; hit = true; r.stoppedBy = low(email); r.stoppedAt = at; if (!r.doneAt) { r.doneAt = at; r.endWhy = 'stopped by an admin'; }
    if (r.final && !r.final.doneAt) r.final.doneAt = at; r.log.push({ at, what: '🛑 stopped by admin ' + first(email) }); return led; });
  if (hit) await notes(deps, [id]);
  return hit ? { ok: true } : { ok: false, code: 404, error: 'No running emergency chain on this lead.' };
}
/* bring Admin in (the Foreman — or anyone on the chain): Admin gets the emergency text now; logged */
async function escalate(deps, id, email, via){
  const at = new Date(deps.now()).toISOString(); let to = [], foreman = false, adm = [];
  await deps.kvCas(KEY, v => { const led = obj(v), r = led[id]; if (!r || !obj(r.texted)[email]) return undefined;
    foreman = uniq(obj(r.H).foreman).indexOf(low(email)) >= 0; adm = uniq(obj(r.H).admin); r.esc = obj(r.esc); if (r.esc[email]) { to = []; return undefined; }
    r.esc[email] = { at, via }; to = adm.filter(e => !obj(r.texted)[e]);
    r.log.push({ at, what: (foreman ? 'foreman escalated to admin' : first(email) + ' escalated to admin') + ' (' + via + ')' }); return led; });
  if (!adm.length) { const led = obj(await deps.kvGet(KEY)); adm = uniq(obj(obj(led[id]).H).admin); }
  if (to.length) await run(deps, to.map(e => ({ kind: 'text', to: e, step: 'admin' })), id);
  await notes(deps, [id]);
  let phone = ''; for (const e of adm) { let p = ''; try { p = d10(deps.cell ? await deps.cell(e) : ''); } catch (x) { p = ''; } if (p.length === 10) { phone = p; break; } }
  return { phone, texted: to.length, foreman };
}
/* the emergency page's actions: op seen | called | accept | calladmin | notreal */
async function act(deps, tok, op){
  const t = checkToken(tok); if (!t) return { ok: false, code: 400, error: 'This link is not valid (or was changed).' };
  const led = obj(await deps.kvGet(KEY)), r = led[t.id];
  const onFinal = r && obj(obj(r.final).people)[t.email], onLadder = r && obj(r.texted)[t.email];
  if (!r || (!onLadder && !onFinal)) return { ok: false, code: 404, error: 'This emergency is not open for you.' };
  const it = obj(await deps.item(t.id)), ph = phoneOf(it);
  if (op === 'notreal') return notReal(deps, t.id, t.email, 'CRM ❌');
  if (!onLadder) {   /* a final-round person: the page is his confirmation */
    await confirmFinal(deps, t.id, t.email, op === 'seen' ? 'opened the link' : 'CRM ' + op);
    if (op === 'called') return ph.length === 10 ? { ok: true, tel: 'tel:+1' + ph } : { ok: true, tel: '', error: 'No phone number on this lead yet.' };
    if (op === 'calladmin') { let p = ''; for (const e of uniq(obj(r.H).admin)) { try { p = d10(deps.cell ? await deps.cell(e) : ''); } catch (x) { p = ''; } if (p.length === 10) break; } return p.length === 10 ? { ok: true, tel: 'tel:+1' + p } : { ok: true, tel: '' }; }
  }
  if (op === 'seen') {
    if (onLadder) await mark(deps, t.id, t.email, 'seen');
    const ex = obj(it.leadExtra), c = obj(it.contact), sc = screenOf(it);
    return { ok: true, name: nameOf(it), kind: kindWord(it), address: clip(s(it.address || c.address || ex.address || [it.city, it.state].filter(Boolean).join(', ')), 160),
      what: clip(s(it.message || it.description || ex.message || it.title), 600), notes: arr(it.notes).filter(x => !/^🚨 Emergency/.test(s(x))).slice(-4).map(x => clip(x, 200)),
      phone: tidy(ph), crm: crmLink(t.id), done: !!r.doneAt, lsa: r.vetted === 'lsa', screen: sc ? { reason: sc.reason, quote: sc.quote } : null };
  }
  if (!onLadder) return { ok: true };
  if (op === 'called') { await mark(deps, t.id, t.email, 'ack', 'CRM call'); return ph.length === 10 ? { ok: true, tel: 'tel:+1' + ph } : { ok: true, tel: '', error: 'No phone number on this lead yet.' }; }
  if (op === 'calladmin') { await mark(deps, t.id, t.email, 'seen'); const e = await escalate(deps, t.id, t.email, 'CRM 📞 Call admin');
    return e.phone ? { ok: true, tel: 'tel:+1' + e.phone } : { ok: true, tel: '', error: 'No owner cell on file — the owners were texted.' }; }
  if (op === 'accept') {
    await mark(deps, t.id, t.email, 'ack', 'accept');
    const at = new Date(deps.now()).toISOString(); let name = ''; try { name = s(await deps.nameOfEmail(t.email)); } catch (e) { name = ''; }
    let assigned = false, taken = '';
    await deps.kvCas(KEY, v => { const l2 = obj(v), r2 = l2[t.id]; if (!r2 || r2.acceptedAt) return undefined; r2.acceptedAt = at; r2.acceptedBy = t.email; return l2; });
    await deps.inboxCas(v => { const l = arr(v), x = l.find(y => y && s(y.id) === t.id); if (!x) return undefined;
      if (RA() ? RA().personHas(ruleOnly(x)) : s(x.pm)) { taken = s(x.pm || x.estimator); return undefined; }
      const nm = name || t.email;
      Object.assign(x, { pm: nm, pmEmail: t.email, assignedBy: 'Emergency — accepted by ' + nm, assignedAt: at, pmAssign: { email: t.email, name: nm, by: nm, byEmail: t.email, role: 'self', at } }); delete x.roleRule;
      x.hold = Object.assign({}, obj(x.hold), { state: 'auto', name: nm, email: t.email, field: 'pm', label: 'Emergency — accepted', k: 'emerg', until: at, at: s(obj(x.hold).at) || at, doneAt: at, doneBy: t.email });
      if (s(x.status) === 'new') x.status = 'imported'; x.rev = (x.rev || 1) + 1; x.updatedAt = at; assigned = true; return l; });
    return { ok: true, assigned, taken: taken || undefined };
  }
  return { ok: false, code: 400, error: 'Unknown action.' };
}

/* ── the voice webhook (emerg-voice.js checks the signature): q = { op: call | key | status, t, s, n }, p = Twilio's POST ── */
function xesc(t){ return s(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
const DIGIT_WORD = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
function spoken(t){ return s(t).replace(/\bPress ([0-9])\b/g, (m, d) => 'Press ' + DIGIT_WORD[+d]).replace(/\d/g, ''); }   /* menu keys as words ("Press one"); never any other digit */
function say(t){ return '<Say voice="Polly.Joanna">' + xesc(spoken(t)) + '</Say>'; }   /* never a digit in what is spoken */
function spokenName(it){ const n = s(obj(obj(it).contact).name || obj(it).name); const f = n.split(/\s+/)[0]; return f && /^[A-Za-z][A-Za-z'.-]{1,30}$/.test(f) && !/^(new|caller|unknown|customer|lead|website|google)$/i.test(f) ? f : 'new customer'; }
function spokenKind(it){ const k = kindWord(it); return ({ water: 'Water damage', fire: 'Fire damage', smoke: 'Smoke damage', storm: 'Storm damage', mold: 'Mold' })[k] || 'Emergency'; }
function voiceMsg(it, step){ return 'GrayCo emergency. ' + (screenOf(it) && isLsa(it) ? 'LSA call screened as emergency. ' : '') + spokenKind(it) + ' lead, ' + spokenName(it) + '. Press 1 to be connected to the customer now. Press 2 to get the details by text. ' + (step === 'foreman' ? 'Press 3 to be connected to the owner. ' : '') + 'Press 9 to pass.'; }
const HANDS_MSG = 'GrayCo emergency, the owner is handling it, check your texts. Press 1 to confirm.';
function finalMsg(it, f){ return f.by ? HANDS_MSG : 'GrayCo emergency. Nobody has answered yet. ' + spokenKind(it) + ' lead, ' + spokenName(it) + '. Press 1 to be connected to the customer now. Press 2 to get the details by text.'; }
async function callNote(deps, id, email, step, n, fn){
  let rec = null; await deps.kvCas(KEY, v => { const led = obj(v), r = led[id]; if (!r || !obj(r.steps)[step]) return undefined; const p = obj(obj(r.steps[step]).ppl)[email]; if (!p) return undefined;
    const c = (p['c' + n] = obj(p['c' + n])), at = new Date(deps.now()).toISOString(); const what = fn(c, r, p, at); if (what) r.log.push({ at, what }); rec = r; return led; });
  return rec;
}
async function voice(deps, q, p){
  const t = checkToken(q.t), step = s(q.s), n = s(q.n) === '2' ? 2 : 1, op = s(q.op); p = obj(p);
  if (!t || !/^(mit|ins|foreman|admin|final)$/.test(step)) return '<Hangup/>';
  const led = obj(await deps.kvGet(KEY)), r = led[t.id];
  const pp = r && (step === 'final' ? obj(obj(r.final).people)[t.email] : obj(obj(obj(r.steps)[step]).ppl)[t.email]);
  if (!r || !pp) return op === 'status' ? '' : say('This GrayCo emergency is no longer open. Goodbye.') + '<Hangup/>';
  const it = obj(await deps.item(t.id)), machine = /^(machine|fax)/i.test(s(p.AnsweredBy)), who = first(t.email), from = env('TWILIO_FROM'), ph = phoneOf(it);
  const dial = num => '<Dial callerId="' + xesc(from) + '" timeout="30"><Number>+1' + num + '</Number></Dial>';
  if (step === 'final') {   /* one call, never escalates */
    const f = obj(r.final);
    if (op === 'status') return '';
    if (op === 'call') { if (machine || r.stoppedBy) return '<Hangup/>'; const m = finalMsg(it, f), a0 = voiceUrl('key', t.id, t.email, 'final', 1).replace(/&/g, '&amp;'); return '<Gather numDigits="1" timeout="8" action="' + a0 + '" method="POST">' + say(m) + '<Pause length="1"/>' + say(m) + '</Gather><Hangup/>'; }
    if (op === 'key') { const k = s(p.Digits).slice(0, 1);
      if (f.by) { if (k === '1') { await confirmFinal(deps, t.id, t.email, 'call, pressed 1'); return say('Thank you. Confirmed.') + '<Hangup/>'; } return '<Hangup/>'; }
      if (k === '1') { await confirmFinal(deps, t.id, t.email, 'call, pressed 1'); if (ph.length === 10) return say('Connecting you to the customer now.') + dial(ph); await textDetails(deps, t, it, pp.phone); return say('There is no phone number on this lead yet. The details are on their way by text.') + '<Hangup/>'; }
      if (k === '2') { await confirmFinal(deps, t.id, t.email, 'call, pressed 2'); await textDetails(deps, t, it, pp.phone); return say('The details are on their way by text. Thank you.') + '<Hangup/>'; }
      return '<Hangup/>'; }
    return '<Hangup/>';
  }
  if (op === 'status') {
    await callNote(deps, t.id, t.email, step, n, (c, r0, pp0, at) => { if (c.end) return ''; c.end = at; c.result = machine || c.machine ? 'voicemail' : (c.key ? 'pressed ' + c.key : (/completed/i.test(s(p.CallStatus)) && c.answeredAt ? 'no key pressed' : 'no answer')); return 'call #' + n + ' ' + c.result + ' — ' + who; });
    await tick(deps, { only: t.id, noStart: true });   /* call #2 at once, or the next step */
    return '';
  }
  if (op === 'call') {
    if (machine) { await callNote(deps, t.id, t.email, step, n, c => { c.machine = true; return 'call #' + n + ' reached voicemail — hung up — ' + who; }); return '<Hangup/>'; }
    if (r.stoppedBy || r.falseScreen || r.acceptedAt || Object.keys(obj(r.acked)).some(e => e !== t.email)) return say('Someone already has this GrayCo emergency. Thank you.') + '<Hangup/>';
    await callNote(deps, t.id, t.email, step, n, (c, r0, pp0, at) => { c.answeredAt = at; return 'call #' + n + ' answered — ' + who; });
    const m = voiceMsg(it, step), a0 = voiceUrl('key', t.id, t.email, step, n).replace(/&/g, '&amp;');
    return '<Gather numDigits="1" timeout="8" action="' + a0 + '" method="POST">' + say(m) + '<Pause length="1"/>' + say(m) + '</Gather>' + say('No key pressed. Goodbye.') + '<Hangup/>';
  }
  if (op === 'key') {
    const k = s(p.Digits).slice(0, 1);
    await callNote(deps, t.id, t.email, step, n, c => { c.key = k || '-'; return 'pressed ' + (k || 'nothing') + ' on call #' + n + ' — ' + who; });
    if (k === '1') {
      await mark(deps, t.id, t.email, 'ack', 'call, pressed 1');
      if (ph.length === 10) return say('Connecting you to the customer now.') + dial(ph);
      await textDetails(deps, t, it);
      return say('There is no phone number on this lead yet. The details are on their way by text.') + '<Hangup/>';
    }
    if (k === '2') { await mark(deps, t.id, t.email, 'ack', 'call, pressed 2'); await textDetails(deps, t, it); return say('The details are on their way by text. Thank you.') + '<Hangup/>'; }
    if (k === '3' && step === 'foreman') {
      await mark(deps, t.id, t.email, 'ack', 'call, pressed 3'); const e = await escalate(deps, t.id, t.email, 'call, pressed 3');
      if (e.phone) return say('Connecting you to the owner now.') + dial(e.phone);
      return say('No owner phone is on file. The owners have been texted.') + '<Hangup/>';
    }
    if (k === '9') { await callNote(deps, t.id, t.email, step, n, (c, r0, pp0, at) => { pp0.failAt = pp0.failAt || at; c.end = c.end || at; return 'pressed 9 — passed — ' + who; }); await tick(deps, { only: t.id, noStart: true }); return say('OK. Goodbye.') + '<Hangup/>'; }
    return '<Hangup/>';
  }
  return '<Hangup/>';
}
async function textDetails(deps, t, it, ph0){
  const led = obj(await deps.kvGet(KEY)), r = obj(led[t.id]); let ph = d10(ph0 || obj(obj(r.texted)[t.email]).phone);
  if (ph.length !== 10 && deps.cell) { try { ph = d10(await deps.cell(t.email)); } catch (e) { ph = ''; } }
  if (ph.length === 10 && deps.sms) { try { await deps.sms(ph, detailLine(it, t.id, t.email), t.id); } catch (e) {} }
}

/* ── a text back from a staff cell ── */
const ACKISH = /^\s*(phone|number|#|call|ok(ay)?|k|yes|y|yep|got it|on it|thanks?|thx|ty|confirm(ed)?|👍)\s*[.!]*\s*$/i;
const ADMINISH = /^\s*admin\s*[.!]*\s*$/i;
const NOTISH = /^\s*not( real)?\s*[.!]*\s*$/i;
function mineOf(led, ph, now){ const out = []; Object.keys(led).forEach(id => { const r = obj(led[id]);
  Object.keys(obj(r.texted)).forEach(e => { const x = r.texted[e]; if (d10(x.phone) === ph && now - Date.parse(x.at) <= REPLY_MS) out.push({ id, email: e, at: x.at, lsa: r.vetted === 'lsa', answered: !!obj(r.acked)[e] || !!obj(obj(obj(r.final).people)[e]).confirmedAt, fin: !!obj(obj(r.final).people)[e] && !!r.doneAt }); });
  Object.keys(obj(obj(r.final).people)).forEach(e => { const x = r.final.people[e]; if (obj(r.texted)[e]) return; if (d10(x.phone) === ph && now - Date.parse(x.at || r.final.at) <= REPLY_MS) out.push({ id, email: e, at: x.at || r.final.at, fin: true, only: true, answered: !!x.confirmedAt }); }); });
  return out; }
async function has(deps, ph){ ph = d10(ph); if (ph.length !== 10) return false; return mineOf(obj(await deps.kvGet(KEY)), ph, deps.now()).length > 0; }
async function reply(deps, ph, body){
  ph = d10(ph); if (ph.length !== 10 || /^\s*(stop|start|unstop|help|cancel|end|quit|unsubscribe)\s*$/i.test(s(body))) return null;
  const now = deps.now(), mine = mineOf(obj(await deps.kvGet(KEY)), ph, now);
  if (!mine.length) return null;
  const lines = [];
  if (NOTISH.test(s(body)) && mine.some(m => m.lsa)) {   /* ❌ an LSA screen that was wrong */
    for (const m of mine.filter(x => x.lsa && !x.only)) { await mark(deps, m.id, m.email, 'ack', 'text reply NOT'); const r0 = await notReal(deps, m.id, m.email, 'text NOT'); if (r0.ok) lines.push('Noted — not a real emergency. The chain stopped.'); }
    return { handled: true, emergency: true, notReal: true, staff: mine[0].email, reply: lines.join('\n') || 'Noted.', leads: mine.map(m => m.id) };
  }
  const admin = ADMINISH.test(s(body));
  if (admin) { let n = 0; for (const m of mine.filter(x => !x.only)) { const e = await escalate(deps, m.id, m.email, 'text "ADMIN"'); n += e.texted; } lines.push(n ? 'Admin has been texted.' : 'Admin already has it.'); }
  const fresh = mine.filter(m => !m.answered);
  if (!fresh.length && !lines.length) return ACKISH.test(s(body)) ? { handled: true, emergency: true, already: true } : null;
  for (const m of fresh.sort((a, b) => s(b.at).localeCompare(s(a.at)))) {
    if (m.fin) { if (await confirmFinal(deps, m.id, m.email, 'text reply')) lines.push(detailLine(obj(await deps.item(m.id)), m.id, m.email)); continue; }
    const k = await mark(deps, m.id, m.email, 'ack', 'text reply'); if (!k.first) continue;
    lines.push(detailLine(obj(await deps.item(m.id)), m.id, m.email));
  }
  if (!lines.length) return { handled: true, emergency: true, already: true };
  return { handled: true, emergency: true, staff: (fresh[0] || mine[0]).email, reply: lines.join('\n'), leads: (fresh.length ? fresh : mine).map(m => m.id), admin };
}

/* the emergency page (no customer data in the HTML — its script asks for it: "seen") */
function page(tok){
  const t = JSON.stringify(s(tok)).replace(/</g, '\\u003c');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GrayCo emergency</title>'
    + '<style>body{margin:0;font:17px Arial,sans-serif;color:#0f172a;background:#fff}main{max-width:560px;margin:0 auto;padding:18px 16px}h1{font-size:20px;color:#b91c1c;margin:4px 0 10px}'
    + '.b{display:block;width:100%;box-sizing:border-box;margin:12px 0;padding:18px;border-radius:14px;border:0;font:700 20px Arial;cursor:pointer;text-align:center;text-decoration:none}'
    + '.call{background:#16a34a;color:#fff;font-size:24px}.acc{background:#1d4ed8;color:#fff}.adm{background:#fff7ed;color:#9a3412;border:2px solid #fdba74}.no{background:#fff;color:#991b1b;border:2px solid #fca5a5;font-size:17px}.crm{background:#f1f5f9;color:#0f172a;font-weight:600;font-size:16px}.row{margin:8px 0}.lbl{color:#64748b;font-size:13px}#msg{color:#b91c1c}</style></head>'
    + '<body><main><h1>🚨 GrayCo EMERGENCY</h1><div id="d">Loading…</div><button class="b call" id="call" type="button">📞 Call</button><button class="b acc" id="acc" type="button">✅ Accept — it\'s mine</button>'
    + '<button class="b adm" id="adm" type="button">📞 Call admin</button><button class="b no" id="no" type="button" hidden>❌ Not a real emergency</button>'
    + '<a class="b crm" id="crm" href="' + site() + '/#leads">Open in the CRM</a><div id="msg"></div></main><script>(function(){var T=' + t + ';'
    + 'function post(op){return fetch(location.pathname+"?emopen="+encodeURIComponent(T),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:op}),keepalive:true}).then(function(r){return r.json();});}'
    + 'function esc(v){return String(v==null?"":v).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c];});}'
    + 'function row(l,v){return v?"<div class=row><div class=lbl>"+l+"</div>"+esc(v)+"</div>":"";}'
    + 'post("seen").then(function(j){if(!j||!j.ok){document.getElementById("d").textContent=(j&&j.error)||"Not available.";return;}'
    + 'document.getElementById("d").innerHTML=row("Who",j.name)+row("What",j.kind+(j.what?" — "+j.what:""))+(j.screen?row("LSA call screened as emergency",j.screen.reason+" — “"+j.screen.quote+"”"):"")+row("Address",j.address)+(j.notes&&j.notes.length?row("Notes",j.notes.join(" · ")):"");'
    + 'if(j.lsa)document.getElementById("no").hidden=false;if(j.crm)document.getElementById("crm").href=j.crm;}).catch(function(){document.getElementById("d").textContent="Could not load — try again.";});'
    + 'document.getElementById("call").onclick=function(){post("called").then(function(j){if(j&&j.tel)location.href=j.tel;else document.getElementById("msg").textContent=(j&&j.error)||"No number.";});};'
    + 'document.getElementById("adm").onclick=function(){post("calladmin").then(function(j){if(j&&j.tel)location.href=j.tel;else document.getElementById("msg").textContent=(j&&j.error)||"Could not reach admin.";});};'
    + 'document.getElementById("no").onclick=function(){post("notreal").then(function(j){document.getElementById("msg").textContent=j&&j.ok?"Noted — not a real emergency. The chain stopped.":((j&&j.error)||"Could not save.");});};'
    + 'document.getElementById("acc").onclick=function(){post("accept").then(function(j){document.getElementById("msg").textContent=j&&j.ok?(j.taken?"Noted — "+j.taken+" already has this lead.":"✓ It\'s yours."):((j&&j.error)||"Could not save.");});};'
    + '})();</script></body></html>';
}
/* ON CALL (⚙ Team roles): { people: { email: { on, by, at } } } → the e-mails on call (active people only) */
function onCallOf(v, users){ const p = obj(obj(v).people), act = e => { const u = arr(users).find(x => x && low(x.email) === e); return !u || (u.active !== false && !/disabled|inactive|offboard/i.test(s(u.status))); };
  return Object.keys(p).map(low).filter(e => /@/.test(e) && obj(p[e]).on === true && act(e)).sort(); }
function cfgOf(v){ v = obj(v); return { lsaOn: v.lsaScreen === true, tpas: cleanTpas(v.tpas) }; }
module.exports = { reopen, spoken, KEY, ONCALL_KEY, CFG_KEY, STATS_KEY, EMERG_CHAINS, EMERG_FINAL, ROLE_LABEL, VERIFY_ROLES, periodOf, afterHours, voiceReady, isWater, kindWord, isEmerg, isLsa,
  gate, canStartEmergency, tpaCheck, tpaField, cleanTpas, verifiedOf, screenOf, screen, classifyAI, transcriptOf, possible, answered, startable, cfgOf,
  token, openLink, voiceUrl, checkToken, crmLink, line, finalLine, timeline, tick, act, voice, reply, has, page, mark, escalate, notReal, stop, onCallOf, voiceMsg, HANDS_MSG, ACKISH, ADMINISH, NOTISH };
