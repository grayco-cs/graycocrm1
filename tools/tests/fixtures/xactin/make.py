#!/usr/bin/env python3
"""Made-up estimates in the layouts Xactimate prints (made-up people, addresses, claim numbers and prices; nothing is copied from a real file).
   python3 make.py <out-dir>   → *.pdf *.xlsx *.csv + truth.json (what is in every file, to the cent)"""
import sys, os, json, random, zipfile, io
from decimal import Decimal as D, ROUND_HALF_UP
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__)); os.makedirs(OUT, exist_ok=True)
TRUTH = {}
c2 = lambda v: D(v).quantize(D('0.01'), ROUND_HALF_UP)
fm = lambda v: '{:,.2f}'.format(v)
TTF = None
for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'):
    if os.path.exists(p): pdfmetrics.registerFont(TTFont('T1', p)); TTF = 'T1'; break

def L(desc, qty, unit, rem=0, rep=0, taxr='0.04', dep=0, rec=True, age=None, cat='', sel='', act='', notes=()):
    return dict(desc=desc, qty=D(str(qty)), unit=unit, rem=D(str(rem)), rep=D(str(rep)), taxr=D(taxr), depp=D(str(dep)), rec=rec, age=age, cat=cat, sel=sel, act=act, notes=list(notes))
KIT = lambda k=1: [
    L('R&R Baseboard - 3 1/4"', 52*k, 'LF', .48, 3.61, cat='FNC', sel='B1', act='&', dep=10, age='5/150 yrs'),
    L('R&R 1/2" drywall - hung, taped, floated, ready for paint', 208*k, 'SF', .51, 2.77, cat='DRY', sel='1/2', act='&', dep=3.33, age='5/150 yrs', notes=['2 ft flood cut on all four walls.']),
    L('Batt insulation - 4" - R13 - paper / foil faced', 104*k, 'SF', 0, 1.09, cat='INS', sel='BT4', act='+'),
    L('Seal/prime then paint the walls (2 coats)', 416*k, 'SF', 0, 1.12, cat='PNT', sel='SP2', act='+', dep=33.33, age='5/15 yrs'),
    L('R&R Vinyl plank flooring - High grade', '168.25', 'SF', 1.04, 6.98, cat='FCV', sel='PLK+', act='&', dep=20, rec=False, age='3/15 yrs')]
BATH = [L('Toilet - Detach & reset', 1, 'EA', 0, 268.14, cat='PLM', sel='TLTRS', act='R', taxr='0.002'),
    L('R&R Vanity', '3.5', 'LF', 9.65, 214.33, cat='CAB', sel='VAN', act='&', dep=10, age='5/50 yrs'),
    L('Floor protection - plastic and tape - 10 mil', 48, 'SF', 0, .37, cat='PNT', sel='MASKFL', act='+')]
HALL = [L('Air mover (per 24 hour period) - No monitoring', 12, 'EA', 0, 29.75, cat='WTR', sel='DRY', act='+', taxr='0'),
    L('Dehumidifier (per 24 hour period) - 70-109 ppd - No monitoring', 4, 'EA', 0, 71.2, cat='WTR', sel='DHM>', act='+', taxr='0'),
    L('Equipment setup, take down, and monitoring (hourly charge)', '3.5', 'HR', 0, 62.08, cat='WTR', sel='EQ', act='+', taxr='0'),
    L('Tear out wet non-salvageable carpet, cut & bag for disposal', 120, 'SF', .71, 0, cat='WTR', sel='FCC', act='-', taxr='0.01')]
ROOF = [L('Tear off, haul and dispose of comp. shingles - Laminated', '27.31', 'SQ', 62.4, 0, cat='RFG', sel='ARMV', act='-', taxr='0'),
    L('Laminated - comp. shingle rfg. - w/out felt', '31.67', 'SQ', 0, 251.9, cat='RFG', sel='300S', act='+', dep=26.67, age='8/30 yrs'),
    L('Drip edge', '214.5', 'LF', 0, 3.02, cat='RFG', sel='DRIP', act='+', dep=22.86, age='8/35 yrs', rec=False),
    L('Roofing felt - 15 lb.', '27.31', 'SQ', 0, 36.77, cat='RFG', sel='FELT15', act='+', dep=40, age='8/20 yrs')]

