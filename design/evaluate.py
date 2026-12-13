"""Measure shipped JS, including alpha pooling, with untouched held-out lines."""
import json
from pathlib import Path
import subprocess
import sys
from raster import raster
from sketches import CATEGORIES

root = Path(__file__).resolve().parents[1]
folder = Path(sys.argv[1])
stride = int(sys.argv[2]) if len(sys.argv)>2 else 10
with subprocess.Popen(['node', 'scripts/evaluate.mjs'], stdin=subprocess.PIPE, cwd=root) as child:
    for role, labels in CATEGORIES.items():
        for label in labels:
            rows = (folder/(label+'.jsonl')).read_text().splitlines()
            for row in rows[::stride]:
                canvas = raster(json.loads(row), 10)
                child.stdin.write(role.encode().ljust(16)+canvas.tobytes())
    child.stdin.close()
    sys.exit(child.wait())
