import math, sys
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
PAD=(0,-0.2,0.34,0.27); TOES=[(-0.40,0.13,0.125*0.92,0.125*1.08),(-0.145,0.36,0.13*0.92,0.13*1.08),(0.145,0.36,0.13*0.92,0.13*1.08),(0.40,0.13,0.125*0.92,0.125*1.08)]
K=0.5523
def ellipse_ccw(pen, cx, cy, rx, ry):
    # counter-clockwise (positive area) = hole, same direction as Gluten's original counter
    pts=[(cx+rx,cy),(cx,cy+ry),(cx-rx,cy),(cx,cy-ry)]
    pen.moveTo(pts[0])
    for i in range(4):
        a=pts[i]; b=pts[(i+1)%4]
        ta=[(0,K*ry),(-K*rx,0),(0,-K*ry),(K*rx,0)][i]
        tb=[(K*rx,0),(0,K*ry),(-K*rx,0),(0,-K*ry)][i]
        pen.curveTo((a[0]+ta[0],a[1]+ta[1]),(b[0]+tb[0],b[1]+tb[1]),b)
    pen.closePath()
def build(src, out, weight, s, dx, dy, c0, sub):
    f=TTFont(src); glyf=f['glyf']; gs=f.getGlyphSet()
    rec=DecomposingRecordingPen(gs); gs['e'].draw(rec)
    # keep the outer contour (first moveTo..closePath), drop the original counter
    ops=[]; 
    for op in rec.value:
        ops.append(op)
        if op[0] in ('closePath','endPath'): break
    tt=TTGlyphPen(gs); pen=Cu2QuPen(tt, max_err=1.0, reverse_direction=False)
    from fontTools.pens.recordingPen import replayRecording
    # outer contour is cubic-free (quadratic) already: replay straight into tt
    replayRecording(ops, tt)
    cx,cy=c0[0]+dx,c0[1]+dy
    x,y,rx,ry=PAD; ellipse_ccw(pen, cx+s*x, cy+s*y, s*rx, s*ry)
    for x,y,rx,ry in TOES: ellipse_ccw(pen, cx+s*x, cy+s*y, s*rx, s*ry)
    g=tt.glyph(); g.recalcBounds(glyf)
    adv,lsb=f['hmtx']['e']; glyf['e']=g; f['hmtx']['e']=(adv, g.xMin)  # advance width unchanged
    name=f['name']
    fam="Sniffr Display"
    for rec_ in list(name.names):
        if rec_.nameID in (1,2,3,4,6,16,17,25): name.removeNames(nameID=rec_.nameID)
    name.setName(fam,1,3,1,0x409); name.setName("Regular",2,3,1,0x409)
    name.setName(f"{fam} {sub}",4,3,1,0x409); name.setName(f"SniffrDisplay-{sub.replace(' ','')}",6,3,1,0x409)
    name.setName(fam,16,3,1,0x409); name.setName(sub,17,3,1,0x409)
    name.setName(f"1.000;sniffr;SniffrDisplay-{sub.replace(' ','')}",3,3,1,0x409)
    ver=name.getDebugName(5) or "Version 1.000"
    name.setName(ver+"; modified for sniffr: paw-shaped counter in lowercase e (derived from Gluten)",5,3,1,0x409)
    f['OS/2'].usWeightClass=weight
    f.flavor='woff2'; f.save(out)
    f.flavor=None; f.save(out.replace('.woff2','.ttf'))
    print(out, 'adv', adv, 'contours', g.numberOfContours, 'bbox', g.xMin, g.yMin, g.xMax, g.yMax)
build('gluten-700.ttf','/tmp/SniffrDisplay-Bold.woff2',700,390,15,30,(597.5,647.0),'Bold')
build('gluten-800.ttf','/tmp/SniffrDisplay-ExtraBold.woff2',800,390,15,30,(607.5,645.0),'ExtraBold')
for w,p in ((700,'gluten-700.ttf'),(800,'gluten-800.ttf')):
    f=TTFont(p); f.flavor='woff2'; f.save(f'/tmp/Gluten-{w}.woff2')
