/* netlify/functions/_lib/mktpost.js — patch MKTEITHER: one place for the rules every marketing POST follows.

   Owner (12/28): "I want to eventually auto post our marketing posts but for now admin reviews and so does marketing manager anyone that
   approves sends it in" · "The customers do not have to ok us posting pics. We will post pics".

   * A post (single, calendar, holiday, review thank-you, trend-timed, the week, a retry) shows at once to the Admins and the Marketing Manager
     (both of his sign-ins: the marketing profile, and an employee whose position is Marketing Manager). The FIRST yes sends it: now, or at the
     time on the post. The office keeps what it could do before. Ad money, payouts, giveaways and e-mail campaigns are NOT posts: their own rules.
   * NO customer OK is needed for a picture or a video of any job. Only when it is recorded that this customer asked us not to, the card says so
     in one line (askedNot); it does not block. The CRM's own automatic picks leave those jobs out; a person may still pick them.
   * patch POSTCARDS (owner 12/29: "these marketing posts I'm approving, I want to see the post and the photo going with it to approve it, and be
     able to edit words"): the card of a week shows each post by itself (day, pictures, the words of each network, one warning line) and each one is
     approved, left out, taken back or edited alone (decideOne); the card stays until every post of it is decided. A post whose time has passed
     never goes out at the yes: it gets the next open time of the post calendar (nextTimes), and the card and the answer say which.
   * Posting by itself is OFF until an Admin turns on "Post by itself without a review" (gc_mkt_admin mm.autoPost), whatever stage is saved. */
'use strict';
const POSTS = { social_post: 1, soc_week: 1, mkt_postretry: 1 };
const ASKED = 'This customer asked us not to post their job.';
const NET = { facebook: 'Facebook', instagram: 'Instagram', gbp: 'Google', tiktok: 'TikTok', linkedin: 'LinkedIn' };
const WARN = { price: 'Mentions a price or an offer: please read.', insurance: 'Mentions insurance: please read.', customer: 'Uses what a customer said or wrote: please read.' }, VIEW = 2;
/* the network gave no answer (slow, or we were cut off): it may be out, so nobody is told "not posted" and nothing is sent again by itself */
const UNSURE = 'No answer came back, so it may be out already';
function unsure(e){ return /no answer|may be out|HTTP 5\d\d|timed? ?out|aborted/i.test(s(e)); }
const NKEY = 'gc_mkt_notice', AQ = 'gc_approval_queue', FRESH_MS = 5 * 864e5;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function M(){ return require('./mkt.js'); }
function MM(){ return require('./mm.js'); }
function SC(){ return require('./soc-content.js'); }
function C(){ return require('./mkt-content.js'); }
function BT(){ return require('./besttime.js'); }   /* patch BESTTIME: where the time of a post comes from */
function core(){ return require('../portal.js')._core; }
let nowFn = function(){ return Date.now(); };
function iso(t){ return new Date(t == null ? nowFn() : t).toISOString(); }
function isPost(x){ return !!(x && POSTS[s(typeof x === 'string' ? x : x.kind)]); }

/* it is recorded on the job that this customer asked us not to post it (a later recorded yes wins) */
function askedNot(doc, p){
  if (!p) return false;
  const r = doc && doc.perms && doc.perms['job_' + s(p.id)];
  if (r && !r.del && typeof r.asked === 'boolean') return r.asked;
  if (r && !r.del && typeof r.marketing === 'boolean') return r.marketing === false;
  return p.marketingOptOut === true || p.noMarketing === true || p.mktOptOut === true || p.marketingOk === false || p.mktPhotoOk === false;
}
async function autoOn(){ try { return (await MM().settings()).autoPost === true; } catch (e) { return false; } }
/* the signed-in person as the approvals see them: an employee whose POSITION is Marketing Manager decides posts like the marketing profile */
async function asMarketing(who, users){ if (!who || who.marketing || !(await MM().isPosition(who, users))) return who; return Object.assign({}, who, { marketing: true, role: 'marketing' }); }

function names(l){ l = l.filter(function(x, i){ return x && l.indexOf(x) === i; }); return l.length < 2 ? s(l[0]) : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]; }
function netL(n){ return NET[n] || s(n); }
/* "Jan 8 at 9 AM" (Central) */
function whenL(t){
  const p = C().ctParts(Date.parse(t) || +t), mo = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][p.mo - 1];
  return mo + ' ' + p.d + ' at ' + (p.h % 12 || 12) + (p.mi ? ':' + ('0' + p.mi).slice(-2) : '') + (p.h < 12 ? ' AM' : ' PM');
}
function textOf(rec, net){ const v = (rec.versions || {})[net]; return s((v && SC().captionFor(net, v)) || rec.caption); }
function jobOf(rec, projects){ const id = s(rec.picJob) || s(rec.jobId); return id ? arr(projects).find(function(p){ return p && s(p.id) === id; }) || null : null; }
/* a short mark of what a card shows: the words, the picture, where and when */
function sig(recs){ return require('crypto').createHash('sha1').update(JSON.stringify(arr(recs).map(function(r){ return [s(r.id), arr(r.networks).map(function(n){ return [n, textOf(r, n)]; }), s(r.caption), s(r.photoRef), s(r.videoRef), s(r.scheduleAt)].concat(r.leftOut ? ['out'] : []); }))).digest('hex').slice(0, 12); }
/* patch POSTCARDS: where one post of a week stands: '' = waits for an answer, 'yes' = approved (or out), 'out' = left out */
function stateOf(r){ const st = s(r && r.status) || 'draft'; return r && r.leftOut ? 'out' : /^(draft|waiting|rejected)$/.test(st) ? '' : 'yes'; }
function openOf(l){ return arr(l).filter(function(r){ return !stateOf(r); }); }
/* the posts of a week whose time has passed → { id: the next open time } by the post calendar's rule (3 hours from every other post, by day), never on
   a holiday; its sisters that still wait keep their own times free */
