#!/usr/bin/env python3
# Writes the SYNTHETIC water-damage fixtures (made up for PlanBuilder's tests; no real claim, no Xactimate or MICA file
# was copied — PlanBuilder has no sample files from either program yet, so these follow the shapes the importers look for):
#   xact-sample.esx      ZIP › XACTDOC.ZIPXML (an inner ZIP) › XACTDOC.XML: levels, rooms with sizes, line items
#   xact-encrypted.esx   ZIP whose one entry is flagged encrypted (random bytes)
#   xact-estimate.pdf    estimate-style PDF text: room headings with LxWxH, numbered lines   (+ .txt: the same lines)
#   mica-readings.csv    moisture readings, one row per reading (long)
#   mica-log.xlsx        3 sheets: readings by date column (wide, shared strings), atmospheric, equipment (inline strings)
#   mica-report.pdf      a drying report: readings table by date, atmospheric table, equipment list  (+ .txt)
#   mica-odd.csv         columns named so nothing is recognised (for the column-matching step)
import io, os, zipfile, random
HERE = os.path.dirname(os.path.abspath(__file__))

def xact_xml():
    return '''<?xml version="1.0" encoding="UTF-8"?>
<XACTDOC>
  <!-- SYNTHETIC test file for PlanBuilder: not produced by Xactimate -->
  <ESTIMATE name="SAMPLE-WATER-01" priceList="TEST_NOV26">
    <GROUP type="level" desc="Main Level">
      <GROUP type="room" desc="Kitchen" length="14" width="16" height="8">
        <ITEMS>
          <ITEM cat="WTR" sel="DRYA" act="+" desc="Air mover (per 24 hour period) - No monitoring" qty="12.00" unit="EA" price="30.10"/>
          <ITEM cat="WTR" sel="DHM" act="+" desc="Dehumidifier (per 24 hour period) - Large - No monitoring" qty="4.00" unit="EA" price="80.25"/>
          <ITEM cat="DRY" sel="1/2" act="&amp;" desc="Drywall - 1/2&quot; hung, taped, floated, ready for paint" qty="72.00" unit="SF" price="2.95"/>
          <ITEM cat="FNC" sel="B3" act="&amp;" desc="Baseboard - 3 1/4&quot;" qty="38.00" unit="LF" price="4.40"/>
        </ITEMS>
      </GROUP>
      <GROUP type="room" desc="Hall Bath" length="6" width="13" height="8">
        <ITEMS>
          <ITEM cat="PLM" sel="TLT" act="R" desc="Toilet - Detach &amp; reset" qty="1.00" unit="EA"/>
          <ITEM cat="WTR" sel="FCC" act="-" desc="Tear out wet drywall, cleanup, bag - Cat 1" qty="36.00" unit="LF" price="1.85"/>
        </ITEMS>
      </GROUP>
      <GROUP type="room" desc="Laundry" length="8" width="6"/>
    </GROUP>
  </ESTIMATE>
</XACTDOC>
'''

def make_esx():
    inner = io.BytesIO()
    with zipfile.ZipFile(inner, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('XACTDOC.XML', xact_xml())
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('XACTDOC.ZIPXML', inner.getvalue())
        z.writestr('README.TXT', 'Synthetic ESX-shaped test archive for PlanBuilder.\n')
    return out.getvalue()

def make_encrypted():
    rnd = random.Random(7)
    data = bytes(rnd.randrange(256) for _ in range(600))
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_STORED) as z:
        z.writestr('XACTDOC.ZIPXML', data)
    b = bytearray(out.getvalue())
    # set the "encrypted" bit in the local header (offset 6) and the central directory header (offset 8)
    i = b.find(b'PK\x03\x04'); b[i + 6] |= 1
    j = b.find(b'PK\x01\x02'); b[j + 8] |= 1
    return bytes(b)

def pdf_from_rows(pages):
    # pages: list of pages; each page a list of rows; each row a list of (x, text, size)
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>", None, b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    kids = []
    for rows in pages:
        y = 750; st = []
        for row in rows:
            size = max(c[2] for c in row) if row else 9
            for (x, t, sz) in row:
                t = t.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)')
                st.append(f"BT /F1 {sz} Tf {x} {y} Td ({t}) Tj ET")
            y -= size + 6
        s = "\n".join(st).encode('latin-1')
        objs.append(None); pid = len(objs)
        objs.append(b"<< /Length " + str(len(s)).encode() + b" >>\nstream\n" + s + b"\nendstream")
        objs[pid - 1] = f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {pid + 1} 0 R >>".encode()
        kids.append(pid)
    objs[1] = ("<< /Type /Pages /Kids [" + " ".join(f"{k} 0 R" for k in kids) + f"] /Count {len(kids)} >>").encode()
    out = b"%PDF-1.4\n"; offs = []
    for i, o in enumerate(objs):
        offs.append(len(out)); out += f"{i + 1} 0 obj\n".encode() + o + b"\nendobj\n"
    x = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode() + b"".join(f"{o:010d} 00000 n \n".encode() for o in offs)
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n".encode()
    return out

