/* patch FAILMAIL (owner 12/22: "when something fails for a sub on site have them email the estimator in the project").
   Anything a sub taps that fails → one bar says what went wrong, with ✉️ E-mail <the job's estimator>. The sub's own mail app opens with
   the project, the problem and who they are filled in; nothing is sent by itself. No job open / nobody set → the bids mailbox.
   Not here: what the sub can fix in the form (400), sign-in (401), a newer copy (409), papers still missing (its own message). */
import { psContact, PS_FALLBACK } from './plansSoon.js';
import { dlContacts } from './dlfail.js';

const str = v => (v == null ? '' : String(v).trim());

export function failWho(job, users) {
  const c = psContact(job, users), n = dlContacts(job, users);
  const name = c.role === 'estimator' ? n.est : c.role === 'pm' ? n.pm : '';
  return { email: c.email, role: c.role, name: name || (c.role === 'office' ? 'GrayCo' : c.email) };
}
/** o: { job, users, user, what, file, es, bid } — bid: the bid itself would not go → they e-mail the bid (the bids mailbox gets a copy). */
export function failMailto(o) {
  const i = o || {}, es = !!i.es, w = failWho(i.job, i.users), title = str(i.job && i.job.title), u = i.user || {};
  const me = [str(u.name), str(u.company), str(u.phone)].filter(Boolean).join(' · ');
  const L = [
    es ? 'Hola' + (w.role === 'office' ? '' : ' ' + w.name.split(' ')[0]) + ',' : 'Hi' + (w.role === 'office' ? '' : ' ' + w.name.split(' ')[0]) + ',', '',
    i.bid ? (es ? 'Mi oferta no pasó en el sitio de GrayCo. Mi oferta es:' : "My bid would not go through on the GrayCo bid site. My bid is:") : (es ? 'Tuve un problema en el sitio de GrayCo.' : 'I had a problem on the GrayCo bid site.'), '',
    title && (es ? 'Proyecto: ' : 'Project: ') + title, str(i.file) && (es ? 'Archivo: ' : 'File: ') + str(i.file), str(i.what) && (es ? 'Lo que decía: ' : 'What it said: ') + str(i.what).slice(0, 300), me && (es ? 'De: ' : 'From: ') + me].filter(x => x === '' || x);
  const subject = (i.bid ? (es ? 'Oferta: ' : 'Bid: ') : (es ? 'Problema en el sitio de ofertas: ' : 'Bid site problem: ')) + (title || 'GrayCo');
  return 'mailto:' + w.email + '?' + (i.bid && w.email !== PS_FALLBACK ? 'cc=' + PS_FALLBACK + '&' : '') + 'subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(L.join('\n'));
}

/* ── the bus: auth.js api() and the save handler report here; the app shows the bar (subs only) ── */
let listener = null, last = { msg: '', at: 0 }, tapAt = 0;
try { ['pointerdown', 'keydown', 'change'].forEach(k => window.addEventListener(k, () => { tapAt = Date.now(); }, true)); } catch (e) { /* node */ }
export function onSiteFail(fn) { listener = fn || null; }
const OWN = /^(file-url|link-state|client-error|plans-zip)$/;   /* a failed download has its own bar (dlfail.js) */
export function siteFailed(info) {
  const i = info || {}, st = Number(i.status) || 0, msg = str(i.message);
  if (!listener || !msg || OWN.test(str(i.call)) || (i.call === 'save' && /^(bids|activity|acks|bid-draft:.*)$/.test(str(i.key)))) return false;   /* a bid says it in the bid form; the page's own log is not theirs to fix */
  if (st === 400 || st === 401 || st === 409 || /can't go through until GrayCo has a valid/.test(msg)) return false;
  if (Date.now() - tapAt > 25000) return false;   /* a quiet background refresh is not something they did */
  let shown = false; try { shown = listener({ msg, at: Date.now() }) !== false; } catch (e) { shown = false; }
  if (shown) last = { msg, at: Date.now() };
  return shown;
}
/** The bar already says it → no second red pop-up with the same words. */
export function failSaid(msg) { return !!last.msg && last.msg === str(msg) && Date.now() - last.at < 5000; }