function nextTimes(l, posts, trend, now){
  const out = {}, own = openOf(l), ids = {}; own.forEach(function(r){ ids[s(r.id)] = r; });
  const all = arr(posts).filter(function(p){ return p && !ids[s(p.id)]; }).concat(own.filter(function(r){ return Date.parse(r.scheduleAt) > now; }).map(function(r){ return Object.assign({}, r, { status: 'waiting' }); }));
  own.filter(function(r){ const t = Date.parse(r.scheduleAt); return t && t <= now; }).forEach(function(r){ const x = require('./postcal.js').nextFree({ id: r.id, networks: r.networks, posts: all, trend: trend, now: now }); if (!x) return; out[s(r.id)] = x.scheduleAt; all.push(Object.assign({}, r, { status: 'waiting', scheduleAt: x.scheduleAt, netAt: null })); });
  return out;
}
/* what stops a post (a customer's name, a house number …) in one line, '' = nothing */
function stopOf(r){ const p = C().guard(r.caption, r.jobAddresses || []).concat(SC().postProblems(r))[0]; return p ? s(p.l) : ''; }
/* what the approver sees of each post: the picture, the words, where and when, and the plain lines */
async function view(recs, doc, projects, flags, week){
  const out = [], next = week ? nextTimes(recs, M()._recs(doc, 'posts'), M()._cfg(doc).trendTimes, nowFn()) : {}, sc = SC().stageCfg(M()._cfg(doc)), T = BT().tableOf(doc, nowFn());
  for (const rec of recs) {
    const nets = arr(rec.networks), first = nets[0] || 'facebook', text = textOf(rec, first), more = [];
    nets.slice(1).forEach(function(n){ const t = textOf(rec, n); if (t !== text && !more.some(function(m){ return m.text === t; })) more.push({ net: netL(n), text: t }); });
    out.push({ id: s(rec.id), title: s(rec.title), text: text, first: netL(first), more: more, ref: s(rec.photoRef), image: rec.photoRef ? await M().signRef(rec.photoRef, 7 * 86400) : '', hasVideo: !!s(rec.videoRef),
      video: /^https:\/\/crm\.grayco-cs\.com\/img\//.test(s(rec.videoRef)) ? s(rec.videoRef) : rec.videoRef ? await M().signRef(rec.videoRef, 7 * 86400) : '', nets: nets.map(netL), when: s(rec.scheduleAt), time: BT().whyOf(rec, doc, T), asked: askedNot(doc, jobOf(rec, projects)) ? ASKED : '' });
    /* patch POSTCARDS: every network's own words, all the pictures that go out, its own warnings, and where it stands */
    const o = out[out.length - 1], set = rec.videoRef ? [] : arr(rec.photoRefs).map(s).filter(Boolean).slice(0, 10), st = week ? stateOf(rec) : '';
    o.words = nets.map(function(n){ return { n: n, l: netL(n), t: textOf(rec, n) }; }); o.sig = sig([rec]); if (rec.link) o.link = s(rec.link);
    o.pics = set.length > 1 ? (await Promise.all(set.map(function(r){ return M().signRef(r, 7 * 86400); }))).filter(Boolean) : [];
    const fl = SC().flagsOf('social_post', rec, sc, {}).filter(function(f){ return WARN[f]; }); o.warn = fl.map(function(f){ return WARN[f]; }); o.stop = st ? '' : stopOf(rec);
    if (week) { o.state = st; if (st === 'yes') o.said = sayOne(rec, nowFn()).say; if (st === 'out') o.said = 'Left out' + (s(rec.rejectedBy) ? ' by ' + s(rec.rejectedBy) : '') + '. It does not post.'; if (next[s(rec.id)]) o.next = next[s(rec.id)]; }
  }
  return { v: VIEW, week: !!week, at: iso(), sig: sig(recs), posts: out, warn: arr(flags).map(function(f){ return WARN[f]; }).filter(Boolean) };
}

/* ── what really happened to a post, in plain words → { state: posted | failed | off | later | held, say, retry, posted } ── */
function plainErr(e){ return s(e).replace(/^Ayrshare:\s*/i, '').replace(/\s*\((?:META|GBP|AYRSHARE)_[^)]*\)/g, '').replace(/\s*\([A-Z_]{4,}[^)]*\)/g, '').replace(/[.\s]+$/, '').slice(0, 220); }
function sayOne(rec, now){
  const nets = arr(rec.networks), res = rec.results || {}, ok = nets.filter(function(n){ return res[n] && res[n].ok; }), off = nets.filter(function(n){ return res[n] && !res[n].ok && (res[n].manual || res[n].notLinked); }), unk = nets.filter(function(n){ return res[n] && !res[n].ok && off.indexOf(n) < 0 && unsure(res[n].error); }), bad = nets.filter(function(n){ return res[n] && !res[n].ok && off.indexOf(n) < 0 && unk.indexOf(n) < 0; });
  const why = bad.map(function(n){ return plainErr(res[n].error); }), same = bad.length > 1 && why[0] && why.every(function(e){ return e === why[0]; });   /* the same reason twice is said once */
  const errs = same ? [names(bad.map(netL)) + ' (' + why[0] + ')'] : bad.map(function(n, i){ return netL(n) + (why[i] ? ' (' + why[i] + ')' : ''); }), offSay = off.length ? names(off.map(netL)) + (off.length > 1 ? ' are' : ' is') + ' not connected yet' : '';
  if (rec.status === 'posted' || ok.length) return { state: 'posted', posted: true, retry: !!(bad.length || off.length || unk.length), say: 'Posted on ' + names(ok.length ? ok.map(netL) : nets.map(netL)) + '.' + (errs.length ? ' Not posted on ' + names(errs) + '.' : '') + (unk.length ? ' No answer from ' + names(unk.map(netL)) + ': look there before you press Try again.' : '') + (offSay ? ' ' + offSay + '.' : '') };
  if (rec.status === 'failed' && (unk.length || (!bad.length && unsure(rec.lastError)))) return { state: 'failed', retry: true, unsure: true, say: 'No answer from ' + names((unk.length ? unk : nets).map(netL)) + '. It may be out already. Look at our page first, and press Try again only if it is not there.' + (errs.length ? ' Not posted on ' + names(errs) + '.' : '') };
  if (rec.status === 'failed') return { state: 'failed', retry: true, say: 'Not posted: ' + (errs.length ? names(errs) : plainErr(rec.lastError).replace(/^Not posted:\s*/i, '') || 'the network did not take it') + (offSay ? '. ' + offSay : '') + '.' };
  if (rec.needsManual || (off.length && off.length === nets.length)) return { state: 'off', retry: true, say: 'Not posted: ' + (offSay || names(nets.map(netL)) + (nets.length > 1 ? ' are' : ' is') + ' not connected yet') + '. Connect ' + (nets.length > 1 ? 'them' : 'it') + ' in Marketing, Connect, then press Try again.' };
  if (rec.status === 'expired') return { state: 'off', say: 'Not posted: its day has passed.' };
  if (/^(approved|posting)$/.test(s(rec.status))) {
    try { if (require('./soc.js').tooLate(rec, now) || require('./holpost.js').passed(rec, now)) return { state: 'off', say: 'Not posted: its day has passed.' }; } catch (e) {}
    if (rec.heldPause) return { state: 'held', say: 'Approved, not posted yet: it is held while automatic sending is paused.' };
    const t = Date.parse(rec.scheduleAt) || 0; if (t > now + 60e3) return { state: 'later', when: rec.scheduleAt, say: 'Approved. It posts ' + whenL(t) + '.' };
    return { state: 'soon', say: 'Approved. It posts within 15 minutes.' };
  }
  return { state: 'wait', say: '' };
}
function say(recs, now){
  now = now || nowFn(); const l = arr(recs).filter(Boolean); if (!l.length) return null; if (l.length === 1) return sayOne(l[0], now);
  const r = l.map(function(p){ return sayOne(p, now); }), later = l.filter(function(p, i){ return r[i].state === 'later'; }).map(function(p){ return whenL(p.scheduleAt); }), other = r.filter(function(x){ return x.state !== 'later'; }).map(function(x){ return x.say; }).filter(function(x, i, a){ return x && a.indexOf(x) === i; });
  return { state: r.some(function(x){ return x.state === 'failed' || x.state === 'off'; }) ? 'failed' : r.some(function(x){ return x.state === 'posted'; }) ? 'posted' : 'later', posted: r.some(function(x){ return x.posted; }), retry: r.some(function(x){ return x.retry; }),
    say: (other.join(' ') + (later.length ? (other.length ? ' The rest go out ' : 'Approved. They post ') + names(later) + '.' : '')).trim() };
}

