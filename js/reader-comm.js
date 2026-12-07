// The language of Visual Scripture's own commentary in the reader.
//
// The site's study material — the note under each verse, the glosses in the
// lettered footnotes, the chapter title and synopsis, and the "Now speaking"
// segment notes — is written in English and translated into the languages in
// js/langs.js:
//   data/commentary-<lang>/<slug>/<c>.json   same shape as data/commentary/;
//                                            n and g translated, w (the
//                                            English word a note hangs on)
//                                            and r (references) unchanged.
//                                            Format 2 ({ fmt: 2, ch, v }, see
//                                            js/notes.js): the "t" of each
//                                            note in ch and in a verse's x is
//                                            translated, matched to the
//                                            English note by position; kinds,
//                                            "at" phrases and sources stay
//                                            with the English file
//   data/meta-<lang>/<slug>.json             { chapters: { "<c>": { title,
//                                            synopsis, notes: [one per
//                                            English segment, in order] } } }
// Any file, chapter or field may be missing: every item falls back to the
// English on its own, and carries the language it ended up in so the reader
// can set lang attributes.
//
// The choice ("Commentary in  English · Español · …") is separate from the
// side-by-side scripture, so the notes can be read in Spanish with or without
// the Spanish text. It is remembered in localStorage (vs.commlang); until the
// reader makes one, the commentary follows the side-by-side language, and
// picking a side-by-side language brings the commentary along.
import { esc } from './data.js';
import { LANGS, langByCode } from './langs.js';

const KEY = 'vs.commlang';
const valid = code => (code === 'en' || langByCode(code) ? code : null);

function storedCommLang() {
  try { return valid(localStorage.getItem(KEY)); } catch (e) { return null; }
}
export function storeCommLang(code) {
  try { if (valid(code)) localStorage.setItem(KEY, code); } catch (e) { /* private mode etc. */ }
}
// the reader's own choice; else the side-by-side language; else English
export const initialCommLang = lang2 => storedCommLang() || valid(lang2) || 'en';

// ---- loading (never rejects; a missing file is simply "not translated yet") ----
const cache = new Map();
function get(url) {
  if (!cache.has(url)) cache.set(url, fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null));
  return cache.get(url);
}
const chaptersOf = m => (m && m.chapters && typeof m.chapters === 'object' ? m.chapters : null);
async function metaChapter(code, slug, c) {
  let chapters = chaptersOf(await get(`data/meta-${code}/${slug}.json`));
  if (!chapters && slug === 'dc') {
    // the English D&C meta is split in two files; accept the same split here
    const [a, b] = await Promise.all([get(`data/meta-${code}/dc-1.json`), get(`data/meta-${code}/dc-2.json`)]);
    const ca = chaptersOf(a), cb = chaptersOf(b);
    if (ca || cb) chapters = Array.isArray(ca) || Array.isArray(cb) ? [].concat(ca || [], cb || []) : { ...ca, ...cb };
  }
  if (!chapters) return null;
  const ch = Array.isArray(chapters) ? (chapters.find(x => x && x.c === c) || null) : chapters[String(c)];
  return ch && typeof ch === 'object' ? ch : null;
}
// { comm: [per verse] | null, ch: [chapter notes] | null, meta: { title, synopsis, notes } | null } for one chapter
export async function loadCommTranslation(code, slug, c) {
  if (!langByCode(code)) return null;
  try {
    const [comm, meta] = await Promise.all([get(`data/commentary-${code}/${slug}/${c}.json`), metaChapter(code, slug, c)]);
    const fmt2 = comm && !Array.isArray(comm) && comm.fmt === 2;
    return {
      comm: Array.isArray(comm) ? comm : (fmt2 && Array.isArray(comm.v) ? comm.v : null),
      ch: fmt2 && Array.isArray(comm.ch) ? comm.ch : null,
      meta,
    };
  } catch (e) {
    return null;
  }
}