def calc(l, op):
    b = c2(l['qty'] * (l['rem'] + l['rep'])); t = c2(b * l['taxr']); o = c2((b + t) * D('0.2')) if op else D('0'); rcv = b + t + o; dep = c2(rcv * l['depp'] / 100)
    return dict(ext=b, tax=t, op=o, rcv=rcv, dep=dep, acv=rcv - dep, up=l['rem'] + l['rep'])

class Pdf:
    def __init__(s, name, size=(612, 792), head='', est='', font='Helvetica', rot=0, compress=1, enc=None):
        s.path = os.path.join(OUT, name); kw = {}
        if enc: from reportlab.lib import pdfencrypt; kw['encrypt'] = pdfencrypt.StandardEncryption('', ownerPassword='x', canPrint=1, canCopy=0)
        s.c = canvas.Canvas(s.path, pagesize=size, pageCompression=compress, **kw); s.W, s.H = size; s.head, s.est, s.f, s.rot = head, est, font, rot; s.pg = 0; s.onbreak = None; s.new()
    def b(s): return s.f + '-Bold' if s.f == 'Helvetica' else s.f
    def new(s, size=None):
        if s.pg: s.foot(); s.c.showPage()
        if size: s.W, s.H = size; s.c.setPageSize(size)
        s.pg += 1
        if s.rot: s.c.setPageRotation(s.rot); s.c.translate(s.H if 0 else 0, 0)
        s.y = s.H - 40
        for i, t in enumerate(s.head): s.txt(40, t, 11 if i == 0 else 8, i == 0); s.y -= 12
        s.y -= 14
    def foot(s): s.c.setFont(s.f, 8); s.c.drawString(40, 28, s.est); s.c.drawRightString(s.W - 40, 28, '5/18/2026   Page: %d' % s.pg)
    def txt(s, x, t, z=9, bold=False, right=False, dy=0): s.c.setFont(s.b() if bold else s.f, z); (s.c.drawRightString if right else s.c.drawString)(x, s.y + dy, t)
    def need(s, h):
        if s.y - h < 50: s.new(); (s.onbreak and s.onbreak())
    def save(s): s.foot(); s.c.save()
    def wide(s, t, z=9): return s.c.stringWidth(t, s.f, z)
    def wrap(s, t, w, z=9):
        out, cur = [], ''
        for x in t.split(' '):
            if cur and s.wide(cur + ' ' + x, z) > w: out.append(cur); cur = x
            else: cur = (cur + ' ' + x).strip()
        return out + [cur]

LAY = {   # name: (columns [(key, title, right x)], description width, two rows?)
  'contractor': ([('qty', 'QTY', 292), ('rem', 'REMOVE', 344), ('rep', 'REPLACE', 398), ('tax', 'TAX', 446), ('op', 'O&P', 500), ('rcv', 'TOTAL', 566)], 190, False),
  'carrier': ([('qty', 'QUANTITY', 128), ('up', 'UNIT PRICE', 188), ('tax', 'TAX', 226), ('op', 'O&P', 270), ('rcv', 'RCV', 322), ('age', 'AGE/LIFE', 378), ('cond', 'COND.', 412), ('depp', 'DEP %', 452), ('dep', 'DEPREC.', 510), ('acv', 'ACV', 566)], 520, True),
  'depline': ([('qty', 'QUANTITY', 270), ('up', 'UNIT PRICE', 330), ('tax', 'TAX', 372), ('rcv', 'RCV', 430), ('dep', 'DEPREC.', 495), ('acv', 'ACV', 560)], 170, False),
  'plain': ([('qty', 'QTY', 340), ('up', 'UNIT PRICE', 440), ('rcv', 'TOTAL', 550)], 240, False)}

