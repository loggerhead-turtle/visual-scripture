// Side-by-side bilingual reading for the reader view.
//
// The reader renders English as always; this module adds the "Side by side"
// control and, when a second language is chosen, either
//   - a translated verse (.vtrans) inside every verse row, so English verse N
//     and its translation share a row (two columns when there is room,
//     stacked when there is not — see "side-by-side reading" in main.css), or
//   - one panel linking to the Church's own edition, for books whose
//     translation is copyrighted and so is not shown here.
// The choice is remembered per browser and mirrored in the URL (?l2=es) so a
// link opens the same way for whoever receives it.
import { esc, safeExternalUrl } from './data.js';
import { LANGS, langByCode, secondEdition, loadTextLang } from './langs.js';

const KEY = 'vs.lang2';
// a language named by a shared link holds while this tab keeps browsing, but
// only an explicit choice in the control is written to localStorage
let sessionLang;

const valid = code => (langByCode(code) ? code : null);

function storedLang() {
  try { return valid(localStorage.getItem(KEY)); } catch (e) { return null; }
}
function storeLang(code) {
  try {
    if (code) localStorage.setItem(KEY, code); else localStorage.removeItem(KEY);
  } catch (e) { /* private mode etc. */ }
}

// which language (if any) this render should start in: URL, then tab, then browser
export function initialLang(params) {
  const p = params && params.get('l2');
  if (p != null) sessionLang = valid(p.toLowerCase());
  return sessionLang !== undefined ? sessionLang : storedLang();
}

// everything the second pane needs for one chapter (never rejects)
export async function loadSecond(code, slug, c) {
  const lang = langByCode(code);
  if (!lang) return null;
  try {
    const ed = await secondEdition(code, slug, c);
    if (!ed) return { lang, failed: true };
    if (ed.kind !== 'text') return { lang, ed };
    const text = await loadTextLang(code, slug);
    const verses = text && Array.isArray(text.chapters) && text.chapters[c - 1];
    return Array.isArray(verses) && verses.length ? { lang, ed, verses } : { lang, failed: true };
  } catch (e) {
    return { lang, failed: true };
  }
}

export function l2ControlHtml(active) {
  const btn = (code, label, langAttr) =>
    `<button type="button" class="l2-opt ${active === code ? 'on' : ''}" data-l2="${esc(code || '')}" aria-pressed="${active === code ? 'true' : 'false'}"${langAttr ? ` lang="${esc(langAttr)}"` : ''}>${esc(label)}</button>`;
  return `<div class="l2-ctl" id="l2-ctl" role="group" aria-label="Side-by-side second language" title="Read English beside a second language, verse by verse">
    <span class="l2-ctl-label">Side by side</span>
    ${btn(null, 'Off')}${LANGS.map(l => btn(l.code, l.native, l.code)).join('')}
  </div>`;
}

// the few words of interface that sit in the second language's own column
const STR = {
  es: {
    title: (name, c) => `${name} ${c} en español`,
    body: unit => `La traducción de este libro que publica la Iglesia está protegida por derechos de autor, por lo que no podemos mostrarla aquí. Puede leer ${unit} en español en ChurchofJesusChrist.org; el texto en inglés continúa abajo.`,
    unit: 'este capítulo', unitDc: 'esta sección',
    open: (name, c) => `Leer ${name} ${c} en español`,
    unofficial: 'Traducción de estudio no oficial. No es la traducción de La Iglesia de Jesucristo de los Santos de los Últimos Días.',
  },
  pt: {
    title: (name, c) => `${name} ${c} em português`,
    body: unit => `A tradução deste livro publicada pela Igreja é protegida por direitos autorais, por isso não podemos mostrá-la aqui. Você pode ler ${unit} em português em ChurchofJesusChrist.org; o texto em inglês continua abaixo.`,
    unit: 'este capítulo', unitDc: 'esta seção',
    open: (name, c) => `Ler ${name} ${c} em português`,
    unofficial: 'Tradução de estudo não oficial. Não é a tradução de A Igreja de Jesus Cristo dos Santos dos Últimos Dias.',
  },
};