def rows_to_txt(pages):
    return "\n".join("  ".join(t for (_, t, _) in row) for rows in pages for row in rows) + "\n"

COLS = [40, 330, 400, 440, 500, 560]
def est_pages():
    H = lambda t, sz=12: [(40, t, sz)]
    item = lambda n, d, q, u, p, rcv: [(40, f"{n}. {d}", 9), (330, q, 9), (380, u, 9), (420, p, 9), (480, '0.00', 9), (530, rcv, 9)]
    p1 = [H('SYNTHETIC TEST ESTIMATE - NOT FROM XACTIMATE', 10), H('Insured: Sample Owner', 9), H('Type of Loss: Water Damage', 9), [],
          [(40, 'Kitchen', 12), (300, 'Height: 8\'', 9)], [(40, 'LxWxH 14\' x 16\' x 8\'', 9)], [(40, '480.00 SF Walls', 9), (200, '224.00 SF Ceiling', 9)],
          [(40, 'DESCRIPTION', 9), (330, 'QUANTITY', 9), (420, 'UNIT PRICE', 9), (480, 'TAX', 9), (530, 'RCV', 9)],
          item(1, 'Remove Baseboard - 3 1/4"', '38.00', 'LF', '0.42', '15.96'),
          item(2, 'R&R Drywall - 1/2"', '72.00', 'SF', '2.95', '212.40'),
          item(3, 'Air mover (per 24 hour period) - No monitoring', '12.00', 'EA', '30.10', '361.20'),
          [(40, 'Totals: Kitchen', 9), (530, '589.56', 9)], [],
          [(40, 'Hall Bath', 12), (300, 'Height: 8\'', 9)], [(40, 'LxWxH 6\' x 13\' x 8\'', 9)],
          [(40, 'DESCRIPTION', 9), (330, 'QUANTITY', 9), (420, 'UNIT PRICE', 9), (480, 'TAX', 9), (530, 'RCV', 9)],
          item(4, 'Detach & Reset Toilet', '1.00', 'EA', '231.00', '231.00'),
          item(5, 'Tear out wet drywall, cleanup, bag for disposal', '36.00', 'LF', '1.85', '66.60'),
          [(40, 'Totals: Hall Bath', 9), (530, '297.60', 9)], [], [(40, 'Line Item Totals: SAMPLE-WATER-01', 9), (530, '887.16', 9)]]
    return [p1]

def mica_report_pages():
    T = lambda *cells: [(x, t, 9) for x, t in zip([40, 110, 160, 230, 270, 330, 390, 450, 510], cells)]
    E = lambda *cells: [(x, t, 9) for x, t in zip([40, 110, 220, 260, 330], cells)]
    p1 = [[(40, 'SYNTHETIC DRYING REPORT - NOT FROM MICA', 11)], [(40, 'Job: SAMPLE-WATER-01', 9)], [],
          [(40, 'Moisture Readings', 11)],
          T('Room', 'Point', 'Material', 'Goal', '11/26/2026', '11/27/2026', '11/28/2026', '11/29/2026'),
          T('Kitchen', 'K1', 'Drywall', '12', '44', '31', '19', '11'),
          T('Kitchen', 'K2', 'Subfloor', '15', '35', '28', '21', '16'),
          T('Hall Bath', 'B1', 'Drywall', '12', '40', '29', '18', '12'),
          [],
          [(40, 'Atmospheric Readings', 11)],
          T('Date', 'Location', 'Temp', 'RH', 'GPP'),
          T('11/26/2026', 'Outside', '71', '64', ''),
          T('11/26/2026', 'Affected', '79', '58', ''),
          T('11/28/2026', 'Affected', '84', '35', ''),
          [],
          [(40, 'Equipment', 11)],
          E('Room', 'Equipment', 'Qty', 'Placed', 'Removed'),
          E('Kitchen', 'Air Mover', '3', '11/26/2026', '11/29/2026'),
          E('Kitchen', 'LGR Dehumidifier', '1', '11/26/2026', ''),
          E('Hall Bath', 'Air Mover', '1', '11/26/2026', '11/28/2026')]
    return [p1]