def estimate(name, layout, rooms, H, op=True, levels=None, notot=False, wrong=None, size=(612, 792), font='Helvetica', rot=0, covs=None, sums='full', sketch=True, compress=1, enc=None, head=None, photo=False, big=False, sizes=None, nohead=False):
    pdf = Pdf(name, size, head if head is not None else [H['company'], '100 Sample Pkwy', 'Memphis, TN 38100'], H['est'], font, rot, compress, enc); s = pdf
    T = dict(header={}, lines=[], rooms=[], totals={}, wrong=wrong or '')
    # ---- first page: who, where, which claim
    if not nohead:
        pre = [('Insured:', H['insured'], 'Cellular:', H.get('phone', '')), ('Property:', H['addr'][0], 'E-mail:', H.get('email', '')), ('', H['addr'][1], '', '')]
        for a, b_, c_, d in pre: s.txt(100, a, 9, 1, 1); s.txt(108, b_); d and (s.txt(400, c_, 9, 1, 1), s.txt(408, d)); s.y -= 13
        s.y -= 8
        for a, b_, c_, d in [('Claim Rep.:', H.get('adj', ''), 'Business:', H.get('adjph', '')), ('Company:', H.get('adjco', ''), 'E-mail:', H.get('adjem', '')), ('Estimator:', H.get('estr', ''), 'Business:', '(901) 555-0147')]:
            if not b_: continue
            s.txt(100, a, 9, 1, 1); s.txt(108, b_); d and (s.txt(400, c_, 9, 1, 1), s.txt(408, d)); s.y -= 13
        s.y -= 10
        s.txt(40, 'Claim Number:', 9, 1); s.txt(112, H['claim']); s.txt(250, 'Policy Number:', 9, 1); s.txt(324, H['policy']); s.txt(430, 'Type of Loss:', 9, 1); s.txt(496, H['loss']); s.y -= 22
        for a, b_ in [('Date of Loss:', '5/2/2026 12:00 AM'), ('Date Inspected:', '5/6/2026 9:30 AM'), ('Price List:', H.get('pl', 'TNME8X_MAY26')), ('', 'Restoration/Service/Remodel'), ('Estimate:', H['est'])]: s.txt(130, a, 9, 1, 1); s.txt(138, b_); s.y -= 13
        if H.get('ded') and covs is None and sums == 'full': s.y -= 8; s.txt(60, 'Coverage', 9, 1); s.txt(300, 'Deductible', 9, 1, 1); s.txt(420, 'Policy Limit', 9, 1, 1); s.y -= 12; s.txt(60, 'Dwelling'); s.txt(300, '$' + fm(D(H['ded'])), 9, 0, 1); s.txt(420, '$250,000.00', 9, 0, 1); s.y -= 12
        s.y -= 20; s.txt(40, 'This estimate was made for repairs only. It is not an offer.', 8); s.new()
    cols, dw, two = LAY[layout] if layout in LAY else (None, 0, 0)
    n = 0; tot = dict(ext=D(0), tax=D(0), op=D(0), rcv=D(0), dep=D(0), nr=D(0)); lt = {k: D(0) for k in ('tax', 'op', 'rcv', 'dep', 'acv')}; covt = {}
    def heading():
        s.y -= 4
        if layout == 'catsel':
            s.txt(40, 'CAT', 8, 1); s.txt(80, 'SEL', 8, 1); s.txt(130, 'ACT', 8, 1); s.txt(165, 'DESCRIPTION', 8, 1); s.y -= 10
            for t, x in (('CALC', 88), ('QTY', 170), ('RESET', 225), ('REMOVE', 285), ('REPLACE', 345), ('TAX', 395), ('O&P', 450), ('TOTAL', 550)): s.txt(x, t, 8, 1, 1)
        elif layout == 'carrier': 
            for k, t, x in cols: s.txt(x, t, 7.5, 1, 1)
        else:
            s.txt(40, 'DESCRIPTION', 8, 1)
            for k, t, x in cols: s.txt(x, t, 8, 1, 1)
        s.y -= 13
    def values(l, v):
        def V(k):
            if k == 'qty': return fm(l['qty']) + (' ' if layout != 'catsel' else '') + l['unit']
            if k == 'dep': return ('(%s)' if l['rec'] else '<%s>') % fm(v['dep'])
            if k == 'age': return l['age'] or '0/NA'
            if k == 'cond': return 'Avg.'
            if k == 'depp': return ('%g%%' % float(l['depp'])) if l['depp'] else '0%'
            if k in ('rem', 'rep'): return fm(l[k])
            return fm(v['ext' if layout == 'plain' and k == 'rcv' else k])
        return V
    lvl = None
    for ri, (rn, meas, lines) in enumerate(rooms):
        lv = (levels or {}).get(rn)
        if lv != lvl and lv: s.need(120); s.txt(s.W / 2 - 20, lv, 12, 1); s.y -= 18; lvl = lv
        if sizes and ri in sizes: s.new(sizes[ri])
        s.onbreak = None; s.need(150); s.txt(40, rn, 11, 1); H8 = meas.get('height'); H8 and s.txt(420, 'Height: ' + H8, 9, 1); s.y -= 14; top = s.y; room = dict(name=rn, page=s.pg)
        if meas.get('lwh'): s.txt(40, 'LxWxH ' + meas['lwh'], 9); s.y -= 12
        if meas.get('sf'):
            w, c_, f, fp, cp = meas['sf']
            if sketch: s.c.rect(60, s.y - 50, 90, 46); s.txt(88, rn[:12], 6, 0, 0, -28); s.txt(90, "13' 4\"", 6, 0, 0, -2); s.txt(152, "12' 1\"", 6, 0, 0, -30)
            for a, b_ in (('%s SF Walls' % fm(D(w)), '%s SF Ceiling' % fm(D(c_))), ('%s SF Walls & Ceiling' % fm(D(w) + D(c_)), '%s SF Floor' % fm(D(f))), ('%s SY Flooring' % fm(c2(D(f) / 9)), '%s LF Floor Perimeter' % fm(D(fp))), ('%s LF Ceil. Perimeter' % fm(D(cp)), '')): s.txt(220, a); s.txt(400, b_); s.y -= 12
            room.update(wallSF=float(w), ceilingSF=float(c_), floorSF=float(f), floorPerimLF=float(fp))
        if meas.get('roof'):
            for a, b_ in (('%s Surface Area' % meas['roof'][0], '%s Number of Squares' % meas['roof'][1]), ('%s Total Perimeter Length' % meas['roof'][2], '%s Total Ridge Length' % meas['roof'][3])): s.txt(220, a); s.txt(400, b_); s.y -= 12
            room.update(roofSF=float(meas['roof'][0].replace(',', '')), roofSQ=float(meas['roof'][1]))
        for o in meas.get('open', []): s.txt(60, o[0], 9, 1); s.txt(220, o[1]); s.txt(400, 'Opens into ' + o[2]) if o[2] else None; s.y -= 12
        if meas.get('sub'): s.txt(40, 'Subroom: ' + meas['sub'][0], 10, 1); s.txt(420, 'Height: ' + meas['sub'][1], 9, 1); s.y -= 13; s.txt(220, meas['sub'][2] + ' SF Walls'); s.txt(400, meas['sub'][3] + ' SF Ceiling'); s.y -= 12
        s.need(60); heading()
        def cont(rn=rn): s.txt(s.W / 2 - 50, 'CONTINUED - ' + rn, 10, 1); s.y -= 16; heading()
        s.onbreak = cont; rt = {k: D(0) for k in lt}; T['rooms'].append(room)
        for l in lines:
            n += 1; v = calc(l, op); V = values(l, v); pr = dict(line=str(n), room=rn, desc=l['desc'], qty=float(l['qty']), unit=l['unit'], unitPrice=float(v['up']), rcv=float(v['rcv']))
            show = dict(rcv=v['rcv'])
            if layout == 'catsel':
                s.need(40); s.txt(40, '%d.' % n); s.txt(60, l['cat']); s.txt(84, l['sel']); s.txt(135, l['act']); s.txt(165, l['desc']); s.y -= 11
                for k, x in (('calc', 88), ('qty', 170), ('reset', 225), ('rem', 285), ('rep', 345), ('tax', 395), ('op', 450), ('rcv', 550)):
                    t = {'calc': 'F*1.1' if l['unit'] == 'SF' else '%g' % float(l['qty']), 'reset': '0.00'}.get(k) or V(k); s.txt(x, t, 9, 0, 1)
                s.y -= 13; pr.update(cat=l['cat'], sel=l['sel'], tax=float(v['tax']), op=float(v['op']))
            elif two:
                s.need(44); s.txt(40, '%d. %s' % (n, l['desc'])); s.y -= 11
                for k, t, x in cols: s.txt(x, V(k), 8, 0, 1)
                s.y -= 13; pr.update(tax=float(v['tax']), op=float(v['op']), dep=float(v['dep']), acv=float(v['acv']), recoverable=l['rec'] or not l['depp'])
            else:
                w = s.wrap(l['desc'], dw - 18); s.need(14 * len(w) + 14); s.txt(40, '%d.' % n); s.txt(58, w[0])
                for k, t, x in cols: s.txt(x, V(k), 9, 0, 1)
                s.y -= 11
                for x in w[1:]: s.txt(58, x); s.y -= 11
                s.y -= 2
                for k in ('tax', 'op'): 
                    if any(k == c[0] for c in cols): pr[k] = float(v[k])
                if any(c[0] == 'dep' for c in cols): pr.update(dep=float(v['dep']), acv=float(v['acv']), recoverable=l['rec'] or not l['depp'])
                if layout == 'plain': pr['rcv'] = float(v['ext']); show['rcv'] = v['ext']
            if 'dep' in pr and not l['depp']: pr['recoverable'] = pr['recoverable']
            for t in l['notes']: s.need(12); s.txt(58, t, 8); s.y -= 11
            if wrong == 'line' and n == 2: pr['rcvPrinted'] = 1
            for k in rt: rt[k] += show['rcv'] if k == 'rcv' else v[k]
            for k in ('ext', 'tax', 'op', 'rcv', 'dep'): tot[k] += v[k]
            if not l['rec']: tot['nr'] += v['dep']
            cv = (covs or {}).get(rn, 'Dwelling'); q = covt.setdefault(cv, dict(ext=D(0), tax=D(0), op=D(0), rcv=D(0), dep=D(0), nr=D(0)))
            for k in ('ext', 'tax', 'op', 'rcv', 'dep'): q[k] += v[k]
            if not l['rec']: q['nr'] += v['dep']
            T['lines'].append(pr)
        for k in lt: lt[k] += rt[k]
        if not notot:
            s.need(24); s.y -= 4; s.txt(40, 'Totals: ' + rn, 9, 1); R = dict(rt)
            if wrong == 'room' and ri == 1: R['rcv'] += D('100.00')
            for k, x in ([(c[0], c[2]) for c in cols] if cols else [('tax', 395), ('op', 450), ('rcv', 550)]):
                if k in R: s.txt(x, fm(R[k]), 9 if layout != 'carrier' else 8, 1, 1)
            s.y -= 22; room['rcv'] = float(rt['rcv'])
        s.onbreak = None
        nxt = (levels or {}).get(rooms[ri + 1][0]) if ri + 1 < len(rooms) else None
        if lv and nxt != lv: s.txt(40, 'Total: ' + lv, 9, 1); xs = [(c[0], c[2]) for c in cols] if cols else [('tax', 395), ('op', 450), ('rcv', 550)]; [s.txt(x, fm(sum(D(str(r.get('rcv', 0))) for r in T['rooms'] if (levels or {}).get(r['name']) == lv)), 9 if layout != 'carrier' else 8, 1, 1) for k, x in xs if k == 'rcv']; s.y -= 24
    if not notot:
        s.need(24); s.txt(40, 'Line Item Totals: ' + H['est'], 9, 1)
        for k, x in ([(c[0], c[2]) for c in cols] if cols else [('tax', 395), ('op', 450), ('rcv', 550)]):
            if k in lt: s.txt(x, fm(lt[k]), 9 if layout != 'carrier' else 8, 1, 1)
        s.y -= 26
    # ---- areas
    s.need(60); s.txt(40, 'Grand Total Areas:', 10, 1); s.y -= 14; s.txt(60, '1,204.00 SF Walls'); s.txt(260, '402.00 SF Ceiling'); s.y -= 12; s.txt(60, '402.00 SF Floor'); s.y -= 20
    # ---- summary (one per coverage)
    ded0 = D(H.get('ded') or 0); G = dict(lineItems=D(0), tax=D(0), op=D(0), rcv=D(0), dep=D(0), nonRecDep=D(0), acv=D(0), deductible=D(0), net=D(0))
    if sums != 'none':
        for ci, (cn, q) in enumerate(covt.items()):
            s.new(); s.txt(230, 'Summary for ' + cn, 11, 1); s.y -= 22; ded = ded0 if ci == 0 else D(0); oh = c2(q['op'] / 2); pf = q['op'] - oh; rcv = q['rcv']; acv = rcv - q['dep']
            shown = rcv + (D('250.00') if wrong == 'summary' else 0)
            rows = [('Line Item Total', q['ext']), ('Material Sales Tax', q['tax']), ('Subtotal', q['ext'] + q['tax'])] + ([('Overhead', oh), ('Profit', pf)] if q['op'] else []) + [('Replacement Cost Value', shown)]
            if q['dep']: rows += ([('Less Non-recoverable Depreciation', -q['nr']), ('Less Recoverable Depreciation', -(q['dep'] - q['nr']))] if H.get('split') else [('Less Depreciation', -q['dep'])]) + [('Actual Cash Value', acv)]
            if ded: rows += [('Less Deductible', -ded)]
            rows += [('Net Claim', acv - ded)]
            if q['dep']: rows += [('Total Recoverable Depreciation', q['dep'] - q['nr']), ('Net Claim if Depreciation is Recovered', rcv - q['nr'] - ded)]
            for a, b_ in rows:
                t = fm(abs(b_)); t = '(' + t + ')' if b_ < 0 else ('$' if 'Value' in a or 'Net' in a else '') + t; s.txt(120, a, 10, 'Value' in a or a == 'Net Claim'); s.txt(480, t, 10, 0, 1); s.y -= 15
            s.y -= 40; s.txt(60, H.get('estr', '')); s.y -= 12
            for k, v in (('lineItems', q['ext']), ('tax', q['tax']), ('op', q['op']), ('rcv', shown), ('dep', q['dep']), ('nonRecDep', q['nr']), ('acv', acv), ('deductible', ded), ('net', acv - ded)): G[k] += v
        s.new(); s.txt(230, 'Recap of Taxes, Overhead and Profit', 11, 1); s.y -= 20; s.txt(60, 'Overhead (10%)', 9, 1); s.txt(200, 'Profit (10%)', 9, 1); s.txt(320, 'Material Sales Tax (9.75%)', 9, 1); s.y -= 14; s.txt(60, 'Line Items'); s.y -= 12; s.txt(130, fm(tot['op'] / 2), 9, 0, 1); s.txt(260, fm(tot['op'] / 2), 9, 0, 1); s.y -= 30
        s.new(); s.txt(230, 'Recap by Room', 11, 1); s.y -= 20; s.txt(40, 'Estimate: ' + H['est'], 9, 1); s.y -= 14
        for r in T['rooms']: s.need(14); s.txt(60, r['name']); s.txt(480, fm(D(str(r.get('rcv', 0)))), 9, 0, 1); s.txt(540, '12.50%', 9, 0, 1); s.y -= 12
        s.txt(60, 'Subtotal of Areas', 9, 1); s.txt(480, fm(tot['ext']), 9, 0, 1); s.txt(540, '100.00%', 9, 0, 1); s.y -= 14; s.txt(60, 'Total', 9, 1); s.txt(480, fm(tot['ext']), 9, 0, 1); s.txt(540, '100.00%', 9, 0, 1)
        s.new(); s.txt(230, 'Recap by Category', 11, 1); s.y -= 20; s.txt(60, 'O&P Items', 9, 1); s.txt(480, 'Total', 9, 1, 1); s.txt(540, '%', 9, 1, 1); s.y -= 14; s.txt(60, 'DRYWALL'); s.txt(480, '682.24', 9, 0, 1); s.txt(540, '31.20%', 9, 0, 1)
        T['totals'] = {k: float(v) for k, v in G.items()}
    if photo: 
        for q in range(2): s.new(); s.txt(40, 'Photo Sheet', 11, 1); s.y -= 20; s.txt(40, '%d  IMG_00%d' % (q + 1, q + 1)); s.y -= 12; s.txt(40, 'Date Taken: 5/6/2026'); s.y -= 12; s.c.rect(40, 200, 400, 300)
    s.save(); T['pages'] = s.pg; T['verified'] = not wrong and not (notot and sums == 'none')
    T['header'] = {} if nohead else dict(insured=H['insured'], claimNumber=H['claim'], policyNumber=H['policy'], typeOfLoss=H['loss'], dateOfLoss='2026-05-02', estimateName=H['est'], lossAddress=H['addr'][0] + ', ' + H['addr'][1], priceList=H.get('pl', 'TNME8X_MAY26'), adjusterName=H.get('adj', ''), adjusterEmail=H.get('adjem', ''), insuredPhone=H.get('phone', ''))
    TRUTH[name] = T; return T

