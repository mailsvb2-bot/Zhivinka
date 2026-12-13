"""Rebuild the in-browser 16×16 convolutional model. See DATA.md."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import random

import numpy as np
from PIL import Image
from raster import raster
import torch
from torch import nn
from torch.nn import functional as F

import shapes
from sketches import ROLES, CATEGORIES

torch.set_num_threads(3)
torch.manual_seed(321)
rng = random.Random(521)
root = Path(__file__).resolve().parents[1]


def render(paths, train):
    canvas = raster(paths, rng.randint(4, 20) if train else 10)
    if train:
        canvas = canvas.rotate(rng.uniform(-12, 12))
        if rng.random() < .5:
            canvas = canvas.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    canvas = canvas.crop(canvas.getbbox())
    aspect = canvas.width / max(canvas.height, 1)
    if train:
        aspect *= rng.uniform(.86, 1.16)
    a = np.asarray(canvas.resize((16,16),Image.Resampling.BOX), dtype=np.float32).flatten()/255
    return np.r_[np.minimum(1, a/max(.12, np.sort(a)[-16:].mean())),
                 np.clip(2*np.log(max(.01, aspect)), -3.2, 3.2)]


def dataset(folder):
    train, check = [], []
    digest = hashlib.sha256()
    for role, labels in CATEGORIES.items():
        for name in labels:
            path = folder / (name+'.jsonl')
            digest.update(path.read_bytes())
            rows = path.read_text().splitlines()
            assert len(rows) == (500 if role=='friend' else 3200)
            for i, data in enumerate(rows):
                learning = i % 10 != 0
                (train if learning else check).append((render(json.loads(data), learning), ROLES.index(role)))
    # Supplement hand sketches with variable stroke widths, solid fills and
    # a toy balloon with string, distinct from a hot air balloon with basket.
    for role in shapes.roles:
        for _ in range(1500 if role in ('balloon','friend') else 750):
            train.append((shapes.sample(role), ROLES.index(role)))
    def tensors(rows):
        x,y = zip(*rows)
        return torch.tensor(np.asarray(x),dtype=torch.float32), torch.tensor(y)
    print('Dataset SHA256', digest.hexdigest(),len(train),len(check),flush=True)
    return tensors(train),tensors(check)


class Net(nn.Module):
    def __init__(self):
        super().__init__()
        self.layers = nn.ModuleList([
            nn.Conv2d(1,16,3,padding=1),nn.Conv2d(16,32,3,padding=1),
            nn.Conv2d(32,40,3,padding=1),nn.Linear(161,80),nn.Linear(80,len(ROLES))])
    def forward(self, features):
        z=features[:,:256].reshape(-1,1,16,16)
        for layer in self.layers[:3]:
            z=F.max_pool2d(F.relu(layer(z)),2)
        z=torch.cat([z.flatten(1),features[:,256:]],dim=1)
        return self.layers[4](F.dropout(F.relu(self.layers[3](z)),.2,self.training))


def run(folder):
    (x,y),(test,truth) = dataset(folder)
    net = Net()
    opt = torch.optim.AdamW(net.parameters(),lr=.003)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt,17)
    for epoch in range(17):
        for batch in torch.randperm(len(x)).split(256):
            opt.zero_grad()
            loss = F.cross_entropy(net(x[batch]),y[batch])
            loss.backward()
            opt.step()
        sched.step()
        print('epoch',epoch+1,round(loss.item(),3),flush=True)
    net.eval()
    layers=[]
    with torch.no_grad():
        for layer in net.layers:
            scale=float(layer.weight.abs().max())/127
            q=(layer.weight/scale).round().to(torch.int8)
            layer.weight.copy_(q.float()*scale)
            layers.append(dict(scale=scale,weights=base64.b64encode(q.numpy().tobytes()).decode(),
                               bias=layer.bias.tolist()))
        post=torch.cat([net(part).softmax(1) for part in test.split(256)])
        conf,pred=post.max(1)
        accepted=(conf>=.86)&(pred!=0)&(test[:,256].abs()<=2.65)
        print('accuracy',float((pred==truth).float().mean()))
        for i,k in enumerate(ROLES):
            print(k,int((accepted&(pred==i)&(truth==i)).sum()),int((truth==i).sum()),int((accepted&(pred==i)).sum()))
        print('suggestions',int(accepted.sum()),'correct',int(((pred==truth)&accepted).sum()),
              'false on other',int(((truth==0)&accepted).sum()))
    model=json.dumps(dict(roles=ROLES,layers=layers),separators=(',',':'))
    (root/'dist'/'model.js').write_text('// Google Quick, Draw! CC BY 4.0 + synthetic sketches. See design/DATA.md.\nexport const model='+model+';\n')


if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('directory',type=Path)
    run(args.parse_args().directory)
