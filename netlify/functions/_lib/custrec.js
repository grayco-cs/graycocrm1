/* Which customer record belongs to a job. Two customers can have the same name (two "John Smith" are two people), so the job's own customer
   number decides and a name never opens, mails or shows the other person's data.
     sure(list, p)   the record whose e-mail / mobile may sign in to this job or be filled in for it, or null. The number first. By name only when the
                     job has no number and the name is ONE person (two copies with the same e-mail or mobile are one person), and the job's own
                     e-mail / mobile does not say it is somebody else.
     named(list, p)  the number first, then the one person with that name: where a mail goes when the job has no e-mail
     people(list, name)  the records with that name, one group per person
     An empty copy (the same name, no e-mail, no phone, no other address) is the same customer when only ONE person has the name: it never takes a sign-in
     away. With an address of its own it may be somebody else, so it stays apart.
     any(list, p)    the number first, then the first record with that name: only for "is it a company", settings and the like */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function nmOf(v){ return low(v).replace(/\s+/g, ' '); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function phone10(v){ if (/(?:ext(?:ension)?\.?|x|#)\s*\d{1,8}\s*$/i.test(s(v))) return ''; const d = s(v).replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; }   /* patch LSAEXT: a number with an extension: its last 10 digits are somebody else's phone */
function idOf(p){ return s(p && (p.customerId || p.clientId || p.custId)); }
function mails(l){ return l.map(low).filter(function(x){ return x.indexOf('@') > 0; }); }
function phones(l){ return l.map(phone10).filter(Boolean); }
function meet(a, b){ return a.some(function(x){ return b.indexOf(x) > -1; }); }
function em(c){ return mails([c.email]); }
function ph(c){ return phones([c.phone, c.cell, c.mobile]); }
function byId(list, id){
  let c = id ? list.find(function(x){ return s(x.id) === id; }) : null;
  for (let i = 0; c && s(c.mergedInto) && i < 5; i++) { const n = list.find(function(x){ return s(x.id) === s(c.mergedInto); }); if (!n || n === c) break; c = n; }
  return c || null;
}
function sameName(list, p){ const nm = nmOf(p && (p.client || p.customer || p.clientName)); return nm ? list.filter(function(c){ return c.deleted !== true && !s(c.mergedInto) && (nmOf(c.name || c.company) === nm); }) : []; }
function full(c){ return em(c).length > 0 || ph(c).length > 0; }
function street(c){ return low(typeof c.address === 'string' ? c.address : '').replace(/[^a-z0-9 ]+/g, ' ').trim().split(/\s+/).slice(0, 2).join(' '); }
function copyOf(c, of){ return !full(c) && (!street(c) || street(c) === street(of)); }
function people(l){
  const g = [], rest = [];
  l.forEach(function(c){ if (!full(c)) { rest.push(c); return; } const k = g.find(function(x){ return x.some(function(y){ return meet(em(c), em(y)) || meet(ph(c), ph(y)); }); }); if (k) k.push(c); else g.push([c]); });
  const one = g.length === 1 ? g[0] : null;
  rest.forEach(function(c){ const k = one && copyOf(c, one[0]) ? one : g.find(function(x){ return !full(x[0]) && x.every(function(y){ return !street(c) || !street(y) || street(c) === street(y); }); }); if (k) k.push(c); else g.push([c]); });
  return g;
}
function named(list, p){
  list = arr(list); const c = byId(list, idOf(p));
  if (c && full(c)) return c;
  if (c) { const g = people(sameName(list, { client: c.name || c.company })).find(function(x){ return x.indexOf(c) >= 0; }); return g ? g[0] : c; }   /* the number points to an empty copy */
  if (idOf(p)) return null;
  const g = people(sameName(list, p)); return g.length === 1 ? g[0][0] : null;
}
function sure(list, p){
  const c = named(list, p); if (!c || byId(arr(list), idOf(p)) === c) return c;
  const pe = mails([p.clientEmail, p.customerEmail, p.email]), pp = phones([p.clientPhone, p.customerPhone, p.phone]), ce = em(c), cp = ph(c);
  if (meet(pe, ce) || meet(pp, cp)) return c;
  return (pe.length && ce.length) || (pp.length && cp.length) ? null : c;
}
function any(list, p){ list = arr(list); return byId(list, idOf(p)) || sameName(list, p)[0] || null; }
module.exports = { sure: sure, named: named, any: any, sameName: function(list, p){ return sameName(arr(list), p); }, people: function(list, name){ return people(sameName(arr(list), { client: name })); }, byId: function(list, id){ return byId(arr(list), s(id)); }, idOf: idOf };
