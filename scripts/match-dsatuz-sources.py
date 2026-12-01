"""Find review candidates; a fuzzy match is never an automatic answer-key change."""
from collections import Counter, defaultdict
import difflib
import json
from pathlib import Path
import re
import sys
import unicodedata

from lib.sat_questionbank import plain, unified

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / 'tmp/sat-dsatuz'


def words(value):
    text = unicodedata.normalize('NFKC', value).lower()
    return re.findall(r'[a-z]{3,}|\d+(?:\.\d+)?', text)


def match_sources():
    candidates = {}
    for question in json.loads((CACHE / 'existing-catalog.json').read_text(encoding='utf-8')):
        key = question.get('sourceQuestionId') or 'existing-' + str(len(candidates))
        candidates[key] = {'id': key, 'prompt': question['prompt'], 'question': question}
    for path in (CACHE / 'official').glob('*.json'):
        try:
            raw = unified(json.loads(path.read_text(encoding='utf-8')), path.stem)
            if not raw.get('stem') or not raw.get('rationale'):
                continue
            candidates[path.stem] = {'id': path.stem, 'prompt': plain(raw.get('stimulus', '') + '\n' + raw['stem']), 'official': path.stem}
        except (KeyError, ValueError, TypeError):
            continue
    corpus = list(candidates.values())
    index = defaultdict(set)
    for number, candidate in enumerate(corpus):
        candidate['tokens'] = Counter(words(candidate['prompt']))
        for token in candidate['tokens']:
            index[token].add(number)
    segments = json.loads((CACHE / 'segments.json').read_text(encoding='utf-8'))
    results = []
    for n, record in enumerate(segments):
        text = record['text']
        # Keep passage/stem only, so distractors cannot create false content matches.
        stem = re.split(r'(?m)^A(?:[.)]\s|\s*$)', text)[0]
        query = Counter(words(stem))
        shortlist = Counter()
        for token in sorted((token for token in query if index[token]), key=lambda token: len(index[token]))[:30]:
            if len(index[token]) < 500:
                for item in index[token]:
                    shortlist[item] += 1
        ranked = []
        for item, _ in shortlist.most_common(14):
            candidate = corpus[item]
            overlap = sum((query & candidate['tokens']).values())
            precision = overlap / max(1, sum(candidate['tokens'].values()))
            recall = overlap / max(1, sum(query.values()))
            score = 2 * precision * recall / max(.001, precision + recall)
            ranked.append((score, candidate['id']))
        ranked.sort(reverse=True)
        results.append({'sourceId': record['sourceId'], 'matches': [{'id': key, 'score': round(score, 4)} for score,key in ranked[:3]]})
        if n % 250 == 0:
            print('Matched candidates', n, '/', len(segments), flush=True)
    (CACHE / 'match-candidates.json').write_text(json.dumps(results), encoding='utf-8')
    counts = Counter()
    by_id = {r['sourceId']: r for r in segments}
    for result in results:
        score = result['matches'][0]['score'] if result['matches'] else 0
        bucket = '>=.97' if score >= .97 else '>=.9' if score >= .9 else '>=.8' if score >= .8 else '<.8'
        counts[(by_id[result['sourceId']]['group'],bucket)] += 1
    print('\n'.join(f'{key}: {count}' for key,count in sorted(counts.items())), flush=True)


if __name__ == '__main__':
    match_sources()
