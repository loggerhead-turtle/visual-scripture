#!/usr/bin/env python3
"""Flags verses of a study translation that are too close to a published translation.

    python3 -I scripts/check-similarity.py <candidate.json> <published-dir> [--out report.json]
        [--ratio 0.90] [--min-chars 80] [--run 12]

<candidate.json>  the study translation: {"chapters": [[verse, ...], ...]} (data/text-<lang>/ shape)
<published-dir>   the published chapters as saved HTML pages, c1.html, c2.html, ... (kept
                  locally for the comparison only; never committed)

A verse is flagged when either
  * it is long (at least --min-chars letters) and its character similarity to the
    published verse is at least --ratio, or
  * it shares a run of at least --run consecutive words with the published verse.
Short, formulaic verses ("Y aconteció que ...") converge in any literal translation and
are not flagged. The report lists scores only, never the published text, and is kept in
data/lang/checks/ as the record of the check.
"""
import argparse, html, json, re, sys
from difflib import SequenceMatcher
from pathlib import Path


def published_verses(page):
    out = {}
    for m in re.finditer(r'<p class="verse(?: [^"]*)?"[^>]*\bid="p(\d+)"[^>]*>(.*?)</p>', page, re.S):
        s = re.sub(r'<span class="verse-number">.*?</span>', '', m.group(2), flags=re.S)
        s = re.sub(r'<sup[^>]*>.*?</sup>', '', s, flags=re.S)
        out[int(m.group(1))] = ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', s)).split())
    return [out.get(i, '') for i in range(1, max(out, default=0) + 1)]


def norm(s):
    return ' '.join(re.sub(r'[^\w\s]', ' ', s.lower()).split())


def longest_run(a, b):
    a, b = a.split(), b.split()
    m = SequenceMatcher(None, a, b, autojunk=False).find_longest_match(0, len(a), 0, len(b))
    return m.size


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('candidate')
    ap.add_argument('published')
    ap.add_argument('--out')
    ap.add_argument('--ratio', type=float, default=0.90)
    ap.add_argument('--min-chars', type=int, default=80)
    ap.add_argument('--run', type=int, default=12)
    o = ap.parse_args()

    data = json.loads(Path(o.candidate).read_text())
    chapters = data['chapters'] if isinstance(data, dict) else data
    rows, flagged, total = [], [], 0
    for ci, ours in enumerate(chapters, 1):
        page = Path(o.published) / f'c{ci}.html'
        if not page.exists():
            print(f'missing {page}', file=sys.stderr)
            sys.exit(1)
        theirs = published_verses(page.read_text())
        if len(theirs) != len(ours):
            print(f'chapter {ci}: {len(ours)} verses vs {len(theirs)} published', file=sys.stderr)
        n_close = 0
        for vi, (a, b) in enumerate(zip(ours, theirs), 1):
            na, nb = norm(a), norm(b)
            if not na:
                continue
            total += 1
            r = SequenceMatcher(None, na, nb, autojunk=False).ratio()
            run = longest_run(na, nb)
            if r >= 0.85:
                n_close += 1
            if (r >= o.ratio and len(na) >= o.min_chars) or run >= o.run:
                flagged.append({'ref': f'{ci}:{vi}', 'ratio': round(r, 3), 'run': run, 'chars': len(na)})
        rows.append({'chapter': ci, 'verses': len(ours), 'over_0_85': n_close})

    report = {
        'criteria': {'ratio': o.ratio, 'min_chars': o.min_chars, 'run_words': o.run},
        'verses': total,
        'flagged': flagged,
        'chapters': rows,
    }
    if o.out:
        Path(o.out).write_text(json.dumps(report, ensure_ascii=False, indent=1) + '\n')
    print(f'{total} verses, {len(flagged)} flagged')
    for f in flagged:
        print(f"  {f['ref']:>6}  ratio {f['ratio']:.2f}  run {f['run']:>2}  {f['chars']} chars")


if __name__ == '__main__':
    main()
