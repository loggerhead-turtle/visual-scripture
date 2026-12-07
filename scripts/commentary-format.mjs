// Checks one chapter of format-2 commentary (see js/notes.js):
//   { "fmt": 2, "ch": [note, …], "v": [entry | null, …] }
//   entry = { "x": [note, …], "f": [footnote, …] }
//   note  = { "k": kind, "t": text, "at"?: phrase in the verse, "s"?: [{ t, by, u? }] }
// Shared by validate.mjs (published files) and build-commentary.mjs (parts).
// verses = the chapter's verse texts; returns a list of problems (empty = fine).
import { parseRefs } from '../js/refs.js';

export const NOTE_KINDS = ['lang', 'lit', 'hist', 'xref', 'sch'];
const str = v => typeof v === 'string' && v.trim().length > 0;
const only = (o, keys) => Object.keys(o).filter(k => !keys.includes(k));

function checkNote(n, at, verse, errs) {
  if (!n || typeof n !== 'object' || Array.isArray(n)) { errs.push(`${at}: note is not an object`); return; }
  if (!NOTE_KINDS.includes(n.k)) errs.push(`${at}: unknown note kind "${n.k}" (use ${NOTE_KINDS.join(', ')})`);
  if (!str(n.t)) errs.push(`${at}: note without text "t"`);
  else if ((n.t.match(/\*/g) || []).length % 2) errs.push(`${at}: unbalanced *asterisks* in note text`);
  for (const k of only(n, ['k', 't', 'at', 's'])) errs.push(`${at}: unknown note key "${k}"`);
  if (n.at != null) {
    if (verse == null) errs.push(`${at}: a chapter note cannot have "at"`);
    else if (!str(n.at) || !verse.includes(n.at)) errs.push(`${at}: "at" phrase "${n.at}" is not in the verse text (must match exactly)`);
  }
  if (n.s != null && !Array.isArray(n.s)) errs.push(`${at}: sources "s" must be an array`);
  for (const s of Array.isArray(n.s) ? n.s : []) {
    if (!s || !str(s.t) || !str(s.by)) { errs.push(`${at}: a source needs a title "t" and a "by"`); continue; }
    if (s.u != null) {
      let ok = false;
      try { ok = new URL(s.u).protocol === 'https:'; } catch { /* bad */ }
      if (!ok) errs.push(`${at}: source link is not an https URL: ${s.u}`);
    }
  }
}

export function checkFormat2(d, verses, where) {
  const errs = [];
  if (!d || typeof d !== 'object' || d.fmt !== 2 || !Array.isArray(d.v)) return [`${where}: not a format-2 commentary object ({ fmt: 2, ch, v })`];
  if (d.v.length !== verses.length) errs.push(`${where}: ${d.v.length} verse entries, expected ${verses.length}`);
  if (d.ch != null && !Array.isArray(d.ch)) errs.push(`${where}: "ch" must be an array`);
  (Array.isArray(d.ch) ? d.ch : []).forEach((n, j) => checkNote(n, `${where} chapter note ${j + 1}`, null, errs));
  d.v.forEach((e, i) => {
    const at = `${where}:${i + 1}`;
    const verse = verses[i] || '';
    if (e === null) return;
    if (typeof e !== 'object' || Array.isArray(e)) { errs.push(`${at}: entry must be null or an object`); return; }
    for (const k of only(e, ['x', 'f'])) errs.push(`${at}: unknown key "${k}"`);
    for (const k of ['x', 'f']) if (e[k] != null && !Array.isArray(e[k])) errs.push(`${at}: "${k}" must be an array`);
    (Array.isArray(e.x) ? e.x : []).forEach(n => checkNote(n, at, verse, errs));
    for (const f of Array.isArray(e.f) ? e.f : []) {
      if (!f || !str(f.w)) { errs.push(`${at}: footnote without "w"`); continue; }
      if (!verse.includes(f.w)) errs.push(`${at}: footnote word "${f.w}" is not in the verse text (must match exactly)`);
      if (!f.r && !f.g) errs.push(`${at}: footnote needs "r" or "g"`);
      if (f.r) for (const r of parseRefs(f.r)) if (!r.slug) errs.push(`${at}: unparseable ref "${r.text}"`);
    }
  });
  return errs;
}
