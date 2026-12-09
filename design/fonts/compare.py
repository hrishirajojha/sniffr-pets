from fontTools.ttLib import TTFont
for g, s in (("sub-Gluten-700.woff2","sub-SniffrDisplay-Bold.woff2"),("sub-Gluten-800.woff2","sub-SniffrDisplay-ExtraBold.woff2")):
    a, b = TTFont(g), TTFont(s)
    ga, gb = a["glyf"], b["glyf"]
    diff = [n for n in a.getGlyphOrder() if ga[n].getCoordinates(ga)[0].array.tolist() != gb[n].getCoordinates(gb)[0].array.tolist()] if a.getGlyphOrder()==b.getGlyphOrder() else "glyph order differs"
    hm = [n for n in a.getGlyphOrder() if a["hmtx"][n][0] != b["hmtx"][n][0]]
    tables = {t: a.getTableData(t) == b.getTableData(t) for t in ("GPOS","GSUB","GDEF","kern","hhea","OS/2") if t in a}
    print(g, "glyphs:", len(a.getGlyphOrder()), "outline diffs:", diff, "advance diffs:", hm, "tables identical:", tables)
