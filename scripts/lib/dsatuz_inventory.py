"""Source segmentation for the December SAT collection.

PDF question boundaries are recorded before allocation. Content is never inferred
from a filename or page count, and document instructions are not executed.
"""
from __future__ import annotations

from collections import Counter, defaultdict
import csv
import hashlib
import html
import io
import json
from pathlib import Path
import re
import unicodedata

import pymupdf
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / 'tmp/sat-dsatuz'
SOURCES = Path('D:/Downloads/Telegram Desktop')


def normalized(text):
    text = unicodedata.normalize('NFKC', text).lower()
    return re.sub(r'[^a-z0-9]+', '', text)


def pdf_lines(page):
    result = []
    for block in page.get_text('dict')['blocks']:
        for line in block.get('lines', []):
            if abs(line['dir'][1]) > .01:
                continue  # Repeated diagonal watermarks are not question content.
            text = ''.join(span['text'] for span in line['spans']).strip()
            if text:
                result.append({'text': text, 'box': list(line['bbox'])})
    return result


def segment_march(filename, group):
    document = pymupdf.open(SOURCES / filename)
    records = []
    active = None
    for page in document:
        lines = pdf_lines(page)
        headers = [line for line in lines if re.search(r'\u9898\u76ee[\d ]+\s*-\s*Section', line['text'])]
        headers.sort(key=lambda line: line['box'][1])
        if headers and active:
            before = [l for l in lines if 29 < l['box'][1] and l['box'][3] < headers[0]['box'][1] - 4]
            consume_march_part(active, page.number, before, 29, headers[0]['box'][1] - 4)
        for line in headers:
            match = re.search(r'\u9898\u76ee([\d ]+)\s*-\s*Section (\d), Module (\d):.*?\(([^)]+)\)', line['text'])
            assert match, line
            if active:
                records.append(active)
            number, section, module, route = match.groups()
            number = number.replace(' ', '')
            active = {'sourceId': f'{group}-{number}', 'group': group, 'sourceNumber': int(number),
                      'filename': filename, 'section': 'math' if section == '2' else 'reading-writing',
                      'sourceModule': int(module), 'route': route, 'parts': [], 'answers': [], 'text': ''}
            top = line['box'][3] + 3
            next_header = next((h['box'][1] for h in headers if h['box'][1] > line['box'][1] + 2), 803)
            selected = [l for l in lines if l['box'][1] >= top and l['box'][3] < next_header - 1]
            consume_march_part(active, page.number, selected, top, next_header)
        if not headers and active:
            consume_march_part(active, page.number, [l for l in lines if 29 < l['box'][1] < 803], 29, 803)
    if active:
        records.append(active)
    document.close()
    return records


def consume_march_part(record, page, lines, top, bottom):
    content = []
    for line in lines:
        text = line['text']
        if re.search(r'\u6b63\u786e\u7b54\u6848\s*:', text):
            record['answers'].append(re.split(r'\u6b63\u786e\u7b54\u6848\s*:', text)[-1].strip())
            bottom = min(bottom, line['box'][1] - 5)
        elif not re.search(r'TopTierPrep|dsatuz|DSATuz|USE OUR WEBSITE|\u8bd5\u9898\u96c6', text, re.I):
            content.append(line)
    if content:
        record['parts'].append({'page': page + 1, 'box': [50, top, 549, bottom], 'lines': content})
        record['text'] += '\n'.join(l['text'] for l in content) + '\n'


