// Imports a public-domain Bible in USFM (as published by eBible.org) into the
// site's verse format, as a second-language edition for the side-by-side reader.
//
//   node scripts/import-usfm.mjs <lang> <usfm-dir> "<edition name>" "<licence>" [source-url] [--kjv-recut]
//
// Writes data/text-<lang>/<slug>.json ({ book, slug, chapters: [[verse, ...], ...] },
// the same shape as data/text/) and merges the edition into data/lang/<lang>.json.
// Chapters and verses are numbered as in the source; a verse the source lacks is
// an empty string, so verse N always lines up with English verse N. Chapters
// whose verse count differs from the English are listed in the manifest
// (`mismatch`) so the reader can say so.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'fs';
import { join } from 'path';
import { BOOKS, volumeOf } from '../js/data.js';

const args = process.argv.slice(2);
const KJV_RECUT = args.includes('--kjv-recut');
const [lang, dir, edition, licence, url] = args.filter(a => a !== '--kjv-recut');
const recut = [];
if (!/^[a-z]{2}$/.test(lang || '') || !dir || !edition) {
  console.error('usage: node scripts/import-usfm.mjs <lang> <usfm-dir> "<edition>" "<licence>" [url]');
  process.exit(1);
}
const root = new URL('../', import.meta.url);
const counts = JSON.parse(readFileSync(new URL('data/versecounts.json', root)));

const CODES = {
  GEN: 'genesis', EXO: 'exodus', LEV: 'leviticus', NUM: 'numbers', DEU: 'deuteronomy', JOS: 'joshua', JDG: 'judges', RUT: 'ruth',
  '1SA': '1-samuel', '2SA': '2-samuel', '1KI': '1-kings', '2KI': '2-kings', '1CH': '1-chronicles', '2CH': '2-chronicles', EZR: 'ezra',
  NEH: 'nehemiah', EST: 'esther', JOB: 'job', PSA: 'psalms', PRO: 'proverbs', ECC: 'ecclesiastes', SNG: 'song-of-solomon', ISA: 'isaiah',
  JER: 'jeremiah', LAM: 'lamentations', EZK: 'ezekiel', DAN: 'daniel', HOS: 'hosea', JOL: 'joel', AMO: 'amos', OBA: 'obadiah', JON: 'jonah',
  MIC: 'micah', NAM: 'nahum', HAB: 'habakkuk', ZEP: 'zephaniah', HAG: 'haggai', ZEC: 'zechariah', MAL: 'malachi',
  MAT: 'matthew', MRK: 'mark', LUK: 'luke', JHN: 'john', ACT: 'acts', ROM: 'romans', '1CO': '1-corinthians', '2CO': '2-corinthians',
  GAL: 'galatians', EPH: 'ephesians', PHP: 'philippians', COL: 'colossians', '1TH': '1-thessalonians', '2TH': '2-thessalonians',
  '1TI': '1-timothy', '2TI': '2-timothy', TIT: 'titus', PHM: 'philemon', HEB: 'hebrews', JAS: 'james', '1PE': '1-peter', '2PE': '2-peter',
  '1JN': '1-john', '2JN': '2-john', '3JN': '3-john', JUD: 'jude', REV: 'revelation',
};

// verse text without footnotes, cross references, Strong's numbers or markup
function clean(s) {
  return s
    .replace(/\\f\s.*?\\f\*/g, '').replace(/\\fe\s.*?\\fe\*/g, '').replace(/\\x\s.*?\\x\*/g, '')
    .replace(/\\\+?w\s+([^|\\]*?)(\|[^\\]*?)?\\\+?w\*/g, '$1')
    .replace(/\\\+?[a-z]+[0-9]*\*?/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?»)])/g, '$1')
    .trim();
}

