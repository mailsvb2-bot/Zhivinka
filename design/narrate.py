"""Local non-commercial demo voice. No user material. See VOICE.md for terms."""
import argparse
import audioop
import hashlib
import json
from pathlib import Path
import re
import subprocess
import numpy as np
import torch
from scipy import signal

root = Path(__file__).resolve().parents[1]
src = """
import {books, places, intro, promptEnd, threads, followUp} from './dist/books.js';
import {promptScripts} from './dist/prompts.js';
import {propScripts} from './dist/treasures.js';
const out = Object.fromEntries(books.map(b=>['book-'+b.id,b.text]));
for(const role of Object.keys(threads)) out['draw-'+role]=followUp(role);
for(let i=0;i<3;i++){
  out['end-'+i]=promptEnd(i);
  for(const world of Object.keys(places))out['start-'+world+'-'+i]=intro(world,i);
}
console.log(JSON.stringify({...out,...propScripts(),...promptScripts()}));
"""
def record(voice,text):
    # Adapt punctuation and the names of isolated letters for the Russian voice.
    words = dict(zip('АОУИМПКТСР',('а','о','у','и','эм','пэ','ка','тэ','эс','эр')))
    if text.startswith('Найди букву '):
        text='Найди букву '+words[text[-1]]+'.'
    text=text.replace('В замке','В з+амке').replace('ворота замка','ворота з+амка').replace('Ворота замка','Ворота з+амка')
    text=text.replace('на край','на кр+ай').replace('персонаж','персон+аж')
    if text.startswith('Что значит «'):
        en=['sun','cat','dog','fish','apple','car','moon','tree','bird','star']
        ru=['сан','кэт','дог','фиш','эпл','кар','мун','три','бёрд','стар']
        for a,b in zip(en,ru):
            text=text.replace(a,b)
    data=[]
    # Split on full sentences, retaining the brief pauses at each change of speaker.
    for part in re.split(r'(?<=[.!?])\s+(?=[А-ЯЁ«])',text):
        s=voice.apply_tts(text=part,speaker='kseniya',sample_rate=24000).numpy()
        data.extend((s,np.zeros(3600,dtype=np.float32)))
    s=signal.resample_poly(np.concatenate(data),2,3)
    s=signal.sosfilt(signal.butter(2,80,btype='highpass',fs=16000,output='sos'),s)
    rms=np.sqrt(np.mean(s*s))
    if not (rms>0.003 and len(s)>16000 and len(s)<960000):
        raise ValueError(text)
    pcm=(np.tanh(s*min(0.134/rms,1.55/np.max(abs(s))))*30100).astype('<i2').tobytes()
    return audioop.lin2adpcm(pcm,2,None)[0]

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('model',type=Path)
    cli.add_argument('clips',nargs='*')
    args=cli.parse_args()
    if hashlib.sha256(args.model.read_bytes()).hexdigest()!='04cc9b1d08ce38bcaa9d02c488d80d3e6806d17f7eaa7c95982f36a3cbf50b2e':
        raise ValueError('Unexpected model')
    torch.set_num_threads(4)
    torch.manual_seed(91)
    voice=torch.package.PackageImporter(str(args.model)).load_pickle('tts_models','model')
    out=root/'dist'/'voice'
    scripts=json.loads(subprocess.check_output(['node','--input-type=module','-e',src],cwd=root))
    index=json.loads((root/'design'/'narration.json').read_text()) if args.clips else {}
    for key in args.clips or scripts:
        encoded=record(voice,scripts[key])
        (out/(key+'.ima')).write_bytes(encoded)
        index[key]=hashlib.sha256(scripts[key].encode()).hexdigest()
        print(key,round(len(encoded)/8000,1),flush=True)
    (root/'design'/'narration.json').write_text(json.dumps(index,indent=2,sort_keys=True)+'\n')
