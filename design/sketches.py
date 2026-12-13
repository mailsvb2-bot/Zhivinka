"""Optional training data only. See design/DATA.md for licence and splits."""
import argparse
import concurrent.futures
import json
from pathlib import Path
import subprocess
from urllib.parse import quote

CATEGORIES = {
    'house': ['house'], 'car': ['car'], 'sunny': ['sun'], 'storm': ['cloud', 'rain'],
    'balloon': ['hot air balloon'], 'food': ['carrot', 'apple'], 'fish': ['fish'],
    'star': ['star'], 'heart': [], 'tree': ['tree'], 'butterfly': ['butterfly'],
    'plane': ['airplane'], 'flower': ['flower'],
    'cat': ['cat'], 'rabbit': ['rabbit'], 'bear': ['teddy-bear'],
    'friend': ['lion','dog','face','elephant','monkey','horse','triangle','circle',
               'square','bird','umbrella','smiley face','mountain','cup','zigzag','clock',
               'bicycle','guitar','lightning','penguin','dragon','pencil','sailboat',
               'shoe','banana','train','whale','bee','book','castle','duck','light bulb'],
}
ROLES = ['friend'] + [k for k in CATEGORIES if k != 'friend']


def download(directory, name, count):
    dest = directory / (name+'.jsonl')
    if dest.exists() and sum(1 for _ in dest.open()) == count:
        return
    url = 'https://storage.googleapis.com/quickdraw_dataset/full/simplified/'+quote(name)+'.ndjson'
    for limit in (count*1050, count*2800, count*5000):
        raw = subprocess.check_output(['curl','-fsSL','--retry','2','--max-time','90',
                                       '--range',f'0-{limit}', url])
        paths = []
        seen = set()
        for row in raw.splitlines()[:-1]:
            example = json.loads(row)
            if not example['recognized']:
                continue
            drawing = json.dumps(example['drawing'], separators=(',',':'))
            if drawing not in seen:
                paths.append(drawing)
                seen.add(drawing)
            if len(paths) == count:
                dest.write_text('\n'.join(paths)+'\n')
                print(name,len(paths),flush=True)
                return
    raise RuntimeError(f'not enough examples for {name} ({len(paths)})')


if __name__ == '__main__':
    args=argparse.ArgumentParser()
    args.add_argument('directory',type=Path)
    folder=args.parse_args().directory
    folder.mkdir(exist_ok=True,parents=True)
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        futures=[pool.submit(download,folder,name,500 if role=='friend' else 3200)
                 for role,names in CATEGORIES.items() for name in names]
        for task in futures:
            task.result()
