// netlify/functions/site-edit.js — patch WEBEDIT: 📣 Marketing → 🌐 Website (edit the website's pages, push live).
//   POST (signed-in CRM; admins and the Marketing Manager — by role, never by name):
//     { op: 'list' }                         every page (defaults, pushed words, saved draft), the home page, last pushes
//     { op: 'draft', slug, fields }          save a draft for one page (empty fields = discard the draft)
//     { op: 'preview', slug, fields? }       the page as it would look (HTML, noindex) — nothing is saved
//     { op: 'upload', type, data (base64), name }   a photo → its link on the website (/.netlify/functions/media?id=…)
//   Admins only:
//     { op: 'publish' }                      push every saved draft live (home: at once; service / town pages: ~2 min)
//     { op: 'undo' }                         put back what the last push replaced
//   The Marketing Manager: { op: 'ask' , pages } → a ✅ Approvals card for the admins (approving it pushes).
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
const W = require('./_lib/webedit.js');
function reply(code, body){ return { statusCode: code, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) }; }
async function handle(event, deps){
  deps = deps || {};
  if (event.httpMethod !== 'POST') return reply(405, { ok: false, error: 'POST only' });
  const w = deps.staff ? await deps.staff(event) : await require('./_lib/access.js').staff(event, { allowRestricted: true });
  if (!w || !w.ok) return reply((w && w.statusCode) || 401, { ok: false, error: (w && w.error) || 'Sign in to the CRM.' });
  const R = W.rights(w);
  if (!R.edit) return reply(403, { ok: false, error: 'Website editing is for admins and the Marketing Manager.' });
  let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (e) { return reply(400, { ok: false, error: 'Bad request' }); }
  const op = String(b.op || ''), by = String(w.name || w.email || '');
  const out = function(r, extra){ return reply(r.ok ? 200 : (r.status || 400), Object.assign({}, r, extra || {}, { status: undefined })); };
  if (op === 'list') return out(await W.call('list', {}, deps), { can: { push: R.push, mm: R.mm } });
  if (op === 'draft') return out(await W.call('draft', { slug: String(b.slug || ''), fields: b.fields || {}, by: by }, deps));
  if (op === 'preview') return out(await W.call('preview', { slug: String(b.slug || ''), fields: b.fields || undefined }, deps));
  if (op === 'upload') {   /* a photo for 📸 Job photos / the home page (shrunk in the browser first): JPEG, PNG or WebP, under 3 MB */
    const type = String(b.type || '').toLowerCase(), data = String(b.data || '');
    if (!/^image\/(jpeg|png|webp)$/.test(type)) return reply(400, { ok: false, error: 'Photos only (JPEG, PNG or WebP).' });
    if (!data || data.length > 4200000) return reply(400, { ok: false, error: 'The photo must be under 3 MB.' });
    return out(await W.call('upload', { type: type, data: data, name: String(b.name || '').slice(0, 80), by: by }, deps));
  }
  if (op === 'ask') { if (R.push) return reply(400, { ok: false, error: 'Admins push directly.' }); const c = await W.askToPush(w, b.pages, deps); return reply(c.ok ? 200 : 502, { ok: !!c.ok, error: c.error, asked: true }); }
  if (op === 'publish' || op === 'undo') { if (!R.push) return reply(403, { ok: false, error: 'Only an admin pushes the website live — use "Ask an admin to push".' }); return out(await W.call(op, { by: by }, deps)); }
  return reply(400, { ok: false, error: 'Unknown request' });
}
exports.handle = handle;
exports.handler = function(event){ return handle(event); };
