#!/usr/bin/env python3
"""patch PBEST: turn the monthly online-price research CSV into planbuilder/data/online-prices.json.

usage: python3 tools/pbest_prices_from_csv.py <online_prices.csv> [planbuilder/data/online-prices.json]

CSV columns: no,item,unit,material_price,labor_price,installed_price,low,high,source_name,source_url,date_checked,confidence,notes
(an optional eb_match column names the Estimate Builder Rate Book line the price is for).
Only rows with a MATERIAL price are kept. Labor is never read or written (the owner enters all labor).
The file is a list of proposals: the CRM's 💲 Price changes list shows each one for approval; nothing changes a price
until a person approves it.
"""
import csv, json, re, sys


def num(v):
    try:
        v = str(v or '').replace('$', '').replace(',', '').strip()
        return float(v) if v else None
    except ValueError:
        return None


def key_of(name, unit):
    return re.sub(r'[^a-z0-9]+', '-', (name + ' ' + unit).lower()).strip('-')[:80]


def main():
    src = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else 'planbuilder/data/online-prices.json'
    rows = []
    with open(src, newline='', encoding='utf-8') as f:
        for r in csv.DictReader(f):
            m = num(r.get('material_price'))
            if m is None or m <= 0:
                continue
            name = (r.get('item') or '').strip()
            unit = (r.get('unit') or '').strip().upper()
            e = {'key': key_of(name, unit), 'name': name, 'unit': unit, 'material': round(m, 4),
                 'low': num(r.get('low')), 'high': num(r.get('high')),
                 'source': (r.get('source_name') or '').strip(), 'url': (r.get('source_url') or '').strip(),
                 'date': (r.get('date_checked') or '').strip(),
                 'confidence': (r.get('confidence') or '').strip().lower() or 'medium',
                 'notes': (r.get('notes') or '').strip()}
            if (r.get('eb_match') or '').strip():
                e['ebMatch'] = r['eb_match'].strip()
            rows.append(e)
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(rows, f, indent=1, ensure_ascii=False)
        f.write('\n')
    print('wrote', len(rows), 'material prices to', out)


if __name__ == '__main__':
    main()