function creditHtml(ed) {
  const url = safeExternalUrl(ed.url);
  const name = url
    ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(ed.edition)}</a>`
    : esc(ed.edition);
  return `<span class="l2-credit">${name}${ed.licence ? ` · ${esc(ed.licence)}` : ''}</span>`;
}

function clear(el) {
  el.querySelectorAll('.vtrans, .l2-head, .l2-panel').forEach(n => n.remove());
  const versesEl = el.querySelector('#verses');
  if (versesEl) versesEl.classList.remove('l2-on');
}

// paint (or remove) the second language in an already rendered chapter
export function applySecond(el, c, second) {
  clear(el);
  const versesEl = el.querySelector('#verses');
  if (!versesEl || !second) return;
  const { lang, ed } = second;
  const code = lang.code;
  const s = STR[code] || STR.es;

  if (second.failed) {
    versesEl.insertAdjacentHTML('beforebegin',
      `<aside class="l2-panel l2-panel-quiet"><p>The ${esc(lang.name)} text for this chapter couldn’t be loaded just now. The English reads as usual below.</p></aside>`);
    return;
  }

  if (ed.kind !== 'text') {
    const href = safeExternalUrl(ed.href);
    versesEl.insertAdjacentHTML('beforebegin', `<aside class="l2-panel" lang="${esc(code)}">
      <div class="l2-panel-kicker">${esc(lang.native)}</div>
      <h3>${esc(s.title(ed.name, c))}</h3>
      <p>${esc(s.body(ed.volume === 'dc' ? s.unitDc : s.unit))}</p>
      ${href ? `<a class="btn l2-panel-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(s.open(ed.name, c))} ↗</a>` : ''}
    </aside>`);
    return;
  }

  versesEl.classList.add('l2-on');
  const note = ed.unofficial
    ? `<div class="l2-unofficial" role="note"><strong lang="en">Unofficial study translation</strong> <span lang="en">— not the Church’s translation.</span> <span>${esc(s.unofficial)}</span>${ed.note ? ` <span class="l2-ed-note">${esc(ed.note)}</span>` : ''}</div>`
    : (ed.note ? `<div class="l2-ed-note">${esc(ed.note)}</div>` : '');
  versesEl.insertAdjacentHTML('afterbegin', `<div class="l2-head">
    <div class="l2-head-en"><span class="l2-head-lang">English</span></div>
    <div class="l2-head-tr"><span class="l2-head-lang" lang="${esc(code)}">${esc(lang.native)}</span>${creditHtml(ed)}${note}</div>
  </div>`);

  versesEl.querySelectorAll('.vrow').forEach(row => {
    const n = +row.dataset.v;
    const t = typeof second.verses[n - 1] === 'string' ? second.verses[n - 1].trim() : '';
    const html = t
      ? `<p class="vtrans" lang="${esc(code)}" data-v="${n}"><span class="vnum" aria-hidden="true">${n}</span>${esc(t)}</p>`
      : `<p class="vtrans vtrans-empty" data-v="${n}" title="This verse is not in ${esc(ed.edition)}"><span class="vnum" aria-hidden="true">${n}</span>—</p>`;
    const comm = row.querySelector('.vcomm');
    if (comm) comm.insertAdjacentHTML('beforebegin', html); else row.insertAdjacentHTML('beforeend', html);
  });
}

// keep ?l2= in the address bar in step with what is on screen (no re-render)
function syncUrl(code) {
  try {
    const [path, query] = location.hash.split('?');
    const params = new URLSearchParams(query || '');
    if ((params.get('l2') || null) === code) return;
    if (code) params.set('l2', code); else params.delete('l2');
    const q = params.toString();
    history.replaceState(history.state, '', path + (q ? '?' + q : ''));
  } catch (e) { /* e.g. sandboxed history */ }
}

export function setupSecondLanguage(el, slug, c, active) {
  const ctl = el.querySelector('#l2-ctl');
  if (!ctl) return;
  if (active) syncUrl(active);
  let current = active || null;
  let ticket = 0;
  const paint = () => ctl.querySelectorAll('.l2-opt').forEach(b => {
    const on = (b.dataset.l2 || null) === current;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });

  ctl.addEventListener('click', async e => {
    const b = e.target.closest('.l2-opt');
    if (!b) return;
    const code = valid(b.dataset.l2);
    if (code === current) return;
    current = code;
    sessionLang = code;
    storeLang(code);
    syncUrl(code);
    paint();
    const my = ++ticket;
    const second = code ? await loadSecond(code, slug, c) : null;
    if (my !== ticket || !el.contains(ctl)) return; // superseded, or the reader moved on
    // hold the reader's place: the verse at the top of the window stays put
    const anchor = [...el.querySelectorAll('.verse')].find(p => p.getBoundingClientRect().bottom > 70);
    const before = anchor && window.scrollY > 0 ? anchor.getBoundingClientRect().top : null;
    applySecond(el, c, second);
    if (before != null) window.scrollBy(0, anchor.getBoundingClientRect().top - before);
  });
}
