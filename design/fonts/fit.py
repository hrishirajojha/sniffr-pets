import numpy as np, sys
from scipy import ndimage
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw
sys.path.insert(0,'/tmp'); from render import Flat
R=0.25  # px per unit -> 1 px = 4 units
def raster(polys, W, H, ox, oy):
    m=np.zeros((H,W),bool)
    for poly in polys:
        im=Image.new('1',(W,H),0); ImageDraw.Draw(im).polygon([((x-ox)*R,(oy-y)*R) for x,y in poly], fill=1)
        m^=np.array(im)
    return m
# paw in normalised units (y up). pad + 4 toes
PAD=(0,-0.2,0.34,0.27); TOES=[(-0.40,0.13,0.125),(-0.145,0.36,0.13),(0.145,0.36,0.13),(0.40,0.13,0.125)]
def paw_polys(cx,cy,s,n=40):
    out=[]
    x,y,rx,ry=PAD
    out.append([(cx+s*(x+rx*np.cos(t)), cy+s*(y+ry*np.sin(t))) for t in np.linspace(0,2*np.pi,n,endpoint=False)])
    for x,y,r in TOES:
        out.append([(cx+s*(x+r*np.cos(t)*0.92), cy+s*(y+r*np.sin(t)*1.08)) for t in np.linspace(0,2*np.pi,n,endpoint=False)])
    return out
def fit(path, minstroke):
    f=TTFont(path); gs=f.getGlyphSet(); pen=Flat(gs); gs['e'].draw(pen)
    outer, counter = pen.polys[0], pen.polys[1]
    xs=[p[0] for p in outer]; ys=[p[1] for p in outer]
    ox,oy=min(xs)-40, max(ys)+40; W=int((max(xs)-ox+40)*R); H=int((oy-min(ys)+40)*R)
    ink=raster([outer,counter],W,H,ox,oy); allowed=raster([outer],W,H,ox,oy)  # ink + counter
    cxs=[p[0] for p in counter]; cys=[p[1] for p in counter]
    c0=((min(cxs)+max(cxs))/2,(min(cys)+max(cys))/2)
    rad=int(minstroke*R); yy,xx=np.mgrid[-rad:rad+1,-rad:rad+1]; disk=xx**2+yy**2<=rad*rad
    best=None
    for dx in range(-30,61,15):
        for dy in range(0,61,15):
            for s in range(300,560,10):
                hole=raster(paw_polys(c0[0]+dx,c0[1]+dy,s),W,H,ox,oy)
                grown=ndimage.binary_dilation(hole,structure=disk)
                if (grown & ~allowed).any(): break
                if best is None or s>best[0]: best=(s,dx,dy)
    return best, c0
for path,ms in ((sys.argv[1],float(sys.argv[2])),):
    print(path, fit(path, ms))
