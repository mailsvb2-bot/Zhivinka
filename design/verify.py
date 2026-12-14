"""One additional check after selection. Do not mix it into training."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import tempfile
import sys
import subprocess
from sketches import CATEGORIES, download

folder = Path(sys.argv[1])
known = {line for names in CATEGORIES.values() for name in names
         for line in (folder/(name+'.jsonl')).read_text().splitlines()}


def fresh(name):
    prefix = (folder/(name+'.jsonl')).read_text().splitlines()
    download(work, name, len(prefix)+150)
    path = work/(name+'.jsonl')
    rows = path.read_text().splitlines()
    if rows[:len(prefix)] != prefix:
        raise ValueError(f'Changed source for {name}')
    holdout = [row for row in rows[len(prefix):] if row not in known][:100]
    if len(holdout) != 100:
        raise ValueError(f'Insufficient new rows for {name}')
    path.write_text('\n'.join(holdout)+'\n')


with tempfile.TemporaryDirectory() as directory:
    work = Path(directory)
    with ThreadPoolExecutor(5) as pool:
        list(pool.map(fresh, [name for names in CATEGORIES.values() for name in names]))
    subprocess.run([sys.executable, str(Path(__file__).with_name('evaluate.py')), str(work), '1'], check=True)