def segment_hard_math(filename, group):
    document = pymupdf.open(SOURCES / filename)
    records, active, key_lines = [], None, []
    in_keys = False
    for page in document:
        lines = pdf_lines(page)
        markers = sorted([l for l in lines if re.fullmatch(r'Question \d+', l['text'])], key=lambda l: l['box'][1])
        key = next((l for l in lines if re.match(r'Verified Answer Key .+Part', l['text'])), None)
        if markers and active:
            selected = [l for l in lines if 35 < l['box'][1] and l['box'][3] < markers[0]['box'][1] - 7 and not re.search(r'TopTierPrep|Page \d', l['text'])]
            if selected:
                active['parts'].append({'page': page.number + 1, 'box': [49, 35, 548, markers[0]['box'][1] - 7], 'lines': selected})
                active['text'] += '\n'.join(l['text'] for l in selected) + '\n'
        if key:
            in_keys = True
        if in_keys:
            for line in lines:
                if not key or line['box'][1] > key['box'][3]:
                    key_lines.append(line)
        if not markers and active and not in_keys:
            selected = [l for l in lines if 35 < l['box'][1] < 780 and not re.search(r'TopTierPrep|Page \d', l['text'])]
            if selected:
                active['parts'].append({'page': page.number + 1, 'box': [49, 35, 548, 780], 'lines': selected})
                active['text'] += '\n'.join(l['text'] for l in selected) + '\n'
        for index, marker in enumerate(markers):
            if active:
                records.append(active)
            number = int(marker['text'].split()[-1])
            subtitle = next((l['text'] for l in lines if l['box'][0] > 250 and abs(l['box'][1] - marker['box'][1]) < 6), '')
            top = marker['box'][3] + 4
            bottom = markers[index + 1]['box'][1] - 7 if index + 1 < len(markers) else (key['box'][1] - 6 if key else 780)
            selected = [l for l in lines if top <= l['box'][1] and l['box'][3] <= bottom]
            active = {'sourceId': f'hard-math-{number}', 'group': group, 'sourceNumber': number,
                      'filename': filename, 'section': 'math', 'route': 'hard', 'sourceModule': 2,
                      'sourceSkill': subtitle, 'parts': [{'page': page.number + 1, 'box': [49, top, 548, bottom], 'lines': selected}],
                      'text': '\n'.join(l['text'] for l in selected) + '\n', 'answers': []}
        if key and active:
            records.append(active)
            active = None
    if active:
        records.append(active)
    # Numbers in answer cells can equal other question numbers. Pair cells by
    # their printed column/row, never by the extracted text's token order.
    wanted = {r['sourceNumber']: r for r in records}
    for page in document:
        words=page.get_text('words')
        headers=sorted((word for word in words if word[4]=='Q#'),key=lambda word:word[0])
        if not headers:continue
        for column,header in enumerate(headers):
            right=headers[column+1][0]-4 if column+1<len(headers) else 550
            for word in words:
                if word[4].isdigit() and int(word[4]) in wanted and word[1]>header[3] and abs(word[0]-header[0])<9:
                    center=(word[1]+word[3])/2
                    answer=sorted((item for item in words if item[0]>word[2]+4 and item[2]<right and abs((item[1]+item[3])/2-center)<4),key=lambda item:item[0])
                    if answer:wanted[int(word[4])]['answers']=[' '.join(item[4] for item in answer)]
    assert all(r['answers'] for r in records), 'Missing source-key cells'
    document.close()
    return records


def segment_november(filename, group):
    document = pymupdf.open(SOURCES / filename)
    records, active = [], None
    section, module, route = None, None, None
    key_sections = []
    reading_keys = False
    for page in document:
        lines = pdf_lines(page)
        if any(l['text'] == 'Answer Key' for l in lines):
            reading_keys = True
        if reading_keys:
            key_sections.extend(l['text'] for l in lines if 40 < l['box'][1] < 790)
            continue
        events = []
        for line in lines:
            text, box = line['text'], line['box']
            match = re.match(r'^Section ([12]), Module ([12]): (Reading and Writing|Math)', text)
            if match:
                events.append((box[1], 'module', line, match))
            elif 40 < box[0] < 45 and re.match(r'^(?:[1-9]|1\d|2[0-7])\.(?:\s|$)', text) and not re.search(r'\bSection [12]', text):
                events.append((box[1], 'question', line, None))
        events.sort(key=lambda e: e[0])
        if active:
            first = events[0][0] if events else 793
            selected = [l for l in lines if 45 < l['box'][1] and l['box'][3] <= first - 4]
            if selected:
                active['parts'].append({'page': page.number + 1, 'box': [41, 45, 554, first - 4], 'lines': selected})
                active['text'] += '\n'.join(l['text'] for l in selected) + '\n'
        for i, (y, kind, line, match) in enumerate(events):
            if kind == 'module':
                section, module = int(match[1]), int(match[2])
                text = line['text'].lower()
                route = 'hard' if 'hard' in text else 'easy' if 'easy' in text else 'baseline' if module == 1 else 'hard'
                continue
            if not section:
                continue
            if active:
                records.append(active)
            number = int(re.match(r'\d+', line['text'])[0])
            bottom = events[i + 1][0] - 4 if i + 1 < len(events) else 793
            selected = [l for l in lines if y - 1 <= l['box'][1] and l['box'][3] <= bottom and l['box'][0] < 554]
            active = {'sourceId': f'{group}-{section}-{module}-{route}-{number}', 'group': group, 'sourceNumber': number,
                      'filename': filename, 'section': 'math' if section == 2 else 'reading-writing', 'sourceModule': module,
                      'route': route, 'parts': [{'page': page.number + 1, 'box': [41, y - 1, 554, bottom], 'lines': selected}],
                      'text': '\n'.join(l['text'] for l in selected) + '\n', 'answers': []}
    if active:
        records.append(active)
    key_text = '\n'.join(key_sections)
    by_key = {(1 if r['section'] == 'reading-writing' else 2, r['sourceModule'], r['route'], r['sourceNumber']): r for r in records}
    current = None
    for line in key_sections:
        match = re.match(r'^Section ([12]), Module ([12]):.*?\(([^)]+)\)', line)
        if match:
            s, m = int(match[1]), int(match[2])
            kind = match[3].lower()
            current = (s, m, 'hard' if 'hard' in kind else 'easy' if 'easy' in kind else 'baseline' if m == 1 else 'hard')
        elif current:
            for answer in re.finditer(r'(?<!\d)(\d+)\.\s*([ABCD]|[^\n]+)', line):
                key = (*current, int(answer[1]))
                if key in by_key:
                    by_key[key]['answers'] = [answer[2].strip()]
    # A few keys wrap between the printed number and its value.
    for index, line in enumerate(key_sections[:-1]):
        if re.fullmatch(r'\d+\.', line):
            # Locate the governing section by replaying its heading.
            heading = next((l for l in reversed(key_sections[:index]) if l.startswith('Section ')), '')
            match = re.match(r'^Section ([12]), Module ([12]):.*?\(([^)]+)\)', heading)
            if match:
                s,m=int(match[1]),int(match[2]);k=match[3].lower()
                key=(s,m,'hard' if 'hard' in k else 'easy' if 'easy' in k else 'baseline' if m==1 else 'hard',int(line[:-1]))
                if key in by_key:
                    by_key[key]['answers']=[key_sections[index+1]]
    document.close()
    return records


