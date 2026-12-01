"""Inventory the user-supplied SAT PDFs without rewriting their visual content.

All work files remain under tmp/sat-dsatuz. OCR is an indexing aid; the original
PDF/image is authoritative for diagrams, notation, underlines and answer choices.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import io
import json
from pathlib import Path
import subprocess
import time
import requests

import pymupdf
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / 'tmp/sat-dsatuz'
SCAN_FILES = {
    'june-math': 'All June 2026 Math questions @DSATuz.pdf',
    'june-rw': 'All JUNE 2026 EBRW questions @DSATuz.pdf',
    'hard-grammar': 'Hardest real grammar questions @DSATuz.pdf',
}


def fetch_official(workers: int, only_supplied: bool = False) -> None:
    """Download public structured records, keeping answer keys and MathML intact."""
    endpoint = 'https://qbank-api.collegeboard.org/msreportingquestionbank-prod/questionbank/'
    records = []
    for subject, domains in [(1, 'INI,CAS,EOI,SEC'), (2, 'H,P,Q,S')]:
        index = CACHE / f'official-index-{subject}.json'
        if not index.exists():
            response = requests.post(endpoint + 'digital/get-questions',
                                     json={'asmtEventId': 99, 'test': subject, 'domain': domains}, timeout=60)
            response.raise_for_status()
            index.write_text(response.text, encoding='utf-8')
        records.extend(json.loads(index.read_text(encoding='utf-8')))
    directory = CACHE / 'official'
    directory.mkdir(exist_ok=True)
    if only_supplied:
        import re
        with pymupdf.open(SOURCES_PATH := Path('D:/Downloads/Telegram Desktop') / "College board's newly added questions @DSATuz.pdf") as document:
            supplied = set(re.findall(r'[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}', '\n'.join(p.get_text() for p in document)))
        records = [r for r in records if r.get('external_id') in supplied]
    pending = [r for r in records if not (directory / (r['questionId'] + '.json')).exists()]

    def download(record):
        last = None
        for retry in range(4):
            try:
                if record.get('external_id'):
                    response = requests.post(endpoint + 'pdf-download',
                                             json={'external_ids': [record['external_id']]}, timeout=60)
                else:
                    response = requests.post(endpoint + 'digital/get-question',
                                             json={'external_id': record['ibn']}, timeout=60)
                response.raise_for_status()
                data = response.json()
                if isinstance(data, list):
                    data = data[0]
                (directory / (record['questionId'] + '.json')).write_text(
                    json.dumps(data, ensure_ascii=False), encoding='utf-8')
                return record['questionId']
            except Exception as error:
                last = error
                time.sleep(retry + 1)
        raise RuntimeError(f'Could not retrieve {record["questionId"]}: {last}')

    with ThreadPoolExecutor(max_workers=workers) as pool:
        for count, future in enumerate(as_completed(pool.submit(download, record) for record in pending), 1):
            future.result()
            if count % 100 == 0 or count == len(pending):
                print(f'Official records {count}/{len(pending)}', flush=True)


def ocr_sources(source_dir: Path, workers: int) -> None:
    tesseract = Path('C:/Program Files/Tesseract-OCR/tesseract.exe')
    if not tesseract.is_file():
        raise RuntimeError('Tesseract is required to index the scanned source pages.')
    jobs = []
    for group, filename in SCAN_FILES.items():
        directory = CACHE / group
        directory.mkdir(parents=True, exist_ok=True)
        with pymupdf.open(source_dir / filename) as document:
            for number, page in enumerate(document, 1):
                path = directory / f'{number:03}.png'
                if not path.exists():
                    raw = document.extract_image(page.get_images()[0][0])['image']
                    with Image.open(io.BytesIO(raw)) as image:
                        image.convert('RGB').save(path)
                jobs.append((group, number, path))

    def run(job):
        group, number, path = job
        output = path.with_suffix('')
        if not path.with_suffix('.tsv').exists():
            subprocess.run([str(tesseract), str(path), str(output), '-l', 'eng',
                            '--psm', '3', 'tsv'], check=True, capture_output=True,
                           timeout=90, env={**__import__('os').environ, 'OMP_THREAD_LIMIT': '1'})
        return group, number

    start = time.monotonic()
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for count, future in enumerate(as_completed(pool.submit(run, job) for job in jobs), 1):
            group, number = future.result()
            if count % 30 == 0 or count == len(jobs):
                print(f'OCR {count}/{len(jobs)} ({time.monotonic()-start:.0f}s): {group}/{number}', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-dir', type=Path, default=Path('D:/Downloads/Telegram Desktop'))
    parser.add_argument('--ocr', action='store_true')
    parser.add_argument('--fetch-official', action='store_true')
    parser.add_argument('--only-supplied', action='store_true')
    parser.add_argument('--workers', type=int, default=4)
    args = parser.parse_args()
    CACHE.mkdir(parents=True, exist_ok=True)
    if args.ocr:
        ocr_sources(args.source_dir, args.workers)
    if args.fetch_official:
        fetch_official(args.workers, args.only_supplied)
