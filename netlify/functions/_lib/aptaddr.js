/* GrayCo — apartment addresses and unit numbers, however people write them (owner 12/22: "Be able to accept a variety of apartment
   addresses and unit numbers for these type of places").
   One line per building or street, any of:
     110 Oak Court Dr, Memphis TN            Bldg 2: 110 Oak Court Dr          100-140 Oak Court Dr
     100, 104 & 108 Oak Court Dr             Clubhouse: 90 Oak Court Dr        110 Oak Court Dr (units 101-124)
   Units: 204 · 12-B · #204 · Apt 4B · PH-2 · "204 & 206" · "101-108". Nothing a person types is ever refused; this only helps match. */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function low(v){ return s(v).toLowerCase(); }
function key(a){ try { const k = require('./custall.js').street(a); if (k) return s(k); } catch (e) {} return low(a).split(',')[0].replace(/[^a-z0-9]+/g, ' ').trim(); }
function rest(street){ return key('1 ' + s(street)).replace(/^1\s+/, ''); }
const NUMS = /^(\d{1,6}[a-z]?(?:\s*(?:-|–|—|,|&|\+|\band\b|\bto\b|\bthrough\b|\bthru\b)\s*\d{1,6}[a-z]?(?=\s|,|-|–|&))*)\s+(?=[^\s,&-])(.+)$/i;
function parse(line){
  let t = s(line), label = '', units = '', m;
  if ((m = /^([^:]{1,60}):\s*(.+)$/.exec(t))) { label = s(m[1]); t = s(m[2]); }
  if ((m = /\s*[([]\s*(?:units?|apts?\.?|apartments?|#)?\s*([^)\]]+)[)\]]\s*$/i.exec(t))) { units = s(m[1]); t = s(t.slice(0, m.index)); }
  else if ((m = /[,;\s]+(?:units?|apts?\.?|apartments?)\s+([\w][\w\s,&–-]*)$/i.exec(t)) && !/\b\d{5}\b/.test(m[1])) { units = s(m[1]); t = s(t.slice(0, m.index)); }
  const n = NUMS.exec(t), nums = [];
  if (n) {
    const p = n[1].toLowerCase().replace(/\b(?:to|through|thru)\b|[–—]/g, '-').split(/\s*(?:,|&|\+|\band\b)\s*/);
    p.forEach(function(x){ const r = /^(\d+)[a-z]?\s*-\s*(\d+)[a-z]?$/.exec(s(x)), o = /^(\d+)/.exec(s(x)); if (r && +r[2] >= +r[1]) nums.push([+r[1], +r[2]]); else if (o) nums.push([+o[1], +o[1]]); });
  }
  return { label: label, text: t, nums: nums, street: n ? s(n[2]) : '', rest: n ? rest(n[2]) : '', units: units };
}
/* is this street address in that line? (the same street, and the number is listed or inside the range) */
function covers(line, address){
  const p = parse(line), a = /^\s*(\d+)[a-z]?\s+(.+)$/i.exec(s(address));
  if (!p.nums.length || !a) return !!key(address) && key(p.text) === key(address);
  return p.rest === rest(a[2]) && p.nums.some(function(r){ return +a[1] >= r[0] && +a[1] <= r[1]; });
}
function coversAny(prop, address){ return arr(prop && prop.addresses).some(function(l){ return covers(l, address); }); }
function bare(b){ return low(b).replace(/^(bldg|building|bld)\.?\s*/i, '').replace(/^#\s*/, ''); }
/* the street address of the building they picked or typed; '' = not known (never a guess) */
function addressOf(prop, building){
  const b = s(building); if (!b) return '';
  const L = arr(prop && prop.addresses).map(parse), one = function(l){ return l.nums.length === 1 && l.nums[0][0] === l.nums[0][1] ? l.text : ''; };
  let hit = L.filter(function(l){ return l.label && bare(l.label) === bare(b); }); if (hit.length === 1 && one(hit[0])) return hit[0].text;
  const typed = /^(\d+)[a-z]?\s+[a-z].*/i.exec(b.replace(/^[^:]{1,60}:\s*/, ''));
  if (typed) { const t = parse(b); return t.nums.length === 1 && t.nums[0][0] === t.nums[0][1] ? t.text : ''; }
  const n = /^\d+$/.test(bare(b)) ? +bare(b) : 0; if (!n) return '';
  if (L.some(function(l){ return l.label && bare(l.label) === bare(b); })) return '';
  hit = L.filter(function(l){ return l.nums.some(function(r){ return n >= r[0] && n <= r[1]; }); });
  return hit.length === 1 ? n + ' ' + hit[0].street : '';
}
function unitText(u){ u = s(u).replace(/^(?:units?|apts?|apartments?|ste|suite|unidad)\b\.?\s*#?\s*|^#\s*/i, ''); return u ? (/[,&+]|\band\b|\d\s*(?:to|thru|through)\s*\d|^\d+\s*[-–]\s*\d{3,}$/i.test(u) ? 'Units ' : 'Unit ') + u : ''; }
function bldgText(b){ b = s(b); if (!b) return ''; if (/^\d+[a-z]?\s+[a-z]/i.test(b) || /:/.test(b) || /^(tower|phase|clubhouse|office|leasing|pool|laundry|garage|gym)\b/i.test(b)) return b; return 'Building ' + b.replace(/^(bldg|building|bld)\b\.?\s*/i, ''); }
module.exports = { parse, covers, coversAny, addressOf, unitText, bldgText };
