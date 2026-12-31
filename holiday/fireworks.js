/* GrayCo website — the fireworks of the New Year version. Asked for by holiday/newyear.js AFTER the page's first picture
   and words are there; a normal day never loads it.

   How it draws: every spark is one point whose whole flight (thrown out, slowed by the air, pulled down) is worked out by
   the graphics chip from the moment it was lit, so a shell of a thousand sparks costs the phone's processor nothing per
   picture. The sparks are added as light onto a sheet that keeps the last moments (the trails, which warm and fade), a
   small soft copy of that sheet is the glow, and the bright heads are drawn on top at the screen's own sharpness. The
   same sheet lays the night over the page (thinner where a burst lights it) and mirrors the sky in the river. Without
   that kind of graphics the same shells are drawn as fine lines on an ordinary sheet, with fewer sparks.

   Rules kept here: the sheet takes no taps and is hidden from screen readers; it draws only while something burns and the
   page is in front; a slow phone gets a lighter sheet and fewer sparks; bursts light the page softly and never as a
   hard full-screen flash (their light is local, short and thinned when shells come quickly); no sound. */
(function(w, d){
  'use strict';
  var G = w.GCHoliday; if (!G || G.fw) return;
  var rnd = Math.random, PI2 = 6.28318, F = 20, N = 26000, buf = new Float32Array(N * F), wi = 0, hw = 0, d0 = N, d1 = 0, tEnd = 0;
  var cv = null, gl = null, x2 = null, dead = false, W = 0, H = 0, R = 1, AW = 0, AH = 0, LW = 0, LH = 0, pr = {}, tex = {}, fbo = {}, vbo, qbo, maxPt = 64;
  var raf = 0, tm = 0, ep = 0, T = 0, last = 0, ema = .016, slowN = 0, lvl = 0, q = 1, cap = 3;
  var mode = '', veil = 0, veilT = 0, veilV = 1, local = 0, fade = 1, ending = 0, S = [], FL = [], showOn = '', onDone = null;
  var sky = null, skyOn = false, skyBusy = false, skySeen = false, skyNext = 0, io = null, river = null, rv = -1, hid = 0;
  var small = function(){ return W < 700; }, lost = 0, typing = function(){ var a = d.activeElement; return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); };
  /* colors as light: gold leads */
  var GOLD = [1, .7, .28], PALE = [1, .92, .72], AMBER = [.95, .42, .08], RED = [1, .13, .1], BLUE = [.22, .42, 1], GREEN = [.16, 1, .38], VIOLET = [.7, .28, 1], WHITE = [1, 1, 1], ICE = [.62, .8, 1], PINK = [1, .3, .58];
  var RICH = [[GOLD, PALE], [RED, GOLD], [BLUE, ICE], [GREEN, PALE], [VIOLET, PINK], [WHITE, ICE], [PINK, PALE], [GOLD, AMBER]];

  /* ── one spark: where it starts, how it is thrown, when, how long, air, pull, color, size, trail, head, kind, second color ── */
  function put(x, y, vx, vy, t0, life, k, g, c, size, trail, head, kind, c2){
    var i = wi * F, b = buf; c2 = c2 || c;
    b[i] = x; b[i + 1] = y; b[i + 2] = vx; b[i + 3] = vy; b[i + 4] = t0; b[i + 5] = life; b[i + 6] = k; b[i + 7] = g;
    b[i + 8] = c[0]; b[i + 9] = c[1]; b[i + 10] = c[2]; b[i + 11] = size; b[i + 12] = c2[0]; b[i + 13] = c2[1]; b[i + 14] = c2[2]; b[i + 15] = trail;
    b[i + 16] = rnd() * 97; b[i + 17] = kind || 0; b[i + 18] = head; b[i + 19] = 0;
    if (wi < d0) d0 = wi; if (wi + 1 > d1) d1 = wi + 1; if (++wi >= N) wi = 0; if (hw < N) hw++;
    if (t0 + life > tEnd) tEnd = t0 + life; }
  function at(x, y, vx, vy, k, g, t){ var e = Math.exp(-k * t), u = (1 - e) / k; return [x + vx * u, y + vy * u + g * (t - u) / k]; }
  function dir(){ var z = 2 * rnd() - 1, a = rnd() * PI2, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a)]; }   /* a ball seen from the side: fuller at the rim */
  function mix(a, b, t){ return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function dim(c, z){ return [c[0] * z, c[1] * z, c[2] * z]; }
  function flash(x, y, r, c, t0, amp, rate){ var i, n = 0; for (i = 0; i < FL.length; i++) if (Math.abs(FL[i][4] - t0) < .4 && FL[i][6] > 2) n++;
    FL.push([x, y, r, c, t0, amp / (1 + n), rate]); }
  function crackle(x, y, t0, n, z){ var j, a, s; for (j = 0; j < n; j++) { a = rnd() * PI2; s = 20 + rnd() * 80;
    put(x, y, Math.cos(a) * s, Math.sin(a) * s, t0, .12 + rnd() * .2, 5, 60, dim(PALE, z), 1.4, .25, 1.4, 2); } }

  /* ── the shells ── */
  var KIND = {
    /* peony: a full round ball with a pale heart; some sparks crackle as they go out */
    peo: function(x, y, r, c, c2, t, z, n){ var i, v, k = 2.5, s;
      for (i = 0; i < n; i++) { v = dir(); s = r * k * (.94 + rnd() * .12); put(x, y, v[0] * s, v[1] * s, t, 1.5 + rnd() * .7, k, 52, dim(c, z), 2.1 * z, .42, z, i % 3 ? 0 : 2, dim(c2 || c, z * .8)); }
      for (i = 0; i < n * .22; i++) { v = dir(); s = r * k * .42 * (.7 + rnd() * .5); put(x, y, v[0] * s, v[1] * s, t, .9 + rnd() * .5, k, 52, dim(PALE, z), 1.8 * z, .3, z, 2); } },
    /* chrysanthemum: every spark draws a long trail that glitters at its end */
    chr: function(x, y, r, c, c2, t, z, n){ var i, v, k = 2, s, l; n *= .8;
      for (i = 0; i < n; i++) { v = dir(); s = r * k * (.9 + rnd() * .14); l = 2.1 + rnd() * .8; put(x, y, v[0] * s, v[1] * s, t, l, k, 62, dim(c, z), 2.2 * z, 1.25, .9 * z, 2, dim(c2 || AMBER, z));
        if (i % 9 === 0) { v = at(x, y, v[0] * s, v[1] * s, k, 62, l); crackle(v[0], v[1], t + l, 3, z); } } },
    /* gold willow: slow heavy sparks that hang and fall down the whole screen */
    wil: function(x, y, r, c, c2, t, z, n){ var i, v, k = 1.45, s; n *= .62;
      for (i = 0; i < n; i++) { v = dir(); s = r * .92 * k * (.55 + rnd() * .5); put(x, y, v[0] * s, v[1] * s - 30, t, 3.2 + rnd() * 1.4, k, 96, dim(c, z), 1.9 * z, 1.7, .62 * z, 2, dim(AMBER, z)); } },
    /* palm: a few thick arms that arch over and drip */
    plm: function(x, y, r, c, c2, t, z, n){ var a, i, j, k = 1.75, s, arms = 9, th = rnd() * PI2, per = Math.round(n * .5 / arms), ax, ay;
      for (a = 0; a < arms; a++) { i = th + a / arms * PI2 + (rnd() - .5) * .25; s = .82 + rnd() * .26; ax = Math.cos(i) * s; ay = Math.sin(i) * s * .9 - .12;
        for (j = 0; j < per; j++) { s = r * k * (.35 + .65 * Math.pow(rnd(), .6)); put(x, y, (ax + (rnd() - .5) * .07) * s, (ay + (rnd() - .5) * .07) * s, t, 2.2 + rnd() * .8, k, 120, dim(c, z), 2.5 * z, 1.5, z, 2, dim(c2 || GREEN, z)); } }
      for (i = 0; i < n * .1; i++) { a = dir(); s = r * .3 * k; put(x, y, a[0] * s, a[1] * s, t, .8 + rnd() * .4, k, 60, dim(PALE, z), 1.8 * z, .3, z, 2); } },
    /* double ring: two tilted rings and a small heart */
    rng: function(x, y, r, c, c2, t, z, n){ var i, a, k = 2.6, s, th = rnd() * 3.14, ca = Math.cos(th), sa = Math.sin(th), tl = .36 + rnd() * .3, m = Math.round(n * .16), px, py, g;
      for (g = 0; g < 2; g++) for (i = 0; i < m * (g ? .7 : 1); i++) { a = i / (m * (g ? .7 : 1)) * PI2; s = r * k * (g ? .58 : 1); px = Math.cos(a) * s; py = Math.sin(a) * s * tl;
        for (a = 0; a < 3; a++) put(x, y, (px * ca - py * sa) * (1 - a * .012), (px * sa + py * ca) * (1 - a * .012), t, 1.7 + rnd() * .25, k, 44, dim(g ? c2 || PALE : c, z), 2.7 * z, .6, 1.1 * z, 0); }
      for (i = 0; i < n * .12; i++) { a = dir(); s = r * .22 * k; put(x, y, a[0] * s, a[1] * s, t, .9 + rnd() * .4, k, 44, dim(WHITE, z), 1.8 * z, .3, z, 2); } },
    /* crossette: bright stars fly out and each splits into a cross */
    crs: function(x, y, r, c, c2, t, z, n){ var i, j, m, a, k = 2.2, s, vx, vy, p, sp = .62 + rnd() * .12, stars = small() ? 14 : 20, b, th;
      for (i = 0; i < stars; i++) { a = i / stars * PI2 + rnd() * .2; s = r * k * (.72 + rnd() * .3); vx = Math.cos(a) * s; vy = Math.sin(a) * s;
        for (j = 0; j < 5; j++) put(x, y, vx * (1 - j * .02), vy * (1 - j * .02), t, sp, k, 40, dim(c, z), 2.8 * z, 1.3, 1.2 * z, 0);
        p = at(x, y, vx, vy, k, 40, sp); th = rnd() * 1.57;
        for (b = 0; b < 4; b++) { a = th + b * 1.5708; s = r * .82;
          for (m = 0; m < (small() ? 7 : 10); m++) put(p[0], p[1], Math.cos(a) * s * (1 - m * .035), Math.sin(a) * s * (1 - m * .035), t + sp, .7 + rnd() * .35, 2.6, 50, dim(c2 || PALE, z), 2.2 * z, 1.1, z, 2); } }
      flash(x, y, r * .9, c2 || PALE, t + sp, .16, 7); },
    /* strobe glitter: a slow cloud of white sparks that blink */
    str: function(x, y, r, c, c2, t, z, n){ var i, v, k = 2.3, s; n *= .75;
      for (i = 0; i < n; i++) { v = dir(); s = r * k * (.25 + rnd() * .8); put(x, y, v[0] * s, v[1] * s, t, 2.6 + rnd() * 1.2, k, 34, dim(c, z), 2.2 * z, .12, 1.5 * z, 1, dim(c2 || c, z)); } } };

  function rocket(sx, x, y, t0, rise, z){ var k = 1.5, m = k / (1 - Math.exp(-k * rise)), y0 = H + 12, vx = (x - sx) * m, vy = (y - y0) * m, tt, p;
    for (tt = 0; tt < 3; tt++) put(sx, y0, vx, vy, t0 + tt * .0014, rise, k, 0, dim(mix(GOLD, PALE, .5), z), 2.4 * z, .3, tt ? 0 : 1.2 * z, 0);   /* three in step: one unbroken line */
    for (tt = .05; tt < rise * .93; tt += .03 / q) { p = at(sx, y0, vx, vy, k, 0, tt); put(p[0], p[1], (rnd() - .5) * 34, 20 + rnd() * 50, t0 + tt, .3 + rnd() * .45, 2, 90, dim(GOLD, z * .8), 1.3 * z, .3, .4 * z, 2); } }
  /* a shell: kind, where (window px), how wide, colors, when it opens; with its rocket unless bare */
  function shell(kind, x, y, r, c, c2, t, z, bare){ z = z || 1; var n = (small() ? 560 : 1000) * q * (z < .8 ? .55 : 1) * (x2 ? .3 : 1), rise = .85 + rnd() * .3;
    if (!bare) rocket(x + (rnd() - .5) * W * .14, x, y, t - rise, rise, z);
    KIND[kind](x, y, r, c, c2, t, z, n);
    flash(x, y, r * 1.6, mix(c, WHITE, .3), t, .34 * z, 5.5);        /* the burst lights the page for a moment */
    flash(x, y - r * .1, r * 1.2, [.5, .55, .7], t + .25, .05 * z, 1); }   /* and leaves a little smoke */
  function big(f){ return Math.min(W * (small() ? .54 : .48), H * .37) * f; }   /* on a phone a full shell is as wide as the screen */

  /* ── words drawn by sparks: each letter's rocket opens into the letter, which hangs, glitters, sags and goes out ── */
  function words(str, cx, cy, wid, t, hold, c){ var lines = str.split('\n'), cs = getComputedStyle(d.querySelector('h1') || d.body), c2 = d.createElement('canvas'), x = c2.getContext('2d', { willReadFrequently: true }), wt = str.length > 5 ? '700 ' : '800 ', fam = wt + '100px ' + (cs.fontFamily || 'sans-serif'),
      mw = 1, i, j, s, fs, lh, px, im, cnt = 0, st, ox, oy, xx, yy, parts = [], target = (small() ? 1700 : 4200) * (x2 ? .5 : q > .7 ? 1 : .7), p, o, k = 4.5, best, dd;
    x.font = fam; for (i = 0; i < lines.length; i++) mw = Math.max(mw, x.measureText(lines[i]).width);
    s = wid / mw; fs = 100 * s; lh = fs * .95; c2.width = Math.ceil(wid) + 16; c2.height = Math.ceil(lh * lines.length) + 16;
    x = c2.getContext('2d'); x.font = wt + fs + 'px ' + (cs.fontFamily || 'sans-serif'); x.textBaseline = 'middle'; x.fillStyle = '#fff';
    for (i = 0; i < lines.length; i++) { var lw = x.measureText(lines[i]).width, lx = 8 + (wid - lw) / 2, ly = 8 + lh * (i + .5), bits = lines[i].indexOf(' ') > 0 ? lines[i].split(' ') : lines[i].split(''), sp = lines[i].indexOf(' ') > 0 ? ' ' : '', done = '';
      x.fillText(lines[i], lx, ly);
      for (j = 0; j < bits.length; j++) { px = lx + x.measureText(done).width; done += bits[j] + sp; parts.push([px + x.measureText(bits[j]).width / 2, ly]); } }
    im = x.getImageData(0, 0, c2.width, c2.height).data; for (i = 3; i < im.length; i += 4) if (im[i] > 128) cnt++;
    st = Math.max(2.5, Math.sqrt(cnt / target)); ox = cx - c2.width / 2; oy = cy - c2.height / 2;
    for (i = 0; i < parts.length; i++) rocket(ox + parts[i][0] + (rnd() - .5) * 60, ox + parts[i][0], oy + parts[i][1], t - 1, 1, 1);
    for (i = 0; i < parts.length; i++) flash(ox + parts[i][0], oy + parts[i][1], fs * .9, PALE, t, .3, 5);
    for (yy = st / 2; yy < c2.height; yy += st) for (xx = st / 2; xx < c2.width; xx += st) { i = Math.min(c2.width - 1, xx + (rnd() - .5) * st | 0); j = Math.min(c2.height - 1, yy + (rnd() - .5) * st | 0);
      if (im[(j * c2.width + i) * 4 + 3] < 128) continue; best = 1e9; for (p = 0; p < parts.length; p++) { dd = Math.abs(parts[p][0] - i) + Math.abs(parts[p][1] - j) * 3; if (dd < best) { best = dd; o = parts[p]; } }
      put(ox + o[0], oy + o[1], (i - o[0]) * k, (j - o[1]) * k, t, hold * (.78 + rnd() * .3), k, k * (.8 + rnd() * 3.2), rnd() < .25 ? PALE : c, small() ? 1.25 : 1.6, small() ? .08 : .12, small() ? 1.1 : 1.35, 3, [1, .58, .17]); } }

  /* ── the shows: [seconds, kind, across, down, size, color, second color, far] ── */
  var OPEN = [[1.5, 'chr', .5, .3, 1, GOLD, AMBER], [2.9, 'peo', .2, .23, .62, RED, GOLD, .7], [3.3, 'peo', .78, .27, .74, BLUE, WHITE], [4.5, 'rng', .5, .23, .86, VIOLET, GOLD],
    [5.4, 'plm', .27, .3, .82, GOLD, GREEN], [5.8, 'peo', .84, .19, .5, GREEN, PALE, .65], [6.6, 'crs', .68, .3, .8, WHITE, GOLD], [7.5, 'str', .34, .25, .84, WHITE, ICE], [7.8, 'peo', .12, .36, .46, PINK, PALE, .65], [8.7, 'wil', .5, .25, 1.06, GOLD]];
  var FIN = [[0, 'peo', .24, .26, .76, RED, GOLD], [.25, 'peo', .76, .22, .76, BLUE, ICE], [.5, 'chr', .5, .34, .86, GREEN, PALE], [.75, 'rng', .3, .19, .7, PINK, WHITE], [1, 'peo', .7, .31, .8, VIOLET, PINK], [1.25, 'chr', .5, .19, .92, WHITE, GOLD],
    [1.55, 'wil', .27, .25, 1, GOLD], [1.7, 'wil', .73, .24, 1, GOLD], [2.05, 'wil', .5, .2, 1.16, GOLD]];
  function row(a, t0){ sch(t0 + a[0], function(tb){ shell(a[1], W * a[2], H * a[3], big(a[4]), a[5], a[6], tb, a[7]); }); }
  function finale(t0){ var i; for (i = 0; i < FIN.length; i++) row(FIN[i], t0);
    sch(t0 + 3.2, function(tb){ var i; for (i = 0; i < (small() ? 110 : 200) * q; i++) crackle(W * (.08 + rnd() * .84), H * (.1 + rnd() * .5), tb + rnd() * 1.3, 4, 1); }); }
  function any(t0, far){ var k = ['peo', 'chr', 'peo', 'rng', 'plm', 'crs', 'str', 'wil', 'peo'][rnd() * 9 | 0], c = RICH[rnd() * RICH.length | 0], z = far ? .6 + rnd() * .15 : 1;
    /* far = 2: while words stand in the sky, the shells open below them */
    row([0, k, far ? (rnd() < .5 ? .06 + rnd() * .2 : .74 + rnd() * .2) : .14 + rnd() * .72, far === 2 ? (small() ? .54 : .62) + rnd() * .12 : (far ? .12 : .16) + rnd() * .2, far ? .4 + rnd() * .2 : .66 + rnd() * .4, k === 'wil' ? GOLD : c[0], k === 'wil' ? AMBER : c[1], z], t0); }
  function year(t0, hold){ var y = String(G.ny()[0]); sch(t0, function(tb){ words(y, W / 2, H * (small() ? .3 : .34), Math.min(W * .84, small() ? 400 : 760), tb, hold, GOLD); }); }
  var SHOWS = {
    open: function(){ var i; for (i = 0; i < OPEN.length; i++) row(OPEN[i], 0); finale(9.4); return [.8, 12.6, 14]; },
    again: function(){ row([1.25, 'chr', .5, .28, .96, GOLD, AMBER], 0); row([2, 'peo', .26 + rnd() * .5, .22, .7, RICH[1 + (rnd() * 5 | 0)][0], WHITE], 0); return [.58, 3.5, 5.2]; },
    jan1: function(){ row([1.4, 'peo', .22, .2, .66, RED, GOLD], 0); row([1.8, 'chg', .8, .22, .66, BLUE, WHITE], 0); year(3.1, 4.6); any(4.4, 2); any(5.1, 2); any(5.8, 2); any(6.5, 2); finale(8.2); return [.8, 11.5, 13]; },
    night: function(){ var i, t; for (i = 0; i < 3; i++) row([i * .12, i === 1 ? 'chr' : 'peo', [.22, .5, .78][i], [.24, .3, .22][i], i === 1 ? 1.05 : .8, [RED, GOLD, BLUE][i], [GOLD, AMBER, WHITE][i]], 0);
      for (i = 0; i < 9; i++) any(.7 + i * .5);
      year(6.2, 6.4); for (i = 0; i < 7; i++) any(7.3 + i * .8, 2);
      for (i = 0; i < OPEN.length; i++) row([13 + i * .78].concat(OPEN[i].slice(1)), 0);
      sch(21.6, function(tb){ words(small() ? 'Happy\nNew Year' : 'Happy New Year', W / 2, H * (small() ? .31 : .33), Math.min(W * .93, small() ? 420 : 1180), tb, 6.2, GOLD); }); for (i = 0; i < 7; i++) any(22.8 + i * .8, 2);
      for (t = 28.6, i = 0; t < 34.6; i++) { any(t, i % 4 === 3); t += Math.max(.3, .95 - i * .05); }
      finale(34.4); finale(35.1); return [.86, 37.8, 39.4]; } };
  KIND.chg = KIND.peo;

  function sch(t, fn){ S.push([T + t, fn]); S.sort(function(a, b){ return a[0] - b[0]; }); }

  /* ── the sheet ── */
  var VS = 'attribute vec4 a0,a1,a2,a3,a4;uniform vec2 uR;uniform float uT,uS,uH,uB;varying vec4 vC;varying float vH;float hs(float n){return fract(sin(n*12.9898)*43758.5453);}' +
    'void main(){float t=uT-a1.x,L=a1.y;vC=vec4(0.);vH=uH;gl_PointSize=1.;gl_Position=vec4(2.,2.,2.,1.);if(t<0.||t>L)return;' +
    'float k=a1.z,e=exp(-k*t),u=(1.-e)/k;vec2 p=a0.xy+a0.zw*u+vec2(0.,a1.w)*(t-u)/k;' +
    'float q=t/L,m=a4.y,b=smoothstep(1.,.68,q)*(a1.w>0.?.26+.86*smoothstep(0.,.42,t):1.+1.5*exp(-t*5.)),f=hs(a4.x+floor(uT*20.));' +
    'if(m>.5&&m<1.5)b*=step(.7,f)*2.2;else if(m>1.5&&m<2.5)b*=q>.55?step(.45,f)*1.5:1.;else if(m>2.5)b*=(.5+.7*step(.45,f))*min(1.,t*1.4+.35);' +
    'vec3 c=mix(a2.rgb,a3.rgb,smoothstep(.3,.62,q));float h=b*a4.z*uB,sp=length(a0.zw*e+vec2(0.,a1.w)*(1.-e)/k);vC=uH>.5?vec4(c*h,h):vec4(c*min(1.6,b*a3.w*uB*(sp+8.)/a2.w),0.);' +
    'gl_PointSize=uH>.5?(a2.w*2.3+2.)*uS:max(1.6,a2.w*uS);gl_Position=vec4(p.x/uR.x*2.-1.,1.-p.y/uR.y*2.,0.,1.);}';
  var FS = 'precision mediump float;varying vec4 vC;varying float vH;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);' +
    'gl_FragColor=vH>.5?vec4(vC.rgb*exp(-r*4.2)*.9+vec3(vC.a)*exp(-r*24.),0.):vec4(vC.rgb*smoothstep(1.,.15,r),0.);}';
  var QV = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}', HD = 'precision mediump float;varying vec2 v;';
  var FILL = HD + 'uniform vec4 uC;void main(){gl_FragColor=uC;}';
  var BLUR = HD + 'uniform sampler2D uX;uniform vec2 uD;void main(){gl_FragColor=texture2D(uX,v)*.227+(texture2D(uX,v+uD*1.385)+texture2D(uX,v-uD*1.385))*.316+(texture2D(uX,v+uD*3.231)+texture2D(uX,v-uD*3.231))*.07;}';
  var GLOW = HD + 'uniform vec2 uP,uA;uniform vec3 uC;void main(){vec2 q=(v-uP)*uA;gl_FragColor=vec4(uC*exp(-dot(q,q)*2.6),0.);}';
  /* trails + glow, the night (thinner where a burst lights the page), the river that mirrors the sky */
  var COMP = HD + 'uniform sampler2D uX,uG;uniform vec4 uV;uniform vec3 uW;void main(){vec3 a=texture2D(uX,v).rgb,g=texture2D(uG,v).rgb;' +
    'if(v.y<uW.x){float e=uW.x-v.y;g+=texture2D(uG,vec2(v.x+sin(e*700.+uW.z*2.6)*.004,uW.x+e*3.6)).rgb*1.5*max(0.,1.-e/uW.y);}' +
    'float l=min(1.,dot(g,vec3(.5,.6,.45)));float al=clamp(uV.x*(1.-.4*l)+uV.y*min(1.,l*5.),0.,.93);' +
    'gl_FragColor=vec4((a+g*uV.w)*uV.z+mix(vec3(.05,.066,.2),vec3(.014,.02,.075),v.y)*al,al);}';

  function prog(vs, fs, names){ var p = gl.createProgram(), s, i, o = { p: p };
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function(a){ s = gl.createShader(a[0]); gl.shaderSource(s, a[1]); gl.compileShader(s); gl.attachShader(p, s); });
    if (names[0] === 'a0') for (i = 0; i < 5; i++) gl.bindAttribLocation(p, i, 'a' + i); else gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw 0;
    for (i = 0; i < names.length; i++) o[names[i]] = gl.getUniformLocation(p, names[i]); return o; }
  function target(n, tw, th){ if (tex[n]) { gl.deleteTexture(tex[n]); gl.deleteFramebuffer(fbo[n]); }
    var t = tex[n] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    fbo[n] = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[n]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  function make(){ if (cv || dead) return !dead;
    cv = d.createElement('canvas'); cv.className = 'gc-hd ny-fw'; cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;display:none';
    try { gl = !w.__gcNoGL && cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
      if (gl) { pr.s = prog(VS, FS, ['a0', 'uR', 'uT', 'uS', 'uH', 'uB']); pr.f = prog(QV, FILL, ['uC']); pr.b = prog(QV, BLUR, ['uX', 'uD']); pr.g = prog(QV, GLOW, ['uP', 'uA', 'uC']); pr.c = prog(QV, COMP, ['uX', 'uG', 'uV', 'uW']);
        vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.DYNAMIC_DRAW);
        qbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        maxPt = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] || 64; gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
        cv.addEventListener('webglcontextlost', function(e){ e.preventDefault(); drop(); }); } } catch (e) { gl = null; }
    if (!gl) { cv = d.createElement('canvas'); cv.className = 'gc-hd ny-fw'; cv.setAttribute('aria-hidden', 'true'); cv.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;display:none';
      x2 = cv.getContext('2d'); if (!x2) { dead = true; return false; } }
    var m = navigator.deviceMemory, hc = navigator.hardwareConcurrency; if ((m && m <= 2) || (hc && hc <= 2)) level(2);
    d.body.appendChild(cv); return true; }
  /* a slow phone: first a lighter sheet, then fewer sparks */
  function level(n){ lvl = n; cap = [3, 2, 1.5, 1][n]; q = [1, 1, .65, .45][n]; if (W) size(1); }
  function size(force){ var nw = w.innerWidth, nh = w.innerHeight, r = Math.min(w.devicePixelRatio || 1, x2 ? 1.5 : cap), a;
    if (!force && nw === W && Math.abs(nh - H) < 130 && r === R) return;
    W = nw; H = nh; R = r; cv.width = Math.round(W * R); cv.height = Math.round(H * R); cv.style.height = mode === 'sky' ? H + 'px' : '100%';
    if (gl) { a = Math.min(R, 2); AW = Math.round(W * a); AH = Math.round(H * a); LW = Math.ceil(W / 2.5); LH = Math.ceil(H / 2.5); target('a', AW, AH); target('b', LW, LH); target('c', LW, LH); }
    var y = river ? river(mode === 'sky') : null; rv = y == null ? -1 : 1 - y / H; }
  function setMode(m){ if (mode === m) return; mode = m; cv.style.position = m === 'sky' ? 'absolute' : 'fixed'; cv.style.zIndex = m === 'sky' ? 45 : 2147483000; size(1); }
  function wipe(){ S.length = 0; FL.length = 0; hw = wi = 0; d0 = N; d1 = 0; tEnd = 0; veil = veilT = 0; local = 0; fade = 1; ending = 0; if (cv) cv.style.display = 'none';
    if (raf) cancelAnimationFrame(raf); raf = 0; var f = onDone, s = showOn; showOn = ''; onDone = null; if (f) f(s); }
  /* the graphics chip was taken away (a phone does that in the background), or something went wrong: the page is clear at
     once; the next show gets a new sheet, after the third time there are no more */
  function drop(){ if (!cv) return; if (++lost > 2) dead = true; var c = cv; wipe(); clearTimeout(tm); tm = 0; c.remove(); cv = gl = x2 = null; tex = {}; fbo = {}; pr = {}; W = H = 0; mode = ''; }
  function quad(p){ gl.useProgram(p.p); gl.bindBuffer(gl.ARRAY_BUFFER, qbo); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); for (var i = 1; i < 5; i++) gl.disableVertexAttribArray(i); }
  function sparks(tt, head, dep, sc){ var p = pr.s; gl.uniform1f(p.uT, tt); gl.uniform1f(p.uH, head); gl.uniform1f(p.uB, dep); gl.uniform1f(p.uS, sc); gl.drawArrays(gl.POINTS, 0, hw); }
  function draw(dt){ var i, f, n = Math.max(3, Math.min(8, Math.ceil(dt * 300))), p, fr = Math.exp(-4.3 * dt), a;
    /* the trails: what is there fades and warms, the sparks of this moment are added */
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.a); gl.viewport(0, 0, AW, AH); quad(pr.f);
    gl.blendFunc(gl.ZERO, gl.SRC_COLOR); gl.uniform4f(pr.f.uC, fr, Math.pow(fr, 1.1), Math.pow(fr, 1.32), 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT); gl.blendFunc(gl.ONE, gl.ONE); gl.uniform4f(pr.f.uC, .0045, .0045, .0045, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.blendEquation(gl.FUNC_ADD);
    p = pr.s; gl.useProgram(p.p); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    if (d1 > d0) { gl.bufferSubData(gl.ARRAY_BUFFER, d0 * F * 4, buf.subarray(d0 * F, d1 * F)); d0 = N; d1 = 0; }
    for (i = 0; i < 5; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, F * 4, i * 16); }
    gl.uniform2f(p.uR, W, H); a = AW / W;
    if (hw) for (i = n - 1; i >= 0; i--) sparks(T - dt * i / n, 0, dt / n, a);
    /* the glow: a small soft copy, with the light of the bursts and a little smoke */
    gl.blendFunc(gl.ONE, gl.ZERO); gl.viewport(0, 0, LW, LH); quad(pr.b);
    [['a', 'b', 1.2 / LW, 0], ['b', 'c', 0, 1.2 / LH], ['c', 'b', 2.6 / LW, 0], ['b', 'c', 0, 2.6 / LH]].forEach(function(s, j){ if (lvl > 2 && j > 1) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[s[1]]); gl.bindTexture(gl.TEXTURE_2D, tex[s[0]]); gl.uniform2f(pr.b.uD, s[2], s[3]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); });
    gl.blendFunc(gl.ONE, gl.ONE); quad(pr.g);
    for (i = FL.length - 1; i >= 0; i--) { f = FL[i]; a = T - f[4]; if (a < 0) continue; a = Math.exp(-a * f[6]) * f[5];
      gl.uniform2f(pr.g.uP, f[0] / W, 1 - f[1] / H); gl.uniform2f(pr.g.uA, W / f[2], H / f[2]); gl.uniform3f(pr.g.uC, f[3][0] * a, f[3][1] * a, f[3][2] * a); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    /* onto the page */
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.blendFunc(gl.ONE, gl.ZERO); quad(pr.c);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.c); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.a);
    gl.uniform1i(pr.c.uX, 0); gl.uniform1i(pr.c.uG, 1); gl.uniform4f(pr.c.uV, veil, local, fade, 1.15); gl.uniform3f(pr.c.uW, rv, .11, T); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (hw) { gl.blendFunc(gl.ONE, gl.ONE); p = pr.s; gl.useProgram(p.p); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); for (i = 0; i < 5; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, F * 4, i * 16); }
      sparks(T, 1, fade, R); } }
  /* without the graphics chip: the same sparks as fine bright lines */
  var CS = {};
  function draw2(){ var i, o, b = buf, t, L, k, e, u, g, x, y, x0, y0, c, qq, a, lag, key;
    x2.setTransform(R, 0, 0, R, 0, 0); x2.globalCompositeOperation = 'source-over'; x2.globalAlpha = 1; x2.clearRect(0, 0, W, H);
    if (veil > .01) { x2.fillStyle = 'rgba(8,11,36,' + (veil * .92).toFixed(3) + ')'; x2.fillRect(0, 0, W, H); }
    x2.globalCompositeOperation = 'lighter'; x2.lineCap = 'round';
    for (i = 0; i < hw; i++) { o = i * F; t = T - b[o + 4]; L = b[o + 5]; if (t < 0 || t > L) continue; k = b[o + 6]; g = b[o + 7]; qq = t / L;
      a = (qq > .68 ? (1 - qq) / .32 : 1) * fade; c = b[o + 17]; if (c === 1 ? rnd() < .7 : c > 1 && qq > .55 && rnd() < .4) continue;
      e = Math.exp(-k * t); u = (1 - e) / k; x = b[o] + b[o + 2] * u; y = b[o + 1] + b[o + 3] * u + g * (t - u) / k;
      lag = Math.min(t, .05 + b[o + 15] * .12); e = Math.exp(-k * (t - lag)); u = (1 - e) / k; x0 = b[o] + b[o + 2] * u; y0 = b[o + 1] + b[o + 3] * u + g * (t - lag - u) / k;
      c = qq > .5 ? 12 : 8; key = (b[o + c] * 15 | 0) << 8 | (b[o + c + 1] * 15 | 0) << 4 | (b[o + c + 2] * 15 | 0);
      x2.strokeStyle = CS[key] || (CS[key] = 'rgb(' + Math.round(Math.min(1, b[o + c] * 1.15 + .1) * 255) + ',' + Math.round(Math.min(1, b[o + c + 1] * 1.15 + .1) * 255) + ',' + Math.round(Math.min(1, b[o + c + 2] * 1.15 + .1) * 255) + ')');
      x2.globalAlpha = a; x2.lineWidth = b[o + 11] * .62; x2.beginPath(); x2.moveTo(x0, y0); x2.lineTo(x, y); x2.stroke(); } }

  function frame(ts){ raf = 0; if (d.hidden || dead || !cv) return; try { step(ts); } catch (e) { drop(); } }
  function step(ts){ var now = ts / 1000, dt = Math.min(.1, Math.max(.001, now - last)), s, c; last = now; T = now - ep;
    /* slow for a while: lighten (a phone that shows 30 pictures a second on purpose is not slow) */
    ema += (dt - ema) * .08; if (ema > .042 && ++slowN > 30 && lvl < 3) { slowN = 0; ema = .02; level(lvl + 1); } else if (ema <= .042) slowN = 0;
    while (S.length && S[0][0] - 1.3 <= T) { s = S.shift(); s[1](s[0]); }
    if (skyOn && !showOn && mode === 'sky' && skySeen && T >= skyNext && w.scrollY < H * .8 && !typing()) { s = small(); c = G.ny()[1];
      if (!(c > 0 && c <= 12)) { c = RICH[rnd() * RICH.length | 0]; var kk = ['peo', 'chr', 'peo', 'rng', 'plm', 'crs', 'str', 'wil'][rnd() * 8 | 0];
        shell(kk, W * (s ? .16 + rnd() * .68 : .34 + rnd() * .58), H * (s ? .2 + rnd() * .2 : .2 + rnd() * .24), big(.6 + rnd() * .42), kk === 'wil' ? GOLD : c[0], kk === 'wil' ? AMBER : c[1], T + 1.25); }
      skyNext = T + (skyBusy ? .9 + rnd() * 1.3 : 2.7 + rnd() * 2.6); }
    if (ending) { fade = Math.max(0, fade - dt * ending); if (fade <= 0) { rest(); return; } }
    veil += Math.max(-dt * veilV, Math.min(dt * veilV, veilT - veil));
    for (s = FL.length - 1; s >= 0; s--) if (T > FL[s][4] && Math.exp((FL[s][4] - T) * FL[s][6]) * FL[s][5] < .004) FL.splice(s, 1);
    if (gl) draw(dt); else draw2();
    if (!S.length && T > tEnd + .6 && veil < .004 && !FL.length) { rest(); return; }
    raf = requestAnimationFrame(frame); }
  /* nothing burns: the sheet goes; the sky of December 31 and January 1 wakes it for the next shell */
  function rest(){ wipe(); if (!cv) return; if (!skyOn) { cv.width = cv.height = 1; W = 0; }   /* give the memory back */
    if (skyOn && skySeen && !d.hidden) { setMode('sky'); clearTimeout(tm); tm = setTimeout(function(){ tm = 0; wake(); }, skyBusy ? 700 : 1800); } }
  function wake(){ if (raf) return true; if (dead || d.hidden || !d.body || !make()) return false; clearTimeout(tm); tm = 0;
    if (!hw && !S.length) { ep = performance.now() / 1000; T = 0; skyNext = 0; } last = performance.now() / 1000; size(); cv.style.display = 'block'; raf = requestAnimationFrame(frame); return true; }
  d.addEventListener('visibilitychange', function(){ if (d.hidden) { hid = Date.now(); if (raf) cancelAnimationFrame(raf); raf = 0; return; }
    if (Date.now() - hid > 1500) rest(); else if (hw || S.length) { raf = 0; last = performance.now() / 1000; ep += (Date.now() - hid) / 1000; raf = requestAnimationFrame(frame); } });
  w.addEventListener('resize', function(){ if (raf && cv) size(); });

  G.fw = {
    /* a whole show over the window: 'open', 'again' (the short welcome), 'jan1', 'night' (midnight); done(name) when the sky is clear */
    run: function(name, done, keep){ if (showOn || !SHOWS[name] || !make()) return false;
      if (!keep) { rest(); clearTimeout(tm); tm = 0; setMode('show'); ep = performance.now() / 1000; T = 0; }
      size(); showOn = name; onDone = done || null; var a = SHOWS[name](); veilT = a[0]; veilV = .75; sch(a[1] + 1.3, function(){ veilT = 0; veilV = .6; }); sch(a[2] + 1.3, function(){});
      return wake(); },
    /* step back: politely (about half a second) or at once when someone types */
    back: function(fast){ if (!raf || (!showOn && !veil && !fast)) return; S.length = 0; veilT = 0; veilV = fast ? 9 : 2.2; ending = fast ? 9 : 2.4; },
    on: function(){ return showOn; },
    /* the days are over, or the CRM turned New Year off: everything ends and goes */
    stop: function(){ skyOn = skySeen = false; sky = null; if (io) io.disconnect(); io = null; if (cv) { lost--; drop(); } },
    /* the last ten seconds: the night comes, one shell opens with every number, three wait for midnight */
    count: function(s){ if (!make()) return; if (showOn && showOn !== 'count') return; if (!showOn) { rest(); clearTimeout(tm); tm = 0; setMode('show'); ep = performance.now() / 1000; T = 0; showOn = 'count'; veilT = .8; veilV = .9; wake(); }
      var c = RICH[s % RICH.length], ms = 1 - Date.now() % 1000 / 1000;
      if (s > 1) shell(s % 3 ? 'peo' : 'rng', W * (s % 2 ? .3 : .7) + (rnd() - .5) * W * .2, H * (.2 + rnd() * .12), big(.6), c[0], c[1], T + ms, 1);
      S.length = 0; sch(3.5, function(){ if (showOn === 'count') { showOn = ''; veilT = 0; veilV = .6; } }); },
    night: function(done){ var k = showOn === 'count' && raf; if (k) { showOn = ''; S.length = 0; } return G.fw.run('night', done, k); },
    /* December 31 and January 1: shells over the top of the page while it is in sight, more of them in the last hour */
    sky: function(el, on, busy){ skyBusy = !!busy; if (on === skyOn && el === sky) return; skyOn = !!on; sky = el;
      if (io) io.disconnect(); io = null; if (!on || !el) { skySeen = false; return; }
      if (w.IntersectionObserver) { io = new IntersectionObserver(function(es){ skySeen = es[es.length - 1].isIntersecting; if (skySeen && !showOn && !raf && make()) { setMode('sky'); wake(); } }); io.observe(el); }
      else skySeen = true; },
    /* a press on the empty sky: a big shell right there */
    tap: function(x, y){ if (!make()) return; var c = RICH[rnd() * RICH.length | 0], k = ['peo', 'chr', 'rng', 'crs', 'peo'][rnd() * 5 | 0];
      if (!raf) { setMode(skyOn && skySeen ? 'sky' : 'show'); if (!wake()) return; }
      if (mode !== 'sky' && !showOn) local = .8;
      if (mode === 'sky') y += w.scrollY;
      shell(k, x, y, big(.62 + rnd() * .2), c[0], c[1], T + .02, 1, 1); },
    river: function(fn){ river = fn; },
    lite: function(){ return !gl; }, level: function(){ return lvl; }, live: function(){ return hw; } };
  if (G.fwReady) G.fwReady(G.fw);
})(window, document);
