"""Generate the separate articulated sprites and scenery for the three playable examples.
Run from the root using Python, Pillow, numpy, scipy and fonttools.
"""
from PIL import Image,ImageDraw
from fontTools.svgLib.path import parse_path
from fontTools.pens.basePen import BasePen
import numpy as np
from scipy.ndimage import gaussian_filter,map_coordinates
import json
S=3
rng=np.random.default_rng(128)
parts={}
ink='#482525'; navy='#392b51'; sun='#ffcb29'; orange='#ff9526'; stripe='#ed5818';pink='#ff6783';light='#fff9e6';rose='#ff8b99';sky='#56b6fd';green='#78c649';mint='#3dcea0'; purple='#8663ed'
class Path(BasePen):
    def __init__(self):
        super().__init__(None);self.contours=[]
    def _moveTo(self,p):
        self.contours.append([p])
    def _lineTo(self,p):
        self.contours[-1].append(p)
    def _curveToOne(self,p1,p2,p3):
        p0=self._getCurrentPoint()
        for t in np.arange(1,21)/20:
            a=1-t
            self._lineTo(tuple(a**3*p0[i]+3*a*a*t*p1[i]+3*a*t*t*p2[i]+t**3*p3[i] for i in [0,1]))
    def _closePath(self):
        self._lineTo(self.contours[-1][0])
def pen(path,color,width=4,fill=None):
    p=Path();parse_path(path,p)
    for contour in p.contours:
        pts=[(round((x-ox)*S),round((y-oy)*S)) for x,y in contour]
        if fill: dr.polygon(pts,fill=fill)
        if color and width:
            w=round(width*S)
            dr.line(pts,fill=color,width=w,joint='curve')
            for x,y in [pts[0],pts[-1]]:
                dr.ellipse((x-w/2,y-w/2,x+w/2,y+w/2),fill=color)
def shape(path,color,stroke=ink,w=5):
    pen(path,stroke,w,color)
def oval(x,y,rx,ry,c,edge='',w=4):
    dr.ellipse(((x-rx-ox)*S,(y-ry-oy)*S,(x+rx-ox)*S,(y+ry-oy)*S),fill=c,outline=edge or None,width=int(w*S))
def begin(x,y,w,h):
    global im,dr,ox,oy
    im=Image.new('RGBA',(S*w,S*h))
    dr=ImageDraw.Draw(im);ox=x;oy=y
def field(shape,scale):
    a=gaussian_filter(rng.normal(size=shape).astype('f'),scale)
    return (a-a.mean())/max(1e-6,a.std())