/* a yes given between 7 PM and 7 AM: nothing is posted then (custquiet); say when it goes: its own time, or the next 7 AM */
async function heldSay(item, nextMs){
  let l = []; try { const doc = await M().readDoc(); l = recsOf(doc, item); if (isWeek(item)) { const nx = nextTimes(l, M()._recs(doc, 'posts'), M()._cfg(doc).trendTimes, nextMs); l = openOf(l).map(function(p){ return nx[s(p.id)] ? Object.assign({}, p, { scheduleAt: nx[s(p.id)] }) : p; }); } } catch (e) { l = []; }   /* patch POSTCARDS: a passed day gets its next one */
  const own = l.map(function(p){ return Date.parse(p.scheduleAt) || 0; }).filter(function(x){ return x > nextMs; }).sort(function(a, b){ return a - b; }), now = l.length - own.length, d = whenL(nextMs).replace(/ at .*$/, '');
  if (l.length && !now) return own.length === 1 ? 'Approved. It posts ' + whenL(own[0]) + '.' : 'Approved. They post ' + names(own.map(whenL)) + '.';
  return 'Approved. ' + (own.length ? 'The first posts ' : 'It posts ') + d + ' after 7 AM. ' + (own.length ? 'The rest go out ' + names(own.map(whenL)) + '. ' : '') + 'Nothing is posted from 7 PM to 7 AM.';
}

