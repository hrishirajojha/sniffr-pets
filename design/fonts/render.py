import sys
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen
from PIL import Image, ImageDraw
class Flat(BasePen):
    def __init__(s, gs): super().__init__(gs); s.polys=[]; s.cur=[]
    def _moveTo(s,p): s.cur=[p]
    def _lineTo(s,p): s.cur.append(p)
    def _curveToOne(s,a,b,c):
        p0=s.cur[-1]
        for i in range(1,17):
            t=i/16; mt=1-t
            s.cur.append((mt**3*p0[0]+3*mt*mt*t*a[0]+3*mt*t*t*b[0]+t**3*c[0], mt**3*p0[1]+3*mt*mt*t*a[1]+3*mt*t*t*b[1]+t**3*c[1]))
    def _qCurveToOne(s,a,b):
        p0=s.cur[-1]
        for i in range(1,13):
            t=i/12; mt=1-t
            s.cur.append((mt*mt*p0[0]+2*mt*t*a[0]+t*t*b[0], mt*mt*p0[1]+2*mt*t*a[1]+t*t*b[1]))
    def _closePath(s): s.polys.append(s.cur); s.cur=[]
def render(path, glyphs, out, scale=0.25, w=1600, h=420):
    f=TTFont(path); gs=f.getGlyphSet(); cmap=f.getBestCmap()
    mask=Image.new('L',(w,h),0)
    x=20
    for ch in glyphs:
        gn=cmap[ord(ch)]; pen=Flat(gs); gs[gn].draw(pen)
        # even-odd via xor of each polygon (works for these simple glyphs)
        for poly in pen.polys:
            m=Image.new('L',(w,h),0); ImageDraw.Draw(m).polygon([(x+px*scale, h-110-py*scale) for px,py in poly], fill=255)
            mask=Image.frombytes('L',(w,h),bytes(a^b for a,b in zip(mask.tobytes(), m.tobytes())))
        x+=gs[gn].width*scale
    img=Image.new('RGB',(w,h),(255,250,240)); ink=Image.new('RGB',(w,h),(42,31,28)); img.paste(ink,(0,0),mask); img.save(out)
if __name__=='__main__':
    render(sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]) if len(sys.argv)>4 else 0.25)