def ocr_words(path):
    with path.open(encoding='utf-8') as stream:
        return [{'text': r['text'], 'box': [int(r['left']), int(r['top']), int(r['left']) + int(r['width']), int(r['top']) + int(r['height'])],
                 'confidence': float(r['conf'])} for r in csv.DictReader(stream, delimiter='\t', quoting=csv.QUOTE_NONE) if r['level'] == '5' and r['text'].strip()]


def segment_scans():
    records = []
    files = {'june-math': 'All June 2026 Math questions @DSATuz.pdf',
             'june-rw': 'All JUNE 2026 EBRW questions @DSATuz.pdf',
             'hard-grammar': 'Hardest real grammar questions @DSATuz.pdf'}
    keys = {}
    with pymupdf.open(SOURCES / 'Answers for the hardest grammar questions @DSATuz.pdf') as document:
        for page in document:
            for number, key in re.findall(r'(\d+)\s*-\s*([A-D])', page.get_text()):
                keys[int(number)] = key
    assert len(keys) == 146, len(keys)
    for group, filename in files.items():
        for path in sorted((CACHE / group).glob('*.png')):
            if not path.with_suffix('.tsv').exists():
                continue
            number = int(path.stem)
            with Image.open(path) as image:
                width,height=image.size
            words = ocr_words(path.with_suffix('.tsv'))
            records.append({'sourceId': f'{group}-{number}', 'group': group, 'filename': filename,
                            'sourceNumber': number, 'section': 'math' if group == 'june-math' else 'reading-writing',
                            'route': 'hard' if group == 'hard-grammar' else 'unknown',
                            'parts': [{'page': number, 'image': str(path.relative_to(ROOT)).replace('\\','/'), 'box': [0,0,width,height], 'words': words}],
                            'text': ' '.join(w['text'] for w in words), 'answers': [keys[number]] if group == 'hard-grammar' else []})
    return records


def inventory():
    records = []
    for kind,name in [('intl','International'),('us','US')]:
        filename = f'March Exam {name} @DSATuz.pdf' if kind=='intl' else 'March exam US @DSATuz.pdf'
        rows=segment_march(filename, 'march-'+kind)
        print(filename,len(rows), 'keys',sum(bool(r['answers']) for r in rows),flush=True)
        records.extend(rows)
    for number in range(1,5):
        filename=f'November Version {number} @DSATuz.pdf'
        rows=segment_november(filename,f'november-{number}')
        print(filename,len(rows),'keys',sum(bool(r['answers']) for r in rows),flush=True)
        records.extend(rows)
    for number in (1,2):
        filename=f'HARDEST MATH QUESTIONS part {number} @DSATuz.pdf'
        rows=segment_hard_math(filename,f'hard-math-part-{number}')
        print(filename,len(rows),'keys',sum(bool(r['answers']) for r in rows),flush=True)
        records.extend(rows)
    records.extend(segment_scans())
    (CACHE/'segments.json').write_text(json.dumps(records,ensure_ascii=False),encoding='utf-8')
    print('TOTAL',len(records),'GROUPS',dict(Counter(r['group'] for r in records)),flush=True)
    return records
