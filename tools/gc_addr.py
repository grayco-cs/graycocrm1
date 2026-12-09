"""tools/gc_addr.py — patch ADDRDATE: GrayCo's office address for the generators (print pack, safety docs, legal PDFs).
Owner 12/9: "we do NOT move until the END OF JANUARY 2027". 4007 Broadway Rd until the move day (Central time), then
5792 Ferguson Rd — the same rule as gc-address.js and netlify/functions/_lib/brand.js. GC_MOVE_DAY overrides the day,
GC_ADDR=now|next forces one."""
import datetime, os

NOW = '4007 Broadway Rd, Bartlett, TN 38135'
NEXT = '5792 Ferguson Rd, Bartlett, TN 38134'
MOVE_DAY = os.environ.get('GC_MOVE_DAY', '2027-02-01')


def central_today():
    try:
        from zoneinfo import ZoneInfo
        return datetime.datetime.now(ZoneInfo('America/Chicago')).date().isoformat()
    except Exception:
        return (datetime.datetime.utcnow() - datetime.timedelta(hours=6)).date().isoformat()


def company_address(day=None):
    force = os.environ.get('GC_ADDR')
    if force in ('now', 'next'):
        return NEXT if force == 'next' else NOW
    return NEXT if (day or central_today()) >= MOVE_DAY else NOW
