// netlify/functions/design-styles.js — patch ROOMDESIGN (owner 12/24: "Have where our employees can edit styles and also post their actual photos of that
// style"). Kitchen, bath and outdoor styles for PlanBuilder, the customer's portal and, later, the website. The rules: _lib/designstyles.js.
//   GET                 anybody: approved and shown styles only — { ok, styles:[{ id, space, name, words, tags, picks, order, shown, photos:[{ id, url, caption, cover }] }] }
//   GET ?photo=<id>     anybody: a photo of such a style (sent on to a short-lived link); any other id = 404
//   POST { op … }       staff (any role; Bearer sign-in): list, save, copy, original, order, photo, photoedit; approve / back = admin or the Marketing role
// No price, job, customer or staff name ever leaves on GET. Nothing is sent to anybody.
require('./_lib/pause').install();
const portal = require('./portal.js'), L = require('./_lib/designstyles.js'), MM = require('./_lib/mm.js'), SR = require('./_lib/staff-role.js');
exports.handler = async function(event){
  event = event || {}; const C = portal._core, m = event.httpMethod, open = { 'Access-Control-Allow-Origin': '*' };
  if (m === 'GET' || m === 'HEAD') {
    const q = event.queryStringParameters || {};
    if (q.photo) { let u = ''; try { u = await L.photoLink(C, q.photo); } catch (e) {} return u ? { statusCode: 302, headers: Object.assign({ Location: u, 'Cache-Control': 'public, max-age=900' }, open), body: '' } : { statusCode: 404, headers: Object.assign({ 'Cache-Control': 'public, max-age=60' }, open), body: '' }; }
    const list = L.publicList(await L.approved(C), function(p){ return '/.netlify/functions/design-styles?photo=' + p.id; });
    return { statusCode: 200, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' }, open), body: JSON.stringify({ ok: true, styles: list }) };
  }
  const cors = C.gcCors(event, 'GET, POST, OPTIONS'), headers = Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, cors), R = function(code, o){ return { statusCode: code, headers: headers, body: JSON.stringify(o) }; };
  if (m === 'OPTIONS') return { statusCode: 200, headers: cors, body: '' };
  if (m !== 'POST') return R(405, { ok: false, error: 'Bad request' });
  const who = await MM.orStaff(await C.gcStaffAuth(event), event); if (!who.ok) return R(who.statusCode || 401, { ok: false, error: who.error });
  let b; try { b = JSON.parse(event.body || '{}'); } catch (e) { return R(400, { ok: false, error: 'Bad request' }); } if (!b || typeof b !== 'object' || Array.isArray(b)) return R(400, { ok: false, error: 'Bad request' });
  const mkt = who.marketing === true, me = { name: String(who.name || '').trim() || (mkt ? 'Marketing' : 'Staff'), role: mkt ? 'marketing' : SR.isAdmin(who) ? 'admin' : 'staff', approve: mkt || SR.isAdmin(who) };
  try { return R(200, await L.act(C, me, b)); }
  catch (e) { if (e instanceof L.No) return R(e.code, { ok: false, error: e.message }); try { console.log('[design-styles] ' + String(e && e.message || e).slice(0, 160)); } catch (x) {} return R(500, { ok: false, error: 'That did not work. Try again in a minute.' }); }
};
