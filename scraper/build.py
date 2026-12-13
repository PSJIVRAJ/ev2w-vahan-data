"""Turn a raw Vahan pull into docs-ready regs.csv (long format) + pulls.csv.

Usage: python3 build.py raw_pull.json [existing_regs.csv]

raw_pull.json = {"pulled_at": ISO time,
                 "data": {"<SEG>:<SLICE>|<year>": {"hdr": "JAN,...,DEC", "rows": [[maker, 12 monthly counts]]}}}
SEG is EV (electric 2W) or ALL (every 2W fuel). Keys without "SEG:" are EV (older pulls).

Output segments: EV, and IC = ALL minus EV for the same region, maker and month (never below zero),
so IC + EV is the whole two-wheeler market.
With existing_regs.csv, a segment's years that are not in this pull are kept from it."""
import json, re, csv, sys, datetime

raw = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'raw_pull.json'))
existing = sys.argv[2] if len(sys.argv) > 2 else None
START = '2023-04'
BRANDS = [  # (regex on Vahan maker name, OEM brand)
    (r'^TVS MOTOR', 'TVS Motor'), (r'^OLA ELECTRIC', 'Ola Electric'),
    (r'^BAJAJ AUTO|^CHETAK TECHNOLOGY', 'Bajaj Auto'), (r'^ATHER ENERGY', 'Ather Energy'),
    (r'^HERO MOTOCORP', 'Hero MotoCorp'), (r'^GREAVES ELECTRIC|^AMPERE VEHICLES', 'Greaves (Ampere)'),
    (r'^HERO ELECTRIC', 'Hero Electric'), (r'^BGAUSS', 'BGauss'), (r'^RIVER MOBILITY', 'River'),
    (r'^OKINAWA', 'Okinawa'), (r'^REVOLT', 'Revolt'), (r'^KINETIC GREEN', 'Kinetic Green'),
    (r'^KINETIC WATTS|^KINETIC MOTOR', 'Kinetic (e-Luna)'), (r'^PUR ENERGY', 'Pure EV'),
    (r'^LECTRIX', 'Lectrix'), (r'^BOUNCE', 'Bounce'), (r'^OPG MOBILITY', 'Okaya (OPG)'),
    (r'^SIMPLE ?ENERGY', 'Simple Energy'), (r'^WARDWIZARD', 'Joy e-bike (Wardwizard)'),
    (r'^E-SPRINTO', 'E-Sprinto'), (r'^QUANTUM ENERGY', 'Quantum'), (r'^KLB KOMAKI', 'Komaki'),
    (r'^MOTOVOLT', 'Motovolt'), (r'^OBEN', 'Oben'), (r'^HONDA MOTORCYCLE', 'Honda'),
    (r'^SUZUKI MOTORCYCLE', 'Suzuki'), (r'^INDIA YAMAHA', 'Yamaha'), (r'^ULTRAVIOLETTE', 'Ultraviolette'),
    (r'^ODYSSE', 'Odysse'), (r'^BATTRE', 'Battre'), (r'^IVOOMI', 'iVoomi'), (r'^TORK MOTORS', 'Tork'),
    (r'^MATTER MOTOR', 'Matter'), (r'^GOREEN', 'Goreen'), (r'^JITENDRA', 'Jitendra EV'),
    (r'^BENLING', 'Benling'), (r'^GAURA', 'Gaura'), (r'^AMO MOBILITY', 'AMO'), (r'^SOKUDO', 'Sokudo'),
    (r'^HOP ELECTRIC', 'Hop Electric'), (r'^EVTRIC', 'Evtric'), (r'^NUMEROS', 'Numeros'),
    (r'^ROYAL.?ENFIELD|^EICHER', 'Royal Enfield'), (r'^RAPTEE', 'Raptee'),
    (r'^INDIA KAWASAKI|^KAWASAKI', 'Kawasaki'), (r'^PIAGGIO', 'Piaggio'),
    (r'^CLASSIC LEGENDS', 'Jawa-Yezdi (Classic Legends)'), (r'^TRIUMPH', 'Triumph'),
    (r'^HARLEY', 'Harley-Davidson'), (r'^BMW', 'BMW'), (r'^KTM', 'KTM'),
]
SUFFIX = re.compile(r'\b(PRIVATE|PVT\.?|LIMITED|LTD\.?|\(P\)|LLP|INDIA)\b\.?', re.I)


