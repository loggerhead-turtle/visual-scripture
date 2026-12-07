// Verse commentary, format 2: notes only where they add something.
//
// data/commentary/<slug>/<c>.json is either the legacy array (one { n, f }
// per verse — a plain-language note under every verse) or:
//   { "fmt": 2,
//     "ch": [note, …],              notes on the chapter as a whole
//     "v":  [entry | null, …] }     one per verse
//   entry = { "x": [note, …], "f": [footnote, …] }      (either may be absent)
//   note  = { "k": kind, "t": text, "at"?: exact phrase in the verse,
//             "s"?: [{ "t": title, "by": "Author, Venue (year)", "u"?: url }] }
// Text is plain: *asterisks* are italics, and scripture references written in
// full ("Alma 36:22", "Isaiah 6:1–8") become reader links.
//
// This module draws those notes (the reader lays them out under their verse),
// underlines the phrase a note hangs on, and runs the "Notes" filter.
import { esc } from './data.js';
import { findRefs, refHref } from './refs.js';
import { commUi } from './reader-comm.js';

export const KINDS = ['lang', 'lit', 'hist', 'xref', 'sch'];
const isKind = k => KINDS.includes(k);

// either file format -> { fmt, ch: [notes], v: [per-verse entries] } (null: nothing written)
export function normalizeCommentary(raw) {
  if (Array.isArray(raw)) return { fmt: 1, ch: [], v: raw };
  if (raw && typeof raw === 'object' && raw.fmt === 2 && Array.isArray(raw.v)) {
    const notes = a => (Array.isArray(a) ? a.filter(n => n && isKind(n.k) && typeof n.t === 'string' && n.t.trim()) : []);
    return {
      fmt: 2,
      ch: notes(raw.ch),
      v: raw.v.map(e => {
        if (!e || typeof e !== 'object') return null;
        const x = notes(e.x);
        return { ...(x.length ? { x } : {}), ...(Array.isArray(e.f) && e.f.length ? { f: e.f } : {}) };
      }),
    };
  }
  return null;
}

// small line icons, one per kind (inline SVG: the CSP allows no icon fonts or remote images)
const ICON = {
  // a speech bubble: what the words say
  lang: '<path d="M2.5 3h11v7.5h-6.2l-3.3 2.7v-2.7h-1.5z"/><path d="M5.5 6.75h5"/>',
  // staggered lines of verse
  lit: '<path d="M2.5 4h8M5 8h8.5M2.5 12h6.5"/>',
  // an hourglass
  hist: '<path d="M4 2.5h8M4 13.5h8M5 2.5c0 3 3 3.3 3 5.5s-3 2.5-3 5.5M11 2.5c0 3-3 3.3-3 5.5s3 2.5 3 5.5"/>',
  // two voices answering each other
  xref: '<path d="M2.5 5.5h10M10 3l2.5 2.5-2.5 2.5M13.5 10.5h-10M6 8l-2.5 2.5 2.5 2.5"/>',
  // an open book
  sch: '<path d="M8 4.3c-1.5-1-3.5-1.3-5.5-1.1v8.8c2-.2 4 .1 5.5 1.1 1.5-1 3.5-1.3 5.5-1.1v-8.8c-2-.2-4 .1-5.5 1.1zM8 4.3v8.8"/>',
};
const icon = k => `<svg class="nk-ico" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${ICON[k] || ''}</svg>`;

const kindLabel = (k, lang) => (commUi(lang).kinds || commUi('en').kinds)[k] || k;

// ---- note text: *italics* and linked scripture references ----
// ctx = { slug, c }: "v. 20" and "vv. 1–3" point into the chapter being read
function linkRefs(str, ctx) {
  const hits = findRefs(str).map(r => ({ start: r.start, end: r.end, href: refHref(r) }));
  if (ctx) {
    const re = /\b(?:[Vv]v?\.|[Vv]erses?)[  ](\d{1,3})(?:[–-]\d{1,3})?/g;
    let m;
    while ((m = re.exec(str))) {
      if (hits.some(h => m.index < h.end && m.index + m[0].length > h.start)) continue;
      hits.push({ start: m.index, end: m.index + m[0].length, href: `#/read/${ctx.slug}/${ctx.c}?v=${+m[1]}` });
    }
    hits.sort((a, b) => a.start - b.start);
  }
  let out = '', at = 0;
  for (const h of hits) {
    if (!h.href || h.start < at) continue;
    out += esc(str.slice(at, h.start)) + `<a class="note-ref" href="${esc(h.href)}">${esc(str.slice(h.start, h.end))}</a>`;
    at = h.end;
  }
  return out + esc(str.slice(at));
}
export function richText(str, ctx) {
  return String(str || '').split(/\*([^*\n]+)\*/).map((part, i) => (i % 2 ? `<em>${linkRefs(part, ctx)}</em>` : linkRefs(part, ctx))).join('');
}

