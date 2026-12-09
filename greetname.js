/* greetname.js — patch GREETCO (owner 12/3: "It's Head Start, that's not a first and last name. Commercial jobs are named by
   companies." + "If the customer signs in as their name, it's their name. If they sign in as their company, then it's
   'Hi <company> team'"). ONE copy for the CRM page (index.html loads /greetname.js → window.gcGreetName) and the server
   (netlify/functions/_lib/greetname.js requires '../../../greetname.js').

   Who a message / button / greeting is addressed to:
     · a COMPANY customer (job type Commercial / Industrial / Government…, the CRM's own isCommercial / gcJob flag, a customer
       type business / commercial / company / government…, a company field on the customer, or an entity word in the name —
       Inc, LLC, Co, Corp, Church, School, Start, Authority, County, City of, District, Group, Partners, Properties, HOA…):
         a named contact person → their first name ("Hi Maria");
         else the WHOLE company name ("Hi Head Start team" in greetings, "Head Start" in buttons). A company name is never split.
     · a person (residential) → their first name ("Hi John");
     · nothing usable → "Hi there" (buttons: '' so the caller keeps its own "the customer").

   greetName(o, opt)       → greeting word: 'Maria' | 'Head Start team' | 'John' | 'there'   (opt.lang 'es' → 'equipo de Head Start' / '')
   greetName.label(o)      → button word:   'Maria' | 'Head Start'      | 'John' | ''
   greetName.parts(o)      → { kind: 'contact' | 'company' | 'person' | 'none', company, first, greet, label }
   greetName.isCompany(o)  → bool
   greetName.input(job, customers, extra) → the input built from a CRM job (+ its customer record, found by id or name)
   greetName.hi(jobOrName, customers, opt) / .who(jobOrName, customers) — the same from a job object or a plain name
   greetName.forLogin(job, customers, isMe, members, opt) → the portal greeting for WHO signed in (isMe(key) — 'e:<email>' / 'p:<10 digits>'):
       a named person's own e-mail / phone (a team member, a customer contact) → their first name; the account's own login (or
       no login: a link) → greetName(input) — a company with no person attached → "<Company> team".
   o = { client, contactName, contactFirst, first, customerType, jobType, company, commercial }
   Nothing here reads or writes data, sends anything, or depends on a person's name for a permission. */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