def oem(maker):
    m = maker.strip().upper()
    for pat, b in BRANDS:
        if re.search(pat, m):
            return b
    if m == 'OTHERS':
        return 'Others (unnamed on Vahan)'
    s = SUFFIX.sub('', maker).strip(' .,-')
    return re.sub(r'\s+', ' ', s).title()


REG = {'ALL': 'ALL', 'WB': 'WB', 'OR': 'OR', 'BR': 'BR', 'JH': 'JH', 'DURGAPUR': 'DURGAPUR', 'ASANSOL': 'ASANSOL',
       'K_PVD': 'KOLKATA', 'K_KASBA': 'KOLKATA', 'K_SALTLAKE': 'KOLKATA', 'K_BEHALA': 'KOLKATA', 'K_ALIPORE': 'KOLKATA'}
IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
pulled = datetime.datetime.fromisoformat(raw['pulled_at'].replace('Z', '+00:00')).astimezone(IST)
last_month = pulled.strftime('%Y-%m')

# ---- parse the pull: per segment, (region, maker, month) -> units
pulled_units = {'EV': {}, 'ALL': {}}
slices = {}
for key, v in raw['data'].items():
    seg, rest = key.split(':', 1) if ':' in key else ('EV', key)
    slice_, year = rest.split('|')
    slices.setdefault((seg, year), set()).add(slice_)
    hdr = v['hdr'].split(',')
    assert hdr[0] == 'JAN' and len(hdr) == 12, (key, hdr)
    for r in v['rows']:
        maker = re.sub(r'\s+', ' ', r[0]).strip()
        for i, u in enumerate(r[1:13]):
            month = f'{year}-{i + 1:02d}'
            if month < START or month > last_month or not u:
                continue
            k = (REG[slice_], maker, month)
            pulled_units[seg][k] = pulled_units[seg].get(k, 0) + int(u)
for (seg, year), sl in slices.items():
    assert sl == set(REG), f'incomplete {seg} pull for {year}: missing {set(REG) - sl}'
ev_years = {y for (g, y) in slices if g == 'EV'}
all_years = {y for (g, y) in slices if g == 'ALL'}
assert all_years <= ev_years, f'IC needs EV for the same years: {all_years - ev_years}'

out = {}  # (seg, region, oem, maker, month) -> units
def add(seg, region, maker, month, u):
    if u <= 0:
        return
    k = (seg, region, oem(maker), maker, month)
    out[k] = out.get(k, 0) + u

# ---- keep history for years this pull doesn't cover
if existing:
    for r in csv.DictReader(open(existing)):
        seg = r.get('seg') or 'EV'
        covered = ev_years if seg == 'EV' else all_years
        if r['month'][:4] in covered:
            continue
        add(seg, r['region'], r['maker'], r['month'], int(r['units']))

# ---- this pull
for (region, maker, month), u in pulled_units['EV'].items():
    add('EV', region, maker, month, u)
for (region, maker, month), u in pulled_units['ALL'].items():
    add('IC', region, maker, month, u - pulled_units['EV'].get((region, maker, month), 0))

with open('regs.csv', 'w', newline='') as f:
    w = csv.writer(f)
    w.writerow(['seg', 'region', 'oem', 'maker', 'month', 'units'])
    for k in sorted(out):
        w.writerow([*k, out[k]])
with open('pulls.csv', 'w', newline='') as f:
    w = csv.writer(f)
    w.writerow(['pulled_at', 'latest_month', 'source'])
    w.writerow([pulled.strftime('%d %b %Y, %I:%M %p IST'), last_month, 'vahan.parivahan.gov.in/vahan4dashboard'])
n = {g: sum(1 for k in out if k[0] == g) for g in ('EV', 'IC')}
print(len(out), 'rows', n, '; latest month', last_month, '; EV years', sorted(ev_years), '; IC years', sorted(all_years))
