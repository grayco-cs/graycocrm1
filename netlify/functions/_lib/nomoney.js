/* ============================================================================
   GrayCo — NO CUSTOMER MONEY for APMs and supers (patch PMPOSTALL, owner 12/21).   netlify/functions/_lib/nomoney.js
   "APMs and supers don't see any money things with these jobs" + "they can see sub bids and sub signed contracts but not final bids
   numbers" + "APMs and supers don't see or edit any customer portal info and they only have access to the documents without pricing"
   + "they can see questions, comments etc from the portal in their messages and reply from messages".
   By ROLE, never a name: the person's CRM people role (users list, by sign-in e-mail) or the gc_staff role. Admin / owner / office
   are never "no money". Pure helpers; the callers (portal.js, portal-cfg.js, gc-portal.js, gc-docs.js, portal-access.js) refuse or strip.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }

function isApm(r){
  try { if (require('./apmrole.js').isApmRole(r)) return true; } catch (e) {}
  return /(^|[^a-z])apm([^a-z]|$)|assistant\s*(p\.?\s*m\b|project\s*manager)/i.test(s(r));
}
function isSuper(r){ r = s(r); return /^(superintendent|field supervisor)$/i.test(r) || (/super|\bsupt\b/i.test(r) && !/office|admin|owner|assistant|\bapm\b|project manager/i.test(r)); }
function adminish(r){ return /admin|owner|office|book|account/i.test(s(r)); }
/* the role text alone */
function isNoMoneyRole(r){ r = s(r); if (!r || adminish(r)) return false; return isApm(r) || isSuper(r); }
/* a role an admin created counts as the role it is based on (gc_roles: in data, or the one last read here) */
function based(r, data){ try { return require('./roles.js').gateText(r, data); } catch (e) { return s(r); } }
/* who = gcStaffAuth's answer; data = the CRM lists (users). The people role decides (gc_staff says 'staff' for most). */
function noMoney(who, data){
  if (!who) return false;
  try { if (who.admin || require('./staff-role.js').isAdmin(who)) return false; } catch (e) {}
  if (adminish(based(who.role, data))) return false;
  const em = low(who.email);
  const u = arr(data && data.users).find(function(x){ return x && em && low(x.email) === em && x.active !== false; });
  if (u && adminish(based(u.role, data) + ' ' + s(u.payType))) return false;
  return isNoMoneyRole(based(u ? u.role : who.role, data));
}
/* patch TKNOMONEY: may this person see our prices and costs (the takeoff)? Admins and the office yes; else the role in the people list decides (a PM, an
   estimator, a position that may see estimates in positions-core, sales); a superintendent, an APM, the field, marketing and a role nobody knows: no.
   data = the CRM lists (users); null = they could not be read: then only admins and the office */
const isOff = function(u){ return u.active === false || !!(u.offboarded || u.deactivated || u.deleted || u.archived) || /^(inactive|deactivated|disabled|offboarded|terminated)$/i.test(s(u.status)); };
const rowsOf = function(who, data){ const em = low(who && who.email); return arr(data && data.users).filter(function(x){ return x && em && low(x.email) === em; }); };
/* switched off in the people list (on every row with this e-mail): nothing, also when the sign-in still works */
function switchedOff(who, data){ const R = rowsOf(who, data); return R.length > 0 && R.every(isOff); }
function seesPrices(who, data){
  if (!who || who.ok === false || who.active === false || switchedOff(who, data)) return false;
  try { if (who.admin || require('./staff-role.js').isAdmin(who)) return true; } catch (e) {}
  if (who.office === true) return true;
  if (!data || noMoney(who, data)) return false;
  const P = require('./positions-core.js'), R = rowsOf(who, data).filter(function(x){ return !isOff(x) && s(x.role || x.title); });
  const ofRole = function(r){ r = based(r, data); if (!r) return null; if (isNoMoneyRole(r)) return false; if (/^(owner|admin|administrator|office|office manager|bookkeeper|accounting|accountant)$/i.test(r) || /^sales\b/i.test(r)) return true;
    const id = P.fromPeopleRole(r), p = P.PRESETS[id] || Object.keys(P.PRESETS).map(function(k){ return P.PRESETS[k]; }).find(function(x){ return low(x.title) === low(r); });
    if (p) return p.caps.indexOf('estimates.view') > -1;
    return /estimat/i.test(r) || postAll(r) ? true : null; };
  if (R.length) return R.every(function(u){ return ofRole(u.role || u.title) === true; });   /* two rows for one e-mail: the one with fewer rights decides */
  const a = P.derive({ role: 'staff', profile: who.profile }), byProfile = s(who.profile) ? a.ok && a.caps.indexOf('estimates.view') > -1 && a.preset !== 'apm' : null, byRole = ofRole(who.role);
  if (byProfile === false || byRole === false) return false;
  return byRole === true || byProfile === true || who.estimator === true;
}
/* PM / APM: every job takes their posts */
function postAll(r){ r = s(r); if (!r || adminish(r)) return false; return isApm(r) || (/project\s*manager|(^|[^a-z])pm([^a-z]|$)/i.test(r) && !isSuper(r)); }

