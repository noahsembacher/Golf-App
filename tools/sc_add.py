#!/usr/bin/env python3
"""Recherchierte Scorekarte prüfen und als data/at/sc/<osm-id>.json speichern.
Aufruf: python3 tools/sc_add.py <datei.json>  (Format siehe unten), danach wird data/at/sc/index.json neu gebaut.
{"id":"w86611997","n":"Golfplatz Murhof","src":"https://...","at":"2026-12-09","ok":1,
 "H":[[par,hcp],...], "T":[{"name":"Herren","c":"Gelb","cr":70.9,"sl":125,"len":[...]}]}
ok=1: vollständig von der Club-Website übernommen; ok=0: ungeprüft/unvollständig."""
import json, sys, os, glob
COL = {'Weiß','Gelb','Blau','Rot','Schwarz','Orange','Grün','Gold'}
d = json.load(open(sys.argv[1]))
N = len(d['H']); assert N in (9, 18), N
for p, s in d['H']:
    assert 3 <= p <= 6, p
    assert s is None or 1 <= s <= 18, s
si = [s for _, s in d['H'] if s]
assert len(si) == len(set(si)), 'HCP doppelt'
for t in d['T']:
    assert t['c'] in COL, t['c']
    assert len(t['len']) == N, (t['c'], len(t['len']))
    if t.get('cr') is not None: assert 50 <= t['cr'] <= 85 and 55 <= t['sl'] <= 155, t
os.makedirs('data/at/sc', exist_ok=True)
json.dump(d, open(f"data/at/sc/{d['id']}.json", 'w'), ensure_ascii=False, separators=(',', ':'))
ids = sorted(os.path.basename(f)[:-5] for f in glob.glob('data/at/sc/*.json') if not f.endswith('index.json'))
json.dump(ids, open('data/at/sc/index.json', 'w'))
print(d['n'], 'Par', sum(p for p, _ in d['H']), {t['c'] + ' ' + t['name']: sum(t['len']) for t in d['T']})
