"""Turn a raw Vahan pull into regs.csv (long format) + pulls.csv.
Usage: python3 build.py raw_pull.json [existing_regs.csv]
raw_pull.json = {"pulled_at": ISO time, "data": {"<SLICE>|<year>": {"hdr": "JAN,...,DEC", "rows": [[maker, 12 monthly counts]]}}}
With existing_regs.csv, months of years not in this pull are kept from it; years in the pull are replaced."""
import json, re, csv, sys, datetime
raw = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'raw_pull.json'))
existing = sys.argv[2] if len(sys.argv) > 2 else None
START = '2023-04'
BRANDS = [  # (regex on Vahan maker name, OEM brand)
    (r'^TVS MOTOR', 'TVS Motor'), (r'^OLA ELECTRIC', 'Ola Electric'),
    (r'^BAJAJ AUTO|^CHETAK TECHNOLOGY', 'Bajaj Auto (Chetak)'), (r'^ATHER ENERGY', 'Ather Energy'),
    (r'^HERO MOTOCORP', 'Hero MotoCorp (Vida)'), (r'^GREAVES ELECTRIC|^AMPERE VEHICLES', 'Greaves (Ampere)'),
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
    (r'^ROYAL ENFIELD|^EICHER', 'Royal Enfield'), (r'^RAPTEE', 'Raptee'),
]
SUFFIX = re.compile(r'\b(PRIVATE|PVT\.?|LIMITED|LTD\.?|\(P\)|LLP|INDIA)\b\.?', re.I)
def oem(maker):
    m = maker.strip().upper()
    for pat, b in BRANDS:
        if re.search(pat, m): return b
    if m == 'OTHERS': return 'Others (unnamed on Vahan)'
    s = SUFFIX.sub('', maker).strip(' .,-')
    s = re.sub(r'\s+', ' ', s)
    return s.title() if '(IMPORTER' not in s.upper() else s.title()
REG = {'ALL': 'ALL', 'WB': 'WB', 'OR': 'OR', 'BR': 'BR', 'JH': 'JH', 'DURGAPUR': 'DURGAPUR', 'ASANSOL': 'ASANSOL',
       'K_PVD': 'KOLKATA', 'K_KASBA': 'KOLKATA', 'K_SALTLAKE': 'KOLKATA', 'K_BEHALA': 'KOLKATA', 'K_ALIPORE': 'KOLKATA'}
pulled = datetime.datetime.fromisoformat(raw['pulled_at'].replace('Z', '+00:00')).astimezone(datetime.timezone(datetime.timedelta(hours=5, minutes=30)))
last_month = pulled.strftime('%Y-%m')
agg = {}
pulled_years = {k.split('|')[1] for k in raw['data']}
slices_per_year = {}
for k in raw['data']: slices_per_year.setdefault(k.split('|')[1], set()).add(k.split('|')[0])
for y, sl in slices_per_year.items():
    assert sl == set(REG), f'incomplete pull for {y}: missing {set(REG) - sl}'
if existing:
    for r in csv.DictReader(open(existing)):
        if r['month'][:4] in pulled_years: continue
        k = (r['region'], oem(r['maker']), r['maker'], r['month'])
        agg[k] = agg.get(k, 0) + int(r['units'])
for key, v in raw['data'].items():
    slice_, year = key.split('|')
    hdr = v['hdr'].split(',')
    assert hdr[0] == 'JAN' and len(hdr) == 12, (key, hdr)
    for r in v['rows']:
        maker = re.sub(r'\s+', ' ', r[0]).strip()
        for i, u in enumerate(r[1:13]):
            month = f'{year}-{i+1:02d}'
            if month < START or month > last_month or not u: continue
            k = (REG[slice_], oem(maker), maker, month)
            agg[k] = agg.get(k, 0) + int(u)
with open('regs.csv', 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['region', 'oem', 'maker', 'month', 'units'])
    for k in sorted(agg): w.writerow([*k, agg[k]])
with open('pulls.csv', 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['pulled_at', 'latest_month', 'source'])
    w.writerow([pulled.strftime('%d %b %Y, %I:%M %p IST'), last_month, 'vahan.parivahan.gov.in/vahan4dashboard'])
print(len(agg), 'rows; latest month', last_month)