const text = v => (typeof v === 'string' && v.trim() ? v : null);

// What the reader shows for one chapter in one commentary language: the
// English material with every translated piece swapped in.
//   notes[i]   = English entry + { n, nl }   and  f[j] + { g, gl }
//                and, in format 2, x[j] + { t, tl }
//   ch[j]      = English chapter note + { t, tl }   (format 2; chEn is its "ch")
//   title / synopsis = { t, lang }
//   segments[i] = English segment + { note, noteLang }
//   state: 'all' | 'some' | 'none' — how much of it is in the language asked for
export function commView(code, notesEn, cm, tr, chEn) {
  const lang = code !== 'en' && langByCode(code) ? code : 'en';
  const want = lang !== 'en';
  let total = 0, done = 0;
  const pick = (t, en) => {
    if (text(en) == null) return { t: en == null ? null : en, lang: 'en' };
    total++;
    const got = want ? text(t) : null;
    if (got != null) { done++; return { t: got, lang }; }
    return { t: en, lang: 'en' };
  };
  const trComm = (tr && tr.comm) || [];
  const trMeta = (tr && tr.meta) || {};
  // format-2 notes: the translation of note j is note j of the same list
  const pickNotes = (list, trList) => {
    const tl = Array.isArray(trList) ? trList : [];
    return list.map((x, j) => {
      const t = pick(tl[j] && typeof tl[j] === 'object' ? tl[j].t : null, x.t);
      return { ...x, t: t.t, tl: t.lang };
    });
  };
  const notes = notesEn ? notesEn.map((e, i) => {
    if (!e || typeof e !== 'object') return e;
    const t = trComm[i] && typeof trComm[i] === 'object' ? trComm[i] : {};
    const tf = Array.isArray(t.f) ? t.f : [];
    const n = pick(t.n, e.n);
    const f = Array.isArray(e.f) ? e.f.map((x, j) => {
      // the same footnote in the translation: same place, or failing that the same English word
      let m = tf[j];
      if (!m || (m.w != null && m.w !== x.w)) m = tf.find(y => y && y.w === x.w);
      const g = pick(m && m.g, x.g);
      return { ...x, g: g.t, gl: g.lang };
    }) : e.f;
    const out = { ...e, f };
    if (e.n != null) { out.n = n.t; out.nl = n.lang; }
    if (Array.isArray(e.x)) out.x = pickNotes(e.x, t.x);
    return out;
  }) : null;
  const ch = Array.isArray(chEn) ? pickNotes(chEn, tr && tr.ch) : [];
  const segNotes = Array.isArray(trMeta.notes) ? trMeta.notes : [];
  const segments = (cm.segments || []).map((s, i) => {
    const n = pick(segNotes[i], s.note);
    return { ...s, note: n.t, noteLang: n.lang };
  });
  const title = pick(trMeta.title, cm.title);
  const synopsis = pick(trMeta.synopsis, cm.synopsis);
  const state = !want || !total || done === total ? 'all' : (done ? 'some' : 'none');
  return { lang, notes, ch, segments, title, synopsis, state };
}

// ---- the few interface words that sit inside the commentary itself ----
const UI = {
  en: {
    synopsis: 'Synopsis', see: 'See', notes: 'Notes',
    kinds: { lang: 'Language', lit: 'Literary', hist: 'Historical', xref: 'Prophets in conversation', sch: 'Scholarship' },
  },
  es: {
    synopsis: 'Sinopsis', see: 'Véase', notes: 'Notas', across: 'Visión de conjunto',
    kinds: { lang: 'Lengua', lit: 'Literario', hist: 'Histórico', xref: 'Profetas en diálogo', sch: 'Estudios' },
    none: 'Este comentario aún no está disponible en español; se muestra en inglés.',
    some: 'Algunas notas aún no están traducidas y se muestran en inglés.',
  },
  pt: {
    synopsis: 'Sinopse', see: 'Ver', notes: 'Notas', across: 'Visão de conjunto',
    kinds: { lang: 'Língua', lit: 'Literário', hist: 'Histórico', xref: 'Profetas em diálogo', sch: 'Estudos' },
    none: 'Este comentário ainda não está disponível em português; é mostrado em inglês.',
    some: 'Algumas notas ainda não foram traduzidas e são mostradas em inglês.',
  },
  fr: {
    synopsis: 'Synopsis', see: 'Voir', notes: 'Notes', across: 'Vue d’ensemble',
    kinds: { lang: 'Langue', lit: 'Littéraire', hist: 'Historique', xref: 'Prophètes en dialogue', sch: 'Recherche' },
    none: 'Ce commentaire n’est pas encore disponible en français ; il est affiché en anglais.',
    some: 'Certaines notes ne sont pas encore traduites et sont affichées en anglais.',
  },
};
export const commUi = code => UI[code] || UI.en;