US = dict(company='GrayCo Construction Services', insured='Dana Sample', addr=['41 Example Oak Dr', 'Memphis, TN 38117'], phone='(901) 555-0111', email='dana.sample@example.test', claim='SMP-26-004417', policy='HO-99120034', loss='Water Damage', est='SAMPLE_DANA', estr='Demo Estimator', ded='1000', adj='Morgan Field', adjco='Example Mutual Insurance', adjph='(615) 555-0190', adjem='morgan.field@example-mutual.test')
CA = dict(US, company='Example Mutual Insurance', est='SAMPLE_DANA_1', estr='Morgan Field', split=True)
M1 = dict(height="8'", sf=(416, 168.25, 168.25, 52, 52), open=[('Door', "2' 6\" X 6' 8\"", 'HALL_BATH'), ('Missing Wall', "4' 2\" X 8'", 'LIVING_ROOM'), ('Window', "3' X 4'", 'Exterior')])
M2 = dict(height="8' 6\"", sf=(228, 48, 48, 28, 28), sub=('Linen Closet (1)', "8'", '64.00', '6.00')); M3 = dict(lwh="12' 6\" x 4' x 8'", sf=(264, 50, 50, 33, 33)); MR = dict(roof=('2,731.00', '27.31', '214.50', '48.00'))
R3 = [('Kitchen', M1, KIT()), ('Hall Bath', M2, BATH), ('Hallway', M3, HALL)]
LV = {'Kitchen': 'Main Level', 'Hall Bath': 'Main Level', 'Hallway': 'Main Level', 'Roof1': 'Roof Level'}
if __name__ == '__main__':
    estimate('01_ours_contractor.pdf', 'contractor', R3, US, levels=LV)
    estimate('02_adjuster_two_rows.pdf', 'carrier', R3 + [('Roof1', MR, ROOF)], CA, levels=LV)
    estimate('03_cat_sel_calc.pdf', 'catsel', R3, US)
    many = [('Unit %d - %s' % (u, r[0]), r[1], r[2] * (3 if r[0] == 'Kitchen' else 4)) for u in range(1, 41) for r in R3]
    estimate('04_long_over_100_pages.pdf', 'contractor', many, dict(US, est='SAMPLE_COMPLEX'))
    estimate('05_tax_op_on_summary_only.pdf', 'plain', R3, dict(US, ded='500'), font=TTF or 'Helvetica')
    estimate('06_two_coverages.pdf', 'depline', R3 + [('Detached Garage', dict(height="9'"), KIT('0.5') if 0 else [L('R&R 1/2" drywall - hung, taped, floated, ready for paint', 96, 'SF', .51, 2.77), L('Clean floor', 240, 'SF', 0, .52, taxr='0')])], dict(CA, split=False), op=False, covs={'Detached Garage': 'Other Structures'})
    estimate('07_wrong_room_total.pdf', 'contractor', R3, US, wrong='room')
    estimate('08_wrong_summary.pdf', 'carrier', R3, CA, wrong='summary')
    estimate('09_roof_landscape_mixed_pages.pdf', 'contractor', [('Roof1', MR, ROOF), ('Kitchen', M1, KIT())], dict(US, loss='Wind Damage'), sizes={0: (792, 612), 1: (1224, 792)}, photo=True)
    estimate('10_no_totals_printed.pdf', 'plain', R3, US, notot=True, sums='none')
    estimate('11_protected.pdf', 'contractor', R3, US, enc=True)
    estimate('12_no_first_page.pdf', 'carrier', R3, CA, nohead=True, head=[])
    # adjuster's version of 01: a 2 ft cut priced as less wall, a room under another name, SQ/SF, no base, no O&P, an older price list
    ADJ = [('Kitchen/Dining', M1, [L('Drywall 1/2" - remove & replace, taped, ready for paint', 104, 'SF', .49, 2.61, cat='DRY', sel='1/2'), L('Batt insulation - 4" - R13 - unfaced batt', 104, 'SF', 0, .98), L('Paint the walls - two coats', 416, 'SF', 0, .94, dep=33.33, age='5/15 yrs'), L('R&R Vinyl plank flooring', '152.95', 'SF', 1.04, 5.88, dep=20, rec=False, age='3/15 yrs')]),
           ('Bathroom', M2, [L('Toilet - Detach & reset', 1, 'EA', 0, 251.3, taxr='0.002'), L('R&R Vanity', '3.5', 'LF', 9.65, 214.33, dep=10, age='5/50 yrs')]), ('Hallway', M3, HALL[:2] + [L('Minimum charge - carpet removal', 1, 'EA', 86.4, 0, taxr='0')])]
    estimate('13_adjuster_pair_of_01.pdf', 'carrier', ADJ, dict(CA, pl='TNME8X_FEB26'), op=False)
    # a scan: the pages are pictures
    from PIL import Image, ImageDraw
    im = Image.new('L', (1275, 1650), 250); d = ImageDraw.Draw(im); [d.text((90, 80 + i * 40), 'SCANNED ESTIMATE PAGE LINE %d   12.00 SF  3.40   40.80' % i, fill=20) for i in range(35)]; b = os.path.join(OUT, '_s.png'); im.save(b)
    c = canvas.Canvas(os.path.join(OUT, '14_scan.pdf')); [(c.drawImage(b, 0, 0, 612, 792), c.showPage()) for _ in range(3)]; c.save(); os.remove(b); TRUTH['14_scan.pdf'] = dict(kind='scan')
    s = Pdf('15_photo_report.pdf', head=['GrayCo Construction Services'], est='SAMPLE_DANA'); [(s.txt(40, 'Photo Sheet', 11, 1), s.new()) for _ in range(3)]; s.txt(40, 'Date Taken: 5/6/2026'); s.y -= 14; s.txt(40, 'Kitchen, north wall. Water line at 2 ft. Photo ID: 12'); s.save(); TRUTH['15_photo_report.pdf'] = dict(kind='photos')
    # the Excel export and a CSV
    import openpyxl; wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'Line Items'; HD = ['#', 'Group Code', 'Group Description', 'Desc', 'Age', 'Condition', 'Qty', 'Item Amount', 'Reported Cost', 'Unit Cost', 'Unit', 'Coverage', 'Activity', 'Sales Tax', 'RCV', 'Life', 'Depreciation Type', 'Depreciation Amount', 'Recoverable', 'ACV', 'Cat', 'Sel', 'Note 1']; ws.append(HD); T = dict(lines=[], rooms=[], totals={}, header={}, verified=False); n = 0; rows = [HD]
    for rn, m, ls in R3:
        for l in ls:
            n += 1; v = calc(l, False); row = [n, 'R%d' % n, rn, l['desc'], 5, 'Avg.', float(l['qty']), float(v['ext']), '', float(v['up']), l['unit'], 'Dwelling', l['act'], float(v['tax']), float(v['rcv']), 15, 'Percent', float(v['dep']), 'Yes' if l['rec'] else 'No', float(v['acv']), l['cat'], l['sel'], '; '.join(l['notes'])]; ws.append(row); rows.append(row)
            T['lines'].append(dict(line=str(n), room=rn, desc=l['desc'], qty=float(l['qty']), unit=l['unit'], unitPrice=float(v['up']), tax=float(v['tax']), rcv=float(v['rcv']), dep=float(v['dep']), acv=float(v['acv']), recoverable=l['rec'], cat=l['cat'], sel=l['sel']))
        T['rooms'].append(dict(name=rn))
    wb.save(os.path.join(OUT, '16_excel_export.xlsx')); TRUTH['16_excel_export.xlsx'] = T
    import csv as _c; f = open(os.path.join(OUT, '17_excel_export.csv'), 'w', newline=''); _c.writer(f).writerows(rows); f.close(); TRUTH['17_excel_export.csv'] = T
    wb2 = openpyxl.Workbook(); w = wb2.active; tt = dict(lines=[], rooms=[dict(name='Kitchen')], verified=True, header=dict(insured='Dana Sample', claimNumber='SMP-26-004417')); x = D(0); tx = D(0)
    for r in (['Insured', 'Dana Sample'], ['Claim Number', 'SMP-26-004417'], [], ['Description', 'Quantity', 'Unit', 'Unit Price', 'Tax', 'Total'], ['Kitchen']): w.append(r)
    for l in KIT(): v = calc(l, False); w.append([l['desc'], float(l['qty']), l['unit'], float(v['up']), float(v['tax']), float(v['rcv'])]); x += v['rcv']; tx += v['tax']; tt['lines'].append(dict(room='Kitchen', desc=l['desc'], qty=float(l['qty']), unit=l['unit'], unitPrice=float(v['up']), tax=float(v['tax']), rcv=float(v['rcv'])))
    for r in (['Line Item Total', float(x - tx)], ['Material Sales Tax', float(tx)], ['Replacement Cost Value', float(x)]): w.append(r)
    tt['totals'] = dict(lineItems=float(x - tx), tax=float(tx), rcv=float(x)); wb2.save(os.path.join(OUT, '18_excel_with_summary.xlsx')); TRUTH['18_excel_with_summary.xlsx'] = tt
    keep = dict(TRUTH); estimate('other_claim_same_house.pdf', 'contractor', R3, dict(US, claim='SMP-26-009090', est='SAMPLE_DANA_B', loss='Fire Damage')); TRUTH.clear(); TRUTH.update(keep)   # for test_XACTFIRST: a second loss at the same address, another claim number
    json.dump(TRUTH, open(os.path.join(OUT, 'truth.json'), 'w'), indent=0); print(len(TRUTH), 'files →', OUT)
