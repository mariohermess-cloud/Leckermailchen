#!/usr/bin/env python3
"""Berechnet die Fahrstrecke von Berdorf (LU) zu allen Orten der Umgebung und schreibt src/archiv/entfernungen.ts.

Aufruf:  pip install pyarrow shapely scipy
         python3 scripts/entfernungen.py [Ordner für den Zwischenspeicher]

Quelle: Overture Maps (Straßen und Orte, überwiegend © OpenStreetMap-Mitwirkende, ODbL).
Gerechnet wird die schnellste Autoroute vom Ortskern Berdorf zum Ortskern des Ziels, angegeben in km.
Zieht die Backstube um: START ändern, Skript neu laufen lassen, Ortsnamen in src/modell/entfernung.ts anpassen.
"""
import json, math, re, sys
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import pyarrow.parquet as pq
import shapely
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree

AUSGABE = Path(__file__).resolve().parent.parent / 'src/archiv/entfernungen.ts'
FASSUNG = '2026-12-16.0'
START = (6.35096, 49.822329)  # Ortskern Berdorf
WEST, SUED, OST, NORD = 5.6, 49.3, 7.15, 50.35
MAX_KM_AUSLAND = 75  # Luxemburg ist immer ganz dabei
# angenommene Durchschnittstempi in km/h; andere Wege (Feldwege, Zufahrten …) werden nicht befahren
TEMPO = {'motorway': 115, 'trunk': 85, 'primary': 68, 'secondary': 60, 'tertiary': 52, 'unclassified': 40, 'residential': 28, 'living_street': 10}

LAT = math.radians((SUED + NORD) / 2)
# Meter je Grad auf dem WGS84-Ellipsoid bei dieser Breite
M_LAT = 111132.95 - 559.85 * math.cos(2 * LAT) + 1.17 * math.cos(4 * LAT)
M_LON = 111412.88 * math.cos(LAT) - 93.5 * math.cos(3 * LAT)


def laden(ordner: Path, thema: str, typ: str, spalten: list[str], nur=None):
    datei = ordner / f'{typ}.parquet'
    if not datei.exists():
        s3 = fs.S3FileSystem(anonymous=True, region='us-west-2')
        feld = pc.field
        filter_ = (feld('bbox', 'xmin') < OST) & (feld('bbox', 'xmax') > WEST) & (feld('bbox', 'ymin') < NORD) & (feld('bbox', 'ymax') > SUED)
        if nur is not None:
            filter_ = filter_ & nur
        d = ds.dataset(f'overturemaps-us-west-2/release/{FASSUNG}/theme={thema}/type={typ}/', filesystem=s3, format='parquet')
        pq.write_table(d.to_table(columns=spalten, filter=filter_), datei)
    return pq.read_table(datei)


def richtungen(regeln) -> tuple[bool, bool]:
    """(vorwärts, rückwärts) befahrbar; beachtet nur Regeln, die immer und für Autos gelten."""
    vor = zurueck = True
    for r in regeln or []:
        w = r.get('when') or {}
        if r['access_type'] != 'denied' or w.get('during') or w.get('using') or w.get('recognized') or w.get('vehicle'):
            continue
        if w.get('mode') and not {'vehicle', 'motor_vehicle', 'car'} & set(w['mode']):
            continue
        if r.get('between') and r['between'] != [0, 1] and not w.get('heading'):
            return False, False  # ein Teilstück ist gesperrt
        if w.get('heading') == 'backward':
            zurueck = False
        elif w.get('heading') == 'forward':
            vor = False
        else:
            vor = zurueck = False
    return vor, zurueck


def netz(tabelle):
    knoten: dict[str, int] = {}
    lage: list[tuple[float, float]] = []
    von, nach, km, zeit = [], [], [], []
    tabelle = tabelle.filter(pc.is_in(tabelle['class'], value_set=pa.array(list(TEMPO))))
    geo = shapely.from_wkb(tabelle['geometry'].to_numpy(zero_copy_only=False))
    laenge = shapely.length(shapely.transform(geo, lambda p: p * [M_LON, M_LAT])) / 1000
    for i, z in enumerate(tabelle.select(['class', 'connectors', 'access_restrictions']).to_pylist()):
        vor, zurueck = richtungen(z['access_restrictions'])
        if not (vor or zurueck):
            continue
        verb = sorted(z['connectors'] or [], key=lambda c: c['at'])
        nummern = []
        for c in verb:
            n = knoten.get(c['connector_id'])
            if n is None:
                n = knoten[c['connector_id']] = len(lage)
                p = shapely.line_interpolate_point(geo[i], c['at'], normalized=True)
                lage.append((p.x * M_LON, p.y * M_LAT))
            nummern.append(n)
        for (a, na), (b, nb) in zip(zip(verb, nummern), zip(verb[1:], nummern[1:])):
            if na == nb:
                continue
            l = max((b['at'] - a['at']) * laenge[i], 1e-6)
            for ok, x, y in ((vor, na, nb), (zurueck, nb, na)):
                if ok:
                    von.append(x); nach.append(y); km.append(l); zeit.append(l / TEMPO[z['class']])
    return np.array(lage), np.array(von), np.array(nach), np.array(km), np.array(zeit)