/* patch MKTNUMS: the records behind a card with the right phone sentence and link, before anybody's yes is compared with what he saw */
async function fixed(item){ const m = (item && item.meta) || {}; return M().numbersIn(await M().readDoc(), isWeek(item) ? 'socweeks' : 'posts', s(m.recId)); }
function isWeek(x){ return s(x && x.kind) === 'soc_week'; }
/* the records behind a card */
function recsOf(doc, item){ const m = (item && item.meta) || {}, id = s(m.recId); if (s(item && item.kind) === 'soc_week') { const w = M()._get(doc, 'socweeks', id); return arr(w && w.postIds).map(function(x){ return M()._get(doc, 'posts', x); }).filter(Boolean); } const p = M()._get(doc, 'posts', id); return p ? [p] : []; }
/* right after a yes: what is due goes out now (the same claims as the 15-minute job, so once), the rest at its time → what to tell the person */
async function afterYes(item, o){
  o = o || {}; const ids = recsOf(await M().readDoc(), item).map(function(p){ return s(p.id); }); if (!ids.length) return null;
  let off = false;
  try { await require('./mktkeys.js').loadEnv(); } catch (e) {}
  try { off = !!(await require('./automations.js').gate('scheduled_posts')); } catch (e) { off = false; }
  if (!off) { try { await M().postNow(ids); } catch (e) { try { console.log('[mktpost] post now: ' + s(e && e.message).slice(0, 160)); } catch (x) {} } }
  const l = recsOf(await M().readDoc(), item).filter(function(p){ return !p.leftOut; }), r = say(l);
  if (off && r && /^(soon|later)$/.test(r.state)) return { state: 'held', say: 'Approved, not posted: scheduled posts are switched off in Automations.', at: iso() };
  const mv = isWeek(item) ? l.filter(function(p){ return s(p.movedFrom) && s(p.apprId) === s(item.id) && s(p.approvedAt) > iso(nowFn() - 5 * 60e3); }) : [];   /* patch POSTCARDS: say it when a day had passed */
  if (r && mv.length && l.length > 1) r.say += ' ' + mv.map(function(p){ return whenL(p.movedFrom).replace(/ at .*$/, ''); }).join(' and ') + ' had passed, so that post moved to ' + names(mv.map(function(p){ return whenL(p.scheduleAt); })) + '.';
  return r ? Object.assign(r, { at: iso() }) : null;
}
/* only a post that had its yes and did not (all) go out; never one taken back to a draft, or on its way right now */
function again(p){ return /^(approved|failed|posted)$/.test(s(p.status)) && sayOne(p, nowFn()).retry === true; }
/* "Try again" on a post that did not go out: only what failed or was not connected; once it is out it does nothing */
async function retry(item, me){
  const ids = recsOf(await M().readDoc(), item).filter(again).map(function(p){ return s(p.id); }), H = require('./holpost.js'), cards = [];
  if (ids.length) await M().update(function(d){ const ch = []; cards.length = 0; ids.forEach(function(id){ const r = M()._get(d, 'posts', id); if (!r || !again(r) || H.passed(r, nowFn())) return; const res = {}; Object.keys(r.results || {}).forEach(function(n){ if (r.results[n] && r.results[n].ok) res[n] = r.results[n]; });
    if (r.retryAppr) cards.push(s(r.retryAppr)); r.results = res; r.status = 'approved'; r.approvedBy = s(me.by); r.approvedEmail = low(me.email); r.approvedAt = iso(); r.autoApproved = false; r.needsManual = false; r.lastError = ''; r.claim = ''; r.heldPause = ''; r.scheduleAt = iso(nowFn() - 1000); r.netAt = null; ch.push(['posts', id]); }); return ch; });
  const out = await afterYes(item), at = iso(), good = out && out.state === 'posted' && !out.retry;
  await core().kvListUpdate(AQ, function(l){ let n = 0; l.forEach(function(x){ if (!x) return; if (s(x.id) === s(item.id)) { x.post = out; x.updatedAt = at; n++; } if (good && x.status === 'waiting' && s(x.kind) === 'mkt_postretry' && ids.indexOf(s((x.meta || {}).recId)) >= 0) { x.status = 'expired'; x.expiredAt = at; x.updatedAt = at; x.note = 'It went out: ' + s(me.by) + ' pressed Try again.'; n++; } }); return n ? { list: l } : null; });
  return out;
}