// ---- the control ----
const OPTIONS = () => [{ code: 'en', native: 'English', name: 'English' }, ...LANGS];

export function commLangControlHtml(active) {
  const opt = l => {
    const on = l.code === active;
    return `<button type="button" class="l2-opt ${on ? 'on' : ''}" role="radio" data-cl="${esc(l.code)}" aria-checked="${on ? 'true' : 'false'}" tabindex="${on ? '0' : '-1'}" lang="${esc(l.code)}" title="Read the commentary in ${esc(l.name)}">${esc(l.native)}</button>`;
  };
  return `<div class="l2-ctl comm-lang" id="comm-lang" role="radiogroup" aria-label="Commentary language" title="The language of the chapter title, synopsis, verse notes, footnote glosses and speaker notes">
    <span class="l2-ctl-label" aria-hidden="true">Commentary in</span>
    ${OPTIONS().map(opt).join('')}
  </div>
  <p class="comm-lang-note" id="comm-lang-note" role="status" hidden></p>`;
}

// the quiet line under the controls when a chapter is not (fully) translated
export function paintCommNote(el, view, asked) {
  const note = el.querySelector('#comm-lang-note');
  if (!note) return;
  const msg = asked !== 'en' && view.state !== 'all' ? commUi(asked)[view.state] : '';
  note.hidden = !msg;
  note.textContent = msg || '';
  if (msg) note.setAttribute('lang', asked); else note.removeAttribute('lang');
}

// wires the radiogroup; onPick(code) is called for a new choice.
// returns { set(code) } to move the selection from outside (no onPick call)
export function setupCommLangControl(el, active, onPick) {
  const ctl = el.querySelector('#comm-lang');
  if (!ctl) return null;
  let current = active;
  const paint = () => {
    ctl.querySelectorAll('[data-cl]').forEach(b => {
      const on = b.dataset.cl === current;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
  };
  const pick = (code, focusIt) => {
    code = valid(code);
    if (!code) return;
    if (focusIt) {
      const b = ctl.querySelector(`[data-cl="${code}"]`);
      if (b) b.focus({ preventScroll: true });
    }
    if (code === current) return;
    current = code;
    paint();
    onPick(code);
  };
  ctl.addEventListener('click', e => {
    const b = e.target.closest('[data-cl]');
    if (b) pick(b.dataset.cl, false);
  });
  ctl.addEventListener('keydown', e => {
    if (!e.target.closest('[data-cl]')) return;
    const codes = OPTIONS().map(l => l.code);
    const i = codes.indexOf(current);
    const next = {
      ArrowLeft: codes[(i - 1 + codes.length) % codes.length], ArrowUp: codes[(i - 1 + codes.length) % codes.length],
      ArrowRight: codes[(i + 1) % codes.length], ArrowDown: codes[(i + 1) % codes.length],
      Home: codes[0], End: codes[codes.length - 1],
    }[e.key];
    if (!next) return;
    e.preventDefault();
    pick(next, true);
  });
  return { set(code) { if (valid(code)) { current = code; paint(); } } };
}