/* an entity word anywhere in the name ("Head Start", "ABC Roofing LLC", "First Baptist Church", "City of Memphis") */
var ENTITY = /(^|[^a-z0-9])(inc|incorporated|llc|l\.l\.c|co|corp|corporation|company|companies|church|school|schools|start|authority|county|city of|district|group|partners|partnership|properties|property|management|hoa|association|assn|ltd|lp|llp|pllc|plc|holdings|enterprises|services|solutions|construction|constructors?|contractors?|contracting|builders?|development|associates|foundation|ministries|academy|university|college|institute|hospital|clinic|center|centers|centre|apartments|investments?|realty|industries|agency|department|dept|council|international|systems|government|housing|trust|bank|sons)(\.|[^a-z0-9]|$)/i;
var CUST_TYPE = /commercial|business|company|corporate|government|municipal|\bgc\b|general contractor|property.?manag|^pm$|nonprofit|non-profit|school|church|institution|hoa\b|industrial/i;
var JOB_TYPE = /commercial|industrial|government|municipal|tenant|\bti\b/i;
var HONOR = /^(mr|mrs|ms|miss|mx|dr|rev|the)\.?$/i;
function hasEntity(n){ return ENTITY.test(s(n)); }
/* the first word of a person's name, honorifics off ("Mrs. Maria Lopez" → "Maria") — never used on a company */
function firstWord(n){
  var w = s(n).split(/[\s,&\/]+/).filter(Boolean);
  while (w.length > 1 && HONOR.test(w[0])) w.shift();
  var f = (w[0] || '').replace(/[^A-Za-zÀ-ɏ0-9'\-.]/g, '').replace(/\.$/, '');
  return HONOR.test(f) ? '' : f;
}
function isCompany(o){
  o = o || {};
  var client = s(o.client), co = s(o.company);
  if (o.commercial === true) return true;
  if (CUST_TYPE.test(s(o.customerType))) return true;
  if (JOB_TYPE.test(s(o.jobType))) return true;
  if (hasEntity(client)) return true;
  if (co && (hasEntity(co) || !client || (low(co) === low(client) && !s(o.first)))) return true;
  return false;
}
function parts(o){
  o = o || {};
  var client = s(o.client), co = s(o.company);
  if (!isCompany(o)) {
    var f = s(o.contactFirst) || s(o.first) || firstWord(client) || firstWord(o.contactName);
    return f ? { kind: 'person', company: '', first: f, greet: f, label: f } : { kind: 'none', company: '', first: '', greet: '', label: '' };
  }
  /* the company's name: its company field when the client is a person at it, else the client as written (never split) */
  var name = co && (!client || hasEntity(co) || low(co) === low(client)) ? co : (client || co);
  /* a person on the record: the contact's first name; the client itself when the client is a person at the company */
  var cands = [];
  if (s(o.contactFirst)) cands.push({ n: s(o.contactFirst), f: firstWord(o.contactFirst) });
  if (s(o.contactName)) cands.push({ n: s(o.contactName), f: firstWord(o.contactName) });
  if (co && client && low(client) !== low(co) && !hasEntity(client)) cands.push({ n: client, f: s(o.first) || firstWord(client) });
  for (var i = 0; i < cands.length; i++) {
    var c = cands[i];
    if (!c.f || hasEntity(c.n) || low(c.n) === low(name) || low(c.n) === low(client) && !co) continue;
    if (low(name).indexOf(low(c.n)) === 0) continue;   /* "Head" from "Head Start" is never a person */
    return { kind: 'contact', company: name, first: c.f, greet: c.f, label: c.f };
  }
  /* a Commercial job whose client reads like a person ("John Smith", no entity word, no business type): the whole name, no "team" */
  var plain = !hasEntity(name) && !CUST_TYPE.test(s(o.customerType)) && !co && /^[A-Z][a-z'\-]+( [A-Z]\.?)?( [A-Z][a-z'\-]+){1,2}$/.test(name);
  return name ? { kind: 'company', company: name, first: '', greet: plain ? name : name + ' team', label: name } : { kind: 'none', company: '', first: '', greet: '', label: '' };
}
function greetName(o, opt){
  opt = opt || {};
  var p = parts(o), es = low(opt.lang) === 'es';
  if (p.kind === 'company') return es ? (p.greet === p.company ? p.company : 'equipo de ' + p.company) : p.greet;
  if (p.greet) return p.greet;
  return opt.fallback != null ? opt.fallback : (es ? '' : 'there');
}
function label(o){ return parts(o).label; }

/* ── from CRM records ── */
function custOf(p, customers){
  var list = arr(customers), id = s(p && (p.customerId || p.clientId)), nm = low(p && (p.client || p.customer || p.clientName));
  return list.find(function(c){ return c && c.deleted !== true && id && s(c.id) === id; })
    || list.find(function(c){ return c && c.deleted !== true && nm && (low(c.name) === nm || low(c.company) === nm); }) || null;
}
/* a contact with their OWN e-mail / phone is their own login (portal: greeted when THEY sign in); only one with none, or the account's own, is the account's person */
function ownsAccount(x, c, p){
  var e = low(x.email), ph = s(x.phone || x.cell).replace(/\D/g, '').slice(-10);
  if (!e && !ph) return true;
  var ae = [c.email, p.clientEmail, p.customerEmail, p.email].map(low), ap = [c.phone, p.clientPhone, p.phone].map(function(v){ return s(v).replace(/\D/g, '').slice(-10); });
  return (!!e && ae.indexOf(e) > -1) || (!!ph && ap.indexOf(ph) > -1);
}
function contactOf(c, p){
  c = c || {}; p = p || {};
  var ct = c.contact && typeof c.contact === 'object' ? c.contact : null;
  return s(p.contactName) || s(p.clientContact) || s(c.contactName) || s(typeof c.contact === 'string' ? c.contact : '') || s(ct && ct.name)
    || s((arr(c.contacts).filter(function(x){ return x && typeof x === 'object' && s(x.name) && ownsAccount(x, c, p); })[0] || {}).name);
}
function input(p, customers, extra){
  p = p || {};
  var c = custOf(p, customers) || {}, client = s(p.client || p.customer || p.clientName || c.name || c.company);
  var o = {
    client: client,
    company: s(c.company),
    contactName: contactOf(c, p),
    contactFirst: s(c.contactFirst || p.contactFirst),
    first: low(c.name) === low(client) || low(c.company) === low(client) ? s(c.firstName) : '',
    customerType: [c.type, c.kind, c.customerType, p.customerType].map(s).filter(Boolean).join(' '),
    jobType: [p.jobType, p.type, p.projectType, p.division, p.sector].map(s).filter(Boolean).join(' '),
    commercial: p.isCommercial === true || p.commercial === true || p.gcJob === true || c.commercial === true || c.isCommercial === true
  };
  if (/^res/i.test(s(p.jobType)) && !o.commercial && !CUST_TYPE.test(o.customerType)) o.jobType = s(p.jobType);   /* the job's own Residential pick wins over a stray type word */
  if (extra) Object.keys(extra).forEach(function(k){ if (extra[k] != null && extra[k] !== '') o[k] = extra[k]; });
  return o;
}
function browserCustomers(){
  try { var W = root; var g = W._graycoCustomers; if (Array.isArray(g) && g.length) return g; return arr(W._crm && W._crm.customers); } catch (e) { return []; }
}
function toInput(x, customers){
  if (x && typeof x === 'object' && !Array.isArray(x)) {
    if ('client' in x && ('contactName' in x || 'customerType' in x || 'jobType' in x) && !('id' in x)) return x;   /* already an input */
    return input(x, customers || browserCustomers());
  }
  var nm = s(x), c = custOf({ client: nm }, customers || browserCustomers());
  return c ? input({ client: nm }, [c]) : { client: nm };
}
function hi(x, customers, opt){ return greetName(toInput(x, customers), opt); }
function who(x, customers){ return label(toInput(x, customers)); }

/* ── the portal: who signed in ── */
function phone10(v){ var d = s(v).replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; }
function keysOf(x){ var out = [], e = low(x && x.email), ph = phone10(x && (x.phone || x.cell || x.mobile)); if (/@/.test(e)) out.push('e:' + e); if (ph) out.push('p:' + ph); return out; }
function forLogin(p, customers, isMe, members, opt){
  var o = input(p, customers), c = custOf(p, customers) || {};
  if (typeof isMe === 'function') {
    var people = arr(members).concat(arr(c.contacts), arr(p && p.contacts)).filter(function(m){ return m && typeof m === 'object' && s(m.name) && !hasEntity(m.name); });
    for (var i = 0; i < people.length; i++) {
      var ks = keysOf(people[i]);
      if (ks.some(function(k){ try { return !!isMe(k); } catch (e) { return false; } })) { var f = firstWord(people[i].name); if (f) return { kind: 'member', greet: f, label: f }; }
    }
    /* the account's own e-mail / phone, or nobody matched: the account holder (a company with no person attached → "<Company> team") */
    var named = s(c.contactEmail || p.contactEmail);
    if (named && s(o.contactName) && isMe('e:' + low(named))) { var f2 = firstWord(o.contactName); return { kind: 'member', greet: f2, label: f2 }; }
  }
  var pr = parts(o);
  return { kind: pr.kind, greet: greetName(o, opt), label: pr.label };
}

/* patch COSTARTER (owner 12/9): the portal's starter password. User name = their e-mail (or mobile number, as before); starter
   password = the first word of the COMPANY name for a company customer / GC ("Moser Construction, LLC" → "Moser"; a leading "The" is
   skipped), else the person's first name (as before). Case never matters and punctuation is dropped (portal-access.js starterOf).
   legacy = the first-name word the portal gave before this change: it still opens an account that never chose its own password, so
   no one who was told "your first name" is locked out. Nothing is stored: the word is worked out from the job at sign-in.
   starter(p, customers) → { word, co, legacy } */
function starterWord(n){ var w = s(n).replace(/[^A-Za-z0-9'\- ]/g, ' ').split(/\s+/).filter(Boolean); if (w.length > 1 && /^the$/i.test(w[0])) w.shift(); return (w[0] || '').replace(/^['-]+|['-]+$/g, ''); }
function starter(p, customers){
  p = p || {}; var list = arr(customers), cl = low(p.client);
  var c = list.find(function(x){ return x && cl && low(x.name || x.company) === cl; }) || {};
  var legacy = s(c.firstName || p.clientFirstName || p.client || c.name).split(/\s+/)[0].replace(/[^A-Za-z0-9'-]/g, '');
  var pr = parts(input(p, list)), co = pr.kind === 'company' || pr.kind === 'contact' ? starterWord(pr.company) : '';
  return co ? { word: co, co: true, legacy: legacy } : { word: legacy, co: false, legacy: legacy };
}
greetName.starter = starter; greetName.starterWord = starterWord;
greetName.parts = parts; greetName.label = label; greetName.isCompany = isCompany; greetName.hasEntity = hasEntity; greetName.firstWord = firstWord;
greetName.input = input; greetName.custOf = custOf; greetName.hi = hi; greetName.who = who; greetName.forLogin = forLogin; greetName.keysOf = keysOf;
greetName.greetName = greetName;
if (typeof module !== 'undefined' && module.exports) module.exports = greetName;
if (typeof window !== 'undefined' && root === window) window.gcGreetName = greetName;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