/* ── change the words or the picture on the card: { postId, text, net (one network's words; none = the same words everywhere), photoRef } → the record AND the card are the new version, still waiting ── */
async function edit(item, b, me){
  const bad = function(e, st){ return { status: st || 409, out: { ok: false, error: e } }; };
  const doc = await M().readDoc(), l = recsOf(doc, item), rec = s(b.postId) ? l.find(function(p){ return s(p.id) === s(b.postId); }) : l[0]; if (!rec) return bad('That post is not there any more.', 404);
  if (!/^(draft|waiting|failed|rejected)$/.test(s(rec.status) || 'draft') || Object.keys(rec.results || {}).some(function(n){ return rec.results[n] && rec.results[n].ok; })) return bad('This one is already on its way out, so it cannot change here.');
  if (isWeek(item) && stateOf(rec)) return bad(rec.leftOut ? 'This one was left out. Take it back first.' : 'This one is approved already. Take it back first.');   /* patch POSTCARDS */
  let data = {}; try { data = await M().crmData(['projects']); } catch (e) { return bad('Could not read the jobs. Try again.', 503); }
  const ch = {}, net = s(b.net) && arr(rec.networks).indexOf(s(b.net)) >= 0 && arr(rec.networks).length > 1 ? s(b.net) : '';
  if (b.photoRef != null) { const x = await require('./postcal.js').pictureFor(s(b.photoRef)); if (!x.ok) return bad(x.error, 400); Object.assign(ch, x.f, { needsPicture: false, videoRef: '', beforeRef: '', afterRef: '' }); }
  const j = jobOf(Object.assign({}, rec, ch), data.projects), addr = arr(rec.jobAddresses).concat(arr(ch.jobAddresses), j ? [s(j.address), s(j.jobAddress)] : []).filter(function(v, i, a){ return v && a.indexOf(v) === i; });
  if (b.photoRef != null) ch.jobAddresses = addr;
  if (b.text != null) {
    const t = String(b.text).replace(/\r/g, '').trim().slice(0, 2100); if (!t) return bad('The post needs some words.', 400);
    const pr = SC().problems(t, { addresses: addr, names: arr(rec.names).concat(j ? [j.client, j.clientName, j.customer, j.customerName].map(s).filter(Boolean) : []), nameOk: !!rec.nameOk }); if (pr.length) return bad(pr[0].l, 400);
    if (net === 'gbp' && t.length > 1500 || (!net && t.length > 1500 && arr(rec.networks).indexOf('gbp') >= 0)) return bad('Google takes 1,500 letters at most. This is ' + t.length + '.', 400);
    if (net) {   /* patch POSTCARDS: only this network's words; the others keep theirs */
      const vs = Object.assign({}, rec.versions || {}); vs[net] = Object.assign({}, vs[net] || {}, /^(gbp|linkedin)$/.test(net) ? { text: t } : { caption: t, hashtags: '' }); ch.versions = vs;
      if (arr(rec.networks).every(function(n){ return n === net || s(SC().captionFor(n, vs[n])); }) && net === 'facebook') ch.caption = t;   /* nobody else reads the one caption */
    } else { ch.caption = t; ch.versions = null; }
  }
  if (!Object.keys(ch).length) return bad('Nothing to change.', 400);
  if (b.text != null) { const o = Object.assign({}, rec, ch); if (!o.versions) delete o.versions; const f = require('./mktphone.js').fixPost(o); if (f !== o) { ch.caption = f.caption; if (f.versions) ch.versions = f.versions; if (f.link) ch.link = f.link; } }   /* patch MKTNUMS: the card shows the phone sentence as it goes out */
  let late = false;
  const w = await M().update(function(d){ const r = M()._get(d, 'posts', rec.id); late = false; if (!r || !/^(draft|waiting|failed|rejected)$/.test(s(r.status) || 'draft')) { late = true; return null; } Object.assign(r, ch); if (!r.versions) delete r.versions; r.touched = true; r.postEditedBy = s(me.by); r.postEditedAt = iso(); delete r.calPrev; return [['posts', rec.id]]; });
  if (late) return bad('Someone just decided this one. Look again.'); if (!w.ok) return bad('Busy. Try again in a moment.', 503);
  const c = await rebuild(item, w.doc, data.projects); if (!c || c.error) return bad((c && c.error) || 'Could not save it. Try again.', 400);
  const at = iso(), r = await core().kvListUpdate(AQ, function(q){ const x = q.find(function(y){ return y && s(y.id) === s(item.id); }); if (!x || x.status !== 'waiting') return { list: null, result: x }; put(x, c); x.updatedAt = at; x.log = arr(x.log).concat([{ at: at, by: s(me.by), what: 'Changed the ' + [b.text != null ? 'words' + (net ? ' for ' + netL(net) : '') : '', b.photoRef != null ? 'picture' : ''].filter(Boolean).join(' and the ') }]).slice(-30); return { list: q, result: x }; });
  if (!r.ok || !r.result || r.result.status !== 'waiting') return bad('Someone just decided this one. Look again.');
  return { status: 200, out: { ok: true, saved: true, item: r.result } };
}
async function rebuild(item, doc, projects){
  const m = item.meta || {}, retryCard = s(item.kind) === 'mkt_postretry', rec = M()._get(doc, s(item.kind) === 'soc_week' ? 'socweeks' : 'posts', s(m.recId)); if (!rec) return null;
  return M().postCard(retryCard ? 'social_post' : s(item.kind), rec, doc, projects, retryCard, true);
}
function put(x, c){ x.html = c.html; x.text = s(c.html).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').slice(0, 4000); if (c.title) x.title = c.title; if (c.to) x.to = c.to; if (c.subject) x.subject = c.subject; x.flags = c.flags; x.meta = Object.assign({}, x.meta || {}, c.meta, { flags: c.flags, neverAuto: true, mmOk: true }); x.mmOk = true; x.steps = ['admin']; x.step = 'admin'; delete x.holder; delete x.byClick; delete x.trustAuto; }

/* patch POSTCARDS: one post of the week by itself. op: approveone | leaveout | putback (a yes or a "leave out" taken back while the card is still here).
   The post's record is written first, then the card; when nothing is left to decide the card leaves the list. Nothing goes out here: a post of the
   week posts at its time (the 15-minute job), and one whose time has passed gets the next open time first. */
async function decideOne(item, op, b, me){
  const bad = function(e, st, more){ return { status: st || 409, out: Object.assign({ ok: false, error: e }, more || {}) }; }; if (!isWeek(item)) return bad('This card has one post. Use its own button.', 400);
  const doc = await fixed(item), rec = recsOf(doc, item).find(function(p){ return s(p.id) === s(b.postId); }); if (!rec) return bad('That post is not there any more.', 404);
  const st0 = stateOf(rec), again = async function(e){ return bad(e, 409, { changed: true, item: await show(item) }); };
  if (op !== 'putback' && st0) return again(st0 === 'out' ? 'This one was left out already.' : 'This one is approved already.');
  if (op === 'putback' && !st0) return again('This one still waits.');
  if (op === 'approveone') { if (s(b.seen) && s(b.seen) !== sig([rec])) return again('The words, the picture or the time changed. Look at it again, then approve.'); const stop = stopOf(rec); if (stop) return bad(stop + ' Change the words first.'); }
  let late = false, moved = '';
  const w = await M().update(function(d){ const r = M()._get(d, 'posts', rec.id); late = false; moved = ''; if (!r || stateOf(r) !== st0 || (op === 'approveone' && sig([r]) !== sig([rec]))) { late = true; return null; }
    if (op === 'approveone') { const nx = nextTimes(recsOf(d, item), M()._recs(d, 'posts'), M()._cfg(d).trendTimes, nowFn())[s(r.id)]; if (nx) { r.movedFrom = r.scheduleAt; r.scheduleAt = moved = nx; r.netAt = null; } yes(r, me, item.id); }
    else if (op === 'leaveout') { r.status = 'rejected'; r.leftOut = true; r.rejectedBy = s(me.by); r.rejectedAt = iso(); r.reason = s(b.reason).slice(0, 400) || 'Left out of the week.'; }
    else { if (st0 === 'yes' && (s(r.status) !== 'approved' || Object.keys(r.results || {}).length)) { late = true; return null; } r.status = 'draft'; r.leftOut = false; ['rejectedBy', 'rejectedAt', 'reason', 'approvedBy', 'approvedEmail', 'approvedAt', 'apprId', 'lastError'].forEach(function(k){ r[k] = ''; }); r.weekApproved = false; }
    return [['posts', rec.id]]; });
  if (late) return op === 'putback' ? again('This one is already on its way out.') : again('Someone just decided this one. Look again.'); if (!w.ok) return bad('Busy. Try again in a moment.', 503);
  const it = await show(item, me, (op === 'approveone' ? 'Approved' : op === 'leaveout' ? 'Left out' : 'Took back') + ' the post of ' + whenL(rec.scheduleAt).replace(/ at .*$/, '')), r1 = M()._get(await M().readDoc(), 'posts', rec.id) || rec;
  return { status: 200, out: { ok: true, item: it, one: op, done: s(it && it.status) !== 'waiting', say: op === 'approveone' ? (moved ? 'Approved. Its day had passed, so it posts ' + whenL(moved) + '.' : sayOne(r1, nowFn()).say) : op === 'leaveout' ? 'Left out. It does not post.' : 'It waits for a yes again.' } };
}
/* one person's yes on one post of a week */
function yes(r, by, cardId){ r.status = 'approved'; r.approvedBy = s(by.by) || 'admin'; r.approvedEmail = low(by.email); r.approvedAt = iso(); r.apprId = s(cardId); r.weekApproved = true; r.autoApproved = false; r.vetoUntil = ''; r.heldPause = ''; r.reason = ''; }
/* the card of a week, made new from its posts; with me: something was just decided, and the last answer closes the card */
async function show(item, me, what){
  const doc = await M().readDoc(), l = recsOf(doc, item); let data = {}, c = null; try { data = await M().crmData(['projects']); c = await rebuild(item, doc, data.projects); } catch (e) { c = null; }
  const at = iso(), end = !!me && l.length > 0 && !openOf(l).length, ok = l.filter(function(p){ return stateOf(p) === 'yes'; }), all = end ? (ok.length ? Object.assign(say(ok) || {}, { at: at }) : null) : null;
  const r = await core().kvListUpdate(AQ, function(q){ const x = q.find(function(y){ return y && s(y.id) === s(item.id); }); if (!x || x.status !== 'waiting') return { list: null, result: x }; if (c && !c.error) put(x, c); x.updatedAt = at;
    if (me) x.log = arr(x.log).concat([{ at: at, by: s(me.by), what: what }]).slice(-30);
    if (end && ok.length) { x.status = 'sent'; x.sentAt = at; x.sentBy = s(me.by); x.approvals = arr(x.approvals).concat([{ by: s(me.by), email: low(me.email), role: s(me.role), at: at }]); x.post = all; }
    else if (end) { x.status = 'rejected'; x.rejectedAt = at; x.rejectedBy = s(me.by); x.rejectedEmail = low(me.email); x.reason = 'Every post was left out.'; }
    return { list: q, result: x }; });
  if (end) await M().update(function(d){ const w = M()._get(d, 'socweeks', s((item.meta || {}).recId)); if (!w) return null; w.status = ok.length ? 'approved' : 'rejected'; if (ok.length) { w.approvedBy = s(me.by); w.approvedEmail = low(me.email); w.approvedAt = at; } else { w.reason = 'Every post was left out.'; w.rejectedBy = s(me.by); } return [['socweeks', w.id]]; });
  return (r && r.result) || item;
}
/* a yes for the whole card: is there a post in it that must be changed first? */
async function stopped(item){ const doc = await M().readDoc(), l = recsOf(doc, item), x = (isWeek(item) ? openOf(l) : l).filter(stopOf)[0]; return x ? (l.length > 1 && x.scheduleAt ? whenL(x.scheduleAt).replace(/ at .*$/, '') + ': ' : '') + stopOf(x) + ' Change the words first.' : ''; }

/* right before a yes: is the record still what the card shows, and what this person has on the screen (seen)? If not, the card is made new and
   he looks again → { item } (the new card); null = nothing changed */
async function changed(item, seen){
  const doc = await fixed(item), l = recsOf(doc, item), m = item.meta || {}; if (!l.length || s(item.status) !== 'waiting') return null;
  const now = sig(l), card = s((m.view || {}).sig); if ((!card || card === now) && (!s(seen) || s(seen) === now)) return null;
  let data = {}, c = null; try { data = await M().crmData(['projects']); c = await rebuild(item, doc, data.projects); } catch (e) { c = null; } if (!c || c.error) return {};
  const at = iso(), r = await core().kvListUpdate(AQ, function(q){ const x = q.find(function(y){ return y && s(y.id) === s(item.id); }); if (!x || x.status !== 'waiting') return { list: null, result: x }; put(x, c); x.updatedAt = at; return { list: q, result: x }; });
  return { item: r && r.result };
}
/* patch POSTCARDS: does this card need to be made new before somebody looks at it: an older shape (his card of 12/28 had a list of facts), or a
   post whose time went by since */
function old(x){ const v = x && x.meta && x.meta.view; return !!x && x.status === 'waiting' && isPost(x) && (!v || v.v !== VIEW || (v.week === true && arr(v.posts).some(function(p){ return !p.state && Date.parse(p.when) <= nowFn() && !(Date.parse(p.next) > nowFn()); }))); }
/* one week, one card: a second card of the same week, or of one of its posts alone, leaves the list (kept, with the reason) */
function doubles(q, doc){
  const wk = {}, out = {}, w = arr(q).filter(function(x){ return x && x.status === 'waiting'; });
  w.filter(isWeek).forEach(function(x){ const k = s((x.meta || {}).recId), rec = M()._get(doc, 'socweeks', k), a = wk[k]; if (!a) { wk[k] = x; return; } const keep = rec && s(rec.apprId) === s(a.id) ? a : rec && s(rec.apprId) === s(x.id) ? x : s(a.createdAt) >= s(x.createdAt) ? a : x; out[s((keep === a ? x : a).id)] = 1; wk[k] = keep; });
  const inWk = {}; Object.keys(wk).forEach(function(k){ arr((M()._get(doc, 'socweeks', k) || {}).postIds).forEach(function(id){ inWk[s(id)] = 1; }); });
  w.forEach(function(x){ if (s(x.kind) === 'social_post' && inWk[s((x.meta || {}).recId)]) out[s(x.id)] = 1; }); return out;
}
/* every 15 minutes, and when somebody opens the list with an older card on it (old): the card gets the new shape; nothing is sent */
async function freshen(){
  const cur = await core().kvListRead(AQ), w = arr(cur && cur.list).filter(function(x){ return x && x.status === 'waiting' && isPost(x); }); if (!w.length) return 0;
  let doc = await M().readDoc(); for (const x of w) doc = await M().numbersIn(doc, isWeek(x) ? 'socweeks' : 'posts', s((x.meta || {}).recId));   /* patch MKTNUMS: the numbers first, then the card */
  const ed = w.filter(function(x){ const p = M()._get(doc, 'posts', s((x.meta || {}).recId)); return p && /^(|draft|waiting|failed)$/.test(s(p.status)) && M().takeEdit(Object.assign({}, p), x); });   /* words somebody changed on an older card: into the record first, or the new card would lose them */
  if (ed.length) { const u = await M().update(function(d){ const ch = []; ed.forEach(function(x){ const p = M()._get(d, 'posts', s((x.meta || {}).recId)); if (p && M().takeEdit(p, x)) { Object.assign(p, require('./mktphone.js').fixPost(p)); ch.push(['posts', p.id]); } }); return ch; }); if (!u.ok) return 0; doc = u.doc; }
  const dbl = doubles(w, doc), l = w.filter(function(x){ if (dbl[s(x.id)]) return false; const v = x.meta && x.meta.view; return old(x) || nowFn() - (Date.parse(v.at) || 0) >= FRESH_MS || (recsOf(doc, x).length && v.sig !== sig(recsOf(doc, x))); }).slice(0, 12); if (!l.length && !Object.keys(dbl).length) return 0;   /* + one whose words, picture or time changed on another screen */
  const data = await M().crmData(['projects']), by = {};
  for (const x of l) { try { const c = await rebuild(x, doc, data.projects); if (c && !c.error) by[s(x.id)] = c; } catch (e) {} }
  if (!Object.keys(by).length && !Object.keys(dbl).length) return 0;
  const at = iso();
  await core().kvListUpdate(AQ, function(q){ let n = 0; q.forEach(function(x){ if (!x || x.status !== 'waiting') return; if (dbl[s(x.id)]) { x.status = 'expired'; x.expiredAt = x.updatedAt = at; x.note = 'It is on the card of its week.'; n++; return; } const c = by[s(x.id)]; if (!c) return; put(x, c); x.updatedAt = at; /* an open page takes the newer one */ n++; }); return n ? { list: q } : null; });
  return Object.keys(by).length;
}

/* ── one app notice for everything that waits: to the Admins and the Marketing Manager, at most once a day, not in quiet hours; no texts, no e-mails ── */
async function notice(now, o){
  now = now || nowFn(); o = o || {};
  const SQ = require('./staffquiet.js'); if (SQ.quiet(now, await SQ.settings(), 'emp')) return { quiet: true };   /* 6 PM to 7 AM and weekends */
  const cur = await core().kvListRead(AQ), ids = arr(cur && cur.list).filter(function(x){ return x && x.status === 'waiting' && isPost(x); }).map(function(x){ return s(x.id); }); if (!ids.length) return { none: true };
  let st = {}; try { st = (await M().kvRow(NKEY)).v || {}; } catch (e) { return { error: 'state' }; }
  const p = C().ctParts(now), day = p.y + '-' + ('0' + p.mo).slice(-2) + '-' + ('0' + p.d).slice(-2), told = arr(st.ids); if (st.day === day || ids.every(function(i){ return told.indexOf(i) >= 0; })) return { told: true };
  const w = await M().kvPut(NKEY, { day: day, at: iso(now), ids: ids.slice(-200) }); if (w === false) return { error: 'state' };   /* written first: never twice */
  const MP = require('./mktplan.js'), who = await MP.whoIs(), pos = [];
  try { const us = arr((await MP._D.people()).users); for (const u of us.filter(function(x){ return x && /^marketing manager$/i.test(s(x.role)); })) if (await MM().isPosition({ ok: true, email: low(u.email), role: 'staff' }, us)) pos.push(u); } catch (e) {}
  const to = who.admins.concat(who.mm, pos).map(function(x){ return low(x.email); }).filter(function(e, i, a){ return e && a.indexOf(e) === i; });
  const m = { title: ids.length === 1 ? '1 post is waiting for a yes' : ids.length + ' posts are waiting for a yes', body: 'The first yes sends it. Open Approvals.' };
  try { await require('./stafftext.js').bell(to, { key: 'mktposts_' + day, kind: 'mkt_post', title: m.title, body: m.body, link: '/#mktposts' }); } catch (e) {}
  try { await (o.push || require('./staffpush.js').send)(to, Object.assign({ url: 'https://crm.grayco-cs.com/#mktposts', tag: 'mktposts', count: ids.length }, m)); } catch (e) {}
  return { sent: to.length, n: ids.length };
}
/* the 15-minute run (mkt-scheduled.js) */
async function scheduled(){ const out = {}; try { out.fresh = await freshen(); } catch (e) { out.freshError = s(e && e.message); } try { out.notice = await notice(); } catch (e) { out.noticeError = s(e && e.message); } return out; }

const OPS = { editpost: 1, approveone: 1, leaveout: 1, putback: 1 };   /* what a person may do on a card besides yes and send back */
module.exports = { OPS: OPS, POSTS: POSTS, ASKED: ASKED, WARN: WARN, isPost: isPost, changed: changed, unsure: unsure, UNSURE: UNSURE, askedNot: askedNot, autoOn: autoOn, asMarketing: asMarketing, view: view, say: say, whenL: whenL, heldSay: heldSay, afterYes: afterYes, retry: retry, edit: edit, decideOne: decideOne, stopped: stopped, nextTimes: nextTimes, openOf: openOf, yes: yes, old: old, freshen: freshen, notice: notice, scheduled: scheduled, NKEY: NKEY, _setNow: function(f){ nowFn = f || function(){ return Date.now(); }; } };
