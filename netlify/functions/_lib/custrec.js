/* Which customer record belongs to a job. Two customers can have the same name (two "John Smith" are two people), so the job's own customer
   number decides and a name never opens, mails or shows the other person's data.
     sure(list, p)   the record whose e-mail / mobile may sign in to this job or be filled in for it, or null. The number first. By name only when the
                     job has no number and the name is ONE person (two copies with the same e-mail or mobile are one person), and the job's own
                     e-mail / mobile does not say it is somebody else.
     named(list, p)  the number first, then the one person with that name: where a mail goes when the job has no e-mail
     any(list, p)    the number first, then the first record with that name: only for "is it a company", settings and the like */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function phone10(v){ const d = s(v).replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; }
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
function sameName(list, p){ const nm = low(p && (p.client || p.customer || p.clientName)); return nm ? list.filter(function(c){ return c.deleted !== true && !s(c.mergedInto) && (low(c.name || c.company) === nm); }) : []; }
function onePerson(l){ return l.length > 0 && l.every(function(c){ return c === l[0] || meet(em(c), em(l[0])) || meet(ph(c), ph(l[0])); }); }
function named(list, p){
  list = arr(list); const c = byId(list, idOf(p)); if (c) return c;
  if (idOf(p)) return null;
  const l = sameName(list, p); return onePerson(l) ? l[0] : null;
}
function sure(list, p){
  const c = named(list, p); if (!c || idOf(p)) return c;
  const pe = mails([p.clientEmail, p.customerEmail, p.email]), pp = phones([p.clientPhone, p.customerPhone, p.phone]), ce = em(c), cp = ph(c);
  if (meet(pe, ce) || meet(pp, cp)) return c;
  return (pe.length && ce.length) || (pp.length && cp.length) ? null : c;
}
function any(list, p){ list = arr(list); return byId(list, idOf(p)) || sameName(list, p)[0] || null; }
module.exports = { sure: sure, named: named, any: any, sameName: function(list, p){ return sameName(arr(list), p); } };