// only http(s) links are ever written into an href
function safeUrl(u) {
  try { const x = new URL(String(u)); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null; } catch (e) { return null; }
}
function sourcesHtml(list) {
  const items = (Array.isArray(list) ? list : []).filter(s => s && (s.t || s.by)).map(s => {
    const url = s.u ? safeUrl(s.u) : null;
    const title = s.t ? (url
      ? `<a class="note-src-t" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${richText(s.t)}<span class="note-ext" aria-hidden="true">↗</span><span class="sr-only"> (opens in a new tab)</span></a>`
      : `<cite class="note-src-t">${richText(s.t)}</cite>`) : '';
    return `<li class="note-src-i">${title}${s.t && s.by ? '<span class="note-src-sep">, </span>' : ''}${s.by ? `<span class="note-src-by">${esc(s.by)}</span>` : ''}</li>`;
  });
  return items.length ? `<ul class="note-src" lang="en">${items.join('')}</ul>` : '';
}

// one note. n = a merged note from commView: { k, t, tl (its language), at?, s? }
function noteHtml(n, i, ctx) {
  const lang = n.tl || 'en';
  return `<div class="vnote k-${n.k}" data-k="${n.k}" data-n="${i}" lang="${esc(lang)}">
    <div class="vnote-head"><span class="vnote-kind">${icon(n.k)}${esc(kindLabel(n.k, lang))}</span>${n.at ? `<q class="vnote-at" lang="en">${esc(n.at)}</q>` : ''}</div>
    <p class="vnote-t">${richText(n.t, ctx)}</p>
    ${sourcesHtml(n.s)}
  </div>`;
}

// the notes under one verse ('' when it has none)
export function verseNotesHtml(entry, v, ctx) {
  const x = entry && entry.x;
  if (!x || !x.length) return '';
  return `<div class="vnotes" data-v="${v}" role="note" aria-label="Notes on verse ${v}">${x.map((n, i) => noteHtml(n, i, ctx)).join('')}</div>`;
}

// the chapter's own notes, shown once between the heading and the first verse
export function chapterNotesHtml(ch, lang, cw, ctx) {
  if (!ch || !ch.length) return '';
  const ui = commUi(lang);
  const label = lang === 'en' || !ui.across ? `Across this ${cw.toLowerCase()}` : ui.across;
  return `<section class="chnotes" id="chnotes" aria-label="${esc(label)}">
    <h3 class="chnotes-k" lang="${esc(ui.across ? lang : 'en')}">${esc(label)}</h3>
    ${ch.map((n, i) => noteHtml(n, i, ctx)).join('')}
  </section>`;
}

// ---- the phrase a note hangs on ----
// Underlines the first occurrence of each note's "at" phrase in its verse.
// Done on the rendered verse (not while building its HTML) so name links and
// footnote letters inside the phrase stay exactly as they are: every piece of
// text the phrase covers gets its own <span class="vat">.
const SKIP = '.vnum, .fn, .vflags';
export function markPhrases(versesEl, entries) {
  versesEl.querySelectorAll('.vrow').forEach(row => {
    const entry = entries && entries[+row.dataset.v - 1];
    const p = row.querySelector('.verse');
    if (!p || !entry || !entry.x) return;
    entry.x.forEach((n, i) => { if (n.at) wrapPhrase(p, n.at, n.k, i); });
  });
}
function wrapPhrase(p, phrase, k, i) {
  const nodes = [];
  const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  let text = '';
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement.closest(SKIP)) continue;
    nodes.push({ node, start: text.length });
    text += node.nodeValue;
  }
  const from = text.indexOf(phrase);
  if (from < 0) return;
  const to = from + phrase.length;
  for (const { node, start } of nodes) {
    const a = Math.max(from, start), b = Math.min(to, start + node.nodeValue.length);
    if (a >= b) continue;
    let target = node;
    if (a > start) target = target.splitText(a - start);
    if (b - a < target.nodeValue.length) target.splitText(b - a);
    const span = document.createElement('span');
    span.className = `vat k-${k}`;
    span.dataset.n = i;
    target.parentNode.insertBefore(span, target);
    span.appendChild(target);
  }
}

