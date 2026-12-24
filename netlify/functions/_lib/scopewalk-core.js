/* patch SCOPEWALK: the thinking part of a Scope walk, the same on the phone and on the server. No screen, no storage, no network.
   Only what was said, typed or tapped goes in: no size, height, damage or cause is ever worked out from anything else. */
(function(root, make){ if (typeof module === 'object' && module.exports) module.exports = make(); else root.GCScopeCore = make(); })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function pad(n){ return (n < 10 ? '0' : '') + n; }
function clock(sec){ sec = Math.max(0, Math.floor(+sec || 0)); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60); return (h ? h + ':' + pad(m) : m) + ':' + pad(sec % 60); }
/* rooms people say; the plural or a number stays theirs ("bedroom 2", "back bathroom") */
var KNOWN = 'living room|dining room|family room|great room|laundry room|utility room|mud ?room|sun ?room|bonus room|play ?room|guest room|storage room|mechanical room|server room|break ?room|waiting room|conference room|kitchen|kitchenette|pantry|foyer|entry(?:way)?|hallway|hall|stair(?:s|way|well|case)?|bed ?room|bath ?room|half bath|bath|powder room|closet|office|den|study|nursery|loft|landing|attic|basement|crawl ?space|garage|carport|porch|patio|deck|lobby|roof|exterior|front yard|back yard|shed';
var WORDY = 'master|primary|main|guest|front|back|rear|left|right|upstairs|downstairs|first|second|third|fourth|kids?|boys?|girls?|big|small|hall|half|walk-?in|north|south|east|west';
var NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
function norm(n){ return low(n).replace(/['’.,]/g, '').replace(/\b(the|our|a|an)\b/g, ' ').replace(/bed room/g, 'bedroom').replace(/bath room/g, 'bathroom').replace(/half bath(?:room)?\b/g, 'halfbath').replace(/\bbath\b/g, 'bathroom').replace(/halfbath/g, 'half bath').replace(/\bprimary\b/g, 'master').replace(/\brear\b/g, 'back').replace(/\b(one|two|three|four|five|six)\b/g, function(x){ return NUM[x]; }).replace(/hall way/g, 'hallway').replace(/\bnumber\b|#/g, ' ').replace(/\s+/g, ' ').trim(); }
function title(n){ return s(n).toLowerCase().replace(/\bnumber\b ?/g, '').replace(/(^|\s)([a-z])/g, function(_, a, b){ return a + b.toUpperCase(); }).replace(/\b(One|Two|Three|Four|Five|Six)$/, function(x){ return NUM[x.toLowerCase()]; }); }
/* one name against the walk's rooms: { id } · { many: [ids] } = fits more than one, ask · null = not here */
function findRoom(rooms, name){ var n = norm(name); if (!n) return null; var hit = arr(rooms).filter(function(r){ return norm(r.name) === n; }); if (!hit.length) hit = arr(rooms).filter(function(r){ return (' ' + norm(r.name) + ' ').indexOf(' ' + n + ' ') >= 0; }); return hit.length === 1 ? { id: hit[0].id } : hit.length ? { many: hit.map(function(r){ return r.id; }) } : null; }
/* does this sentence move us to another room? "this is the kitchen", "now we're in the back bedroom", "moving on to the hallway", "Kitchen." alone.
   "Water came from the bathroom above" does not. */
var ROOM = '((?:(?:' + WORDY + ')\\s+){0,2}(?:' + KNOWN + ')(?:\\s+(?:number\\s+)?(?:\\d|one|two|three|four|five|six)\\b)?)';
var MOVE = new RegExp('(?:\\bthis (?:here )?is|\\bhere (?:is|we have)|\\bhere\'s|\\bwe(?:\'re| are)?(?: now| back)? in|\\b(?:i\'?m|i am)(?: now| back)? in|\\bnow(?: we)?(?: in| have)|\\b(?:next(?: up)?|next room) is|\\b(?:moving|going|walking|heading|stepping|coming|over|on|back)(?: (?:up|on|over|back|now|out|down))*(?: (?:to|into|in|with))|\\b(?:come|came|go|step|walk)(?:ing)? into|\\benter(?:ing)?|\\bstart(?:ing)? (?:in|with))\\s+(?:the |a |an |our |their )?' + ROOM + '\\b', 'i');
var ALONE = new RegExp('^(?:(?:ok|okay|so|now|and|alright|next)[, ]+)*(?:the )?' + ROOM + '$', 'i');
function roomSaid(text){ var t = s(text).replace(/[’]/g, "'"), a = ALONE.exec(t.replace(/[.!,]+$/, '')); if (a) return s(a[1]); var m = MOVE.exec(t); return m ? s(m[1]) : ''; }
/* a room name only this job has ("Suite 101", "Exam 3") */
function saidOf(text, rooms){ var r = roomSaid(text); if (r) return r; var t = ' ' + norm(text) + ' ', hit = arr(rooms).filter(function(x){ var n = norm(x.name); return n.length > 2 && (t === ' ' + n + ' ' || ['this is', 'here is', 'heres', 'were in', 'we are in', 'im in', 'now in', 'now', 'into', 'on to', 'next is'].some(function(w){ return t.indexOf(' ' + w + ' ' + n + ' ') >= 0; })); }); return hit.length === 1 ? hit[0].name : ''; }
var WHAT = [['fire', /\b(burn(?:t|ed)?|char(?:red)?|fire damage|scorch(?:ed)?|flame)/i], ['smoke', /\b(smoke|soot)/i], ['mold', /\b(mold|mildew)/i], ['water', /\b(water|wet|damp|soak(?:ed)?|flood(?:ed)?|leak(?:ed|ing)?|stain(?:ed|s)?|moisture)/i], ['other', /\b(damaged?|broken|cracked|crack|hole|missing|collapsed|buckled|warped|swollen|rot(?:ted|ten)?|torn|bent|shattered)\b/i]];
var CLEAN = /\b(no|not|isn'?t|aren'?t|wasn'?t|without|never)\b[^.]{0,30}\b(damaged?|wet|damp|water|smoke|soot|burn(?:t|ed)?|mold|leak(?:s|ing)?|broken|cracks?|stains?)\b|\b(looks?|is|are) (fine|ok(?:ay)?|good|clean|dry)\b/i;
var CAUSE = /\b(started|came from|coming from|caused|because|due to|origin(?:ated)?|source)\b/i;
var MATERIAL = /\b((?:drywall|sheet ?rock|plaster|paneling|hardwood|laminate|vinyl|lvp|lvt|carpet|(?:ceramic |porcelain |marble )?tile|ceramic|porcelain|marble|granite|quartz|linoleum|insulation|baseboards?|crown molding|cabinets?|counter ?tops?|shingles?|metal roof|siding|brick|stucco|popcorn|knock ?down|subfloor|studs?|joists?|osb|plywood|cement board|tongue and groove)(?: (?:plank )?(?:floors?|flooring|counter ?tops?|cabinets?|walls?|ceilings?|backsplash|trim|siding|sheathing|shower|tub surround))?)\b/ig;
var N = '(?:\\d+(?:\\.\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|eighteen|twenty)', U = '(?:square feet|sq ft|feet|foot|ft|inches|inch|in)\\b';
var BIG = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, eighteen: 18, twenty: 20 };
function num(x){ x = low(x); return BIG[x] || parseFloat(x); }
var BYS = new RegExp('\\b(' + N + ')\\s*(' + U + ')?\\s*(?:by|x|×)\\s*(' + N + ')\\s*(' + U + ')?', 'i'), LEN = new RegExp('\\b' + N + '\\s+' + U + '(?:\\s+(?:and\\s+)?' + N + '\\s+(?:inches|inch|in)\\b)?(?:\\s+(?:high|tall|wide|long|deep|up))?', 'i');
var HIGH = new RegExp('(\\b(?:up to|to|up)\\s+)?(?:about |around |roughly |maybe )?\\b(' + N + ')\\s+(feet|foot|ft|inches|inch)\\b(?:\\s+(?:and\\s+)?(' + N + ')\\s+(?:inches|inch)\\b)?(\\s*(?:up\\b|high\\b|off the floor|from the floor|above the floor|tall\\b))?', 'i');
/* a height only when it is said as one: "to about 2 feet on the back wall", "two feet up", "4 feet high" */
function heightIn(t){ t = s(t); if (/ceiling/i.test(t) && !/wall/i.test(t)) return null; var m = HIGH.exec(t); if (!m || !(m[1] || m[5]) || BYS.test(t)) return null; var v = num(m[2]) * (/^in/i.test(m[3]) ? 1 : 12) + (m[4] ? num(m[4]) : 0); return v > 0 && v < 400 ? Math.round(v * 10) / 10 : null; }
function feet(v, u){ return Math.round(num(v) / (/^in/i.test(s(u)) ? 12 : 1) * 100) / 100; }
/* the damaged piece's own size: "two by four feet", "about 30 square feet" */
function sizeIn(t){ var q = new RegExp('\\b(\\d+(?:\\.\\d+)?|' + N + ')\\s*(?:square feet|sq ft)\\b', 'i').exec(t); if (q) return { sf: num(q[1]) }; var m = BYS.exec(t); return m ? { w: feet(m[1], m[2] || m[4]), h: feet(m[3], m[4] || m[2]) } : null; }
var SIDE = '(?:back|front|left|right|far|near|north|south|east|west|side|outside|exterior|window|sink|stove|whole|entire|long|short)(?:[ -]hand)?(?: side)?', WALL = new RegExp('\\b((' + SIDE + '|all(?: the| four)?|every|this|that)\\s+)?(walls?|ceilings?|floors?|baseboards?)\\b', 'i');
function whereOf(t){
  t = s(t); var m = WALL.exec(t), a = /\bwall\b[^.]{0,20}\bon (?:the|your|my) (left|right)\b|\bon (?:the|your|my) (left|right)\b[^.]{0,12}\bwall\b|\bwall\b[^.]{0,12}\b(ahead|behind)\b|\b(ahead|behind)\b[^.]{0,20}\bwall\b/i.exec(t), sf = '', wall = '';
  if (m) { var w = low(m[3]); sf = /^wall|^base/.test(w) ? 'wall' : /^ceil/.test(w) ? 'ceiling' : 'floor'; if (/^wall/.test(w)) { var q = low(m[2]); wall = /^all|^every|^whole|^entire/.test(q) && /walls|every/.test(low(m[0])) ? 'all' : /^(left|right)/.test(q) ? /^(left|right)/.exec(q)[1] : q && !/^(this|that|whole|entire)$/.test(q) ? q + ' wall' : ''; } }
  if (a) { sf = sf || 'wall'; wall = wall || low(a[1] || a[2] || a[3] || a[4]); }
  return { surface: sf, wall: wall, where: m && !/^(this|that)$/i.test(s(m[2])) ? low(m[0]) : '' };
}
function doneOf(t){ return /\b(cut|cuts|cutting|out)\b[^.]{0,20}\b(two|2) (?:feet|foot)|\b(two|2)[- ]foot (?:flood )?cut/i.test(t) ? 'cut2' : /\b(cut|cuts|cutting|out)\b[^.]{0,20}\b(four|4) (?:feet|foot)|\b(four|4)[- ]foot (?:flood )?cut/i.test(t) ? 'cut4' : /\b(drywall|sheet ?rock) (?:is |was )?(?:all |completely |fully )(?:out|gone|removed)\b/i.test(t) ? 'full' : /\bbaseboards? (?:is |are |was |were )?(?:already |all )?(?:out|off|gone|removed)\b/i.test(t) ? 'baseboard out' : /\bchar(?:red)?\b/i.test(t) ? 'charred' : /\bsoot\b/i.test(t) ? 'soot' : /\b(gone|collapsed|burn(?:t|ed) (?:away|through|down))\b/i.test(t) ? 'gone' : /\b(wet|soak(?:ed)?|damp)\b/i.test(t) ? 'wet' : ''; }
/* work somebody did already is no damage: "they already did a two foot cut", "the baseboards are out" */
var DID = /\b(already|they|we|someone|somebody|mitigation|restoration|crew|company|has been|have been|was|were|got|is|are)\b[^.]{0,40}\b(cut out|cuts?|removed|tore out|torn out|took out|taken out|pulled|dried|dried out|cleaned|gutted|tarped|boarded up|shut off|extracted|demoed|sprayed|treated)\b/i;
function did(t){ var k = doneOf(t); return /^(cut2|cut4|full|baseboard out)$/.test(k) || (DID.test(t) && !/\b(need|needs|will|should|have to|has to|going to|gonna|must)\b/i.test(t)); }
function kindOf(t){ if (did(t)) return 'done'; if (CLEAN.test(t)) return 'note'; if (CAUSE.test(t)) return 'cause'; if (WHAT.some(function(w){ return w[1].test(t); }) || doneOf(t)) return 'damage'; if (BYS.test(t) || LEN.test(t)) return 'size'; MATERIAL.lastIndex = 0; return MATERIAL.test(t) ? 'material' : 'note'; }
/* sentences, each with its own share of the time */
function sentences(seg){ var t = s(seg.text), p = t.match(/(?:[^.!?]|\.(?=\d))+[.!?]*/g) || [], a = +seg.start || 0, d = Math.max(0, (+seg.end || a) - a), n = t.length || 1, at = 0; return p.map(function(x){ var o = { photo: seg.photo || '', start: a + d * at / n, end: a + d * Math.min(n, at + x.length) / n, text: s(x) }; at += x.length; return o; }).filter(function(x){ return x.text; }); }
function r1(x){ return Math.round(x * 10) / 10; }
function newId(rooms){ return 'r' + (arr(rooms).reduce(function(m, q){ return Math.max(m, +String(q.id).replace(/\D/g, '') || 0); }, 0) + 1); }
/* words = [{ start, end, text }] in seconds of the walk. Fills rooms, the photos' rooms, notes, damage, sizes, materials. A tap always wins over the words;
   what a person fixed (photos how: 'person', notes in fixes:[{start,was,room,text,kind,off}]) is left alone, also when words come in later. */
function build(walk, words){
  var w = JSON.parse(JSON.stringify(walk)), rooms = w.rooms = arr(w.rooms), steps = arr(w.taps).map(function(t){ return { sec: +t.sec, room: t.room, how: 'tap' }; }), notes = [], ask = [];
  arr(words).slice().sort(function(a, b){ return a.start - b.start; }).forEach(function(g){ sentences(g).forEach(function(x){
    var said = saidOf(x.text, rooms), id = null; if (said) { var f = findRoom(rooms, said); if (f && f.many) { id = ''; ask.push({ sec: r1(x.start), said: said, rooms: f.many }); } else if (f) id = f.id; else { id = newId(rooms); rooms.push({ id: id, name: title(said), floor: '', from: 'said', planRoomId: '' }); } steps.push({ sec: x.start, room: id, how: 'words' }); }
    notes.push({ start: r1(x.start), end: r1(x.end), text: x.text, move: !!said, photo: x.photo }); }); });
  arr(w.photos).forEach(function(p){ if (p.typed && s(p.words)) notes.push({ start: p.sec, end: p.sec, text: s(p.words), move: false, photo: p.id, typed: true }); });
  notes.sort(function(a, b){ return a.start - b.start; });
  steps.sort(function(a, b){ return a.sec - b.sec; });
  /* the 20 seconds after a tap belong to the tap: words that name another room do not undo it */
  steps = steps.filter(function(x){ return !(x.how === 'words' && steps.some(function(t){ return t.how === 'tap' && x.sec >= t.sec && x.sec - t.sec < 20; })); });
  function at(sec){ var c = null; steps.forEach(function(x){ if (x.sec <= sec + 0.01) c = x; }); return c; }
  arr(w.photos).forEach(function(p){ if (p.how === 'person') return; var c = at(p.sec), nx = steps.filter(function(x){ return x.how === 'words' && x.sec > p.sec && x.sec - p.sec < 6; })[0];
    if (!c) { p.room = nx && nx.room || ''; p.how = 'time'; p.sure = false; return; }
    var deaf = arr(w.gaps).some(function(g){ return g.start < p.sec && g.end > c.sec; });   /* we did not hear everything since that room was named */
    p.room = c.room || ''; p.how = c.how; p.sure = !!c.room && (c.how === 'tap' || (!nx && !deaf)); });
  notes = notes.map(function(n, i){ var c = at(n.start), k = kindOf(n.text), of = n.photo && arr(w.photos).filter(function(p){ return p.id === n.photo; })[0], f = arr(w.fixes).filter(function(x){ return x.start === n.start && x.was === n.text; })[0];
    var o = { id: 'n' + (i + 1), room: of ? of.room || '' : c && c.room || '', start: n.start, end: n.end, text: n.text, kind: n.move && k === 'note' ? 'room' : k }; if (n.photo) o.photo = n.photo; if (n.typed) o.typed = true; if (f) { o.was = f.was; ['room', 'text', 'kind', 'off'].forEach(function(q){ if (f[q] !== undefined) o[q] = f[q]; }); if (f.text !== undefined) o.typed = true; } return o; });
  w.notes = notes.filter(function(n){ return n.kind !== 'room' || n.text.split(' ').length > 9; }).map(function(n){ if (n.kind === 'room') n.kind = 'note'; return n; }); w.ask = ask; facts(w); return w;
}
/* damage, sizes, materials and the photos' words out of the notes: again after a person moved or changed something */
function facts(w){
  w.damage = []; w.done = []; w.sizes = []; w.materials = []; arr(w.photos).forEach(function(p){ if (!p.typed) p.words = ''; });
  arr(w.notes).forEach(function(n){ if (n.off) return; var near = arr(w.photos).filter(function(p){ return n.photo ? p.id === n.photo : p.room === n.room && p.sec >= n.start - 8 && p.sec <= n.end + 8; }), z = BYS.exec(n.text) || LEN.exec(n.text), hi = heightIn(n.text);
    if (n.kind === 'damage') { var wh = whereOf(n.text), what = WHAT.filter(function(q){ return q[1].test(n.text); })[0]; w.damage.push({ id: 'd' + (w.damage.length + 1), room: n.room, what: what ? what[0] : 'other', kind: doneOf(n.text), surface: wh.surface, wall: wh.wall, where: wh.where, heightIn: hi, size: sizeIn(n.text), words: n.text, noteId: n.id, photoIds: near.map(function(p){ return p.id; }) }); }
    else if (n.kind === 'done') { var dw = whereOf(n.text); w.done.push({ id: 'a' + (w.done.length + 1), room: n.room, kind: doneOf(n.text), surface: dw.surface, wall: dw.wall, words: n.text, noteId: n.id, photoIds: near.map(function(p){ return p.id; }) }); }
    else if (z && n.kind !== 'cause') w.sizes.push({ room: n.room, of: /ceiling/i.test(n.text) ? 'ceiling' : /\bwindow/i.test(n.text) ? 'window' : /\bdoor/i.test(n.text) ? 'door' : BYS.test(n.text) ? 'room' : '', value: s(z[0]), words: n.text });
    var m, re = new RegExp(MATERIAL.source, 'ig'); while ((m = re.exec(n.text))) { var v = low(m[1]); if (!w.materials.some(function(q){ return q.room === n.room && q.name === v; })) w.materials.push({ room: n.room, name: v, words: n.text }); }
    near.forEach(function(p){ if (!p.typed && p.words.length < 160) p.words = s(p.words + ' ' + n.text); }); });
  return w;
}
/* where the voice was not recorded, out of the pieces and what stopped them */
function gaps(clips, end, whys){ var a = arr(clips).filter(function(c){ return c.kind === 'audio' && c.end > c.start; }).sort(function(x, y){ return x.start - y.start; }), o = [], at = 0; function why(t){ var b = arr(whys).filter(function(x){ return Math.abs(x.sec - t) < 15; })[0]; return b ? b.why : ''; }
  a.forEach(function(c){ if (c.start - at > 3) o.push({ start: Math.round(at), end: Math.round(c.start), why: why(at) }); at = Math.max(at, c.end); }); if (end - at > 3) o.push({ start: Math.round(at), end: Math.round(end), why: why(at) }); return o; }
function gapSay(g, startedAt){ var d = Math.max(1, Math.round(g.end - g.start)), t = function(x){ var q = new Date(new Date(startedAt).getTime() + x * 1000), h = q.getHours(); return (h % 12 || 12) + ':' + pad(q.getMinutes()); }, m = Math.round(d / 60); if (d < 60) return d + (d === 1 ? ' second' : ' seconds') + ' not recorded at ' + clock(g.start) + ' of the walk' + (g.why ? ' (' + g.why + ')' : ''); return (d < 90 ? d + ' seconds' : m + (m === 1 ? ' minute' : ' minutes')) + ' not recorded, ' + t(g.start) + ' to ' + t(g.end) + (g.why ? ' (' + g.why + ')' : ''); }
/* the plan came later: the same name gets the plan's room; none or two = ask once */
function matchPlan(walk, plan){ var ask = []; arr(walk.rooms).forEach(function(r){ if (r.planRoomId) return; var f = arr(plan).filter(function(p){ return norm(p.name) === norm(r.name); }); if (f.length === 1) { r.planRoomId = s(f[0].id); if (f[0].floor && !r.floor) r.floor = s(f[0].floor); } else ask.push({ room: r.id, name: r.name, plan: f.map(function(p){ return s(p.id); }) }); }); return ask; }
return { build: build, facts: facts, roomSaid: roomSaid, saidOf: saidOf, findRoom: findRoom, newId: newId, norm: norm, title: title, kindOf: kindOf, heightIn: heightIn, whereOf: whereOf, sizeIn: sizeIn, gaps: gaps, gapSay: gapSay, matchPlan: matchPlan, clock: clock, V: 1 };
});