def strecken(lage, von, nach, km, zeit):
    """Kürzeste Fahrzeit ab START, zurückgegeben als km je Knoten (inf = nicht erreichbar)."""
    n = len(lage)
    # bei doppelten Kanten zählt die schnellste
    ordnung = np.lexsort((zeit, nach, von))
    erste = np.ones(len(ordnung), bool)
    erste[1:] = (von[ordnung][1:] != von[ordnung][:-1]) | (nach[ordnung][1:] != nach[ordnung][:-1])
    k = ordnung[erste]
    zeiten = csr_matrix((zeit[k], (von[k], nach[k])), shape=(n, n))
    laengen = csr_matrix((km[k], (von[k], nach[k])), shape=(n, n))
    start = cKDTree(lage).query([START[0] * M_LON, START[1] * M_LAT])[1]
    dauer, vorher = dijkstra(zeiten, indices=start, return_predecessors=True)
    weg = np.full(n, np.inf)
    weg[start] = 0
    reihe = [i for i in np.argsort(dauer) if np.isfinite(dauer[i]) and i != start]
    teil = np.asarray(laengen[vorher[reihe], reihe]).ravel()
    for i, l in zip(reihe, teil):
        weg[i] = weg[vorher[i]] + l
    return weg


def schreibweise(t: str) -> str:
    return re.sub(r'\s+', ' ', t).strip()


def orte(tabelle, lage, weg):
    erreichbar = np.flatnonzero(np.isfinite(weg))
    baum = cKDTree(lage[erreichbar])
    gefunden = []
    for o in tabelle.to_pylist():
        land, art, klasse = o['country'], o['subtype'], o['class']
        stufen = [x['name'] for x in (o['hierarchies'] or [[]])[0]]
        stadtteil = land == 'LU' and art in ('macrohood', 'neighborhood') and 'Luxembourg' in stufen[2:-1]
        if not (stadtteil or (art == 'locality' and (land == 'LU' or klasse != 'hamlet'))):
            continue
        p = shapely.from_wkb(o['geometry'])
        abstand, i = baum.query([p.x * M_LON, p.y * M_LAT])
        if abstand > 1500:
            continue
        km = max(1, round(weg[erreichbar[i]] + abstand / 1000))
        if land != 'LU' and km > MAX_KM_AUSLAND:
            continue
        name = schreibweise(o['names']['primary'])
        andere = dict(o['names']['common'] or [])
        auch = sorted({schreibweise(andere[s]) for s in ('lb', 'de', 'fr') if s in andere} - {name})
        zusatz = 'Luxemburg-Stadt' if stadtteil else (stufen[-2] if len(stufen) > 1 else '')
        gefunden.append({'name': name, 'land': land, 'zusatz': zusatz, 'km': km, 'auch': auch, 'rang': {'city': 0, 'town': 1, 'village': 2}.get(klasse, 3)})
    # gleicher Name im selben Land: Gemeinde dazuschreiben, sonst weglassen
    zahl: dict = {}
    for o in gefunden:
        zahl[(o['name'], o['land'])] = zahl.get((o['name'], o['land']), 0) + 1
    fertig: dict = {}
    for o in sorted(gefunden, key=lambda o: (o['rang'], o['km'])):
        mehrfach = zahl[(o['name'], o['land'])] > 1
        gemeinde = o['zusatz'] if (mehrfach and o['zusatz'] != o['name']) or o['zusatz'] == 'Luxemburg-Stadt' else ''
        fertig.setdefault((o['name'], o['land'], gemeinde), [o['name'], o['land'], o['km'], gemeinde, '|'.join(o['auch'])])
    return sorted(fertig.values(), key=lambda z: (z[0].casefold(), z[1], z[3]))


def main():
    ordner = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/overture')
    ordner.mkdir(parents=True, exist_ok=True)
    strassen = laden(ordner, 'transportation', 'segment', ['id', 'subtype', 'class', 'connectors', 'access_restrictions', 'geometry'], pc.field('subtype') == 'road')
    siedlungen = laden(ordner, 'divisions', 'division', ['id', 'names', 'subtype', 'class', 'country', 'hierarchies', 'geometry'])
    lage, *kanten = netz(strassen)
    liste = orte(siedlungen, lage, strecken(lage, *kanten))
    zeilen = []
    for z in liste:
        while z[-1] == '':
            z.pop()
        zeilen.append('  ' + json.dumps(z, ensure_ascii=False, separators=(',', ':')) + ',')
    AUSGABE.write_text(
        '// Automatisch erzeugt von scripts/entfernungen.py – nicht von Hand ändern.\n'
        f'// Quelle: Overture Maps {FASSUNG}, enthält Daten © OpenStreetMap-Mitwirkende (ODbL).\n\n'
        '/** Ort, Land, Fahrstrecke ab Berdorf in km, Gemeinde (nur zur Unterscheidung), weitere Namen (mit | getrennt) */\n'
        'export type OrtZeile = readonly [name: string, land: string, km: number, gemeinde?: string, auch?: string];\n\n'
        'export const ortZeilen: readonly OrtZeile[] = [\n' + '\n'.join(zeilen) + '\n];\n', encoding='utf-8')
    print(len(liste), 'Orte', AUSGABE.stat().st_size, 'Byte')


main()