def xlsx(sheets):
    # sheets: list of (name, rows, use_shared)
    shared = []; out = io.BytesIO()
    def cell(ref, v, use_shared):
        if isinstance(v, (int, float)): return f'<c r="{ref}"><v>{v}</v></c>'
        v = str(v).replace('&', '&amp;').replace('<', '&lt;')
        if use_shared:
            if v not in shared: shared.append(v)
            return f'<c r="{ref}" t="s"><v>{shared.index(v)}</v></c>'
        return f'<c r="{ref}" t="inlineStr"><is><t>{v}</t></is></c>'
    col = lambda i: chr(65 + i)
    sheet_xml = []
    for name, rows, us in sheets:
        rs = ''.join(f'<row r="{r + 1}">' + ''.join(cell(f'{col(c)}{r + 1}', v, us) for c, v in enumerate(row) if v != '') + '</row>' for r, row in enumerate(rows))
        sheet_xml.append(f'<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>{rs}</sheetData></worksheet>')
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' + ''.join(f'<Override PartName="/xl/worksheets/sheet{i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' for i in range(len(sheets))) + '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>')
        z.writestr('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        z.writestr('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + ''.join(f'<sheet name="{n}" sheetId="{i + 1}" r:id="rId{i + 1}"/>' for i, (n, _, _) in enumerate(sheets)) + '</sheets></workbook>')
        z.writestr('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + ''.join(f'<Relationship Id="rId{i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i + 1}.xml"/>' for i in range(len(sheets))) + '</Relationships>')
        for i, x in enumerate(sheet_xml): z.writestr(f'xl/worksheets/sheet{i + 1}.xml', x)
        z.writestr('xl/sharedStrings.xml', '<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + ''.join(f'<si><t>{s}</t></si>' for s in shared) + '</sst>')
    return out.getvalue()

if __name__ == '__main__':
    w = lambda n, d: open(os.path.join(HERE, n), 'wb' if isinstance(d, bytes) else 'w').write(d)
    w('xact-sample.esx', make_esx())
    w('xact-encrypted.esx', make_encrypted())
    w('xact-estimate.pdf', pdf_from_rows(est_pages())); w('xact-estimate.txt', rows_to_txt(est_pages()))
    w('mica-report.pdf', pdf_from_rows(mica_report_pages())); w('mica-report.txt', rows_to_txt(mica_report_pages()))
    w('mica-readings.csv', 'Room,Point,Material,Dry Standard,Date,Time,Reading,Technician\n'
      'Kitchen,K1,Drywall,12,11/26/2026,9:10 AM,44,Dana\nKitchen,K1,Drywall,12,11/27/2026,9:05 AM,31,Dana\nKitchen,K1,Drywall,12,11/28/2026,10:00 AM,19,Marcus\n'
      'Kitchen,K2,Subfloor,15,11/26/2026,9:12 AM,35,Dana\nKitchen,K2,Subfloor,15,11/28/2026,10:02 AM,21,Marcus\n'
      '"Hall Bath",B1,Drywall,12,11/26/2026,9:20 AM,40,Dana\n"Hall Bath",B1,Drywall,12,11/27/2026,,29,Dana\nOffice,X9,Drywall,12,,,,\n')
    w('mica-odd.csv', 'Spot,Substance,When,Value,Notes\nK1,Drywall,2026-11-26,44,\nK1,Drywall,2026-11-27,30,\n')
    w('mica-log.xlsx', xlsx([
        ('Moisture', [['SYNTHETIC - not from MICA'], [], ['Room', 'Point', 'Material', 'Goal', '11/26/2026', '11/27/2026', '11/28/2026'], ['Kitchen', 'K1', 'Drywall', 12, 44, 31, 19], ['', 'K2', 'Subfloor', 15, 35, 28, 21], ['Hall Bath', 'B1', 'Drywall', 12, 40, 29, 18]], True),
        ('Atmospheric', [['Date', 'Location', 'Temp (F)', 'RH %', 'GPP'], ['11/26/2026', 'Outside', 71, 64, ''], ['11/26/2026', 'Affected', 79, 58, 87.6], ['11/27/2026', 'Unaffected', 72, 45, '']], False),
        ('Equipment', [['Room', 'Equipment', 'Qty', 'Placed', 'Removed', 'Asset #'], ['Kitchen', 'Air Mover', 2, '11/26/2026', '11/29/2026', ''], ['Kitchen', 'LGR Dehumidifier', 1, '11/26/2026', '', 'DH-2'], ['Hall Bath', 'Injectidry', 1, '11/27/2026', '', '']], False)]))
    print('water fixtures written to', HERE)
