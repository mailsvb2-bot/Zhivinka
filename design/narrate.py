"""Rebuild the fixed Russian narration offline, with Python 3.12 and piper-tts 1.9.1.

Use only author-written scripts from books.js. No input from the device, album,
microphone, or connector. We ship encoded speech, never a model or its runtime.
"""
import argparse
import audioop
import hashlib
import json
from pathlib import Path
import subprocess
from piper_tts import PiperVoice, SynthesisConfig

root = Path(__file__).resolve().parents[1]
src = """
import {books, places, intro, promptEnd, threads, followUp} from './dist/books.js';
const out = Object.fromEntries(books.map(b=>['book-'+b.id,b.text]));
for(const role of Object.keys(threads)) out['draw-'+role]=followUp(role);
for(let i=0;i<3;i++){
  out['end-'+i]=promptEnd(i);
  for(const world of Object.keys(places))out['start-'+world+'-'+i]=intro(world,i);
}
console.log(JSON.stringify(out));
"""


def record(voice, text):
    pcm = bytearray()
    for chunk in voice.synthesize(text, syn_config=SynthesisConfig(length_scale=1.09, noise_scale=.45, noise_w_scale=.29)):
        assert chunk.sample_rate == 22050
        pcm += chunk.audio_int16_bytes
        pcm += b'\0\0' * 4300
    # Raw mono IMA ADPCM. Each clip starts with predictor and index 0,
    # most significant nibble first. No media codecs needed in the app.
    samples, _ = audioop.ratecv(bytes(pcm), 2, 1, 22050, 16000, None)
    if audioop.rms(samples, 2) < 280:
        raise ValueError('Silent recording')
    return audioop.lin2adpcm(samples, 2, None)[0]


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('model', type=Path, help='ru_RU-denis-medium.onnx with adjacent .onnx.json')
    cli.add_argument('clips', nargs='*')
    args = cli.parse_args()
    for path, digest in [(args.model, '879bc365cb14d1380e3f5ed6044162ccf54c99f6161871569b7f830aec3ce841'),
                         (Path(str(args.model)+'.json'), '5891b94580ae739a8cdc5d17591db6800333f85164d13599aca893883d99b9eb')]:
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError('Unexpected voice file '+str(path))
    voice = PiperVoice.load(args.model)
    out = root/'dist'/'voice'
    out.mkdir(exist_ok=True)
    scripts = json.loads(subprocess.check_output(['node','--input-type=module','-e',src], cwd=root))
    for clip in args.clips or scripts:
        encoded = record(voice, scripts[clip])
        (out/(clip+'.ima')).write_bytes(encoded)
        print(clip, round(len(encoded)/8000, 1), flush=True)
    index = {name: hashlib.sha256(text.encode()).hexdigest() for name, text in scripts.items()}
    manifest = root/'design'/'narration.json'
    if args.clips:
        previous = json.loads(manifest.read_text())
        index = {**previous, **{k:index[k] for k in args.clips}}
    manifest.write_text(json.dumps(index, indent=2, sort_keys=True)+'\n')
