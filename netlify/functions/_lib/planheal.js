// netlify/functions/_lib/planheal.js — patch PLANHEAL (owner 12/23, Open on a plan of a bid job: "This file is missing from storage — re-upload it";
// "files shouldn't be missing, makes no sense"). When the store has no file under a plan's name, the same bytes are looked for where GrayCo keeps
// them anyway, put back under the plan's own name, and the plan opens. In this order:
//   1. another bid job (or another line) that holds the very same file (same fingerprint);
//   2. the CRM's own copy (crm-files is named by the file's fingerprint);
//   3. the ZIP it came in (an uploaded ZIP is never removed) — unpacked again, and every other lost file of that ZIP goes back with it.
// Only a file whose fingerprint (sha-256) is the same is ever put back; a plan without one matches on the name and the exact size inside its own
// ZIP. Nothing is deleted or replaced. deps: { get(bucket, path) → Buffer | null, put(path, buf, type), list(prefix, search) → [name],
// has(path) → bool, plans() → [{ items }], unzip(buf) → { files }, BUCKET }
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function sha(b){ return crypto.createHash('sha256').update(b).digest('hex'); }
function safeName(n){ return s(n).replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^[._]+/, '').slice(-80) || 'file'; }
const HEX = /^[0-9a-f]{64}$/, STAFF = /^staff\/[A-Za-z0-9._\/-]{3,300}$/;
/* the part of the fingerprint that is in the stored name (staff/plans/<job>/<16>-…, staff/lead-inbox/<24>-…) */
function part(ref){ const m = /^staff\/(?:plans\/[^/]+|lead-inbox)\/([0-9a-f]{16,64})-/.exec(s(ref)); return m ? m[1] : ''; }
async function heal(item, d){
  const ref = s(item && item.fileRef), full = HEX.test(s(item && item.sha)) ? s(item.sha) : '', bit = full || part(ref);
  if (!STAFF.test(ref) || ref.indexOf('..') > -1) return { ok: false, why: 'not a plan' };
  const same = function(b){ return !!b && b.length > 0 && (bit ? sha(b).indexOf(bit) === 0 : false); };
  const back = async function(b, from, put){ await d.put(ref, b, s(item.type)); return { ok: true, from: from, also: put || 0 }; };
  if (bit) {
    try {
      const seen = {}; let tries = 0;
      for (const p of arr(await d.plans())) for (const x of arr(p && p.items)) { const r = s(x && x.fileRef);
        if (r === ref || seen[r] || !STAFF.test(r) || !(s(x.sha).indexOf(bit) === 0 || part(r).indexOf(bit.slice(0, 16)) === 0) || tries >= 4) continue;
        seen[r] = 1; tries++; const b = await d.get(d.BUCKET, r); if (same(b)) return await back(b, 'another copy'); }
    } catch (e) {}
    try { for (const n of arr(await d.list('crm-files', '', bit)).slice(0, 3)) { if (s(n).indexOf(bit) !== 0) continue; const b = await d.get('crm-files', n); if (same(b)) return await back(b, 'the CRM'); } } catch (e) {}
  }
  const zip = s(item.from); if (!/\.zip$/i.test(zip)) return { ok: false, why: 'no other copy' };
  try {
    const day = new Date(s(item.at) || Date.now()), months = [0, -1].map(function(k){ return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + k, 1)).toISOString().slice(0, 7); }), end = '-' + safeName(zip);
    for (const m of months) for (const n of arr(await d.list(d.BUCKET, 'staff/' + m, end)).slice(0, 6)) {
      if (!s(n).endsWith(end)) continue;
      const zb = await d.get(d.BUCKET, 'staff/' + m + '/' + n); if (!zb || !zb.length) continue;
      let z = null; try { z = d.unzip(zb); } catch (e) { continue; }
      const hit = arr(z.files).find(function(f){ return bit ? same(f.data) : f.name === s(item.name) && f.data.length === Number(item.size); });
      if (!hit) continue;
      const out = await back(hit.data, 'its ZIP');
      /* the rest of that ZIP on this job: put back what is lost too, so nobody meets the next one */
      const mine = arr(d.items).filter(function(x){ return x && s(x.from) === zip && s(x.fileRef) !== ref && STAFF.test(s(x.fileRef)) && HEX.test(s(x.sha)); }).slice(0, 200), by = {};
      z.files.forEach(function(f){ by[sha(f.data)] = f; });
      for (let i = 0; i < mine.length; i += 8) await Promise.all(mine.slice(i, i + 8).map(async function(x){ const f = by[x.sha]; try { if (f && !(await d.has(s(x.fileRef)))) { await d.put(s(x.fileRef), f.data, s(x.type)); out.also++; } } catch (e) {} }));
      return out;
    }
  } catch (e) {}
  return { ok: false, why: 'no other copy' };
}
module.exports = { heal: heal, part: part };
