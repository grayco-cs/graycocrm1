/* patch DLFIX (owner 12/16: "on portal if they can't download plans and they get an error make that error say to message the project manager
   and estimator for the plans or any questions, we've been having errors so at the least it needs to say that").
   A plan / file download that fails (after one quiet retry) shows ONE plain message that names the job's estimator and PM (GrayCo staff
   only — the names the sub's own job view already carries; while a job is bid the server sends no PM, so only the estimator is named),
   with 💬 Message them (the job's own message thread, prefilled — sent only when the sub presses Send) and Try again. Each failure is
   logged once to the bid-site error log / digest with kind 'download'. No e-mail, no text, nothing sent by itself. Pure helpers here (no
   React) so tools/tests/test_DLFIX.mjs can load them in node. */

const str = v => (v == null ? '' : String(v).trim());
const low = v => str(v).toLowerCase();

/** The estimator's and PM's names a sub may see on this job ({ est, pm }; '' when not set). The office line is never a person.
 *  me: the viewer's own name — never named (patch STAFFDL: the bar never tells someone to message themselves). */
export function dlContacts(job, users, me) {
  const j = job || {}, c = (j.contacts && typeof j.contacts === 'object') ? j.contacts : {}, U = Array.isArray(users) ? users : [];
  const byId = id => (id ? U.find(u => u && u.id === id) : null);
  const pc = j.planContact && typeof j.planContact === 'object' ? j.planContact : null;
  let est = pc && pc.role === 'estimator' ? str(pc.name) : '';
  if (!est) { const u = byId(j.estimatorId); est = str(u && u.name) || str(c.estName) || str(j.estimatorName); }
  let pm = '';
  if (j.pmId || j.pmName || j.pmEmail) { const u = byId(j.pmId); pm = str(u && u.name) || str(j.pmName) || str(c.pmName); }
  if (est && pm && low(est) === low(pm)) pm = '';   /* one person doing both → named once */
  if (str(me)) { if (low(est) === low(me)) est = ''; if (low(pm) === low(me)) pm = ''; }
  return { est, pm };
}

/** "Please message Gus (estimator) and Pat (project manager) …" — whoever is set; nobody → "message GrayCo". */
export function dlWho(names, es) {
  const n = names || {}, parts = [];
  if (n.est) parts.push(n.est + (es ? ' (estimador)' : ' (estimator)'));
  if (n.pm) parts.push(n.pm + (es ? ' (gerente de proyecto)' : ' (project manager)'));
  if (!parts.length) return 'GrayCo';
  return parts.join(es ? ' y ' : ' and ');
}
export function dlMessage(names, es) {
  return es
    ? 'No pudimos descargar este archivo. Por favor envíe un mensaje a ' + dlWho(names, true) + ' para los planos o cualquier pregunta.'
    : "We couldn't download this file. Please message " + dlWho(names, false) + ' for the plans or any questions.';
}
/* patch STAFFDL (owner 12/21): GrayCo staff never get "message the estimator / PM" — a plain staff line: a file missing from storage says
   so (re-upload it), anything else shows the real error. */
export function staffDlMessage(info, es) {
  const i = info || {}, why = str(i.reason);
  if (i.status === 410) return /storage/i.test(why) ? why : (es ? 'Este archivo falta en el almacenamiento — vuelva a subirlo en este trabajo.' : 'This file is missing from storage — re-upload it on this job.');
  if (i.drive) return es ? 'Este enlace de Google Drive todavía no está compartido — compártalo con cualquiera que tenga el enlace.' : "This Google Drive link isn't shared yet — share it with anyone who has the link.";
  return (es ? 'El archivo no se descargó' : "The file didn't download") + (why ? ' (' + why + ')' : '') + (es ? '. Intente otra vez.' : '. Try again.');
}
export function dlDraft(fileName, es) {
  const f = str(fileName) || (es ? 'el archivo' : 'the file');
  return es ? 'No pude descargar ' + f + ' — ¿me pueden enviar los planos?' : "I couldn't download " + f + ' — can you send the plans?';
}

/* ── the failure bus: storage.js / plandl.js report here, the app shows the bar ── */
let listener = null, reporter = null;
export function onDownloadFail(fn) { listener = fn || null; }
export function setDownloadReporter(fn) { reporter = fn || null; }
/**
 * A download failed after its quiet retry. info: { name, jobId, retry (fn), status, reason, drive } — shows the bar and logs it once.
 */
export function downloadFailed(info) {
  const i = info || {};
  try { if (reporter) reporter('download', { message: (i.drive ? 'drive link not shared: ' : 'download failed: ') + str(i.reason || '').slice(0, 160), call: i.call || 'file-url', status: i.status || 0, where: 'download' }); } catch (e) { /* never let logging break the page */ }
  if (listener) { try { listener(i); return true; } catch (e) { /* fall through */ } }
  return false;
}

/** Run fn once; on a throw wait a moment and run it once more (the quiet retry). */
export async function retryOnce(fn, waitMs = 700) {
  try { return await fn(); } catch (e) {
    if (e && (e.status === 401 || e.status === 403 || e.status === 404 || e.status === 410)) throw e;   /* a real "no" — a retry will not change it */
    await new Promise(r => setTimeout(r, waitMs));
    return fn();
  }
}

/** Is this a Google Drive / Docs link? */
export function isDriveLink(u) { return /^https:\/\/(drive|docs)\.google\.com\//i.test(str(u)); }
