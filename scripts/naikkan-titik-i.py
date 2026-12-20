# Menaikkan titik huruf i dan j pada ketebalan 600–800 di Plus Jakarta Sans (subset latin).
# Pakai: python3 scripts/naikkan-titik-i.py <masukan.woff2> <keluaran.woff2>  (butuh fonttools dan brotli)
# Menaikkan titik huruf i dan j pada ketebalan berat supaya celah titik dan batang tetap sekitar 0,085 em.
import sys
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables.TupleVariation import TupleVariation
src, dst = sys.argv[1], sys.argv[2]
f = TTFont(src)
glyf, gvar = f['glyf'], f['gvar']
cmap = f.getBestCmap()
for ch in 'ij':
    gname = cmap[ord(ch)]
    g = glyf[gname]
    coords, ends, _ = g.getCoordinates(glyf)
    # titik = kontur yang seluruhnya di atas tinggi x
    s = 0; dot = []
    for e in ends:
        idx = list(range(s, e + 1)); s = e + 1
        if min(coords[i][1] for i in idx) > 500: dot = idx
    ys = [coords[i][1] for i in dot]; mid = (min(ys) + max(ys)) / 2
    orig = list(coords) + [(0, 0)] * 4
    newvars = []
    for tv in gvar.variations[gname]:
        peak = tv.axes['wght'][1]
        tv2 = TupleVariation(tv.axes, list(tv.coordinates))
        if any(c is None for c in tv2.coordinates):
            tv2.calcInferredDeltas(orig, list(ends))
        if peak > 0:
            c = list(tv2.coordinates)
            for i in dot:
                dx, dy = c[i]
                c[i] = (dx, dy + (36 if coords[i][1] < mid else 16))
            tv2.coordinates = c
        tv2.coordinates = [None if c is None else (int(round(c[0])), int(round(c[1]))) for c in tv2.coordinates]
        newvars.append(tv2)
    gvar.variations[gname] = newvars
name = f['name']
for rec in name.names:
    if rec.nameID in (1, 3, 4, 6, 16):
        s_ = rec.toUnicode()
        rec.string = s_.replace('Plus Jakarta Sans', 'Plus Jakarta Sans Ruang').replace('PlusJakartaSans', 'PlusJakartaSansRuang')
f.flavor = 'woff2'
f.save(dst)