/* ══ the shared rule (patch UPDNOMONEY): the CRM page uses these lines word for word (tools/jobupdates.js, put there by tools/patch_UPDNOMONEY.py).
   No look-behind in a pattern: an iPhone before iOS 16.4 cannot read one, and the whole page part would be missing. ══ */
/* the positions the CRM itself offers whose work is with prices. Any other title, also one typed in by hand, counts as one that sees no money */
const SEES = /^(admin|administrator|owner|owner ?\/ ?admin|admin ?\/ ?owner|office( manager| admin)?|book ?keeper|accountant|accounting|((senior|sr\.?|lead|insurance( restoration)?|roofing|environmental|mitigation|residential|commercial) )*(project manager|p\.?m\.?|estimator)|roofing manager|insurance( restoration)?( manager)?|mitigation( manager)?|sales.*|canvasser)$/i;
function moneyRole(r){ return s(r).split(/\s*[\/,&+]\s*/).every(function(x){ return SEES.test(x.replace(/\s+/g, ' ')); }); }
const MONEY_G = /[-−]?[$€£](?:\s?[-−]?\d(?:[\d,]*\d)?(?:\.\d+)?|\.\d\d?(?![\d,.]))(?:\s?(?:[km]|million|thousand|grand)\b)?/gi;
/* patch CARRIERMAIL: amounts without a dollar sign too ("18,450", "18450.22", "18.4k", "USD 900", "we paid 900"). Dates, times, phone numbers, sizes and
   counts with a unit, claim / PO / permit / invoice numbers stay readable. In doubt an amount word right before the number decides. */