const outDir = new URL(`data/text-${lang}/`, root);
mkdirSync(outDir, { recursive: true });
const books = {};
const mismatch = [];
let verses = 0;
for (const f of readdirSync(dir).filter(f => f.endsWith('.usfm')).sort()) {
  const src = readFileSync(join(dir, f), 'utf8');
  const code = (src.match(/^\\id\s+(\S+)/m) || [])[1];
  const slug = CODES[code];
  if (!slug || !counts[slug]) continue; // deuterocanon, front matter
  const name = ((src.match(/^\\h\s+(.+)$/m) || src.match(/^\\toc2\s+(.+)$/m) || [])[1] || slug).trim();
  const chapters = [];
  let c = 0, v = 0;
  for (const line of src.split(/\r?\n/)) {
    const cm = line.match(/^\\c\s+(\d+)/);
    if (cm) { c = +cm[1]; v = 0; chapters[c - 1] = chapters[c - 1] || []; continue; }
    if (!c) continue;
    const vm = line.match(/^\\v\s+(\d+)(?:-(\d+))?\s*(.*)$/);
    if (vm) {
      v = +vm[1];
      chapters[c - 1][v - 1] = clean(vm[3]);
      if (vm[2]) for (let k = v + 1; k <= +vm[2]; k++) chapters[c - 1][k - 1] = ''; // bridged verses
      continue;
    }
    // continuation lines (poetry, paragraphs) belong to the current verse;
    // Psalm titles (\d) before verse 1 are kept as their own line
    if (v && /^\\(q\d?|p|m|pi\d?|li\d?|nb|pc|qc|qr)?\s*\S/.test(line) && !/^\\(s\d?|r|ms\d?|mr|d|cl|b)\b/.test(line)) {
      const t = clean(line);
      if (t) chapters[c - 1][v - 1] = (chapters[c - 1][v - 1] + ' ' + t).trim();
    }
  }
  // some editions print the closing doxology (Romans 16:25-27) after 14:23
  // (the source may leave 16:25 as an empty, footnote-only verse)
  if (slug === 'romans' && (chapters[13] || []).length === 26 && (chapters[15] || []).length <= 25 && !chapters[15][24]) {
    chapters[15] = chapters[15].slice(0, 24).concat(chapters[13].splice(23, 3));
  }
  // Editions numbered like the Hebrew Bible (e.g. Louis Segond): Psalm titles are
  // verse 1 (or 1–2) and some chapter breaks fall elsewhere. Map onto the KJV:
  // drop Psalm-title verses (the English text has no titles), and where a book has
  // the same number of verses overall, re-cut its verses by the KJV chapter lengths.
  if (KJV_RECUT) {
    if (slug === 'psalms') {
      chapters.forEach((ch, i) => {
        const extra = (ch || []).length - (counts[slug][i] || 0);
        if (extra > 0 && extra <= 2) chapters[i] = ch.slice(extra);
      });
    }
    const flat = chapters.flatMap(ch => ch || []);
    const want = counts[slug].reduce((a, n) => a + n, 0);
    const differs = counts[slug].some((n, i) => (chapters[i] || []).length !== n);
    if (differs && flat.length === want && slug !== 'psalms') {
      let k = 0;
      counts[slug].forEach((n, i) => { chapters[i] = flat.slice(k, k + n); k += n; });
      recut.push(slug);
    }
  }
  const out = counts[slug].map((n, i) => {
    const ch = chapters[i] || [];
    if (ch.filter(x => x !== undefined).length !== n) mismatch.push(`${slug}:${i + 1}`);
    return Array.from({ length: n }, (_, k) => ch[k] || '');
  });
  verses += out.reduce((a, ch) => a + ch.filter(Boolean).length, 0);
  writeFileSync(new URL(`${slug}.json`, outDir), JSON.stringify({ book: name, slug, chapters: out }));
  books[slug] = { name, edition };
}

const manPath = new URL(`data/lang/${lang}.json`, root);
mkdirSync(new URL('data/lang/', root), { recursive: true });
const man = existsSync(manPath) ? JSON.parse(readFileSync(manPath)) : { code: lang, books: {}, editions: {} };
man.editions[edition] = { licence, url: url || null, volumes: [...new Set(Object.keys(books).map(s => volumeOf(s).id))] };
Object.assign(man.books, books);
man.mismatch = [...new Set([...(man.mismatch || []).filter(k => !books[k.split(':')[0]]), ...mismatch])].sort();
writeFileSync(manPath, JSON.stringify(man, null, 1));
console.log(`${lang}: ${Object.keys(books).length} books, ${verses} verses; ${mismatch.length} chapters whose verse count differs from the English`);
if (recut.length) console.log('  re-cut to KJV chapter lengths: ' + recut.join(' '));
if (mismatch.length) console.log('  ' + mismatch.slice(0, 80).join(' '));
