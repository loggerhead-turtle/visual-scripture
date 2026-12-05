// Second languages for the side-by-side reader.
//
// Bible text comes from public-domain editions imported by
// scripts/import-usfm.mjs into data/text-<code>/<slug>.json (same shape as
// data/text/, verse N lines up with English verse N). The Church's own
// translations of the Book of Mormon, Doctrine and Covenants and Pearl of
// Great Price are copyrighted, so for those the second pane links to the same
// chapter on churchofjesuschrist.org in that language — unless an edition
// for that book has been added to data/lang/<code>.json (e.g. a clearly
// labelled study translation), in which case it is shown like the Bible.
import { bookBySlug, volumeOf } from './data.js';

export const LANGS = [
  { code: 'es', name: 'Spanish', native: 'Español', church: 'spa' },
  { code: 'pt', name: 'Portuguese', native: 'Português', church: 'por' },
  { code: 'fr', name: 'French', native: 'Français', church: 'fra' },
];
export const langByCode = code => LANGS.find(l => l.code === code) || null;

// book names for the volumes without a public-domain text in these languages
const NAMES = {
  es: {
    '1-nephi': '1 Nefi', '2-nephi': '2 Nefi', jacob: 'Jacob', enos: 'Enós', jarom: 'Jarom', omni: 'Omni',
    'words-of-mormon': 'Palabras de Mormón', mosiah: 'Mosíah', alma: 'Alma', helaman: 'Helamán', '3-nephi': '3 Nefi',
    '4-nephi': '4 Nefi', mormon: 'Mormón', ether: 'Éter', moroni: 'Moroni', dc: 'Doctrina y Convenios',
    moses: 'Moisés', abraham: 'Abraham', 'js-matthew': 'José Smith—Mateo', 'js-history': 'José Smith—Historia',
    'articles-of-faith': 'Los Artículos de Fe',
  },
  pt: {
    '1-nephi': '1 Néfi', '2-nephi': '2 Néfi', jacob: 'Jacó', enos: 'Enos', jarom: 'Jarom', omni: 'Ômni',
    'words-of-mormon': 'Palavras de Mórmon', mosiah: 'Mosias', alma: 'Alma', helaman: 'Helamã', '3-nephi': '3 Néfi',
    '4-nephi': '4 Néfi', mormon: 'Mórmon', ether: 'Éter', moroni: 'Morôni', dc: 'Doutrina e Convênios',
    moses: 'Moisés', abraham: 'Abraão', 'js-matthew': 'Joseph Smith—Mateus', 'js-history': 'Joseph Smith—História',
    'articles-of-faith': 'Regras de Fé',
  },
  fr: {
    '1-nephi': '1 Néphi', '2-nephi': '2 Néphi', jacob: 'Jacob', enos: 'Énos', jarom: 'Jarom', omni: 'Omni',
    'words-of-mormon': 'Paroles de Mormon', mosiah: 'Mosiah', alma: 'Alma', helaman: 'Hélaman', '3-nephi': '3 Néphi',
    '4-nephi': '4 Néphi', mormon: 'Mormon', ether: 'Éther', moroni: 'Moroni', dc: 'Doctrine et Alliances',
    moses: 'Moïse', abraham: 'Abraham', 'js-matthew': 'Joseph Smith, Matthieu', 'js-history': 'Joseph Smith, Histoire',
    'articles-of-faith': 'Articles de foi',
  },
};

// churchofjesuschrist.org/study/scriptures/<path>/<chapter>?lang=<church code>
const CHURCH_PATH = {
  '1-nephi': 'bofm/1-ne', '2-nephi': 'bofm/2-ne', jacob: 'bofm/jacob', enos: 'bofm/enos', jarom: 'bofm/jarom',
  omni: 'bofm/omni', 'words-of-mormon': 'bofm/w-of-m', mosiah: 'bofm/mosiah', alma: 'bofm/alma', helaman: 'bofm/hel',
  '3-nephi': 'bofm/3-ne', '4-nephi': 'bofm/4-ne', mormon: 'bofm/morm', ether: 'bofm/ether', moroni: 'bofm/moro',
  dc: 'dc-testament/dc', moses: 'pgp/moses', abraham: 'pgp/abr', 'js-matthew': 'pgp/js-m', 'js-history': 'pgp/js-h',
  'articles-of-faith': 'pgp/a-of-f',
};

export function churchUrl(code, slug, c) {
  const l = langByCode(code), p = CHURCH_PATH[slug];
  return l && p && Number.isInteger(c) ? `https://www.churchofjesuschrist.org/study/scriptures/${p}/${c}?lang=${l.church}` : null;
}

const manifests = new Map();
export function loadLangManifest(code) {
  if (!langByCode(code)) return Promise.resolve(null);
  if (!manifests.has(code)) manifests.set(code, fetch(`data/lang/${code}.json`).then(r => r.ok ? r.json() : null).catch(() => null));
  return manifests.get(code);
}

// What the second pane can show for a book:
//   { kind: 'text', name, edition, licence, url, note }  — load data/text-<code>/<slug>.json
//   { kind: 'link', name, href }                          — link out to the Church's edition
//   null                                                  — language unknown
export async function secondEdition(code, slug, c) {
  const man = await loadLangManifest(code);
  if (!man || !bookBySlug[slug]) return null;
  const b = man.books && man.books[slug];
  if (b) {
    const ed = (man.editions || {})[b.edition] || {};
    const notes = {};
    for (const [k, t] of Object.entries(man.verseNotes || {})) {
      const m = k.match(/^([a-z0-9-]+):(\d+:\d+)$/);
      if (m && m[1] === slug) notes[m[2]] = t;
    }
    return { kind: 'text', name: b.name, edition: b.edition, licence: ed.licence || '', url: ed.url || null, note: ed.note || '', unofficial: !!ed.unofficial, notes };
  }
  return { kind: 'link', name: (NAMES[code] || {})[slug] || bookBySlug[slug].name, href: churchUrl(code, slug, c), volume: volumeOf(slug).id };
}

export const loadTextLang = (code, slug) => langByCode(code) && bookBySlug[slug]
  ? fetch(`data/text-${code}/${slug}.json`).then(r => r.ok ? r.json() : null).catch(() => null)
  : Promise.resolve(null);
