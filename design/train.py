"""Rebuild the tiny offline sketch classifier. No user images are used."""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['OMP_NUM_THREADS']='1'
import math, json, random
import numpy as np
from PIL import Image,ImageDraw
from sklearn.neural_network import MLPClassifier
from sklearn.metrics import confusion_matrix
from pathlib import Path
rng=random.Random(301)
u=rng.uniform
pick=rng.choice
roles=['friend','house','car','sunny','storm','balloon','food','fish']
def sample(kind):
    im=Image.new('L',(144,144))
    d=ImageDraw.Draw(im)
    width=rng.randint(2,9)
    fill=255 if u(0,1)<.25 else None
    wiggle=u(.3,4)
    def line(points,closed=False,solid=None):
        pts=[(x+u(-wiggle,wiggle)+22,y+u(-wiggle,wiggle)+22) for x,y in points]
        if closed and solid:d.polygon(pts,fill=solid)
        if closed:pts.append(pts[0])
        d.line(pts,255,width,joint='curve')
    def oval(cx,cy,a,b,shade=None):
        line([(cx+math.cos(i*math.pi/12)*a,cy+math.sin(i*math.pi/12)*b) for i in range(24)],True,shade)
    def box(x,y,w,h,shade=None):
        line([(x,y),(x+w,y),(x+w,y+h),(x,y+h)],True,shade)
    if kind=='house':
        y=u(25,55);x=u(0,15)
        box(x,y,100-2*x,100-y,fill)
        line([(0,y),(u(33,67),0),(100,y)],True,fill)
        if rng.random()<.77:box(u(17,58),y+18,20,82-y)
        if rng.random()<.62:box(60,y+9,17,17)
        if rng.random()<.27:box(71,6,9,20)
    elif kind=='car':
        y=u(22,44);b=u(62,75)
        line([(1,b),(0,y),(u(5,25),y),(u(23,39),5),(u(50,72),5),(u(73,93),y),(100,y),(99,b)],True,fill)
        if rng.random()<.8:line([(10,y),(85,y)])
        if rng.random()<.55:line([(47,5),(47,y)])
        for x in [u(14,32),u(69,86)]:
            oval(x,b+3,u(8,15),u(10,21),pick([None,255]))
    elif kind=='sunny':
        a=u(18,34)
        oval(50,50,a,a,fill)
        if rng.random()<.35:
            oval(41,44,2,2);oval(59,44,2,2);line([(40,55),(50,61),(60,55)])
        n=rng.randint(6,16);phase=u(0,2)
        for i in range(n):
            angle=2*math.pi*i/n+phase
            line([(50+r*math.cos(angle),50+r*math.sin(angle)) for r in [a+u(-2,9),u(43,54)]])
    elif kind=='storm':
        y=u(36,51)
        line([(4,y),(1,y-14),(9,y-23),(20,y-25),(25,9),(38,1),(54,3),(63,12),(74,8),(83,14),(85,23),(96,26),(100,y-5),(93,y+6),(75,y+9),(61,y+6),(43,y+10),(25,y+5),(14,y+7)],True,fill)
        if rng.random()<.88:
            for x in rng.sample(range(10,95,12),rng.randint(3,8)):
                line([(x,y+u(8,25)),(x+u(-14,2),u(76,99))])
    elif kind=='balloon':
        y=u(23,36)
        oval(50,y,u(24,44),y,fill)
        if rng.random()<.55:line([(50,2*y),(43,2*y+8),(57,2*y+8)],True,255)
        line([(50,2*y),(u(42,59),2*y+12),(u(35,65),85),(u(34,66),103)])
    elif kind=='food':
        if rng.random()<.62:
            line([(50,28),(34,22),(19,24),(7,36),(5,56),(16,81),(31,97),(49,94),(66,98),(85,86),(96,56),(93,35),(78,22),(63,23)],True,fill)
            line([(50,31),(u(38,63),-4)])
            if rng.random()<.85:oval(pick([35,65]),7,13,6,fill)
        else:
            line([(22,31),(35,25),(69,26),(76,37),(u(27,65),100)],True,fill)
            for x in [24,48,75]:line([(48,30),(x,u(-6,13))])
            if rng.random()<.55:line([(33,50),(51,50)])
    elif kind=='fish':
        oval(61,50,37,u(16,34),fill)
        line([(27,50),(1,u(11,35)),(2,u(66,90))],True,fill)
        oval(82,45,2,3,255)
        if rng.random()<.55:line([(48,29),(61,15),(72,30)])
        if rng.random()<.55:line([(70,33),(65,50),(70,67)])
        if rng.random()<.5:im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    else:
        n=rng.randrange(11)
        if n==0:
            oval(50,20,17,18);line([(50,38),(50,68)]);line([(16,34),(50,48),(86,32)]);line([(23,96),(50,68),(81,97)])
        elif n==1:
            oval(50,52,39,39,fill)
            for x in [35,65]:oval(x,40,4,5,255)
            line([(30,58),(51,68),(69,58)])
        elif n==2:box(1,1,98,98,fill)
        elif n==3:line([(1,98),(u(10,90),0),(99,99)],True,fill)
        elif n==4:
            line([(50+math.cos(i*math.pi/5)*r,50+math.sin(i*math.pi/5)*r) for i,r in enumerate([49,22]*5)],True,fill)
        elif n==5:
            for x in [32,68]:oval(x,26,12,25,fill)
            oval(50,67,40,32,fill)
        elif n==6:
            oval(50,50,46,46,fill)
        elif n==7:
            line([(50,95),(7,45),(8,15),(24,5),(50,24),(77,3),(96,16),(91,48)],True,fill)
        elif n==8:
            oval(50,37,11,11)
            for i in range(6):oval(50+22*math.cos(i*1.047),37+22*math.sin(i*1.047),11,11,fill)
            line([(50,69),(50,100)])
        else:line([(u(0,100),u(0,100)) for _ in range(rng.randint(2,15))],pick([True,False]),fill)
    im=im.rotate(u(-13,13))
    im=im.crop(im.getbbox())
    aspect=im.width/im.height*u(.8,1.22)
    if kind=='car':aspect*=u(1.13,1.65)
    pixels=np.array(im.resize((16,16),Image.Resampling.BOX),dtype=float).flatten()/255
    return np.r_[np.minimum(1,pixels/max(.12,np.sort(pixels)[-16:].mean())),np.clip(math.log(aspect),-1.6,1.6)*2]
