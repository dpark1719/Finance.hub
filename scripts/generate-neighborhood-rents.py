"""Build public rent snapshots from Zillow Research's city & ZIP ZORI CSVs.
Download the all-homes smoothed monthly series from https://www.zillow.com/research/data/.
Run: python3 scripts/generate-neighborhood-rents.py CITY.csv ZIP.csv
No private/user records are used.
"""
import csv, json, math, pathlib, re, sys
from collections import defaultdict

def read(path):
    with open(path, newline='', encoding='utf-8-sig') as f:
        reader = csv.DictReader(f)
        dates = {s for s in reader.fieldnames or [] if re.fullmatch(r'\d{4}-\d{2}-\d{2}',s)}
        return dates,list(reader)

def valid(v):
    try:
        number=float(v)
        return round(number) if math.isfinite(number) and number>0 else None
    except (ValueError, TypeError):
        return None

def key(state,city):
    return state.strip().upper()+'|'+city.strip().lower()

city_dates,cities=read(sys.argv[1])
zip_dates,zips=read(sys.argv[2])
date=max(city_dates & zip_dates)
city_rows=defaultdict(list)
for row in cities:
    if row.get('State') and row.get('RegionName'):
        city_rows[key(row['State'],row['RegionName'])].append(valid(row.get(date)))
out={}
for row in zips:
    state,city,zipcode=row.get('State',''),row.get('City',''),row.get('RegionName','')
    rent=valid(row.get(date))
    if not state or not city or not re.fullmatch(r'\d{5}',zipcode) or rent is None:
        continue
    k=key(state,city)
    ref=city_rows.get(k,[])
    # Require unique matching city/state and identical observation month to compute a ratio.
    city_rent=ref[0] if len(ref)==1 else None
    item=out.setdefault(k,{'cityRent':city_rent,'zips':{}})
    if zipcode in item['zips'] and item['zips'][zipcode]!=rent:
        raise ValueError('Conflicting ZIP row: '+zipcode)
    item['zips'][zipcode]=rent
result={'date':date,'cities':out}
path=pathlib.Path(__file__).resolve().parents[1]/'src/lib/neighborhood-rents.generated.json'
path.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'),sort_keys=True)+'\n')
print(date,len(out),sum(len(x['zips']) for x in out.values()),'ZIP entries')