// pointing at (or tabbing into) a note lights its phrase, and the other way round
export function setupPhraseLinks(versesEl) {
  const light = (row, n, on) => {
    row.querySelectorAll(`.vat[data-n="${n}"], .vnotes > .vnote[data-n="${n}"]`).forEach(x => x.classList.toggle('lit', on));
  };
  const handler = on => e => {
    const hit = e.target.closest && e.target.closest('.vat, .vnotes > .vnote');
    const row = hit && hit.closest('.vrow');
    if (row) light(row, hit.dataset.n, on);
  };
  versesEl.addEventListener('pointerover', handler(true));
  versesEl.addEventListener('pointerout', handler(false));
  versesEl.addEventListener('focusin', handler(true));
  versesEl.addEventListener('focusout', handler(false));
}

// ---- the "Notes" filter: one switch per kind of note in this chapter ----
const FILTER_KEY = 'vs:notekinds'; // the kinds switched off, e.g. "hist,sch"
function hiddenKinds() {
  try { return new Set(String(localStorage.getItem(FILTER_KEY) || '').split(',').filter(isKind)); } catch (e) { return new Set(); }
}
function storeHidden(set) {
  try { localStorage.setItem(FILTER_KEY, [...set].join(',')); } catch (e) { /* private mode etc. */ }
}

export function countKinds(model) {
  const counts = {};
  if (!model || model.fmt !== 2) return counts;
  const add = n => { counts[n.k] = (counts[n.k] || 0) + 1; };
  model.ch.forEach(add);
  model.v.forEach(e => e && e.x && e.x.forEach(add));
  return counts;
}

const chipsHtml = (counts, lang) => KINDS.filter(k => counts[k]).map(k =>
  `<button type="button" class="nk-chip k-${k}" data-k="${k}" aria-pressed="true">${icon(k)}<span class="nk-name">${esc(kindLabel(k, lang))}</span><span class="nk-n" aria-hidden="true">${counts[k]}</span></button>`).join('');

export function noteFilterHtml(counts, lang) {
  if (!KINDS.some(k => counts[k])) return '';
  const ui = commUi(lang);
  return `<div class="nk-ctl" id="note-filter" role="group" aria-label="Kinds of notes to show" lang="${esc(ui.notes ? lang : 'en')}">
    <span class="nk-label" aria-hidden="true">${esc(ui.notes || 'Notes')}</span>${chipsHtml(counts, lang)}
  </div>`;
}

// scope = the element whose classes hide a kind (nk-off-<kind>) — the article,
// so the chapter notes above the verses follow the filter too.
// returns { relabel(lang) } for a change of commentary language
export function setupNoteFilter(el, scope, counts, onChange) {
  const ctl = el.querySelector('#note-filter');
  if (!ctl || !scope) return null;
  const hidden = hiddenKinds();
  const paint = () => {
    KINDS.forEach(k => scope.classList.toggle(`nk-off-${k}`, hidden.has(k)));
    // the chapter-notes box goes too when every note in it is switched off
    scope.querySelectorAll('.chnotes').forEach(box => {
      box.hidden = ![...box.querySelectorAll('.vnote')].some(n => !hidden.has(n.dataset.k));
    });
    ctl.querySelectorAll('.nk-chip').forEach(b => {
      const on = !hidden.has(b.dataset.k);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.title = `${on ? 'Hide' : 'Show'} the ${b.querySelector('.nk-name').textContent} notes`;
    });
  };
  paint();
  ctl.addEventListener('click', e => {
    const b = e.target.closest('.nk-chip');
    if (!b) return;
    const k = b.dataset.k;
    if (hidden.has(k)) hidden.delete(k); else hidden.add(k);
    storeHidden(hidden);
    paint();
    if (onChange) onChange();
  });
  return {
    relabel(lang) {
      const ui = commUi(lang);
      ctl.setAttribute('lang', ui.notes ? lang : 'en');
      ctl.querySelector('.nk-label').textContent = ui.notes || 'Notes';
      ctl.querySelectorAll('.nk-chip').forEach(b => { b.querySelector('.nk-name').textContent = kindLabel(b.dataset.k, lang); });
      paint();
    },
  };
}
