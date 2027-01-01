"""Keep the original export command pointed at the shared brand generator."""
import argparse
import os
from pathlib import Path
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument('--out', default='public')
out = Path(parser.parse_args().out)
(out / 'brand').mkdir(parents=True, exist_ok=True)
subprocess.run(['node', 'scripts/generate-og.mjs'], check=True, env={**os.environ, 'BRAND_OUTPUT': str(out)})
