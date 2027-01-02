"""Build small, original-recording waveform assets; requires ffmpeg and numpy."""
import argparse
import concurrent.futures
import hashlib
import json
import pathlib
import subprocess
import tempfile
import urllib.request

import numpy as np

parser = argparse.ArgumentParser()
parser.add_argument('--media-cache', type=pathlib.Path)
parser.add_argument('--workers', type=int, default=4)
parser.add_argument('--force', action='store_true')
args = parser.parse_args()
root = pathlib.Path(__file__).resolve().parent.parent
paths = subprocess.check_output(['git', 'ls-tree', '-r', '--name-only', 'HEAD', 'public/audio/cambridge-ielts', 'public/audio/ielts-listening', 'public/audio/academic-practice'], cwd=root, text=True).splitlines()
jobs = [(path.removeprefix('public'), path, None) for path in paths if path.endswith(('.mp3', '.m4a'))]
telegram = json.loads((root / 'src/data/telegramIeltsPapers.json').read_text(encoding='utf-8'))
for paper in telegram['listening']:
    url = paper.get('continuousAudioUrl', '')
    if url.startswith('https://audio.jukehost.co.uk/'):
        jobs.append((url, None, paper['id']))

def generate(job):
    url, git_path, paper_id = job
    if git_path:
        relative = pathlib.PurePosixPath(url.removeprefix('/audio/')).with_suffix('.json')
    else:
        relative = pathlib.PurePosixPath('jukehost', url.rsplit('/', 1)[-1] + '.json')
    destination = root / 'public/waveforms/listening' / relative
    if destination.exists() and not args.force:
        return
    with tempfile.TemporaryDirectory(prefix='ivygoo-waveform-') as folder:
        source = pathlib.Path(folder) / 'original.mp3'
        if git_path:
            with source.open('wb') as handle:
                subprocess.run(['git', 'show', f'HEAD:{git_path}'], cwd=root, stdout=handle, check=True)
        else:
            cached = args.media_cache / f'{paper_id}.mp3' if args.media_cache else None
            if cached and cached.exists():
                source.write_bytes(cached.read_bytes())
            else:
                request = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
                with urllib.request.urlopen(request, timeout=90) as response:
                    source.write_bytes(response.read())
        decoded = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(source), '-ac', '1', '-ar', '4000', '-f', 's16le', '-'], capture_output=True, check=True)
        samples = np.frombuffer(decoded.stdout, dtype='<i2').astype(np.float32) / 32768
        if not samples.size:
            raise ValueError(f'Empty waveform: {url}')
        duration = samples.size / 4000
        width = 1536
        stride = int(np.ceil(samples.size / width))
        padded = np.pad(samples, (0, width * stride - samples.size)).reshape(width, stride)
        envelope = .35 * np.max(np.abs(padded), axis=1) + .65 * np.sqrt(np.mean(padded * padded, axis=1))
        ceiling = max(float(np.percentile(envelope, 99)), .0001)
        peaks = np.rint(np.clip(envelope / ceiling, 0, 1) * 255).astype(np.uint8).tolist()
        data = {'version': 1, 'source': url, 'sha256': hashlib.sha256(source.read_bytes()).hexdigest(), 'duration': round(duration, 3), 'peaks': peaks}
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_text(json.dumps(data, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f'Waveform: {relative}', flush=True)

with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
    list(pool.map(generate, jobs))
print(f'Waveforms ready: {len(jobs)} original recordings', flush=True)