const NUM_G = /(\b(?:usd|us)\s?|^|[^\w.,#\/])(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d+)?)(\s?(?:k|million|thousand|grand)\b)?(\s?(?:(?:dollars?|usd|bucks)\b|\$(?!\s?\d)))?(?!\w)/gi;
const UNIT = /^\s?-?(?:%|percent|°|['"′″’”]|[x×]\s?\d|(?:s\.?\s?f|l\.?\s?f|s\.?\s?y|sq|squares?|square|linear|lineal|ft|foot|feet|inch(?:es)?|yds?|yards?|c[yf]|cu|cubic|gals?|gallons?|lbs?|pounds?|tons?|btus?|cfm|psi|amps?|volts?|watts?|kw|gpp|rpm|mph|mi|miles?|h(?:ou)?rs?|days?|min(?:ute)?s?|weeks?|months?|years?|people|sheets?|pcs|pieces?|box(?:es)?|bundles?|rolls?|tiles?|bricks?|blocks?|screws?|nails?|windows?|doors?|rooms?|steps?|stairs?|lumens?|mm|cm|photos?|pictures?|pages?|files?|items?|jobs?|messages?|updates?|readings?|pints?|units?|fans?)\b)/i;
const ID_ANY = /\b(?:claim|policy|p\.?\s?o\.?|permit|file|licen[sc]e|model|serial|id)\s*(?:#|no\.?|numbers?|num\.?|nr\.?)\s*:?\s*(?:is\s+)?$/i;
const ID_ID = /\bid\s*:?\s*$/i, ADDRESS = /^\s+(?:[NSEW]\.?\s+)?(?:[A-Z][\w.'-]{0,20}\s+){1,3}(?:St|Ave|Rd|Dr|Ln|Blvd|Ct|Cir|Cv|Cove|Pl|Way|Hwy|Pkwy|Street|Avenue|Road|Drive|Lane|Boulevard|Court|Circle|Place|Highway|Parkway)\b/;
const ID_LOOSE = /(?:\b(?:claim|policy|p\.?\s?o\.?|permit|file|licen[sc]e|model|serial|job|lot|unit|suite|ste|apt|room|gate|code|zip|invoice|estimate|check|order|ref|slip|id|no\.?|number)|#)\s*:?\s*(?:is\s+)?$/i;
const PAY = 'quotes?|quoted|bids?|contracts?|zelle[ds]?|venmo(?:ed)?|cash(?:app)?|paid|pays?|owe[ds]?|costs?|priced?|deductible|balance|deposit|amount|payment|budget|charge[ds]?|billed|worth|rcv|acv|holdback|hold back', PAY_NEXT = new RegExp('\\b(?:' + PAY + ')\\s*:?\\s*(?:(?:is|was|of|for|about|only|us|you|them|him|her|the|a|an|be|will|now|just)\\s+){0,3}$', 'i'),
  PAY_NEAR = new RegExp('\\b(?:' + PAY + '|totals?|supplements?|approved?s?|depreciation|settle\\w*|profit|margin|net|gross|wired?|issued?|remit\\w*|(?:invoice|check|estimate|change order|proposal) (?:for|of|is|was))\\b[^.;\\n\\d]{0,25}$', 'i'), YEAR = /\b(?:in|since|by|until|from|jan\w*|feb\w*|mar\w*|apr\w*|may|june?|july?|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*)\.?\s$/i;
/* a phone number or a ZIP code: never an amount, also right after "deposit" */
const KEEP = /(?:\(\d{3}\)|\b\d{3})[\s.\-]{0,2}\d{3}[\s.\-]\d{4}(?!\d)|\b(?:TN|MS|AR|MO|KY|AL)\.?\s+\d{5}(?!\d)/g;
function kept(str, off){ const a = Math.max(0, off - 24), w = str.slice(a, off + 60), i = off - a; let m; KEEP.lastIndex = 0; while ((m = KEEP.exec(w)) && m.index <= i) { if (i < m.index + m[0].length) return true; } return false; }
function amount(all, pre, n, big, post, off, str){
  const after = str.slice(off + all.length, off + all.length + 16), before = str.slice(Math.max(0, off - 60), off), comma = n.indexOf(',') > 0;
  if (pre || post) return true; if (!big && !comma && kept(str, off)) return false;
  if (UNIT.test((big || '') + after) && !(/^\s?["'′″’”]/.test(after) && (comma || parseFloat(n) >= 1000 || /“[^”]*$/.test(before)))) return false;   /* a closing quote is no inch mark: “Kitchen, 21,507” */
  if (ID_ANY.test(before) || ID_ID.test(before)) return false; if (big) return true;
  if (comma) return true;
  if (ADDRESS.test(str.slice(off + all.length, off + all.length + 70))) return false;
  if ((/^[\/\-:]\d/.test(after) && !(after[0] === '/' && n.length > 4)) || /[\w)]-$|\d:$|\)\s?$/.test(before)) return false;   /* a date, a time, a phone number, a part of a longer number */
  if (/\b(?:net|gross|total) claim\s*:?\s*(?:is\s+)?$/i.test(before)) return parseFloat(n) >= 10;
  if (/^\d{3,}\.\d{2}$/.test(n) || /^\s?(?:(?:by|via|through|in)\s(?:zelle|cash|venmo|check)\b|(?:to|and|-)\s?[\d,.]+\s?(?:dollars|usd|bucks)\b)/i.test(str.slice(off + all.length, off + all.length + 30))) return true; if (ID_LOOSE.test(before) || n.length >= 9 || (/^(19|20)\d\d$/.test(n) && YEAR.test(before))) return false;
  if (/^\s(?:deposit|down payment|payment|deductible|supplement|holdback)\b/i.test(after)) return parseFloat(n) >= 100;   /* "5000 deposit" */
  const v = parseFloat(n); return (v >= 10 && PAY_NEXT.test(before)) || (v >= 100 && PAY_NEAR.test(before));
}
function scrub(t){ return s(t).replace(MONEY_G, '—').replace(NUM_G, function(all, lead, n, big, post, off, str){
  const pre = /^us/i.test(lead), k = lead.length; return amount(all.slice(k), pre, n, big, post, off + k, str) ? (pre ? '' : lead) + '—' : all; }); }
/* ══ end of the shared rule ══ */
const DOC_PRICED = /estimate|proposal|invoice|contract(?!or)|change order|(^|[^a-z])co[-\s#]?\d|receipt|payment|pay app|draw request|p\s*&\s*l|profit|price|pricing|quote to|bid to customer|statement|deposit/i;
/* patch PAPERWORDS (code check 12/26): a priced word wins ("Proposal - Sub floor repair", "Invoice - Planters Row"); only a paper that clearly is a sub's, a lien
   waiver or the contract drawings stays open. The page's docPriced (tools/pmpostall.js) is the same rule. */
const DOC_SUBS = /\bsub(?:'s)?[\s-]*(?:bid|contract|quote|estimate|proposal|invoice|agreement|receipt|payment|pay app|change order)|subcontract(?!or)|\blien waiver|\bcontract (?:drawing|plan|spec)s?\b/i;
const CAT_OPEN = /^(?:job |site |floor |building )*(?:plans?|drawings?|blueprints?|specs?|specifications|permits?|photos?|pictures|coi|w-?9|insurance certificates?|sub (?:bids?|contracts?)|subcontracts?|lien waivers?)$/i;
const words = function(v){ return s(v).replace(/[_\s]+/g, ' '); };
/* the job's, customer's and street's own words say nothing about what a paper is */
function unname(t, names){
  arr(names).map(words).filter(function(n){ return n.length > 3; }).sort(function(a, b){ return b.length - a.length; }).forEach(function(n){
    t = t.replace(new RegExp('(^|[^a-z0-9])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[ -]+') + '(?![a-z0-9])', 'gi'), '$1 '); });
  return t;
}
/* the names of one job, for unname() */
function namesOf(p){ if (!p) return []; const a = s(p.address); return [p.name, p.client, p.customer, p.customerName, p.clientName, p.gc, a, a.split(',')[0], a.split(',')[0].replace(/^\s*\d+\s+/, '')].map(s).filter(Boolean); }
/* a document is priced (hidden from an APM / super) by its kind / category, else by its title / file name */
function docPriced(d, names){
  if (!d) return false;
  if (d.priced === true || d.hasPrices === true) return true;
  if (d.priced === false) return false;
  const cat = [d.category, d.cat, d.folder, d.kind].map(words).filter(Boolean);
  if (cat.some(function(c){ return DOC_PRICED.test(c) && !DOC_SUBS.test(c); })) return true;
  if (cat.some(function(c){ return CAT_OPEN.test(c); })) return false;
  const t = unname([d.type, d.title, d.name, d.fileName, d.label, d.source].concat(cat).map(words).join(' '), names);
  return DOC_PRICED.test(t) && !DOC_SUBS.test(t);
}
/* a portal message thread for an APM / super: text without amounts, no priced attachments */
function thread(out, job){
  if (!out || typeof out !== 'object') return out;
  const o = Object.assign({}, out), names = namesOf(job);
  ['messages', 'msgs', 'thread', 'items'].forEach(function(k){
    if (!Array.isArray(o[k])) return;
    o[k] = o[k].map(function(m){
      if (!m || typeof m !== 'object') return m;
      const c = Object.assign({}, m);
      ['text', 'body', 'message', 'preview'].forEach(function(f){ if (typeof c[f] === 'string') c[f] = scrub(c[f]); });
      ['files', 'attachments'].forEach(function(f){ if (Array.isArray(c[f])) c[f] = c[f].filter(function(x){ return !docPriced(x, names); }); });
      return c;
    });
  });
  return o;
}
const REFUSE = 'That is customer portal / pricing information — it is for PMs, the office and admins. Reply to the customer from 💬 Messages.';
module.exports = { isApm: isApm, isSuper: isSuper, isNoMoneyRole: isNoMoneyRole, noMoney: noMoney, seesPrices: seesPrices, switchedOff: switchedOff, moneyRole: moneyRole, postAll: postAll, scrub: scrub, docPriced: docPriced, namesOf: namesOf, thread: thread, REFUSE: REFUSE };
