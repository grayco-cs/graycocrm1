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
/* who = gcStaffAuth's answer; data = the CRM lists (users). The people role decides (gc_staff says 'staff' for most). */
function noMoney(who, data){
  if (!who) return false;
  try { if (who.admin || require('./staff-role.js').isAdmin(who)) return false; } catch (e) {}
  if (adminish(who.role)) return false;
  const em = low(who.email);
  const u = arr(data && data.users).find(function(x){ return x && em && low(x.email) === em && x.active !== false; });
  if (u && adminish(s(u.role) + ' ' + s(u.payType))) return false;
  return isNoMoneyRole(u ? u.role : who.role);
}
/* PM / APM: every job takes their posts */
function postAll(r){ r = s(r); if (!r || adminish(r)) return false; return isApm(r) || (/project\s*manager|(^|[^a-z])pm([^a-z]|$)/i.test(r) && !isSuper(r)); }

const MONEY_G = /-?\$\s?-?[\d,]+(?:\.\d+)?[kKmM]?|(?<![\d.,])\d{1,3}(?:,\d{3})+\.\d{2}(?![\d%])|(?<![\d.,])\d[\d,]*(?:\.\d+)?\s?(?:dollars|usd|bucks)\b/gi;   /* patch CARRIERMAIL: also 1,250.00 and "900 dollars" */
function scrub(t){ return s(t).replace(MONEY_G, '—'); }
const DOC_PRICED = /estimate|proposal|invoice|contract|change order|(^|[^a-z])co[-\s#]?\d|receipt|payment|pay app|draw request|p\s*&\s*l|profit|price|pricing|quote to|bid to customer|statement|deposit/i;
const DOC_OK = /\bsub\b|subcontract|sub-contract|sub bid|lien waiver|plan|spec|permit|photo|scope of work|drawing|w-?9|coi\b/i;
/* a document is priced (hidden from an APM / super) by its kind / title / file name; unknown customer-facing money paper → priced */
function docPriced(d){
  if (!d) return false;
  const t = [d.kind, d.type, d.category, d.cat, d.folder, d.title, d.name, d.fileName, d.label, d.source].map(s).join(' ');
  if (d.priced === true || d.hasPrices === true) return true;
  if (d.priced === false) return false;
  return DOC_PRICED.test(t) && !DOC_OK.test(t);
}
/* a portal message thread for an APM / super: text without amounts, no priced attachments */
function thread(out){
  if (!out || typeof out !== 'object') return out;
  const o = Object.assign({}, out);
  ['messages', 'msgs', 'thread', 'items'].forEach(function(k){
    if (!Array.isArray(o[k])) return;
    o[k] = o[k].map(function(m){
      if (!m || typeof m !== 'object') return m;
      const c = Object.assign({}, m);
      ['text', 'body', 'message', 'preview'].forEach(function(f){ if (typeof c[f] === 'string') c[f] = scrub(c[f]); });
      ['files', 'attachments'].forEach(function(f){ if (Array.isArray(c[f])) c[f] = c[f].filter(function(x){ return !docPriced(x); }); });
      return c;
    });
  });
  return o;
}
const REFUSE = 'That is customer portal / pricing information — it is for PMs, the office and admins. Reply to the customer from 💬 Messages.';
module.exports = { isApm: isApm, isSuper: isSuper, isNoMoneyRole: isNoMoneyRole, noMoney: noMoney, postAll: postAll, scrub: scrub, docPriced: docPriced, thread: thread, REFUSE: REFUSE };