def dataset(count):
    y=np.repeat(np.arange(len(roles)),[count*3]+[count]*7)
    return np.array([sample(roles[k]) for k in y],dtype=np.float32),y
if __name__=='__main__':
    X,y=dataset(1350)
    validation,v=dataset(220)
    clf=MLPClassifier((64,32),random_state=9,early_stopping=True,max_iter=85,batch_size=128,learning_rate_init=.003,n_iter_no_change=9)
    clf.fit(X,y)
    layers=[]
    for weights,b in zip(clf.coefs_,clf.intercepts_):
        mat=np.vstack([weights,b]).T
        scale=float(abs(mat).max()/127)
        layers.append([scale,np.rint(mat.flatten()/scale).astype(int).tolist()])
    path=Path(__file__).resolve().parents[1]/'dist'/'model.js'
    path.write_text('// Synthetic line art. Rebuild with python3 design/train.py\nexport const model='+json.dumps(dict(roles=roles,layers=layers),separators=(',',':'))+';\n')
    for n,(scale,flat) in enumerate(layers):
        mat=np.array(flat).reshape(-1,validation.shape[1]+1)*scale
        validation=validation @ mat[:,:-1].T+mat[:,-1]
        if n<2:validation=np.maximum(validation,0)
    exp=np.exp(validation-validation.max(axis=1,keepdims=True))
    prob=exp/exp.sum(axis=1,keepdims=True)
    print(roles,clf.n_iter_)
    print(confusion_matrix(v,np.where(prob.max(axis=1)>.86,prob.argmax(axis=1),0)))