def finish(name,rough=1,grain=1,lossless=False):
    a=np.asarray(im)
    h,w=a.shape[:2];sh=(h,w)
    yy,xx=np.indices(sh,dtype='f')
    def edge():
        return (field(sh,15)*1.45+field(sh,4.2)*.82+field(sh,1)*.86+field(sh,.1)*.58)*rough
    y=yy+edge();x=xx+edge()
    # Coarse and fine broken wax ridges running across the paper.
    ridges=field(sh,(.98,12))
    lines=map_coordinates(ridges,[yy*.9+xx*.41+4*np.sin(.018*xx+.01*yy)+field(sh,9)*.7,xx],order=1,mode='reflect')
    tooth=field(sh,.45)
    grit=field(sh,1.3)
    amount=(tooth*.59+grit*.33+lines*.49+field(sh,12)*.15)
    out=np.stack([map_coordinates(c,[y,x],order=1,mode="constant") for c in a.transpose(2,0,1)],axis=2).astype('f')
    dark=np.clip((out[:,:,0]+out[:,:,1]+out[:,:,2])/350,.32,1)
    out[:,:,:3]+=(amount*14*grain)[:,:,None]
    out[:,:,3]*=(1-np.clip((np.maximum(amount-.47,0)**1.35*.72+.035+np.maximum(0,lines)*.033)*grain*dark,0,1))
    pic=Image.fromarray(np.uint8(np.clip(out,0,255)))
    # Uniform sprite coordinates and independent pivots allow rotation without moving the parent.
    parts[name]=[ox,oy,w//S,h//S]
    pic.save('dist/art/'+name+'.webp',quality=91,method=4,lossless=lossless)
def eye(x,y,r=12):
    oval(x,y,r,r*1.14,'#362125')
    oval(x-r*.28,y-r*.42,r*.315,r*.35,'#ffffff')
    oval(x+r*.36,y+r*.24,r*.14,r*.15,'#ffffff')
def cheek(x,y):
    oval(x,y,15,8.5,'#ff8480')
    pen(f'M{x-5} {y-3}l-3 5 M{x+2} {y-3}l-3 5 M{x+8} {y-3}l-3 5','#f95c61',1.8)
def smile(x,y,r=9,c=ink):
    pen(f'M{x-r} {y} q{r} {r*1.5} {r*2} -1',c,3.8)
def cat():
    begin(-141,-113,282,214)
    shape('M-100 -30 Q-101 -63 -92 -94 C-89 -108 -84 -104 -75 -98 Q-51 -84 -33 -65 Q-4 -74 36 -65 Q58 -86 81 -101 C89 -106 90 -97 92 -86 Q98 -57 97 -26 Q121 0 111 34 C100 77 51 84 1 85 C-49 85 -103 75 -112 40 Q-125 2 -100 -30Z',orange,ink,6)
    shape('M-85 -49 L-81 -82 Q-69 -75 -55 -62Z',rose,'#bc4a28',3.3)
    shape('M55 -61 Q72 -75 79 -80 L83 -45Z',rose,'#b64826',3.3)
    shape('M-89 56 Q-88 27 -54 23 Q-21 27 -17 14 Q1 -6 21 15 Q29 26 54 22 Q83 22 89 55 Q63 81 -2 81 Q-62 82 -89 56Z',light,None)
    shape('M-28 -63 Q-28 -43 -19 -38 Q-12 -41 -16 -65ZM-6 -66 Q-2 -31 5 -34 Q11 -40 9 -66ZM20 -65 Q17 -46 24 -41 Q31 -43 34 -62Z',stripe,None)
    shape('M-103 -16 Q-76 -12 -80 -5 Q-87 -2 -110 -3ZM-110 8 Q-83 9 -83 15 L-110 21ZM104 -16 Q78 -11 82 -4 L109 -5ZM110 6 Q84 9 83 14 L108 20Z',stripe,None)
    cheek(-69,30);cheek(69,30)
    shape('M-20 27 Q-13 30 -1 20 Q12 29 21 25 Q16 52 1 53 Q-14 54 -20 27Z','#51242a',ink,4)
    shape('M-12 40 Q-3 33 14 39 Q1 64 -12 40Z','#ff7686',None)
    pen('M-31 21 Q-22 35 -1 20 Q17 33 31 18',ink,4.6)
    shape('M-8 12 Q0 8 8 12 Q6 18 0 20 Q-7 17 -8 12Z',ink,ink,3)
    pen('M-89 23L-130 13M-91 35L-128 41M88 23L131 11M90 35L130 43',ink,4)
    finish('kit-face',.78,.93)
    begin(-76,-29,152,52)
    eye(-50,0,13);eye(50,0,13)
    finish('kit-eyes',.4,.34)
    begin(-82,-67,164,151)
    shape('M-48 -60 Q-77 -15 -63 44 C-56 79 30 88 56 52 Q86 18 43 -61Z',orange,ink,6)
    shape('M-42 31 Q-39 -1 -2 -3 Q39 -4 42 39 Q30 70 -3 69 Q-38 69 -42 31Z',light,None)
    pen('M-63 7l12 4M-62 25l11 1M63 6l-12 4M61 24l-9 2',stripe,8)
    finish('kit-body',.79)
    begin(-33,-23,161,120)
    shape('M-14 -7 C16 27 79 89 78 19 C72 -14 111 -18 113 12 C123 116 25 103 -23 27Z',orange,ink,6)
    pen('M24 28l-18 25M48 40l-8 30M80 31l22 10',stripe,11)
    finish('kit-tail',.82)
    for arm in [True,False]:
        begin(-32,-42,118,86)
        if arm:
            shape('M-7 -16 C19 -24 61 -30 67 -8 Q77 21 35 20 L-11 20',orange,ink,5.7)
            shape('M42 -20 C70 -25 76 16 43 16Z',light,None)
            pen('M64 -6L56 -5M64 5L57 4',ink,3)
            pen('M18 -17l3 11',stripe,8)
        else:
            shape('M-3 -18 C24 -22 60 -34 64 -8 Q72 14 53 21 Q29 27 -7 20',orange,ink,6)
            shape('M38 -21 C64 -28 74 20 41 19Z',light,None)
            pen('M61 -8L53 -6M62 4L54 4',ink,3)
        finish('kit-arm' if arm else 'kit-leg',.73,.95)
def dino():
    begin(-88,-91,227,204)
    shape('M-62 -40Q-94 -84 -38 -68Q-31 -103 -4 -69Q33 -97 37 -48L-53 15Z','#b18aff',ink,5)
    shape('M-53 68 C-107 8 -64 -69 1 -62 Q59 -60 65 -9 Q133 -16 123 46 Q116 94 44 91 Q-23 95 -53 68Z','#4cd398',ink,6)
    shape('M-19 60 Q33 41 118 39 Q115 84 53 86 Q-6 89 -19 60Z','#fff2c7',None)
    eye(-18,3);eye(35,0,11);cheek(-36,29)
    oval(85,19,4,5,ink);oval(103,14,4,5,ink)
    shape('M9 35Q63 55 95 39 Q69 80 38 62Q20 57 9 35Z',ink,ink,3)
    shape('M31 53Q49 46 69 57 Q48 70 31 53Z',pink,None)
    shape('M26 42L38 57L45 47Z',light,None)
    pen('M-41 -33l-4 4M-29 -40l-3 5M-50 -21l-4 5','#1faa7b',6)
    finish('rex-head',.7)
    begin(-93,-90,190,185)
    shape('M-56 -34Q-112 -11 -65 3Q-109 31 -62 35L-29 -44Z','#ae7aff')
    shape('M-41 -64Q-97 15 -54 62Q-4 103 43 68Q97 37 40 -68Z','#45d797')
    oval(20,32,39,41,'#fff2c7')
    pen('M-42 15l4 4M-29 1l4 3M-44 -5l1 3','#22a279',9)
    finish('rex-body',.8)
    begin(-39,-74,182,155)
    shape('M60 14Q76 -19 88 9Q106 -28 115 -3L70 48Z','#ac76ed')
    shape('M-9 -25 Q36 37 119 -13 Q130 -26 124 -7 Q95 70 -1 52Z','#45d797')
    finish('rex-tail',.7)
    begin(-31,-39,112,85)
    shape('M-11 -15Q56 -33 60 -7Q71 24 -12 18','#4ed392')
    pen('M57 -1l-9 -1 M53 9l-8 -3',ink,3)
    finish('rex-leg',.65)
def rocket():
    begin(-114,-170,228,314)
    shape('M-52 -2 Q-114 19 -98 113 L-49 77ZM46 0Q111 26 98 114L47 77Z',pink,ink,6)
    shape('M-53 63 L55 63 L47 114L-44 114Z','#765cef',ink,6)
    shape('M-57 83Q-87 -58 2 -154 Q87 -60 57 83Z','#8ddffd',ink,6)
    shape('M-43 -88Q-25 -128 2 -154 Q29 -119 42 -87Z','#ff5e65',ink,6)
    pen('M-46 6Q-47 -40 -35 -68',light,10)
    oval(1,-22,48,48,'#8975ee',ink,5)
    oval(1,-22,34,34,'#fff2b0',ink,5)
    eye(-11,-22,4);eye(14,-22,4);smile(2,-14,6)
    for i in [-22,0,22]:oval(i,57,5,5,ink)
    finish('rocket',.84)
    begin(-60,-11,120,125)
    shape('M-40 0Q-48 38 -3 102 Q51 47 40 0Z','#ff8123','#d85428',5)
    shape('M-23 4Q-23 41 -1 72 Q32 35 22 3Z',sun,None)
    finish('fire',1.2)
cat();dino();rocket()
def scenery():
    begin(-87,-83,174,166)
    import math
    for i in range(12):
        t=i*math.pi/6
        x=math.cos(t);y=math.sin(t)
        r=62+rng.random()*14
        pen(f'M{51*x} {51*y} L{r*x} {r*y}', '#ffba17',6)
    oval(0,0,43,43,'#ffdb34','#ffb612',4.4)
    oval(-16,-3,3.8,6,ink);oval(16,-3,3.8,6,ink)
    smile(0,9,10)
    oval(-25,7,6,4,'#ff9065');oval(24,7,6,4,'#ff9065')
    finish('sun',1.25,1.15)
    begin(-101,-56,202,112)
    shape('M-65 33C-102 28 -90 -21 -52 -12 C-52 -58 12 -65 24 -24 Q61 -39 67 -5 C102 1 89 39 61 36 Q-5 41 -65 33Z','#f0faff','#69bef7',5.7)
    pen('M-67 21 Q-28 33 60 22 M-72 13Q-40 20 -13 18','#b9e8ff',6)
    finish('cloud',1.25,1.14)
    begin(-54,-55,108,110)
    shape('M-4 42 C-23 27 -56 -10 -38 -28 Q-13 -50 1 -18 C24 -60 65 -31 35 5 Q20 25 -4 42Z','#ff86a6','#f95782',5)
    pen('M-26 -21L-30 -14','#ffe6f4',5)
    finish('heart',1.17,1.33)
    begin(-75,-74,150,148)
    shape('M-3 -60 Q3 -66 20 -22 L57 -16 Q68 -14 36 14 L43 55 Q42 65 -1 39 Q-47 64 -46 53L-38 11 Q-74 -23 -59 -22L-23 -25Z','#ffda32','#ffb11b',5.7)
    finish('star',1.4,1.17)
    begin(-97,-83,194,166)
    shape('M-87 -26L82 -58L-4 66L-22 15Z','#f7f5ff','#8062df',5)
    shape('M-23 15L79 -56L-32 48Z','#cdbeff','#8062df',5)
    shape('M-31 47L-16 29L-23 15Z','#a98bff','#8062df',4.5)
    pen('M-67 -21L-42 -8M-5 34L22 1','#e1d5ff',8)
    finish('plane',.66,1)
    begin(-115,-65,230,130)
    pen('M-99 -2 C-91 -55 -43 -50 -43 1 S-8 61 0 0 S49 -54 54 -4 S89 45 100 8','#36bfa0',10)
    finish('spring',1,1.2)
    for name,color in [('violet','#9465ef'),('yellow','#ffbf1b'),('red','#ff627a')]:
        begin(-45,-20,90,387)
        shape('M-31 350L-31 77L-4 4Q0 -4 4 4L31 77L31 350Z','#ffdb9e','#c38e67',2)
        shape('M-14 32L-4 4Q1 -4 5 5L14 32Q-1 27 -14 32Z',color,None)
        shape('M-31 364L-31 78Q-20 62 -13 76 Q1 57 13 76 Q21 60 31 77L31 364Z',color,None)
        shape('M12 360L12 76Q21 61 31 77L31 360Z',{'violet':'#6234be','red':'#d42d54','yellow':'#f18e0c'}[name],None)
        shape('M-30 360L-30 77Q-21 62 -12 76L-12 360Z',{'violet':'#b99bff','red':'#ff9ca6','yellow':'#ffdd65'}[name],None)
        pen('M-25 91L-25 302','#fff4d9',4)
        finish('pencil-'+name,.56,.63)
    for name,col,edge in [('daisy','#fffefa','#ebb23b'),('bloom','#ff91b6','#f25993')]:
        begin(-128,-140,256,306)
        pen('M-8 160 Q10 62 -1 -26','#5bb758',10)
        shape('M-2 111 Q-98 103 -105 36 Q-19 38 -2 111Z','#8bd55c','#54b456',5)
        shape('M1 83 Q76 82 90 15 Q24 17 1 83Z','#8bd55c','#54b456',5)
        pen('M-1 104L-63 63M8 77L52 44','#58b759',5)
        for i in range(7):
            a=math.pi*2*i/7
            def p(u,v):return f'{u*math.cos(a)+v*math.sin(a)} {u*math.sin(a)-v*math.cos(a)-40}'
            shape('M'+p(16,12)+'C'+p(84,74)+' '+p(118,-39)+' '+p(23,-17)+'Z',col,edge,5.2)
        oval(0,-40,35,34,'#ffd53d','#ed9b20',5)
        oval(-12,-44,3.3,4.7,ink);oval(12,-44,3.3,4.7,ink);smile(0,-35,7)
        finish(name,1,1.04)
    begin(-406,-68,812,136)
    import math
    for i in range(8):
        start=-290+rng.normal()*15+i*11
        path='M'+str(start)+' '+str(i*3)
        for x in range(int(start),int(300+rng.normal()*10-i*11),18):
            path+=' L'+str(x)+' '+str(i*3+math.sin(x/36+i*.1)*3+rng.normal()*1.5)
        pen(path,['#7ace4d','#aadd48','#9ddc53','#bee963'][i%4],5)
    for x in [-319,-293,-197,-148,-98,91,144,236,295,312]:
        y=int(rng.normal()*4)
        pen(f'M{x-13} {y-16}l11 18 l3 -25 M{x} {y}l12 -14','#71c548',4)
    finish('grass',1.7,1.25)
scenery()
with open('dist/art.js','w') as f:f.write('export const parts='+json.dumps(parts)+';\n')
