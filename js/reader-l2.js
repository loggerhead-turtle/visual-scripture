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
//
// Wherever the reader has a right-hand pane (desktop, tablets, and above all
// a foldable or dual-screen phone, where that pane is the second screen) the
// translation can instead live *in that pane*: a "Español | Study" switch at
// the top of the pane swaps it between the second-language text and the
// study cards (who is speaking, conference talks, topics, timeline…). The
// two texts then scroll as one, verse for verse. Which of the two placements
// is used is remembered in localStorage (vs.l2place); two-screen devices
// start with the translation on the other screen.
import { esc, safeExternalUrl } from './data.js';
import { LANGS, langByCode, secondEdition, loadTextLang } from './langs.js';

const KEY = 'vs.lang2';
const PLACE_KEY = 'vs.l2place';

// ---- where a right-hand pane exists (mirrors the breakpoints in main.css) ----
const FOLD_QUERIES = [
  '(horizontal-viewport-segments: 2)', '(vertical-viewport-segments: 2)',
  '(spanning: single-fold-vertical)', '(spanning: single-fold-horizontal)',
];
// an unfolded foldable that reports no segments (Pixel Fold: ~840×700 / ~700×840)
const NEAR_SQUARE = '(min-width: 600px) and (max-width: 1100px) and (min-aspect-ratio: 4/5) and (max-aspect-ratio: 5/4)';
const WIDE = '(min-width: 761px)';
const mq = q => { try { return window.matchMedia(q).matches; } catch (e) { return false; } };

// two physical screens (or two halves either side of a fold)
export function isDualScreen() {
  try {
    const vp = window.viewport || window.visualViewport;
    if (vp && vp.segments && vp.segments.length > 1) return true;
  } catch (e) { /* not supported */ }
  return FOLD_QUERIES.some(mq);
}
const isFoldable = () => isDualScreen() || mq(NEAR_SQUARE);
const paneAvailable = () => mq(WIDE) || isFoldable();

const validPlace = p => (p === 'pane' || p === 'inline' ? p : null);
function storedPlace() {
  try { return validPlace(localStorage.getItem(PLACE_KEY)); } catch (e) { return null; }
}
function storePlace(p) {
  try { localStorage.setItem(PLACE_KEY, p); } catch (e) { /* private mode etc. */ }
}
// the reader's choice; until they make one, the other screen on a foldable, inline elsewhere
const preferredPlace = () => storedPlace() || (isFoldable() ? 'pane' : 'inline');

// what the right pane is showing ('trans' | 'study') — kept while this tab browses
let paneView = 'trans';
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
  </div>
  <div class="l2-ctl l2-place" id="l2-place" role="radiogroup" aria-label="Where the translation is shown" hidden></div>`;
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
  fr: {
    title: (name, c) => `${name} ${c} en français`,
    body: unit => `La traduction de ce livre publiée par l’Église est protégée par le droit d’auteur ; nous ne pouvons donc pas l’afficher ici. Vous pouvez lire ${unit} en français sur ChurchofJesusChrist.org ; le texte anglais continue ci-dessous.`,
    unit: 'ce chapitre', unitDc: 'cette section',
    open: (name, c) => `Lire ${name} ${c} en français`,
    unofficial: 'Traduction d’étude non officielle. Ce n’est pas la traduction de L’Église de Jésus-Christ des Saints des Derniers Jours.',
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
  const rail = el.querySelector('#speaker-rail');
  const bar = el.querySelector('#pane-bar');
  const trans = el.querySelector('#rail-trans');
  const study = el.querySelector('#rail-study');
  if (rail) rail.classList.remove('has-pane-bar', 'pane-trans');
  if (bar) { bar.hidden = true; bar.innerHTML = ''; }
  if (trans) { trans.hidden = true; trans.innerHTML = ''; trans.removeAttribute('lang'); }
  if (study) { study.hidden = false; study.removeAttribute('role'); study.removeAttribute('aria-labelledby'); }
  const layout = el.querySelector('.reader-layout');
  if (layout) layout.classList.remove('l2-pane');
}

function failedHtml(lang) {
  return `<aside class="l2-panel l2-panel-quiet"><p>The ${esc(lang.name)} text for this chapter couldn’t be loaded just now. The English reads as usual.</p></aside>`;
}
function linkPanelHtml(lang, ed, c, s) {
  const href = safeExternalUrl(ed.href);
  return `<aside class="l2-panel" lang="${esc(lang.code)}">
      <div class="l2-panel-kicker">${esc(lang.native)}</div>
      <h3>${esc(s.title(ed.name, c))}</h3>
      <p>${esc(s.body(ed.volume === 'dc' ? s.unitDc : s.unit))}</p>
      ${href ? `<a class="btn l2-panel-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(s.open(ed.name, c))} ↗</a>` : ''}
    </aside>`;
}
// a short per-verse note from the edition (e.g. "ordinance prayers: use the official words")
const vnoteHtml = (ed, c, n) => {
  const t = ed.notes && ed.notes[`${c}:${n}`];
  return typeof t === 'string' && t ? `<span class="vtrans-note">${esc(t)}</span>` : '';
};

function noteHtml(ed, s) {
  return ed.unofficial
    ? `<div class="l2-unofficial" role="note"><strong lang="en">Unofficial study translation</strong> <span lang="en">— not the Church’s translation.</span> <span>${esc(s.unofficial)}</span>${ed.note ? ` <span class="l2-ed-note">${esc(ed.note)}</span>` : ''}</div>`
    : (ed.note ? `<div class="l2-ed-note">${esc(ed.note)}</div>` : '');
}

// the switch at the top of the right pane: [ Español | Study ]  ·  beside verses · off
function paneBarHtml(lang, view) {
  const tab = (id, label, langAttr) => {
    const on = view === id;
    return `<button type="button" role="tab" class="pane-tab ${on ? 'on' : ''}" id="pane-tab-${id}" data-pane="${id}" aria-selected="${on ? 'true' : 'false'}" aria-controls="rail-${id}" tabindex="${on ? '0' : '-1'}"${langAttr ? ` lang="${esc(langAttr)}"` : ''}>${label}</button>`;
  };
  return `<div class="pane-tabs" role="tablist" aria-label="This pane shows">
      ${tab('trans', `<span class="pane-tab-ic" aria-hidden="true">Aa</span>${esc(lang.native)}`, lang.code)}
      ${tab('study', '<span class="pane-tab-ic" aria-hidden="true">✦</span>Study')}
    </div>
    <div class="pane-acts">
      <button type="button" class="pane-act" data-act="inline" title="Show the ${esc(lang.name)} text beside each English verse instead of in this pane"><span aria-hidden="true">⇤ </span>Beside verses</button>
      <button type="button" class="pane-act" data-act="off" title="Turn the ${esc(lang.name)} translation off" aria-label="Translation off">Off</button>
    </div>`;
}

// the translation as its own column in the right pane
function paintPane(el, c, second, view) {
  const rail = el.querySelector('#speaker-rail');
  const bar = el.querySelector('#pane-bar');
  const trans = el.querySelector('#rail-trans');
  const study = el.querySelector('#rail-study');
  const layout = el.querySelector('.reader-layout');
  const { lang, ed } = second;
  const code = lang.code;
  const s = STR[code] || STR.es;

  let body;
  if (second.failed) body = failedHtml(lang);
  else if (ed.kind !== 'text') body = linkPanelHtml(lang, ed, c, s);
  else {
    const rows = [...el.querySelectorAll('#verses .vrow')].map(row => {
      const n = +row.dataset.v;
      const t = typeof second.verses[n - 1] === 'string' ? second.verses[n - 1].trim() : '';
      return t
        ? `<p class="vtrans" lang="${esc(code)}" data-v="${n}"><span class="vnum">${n}</span>${esc(t)}${vnoteHtml(ed, c, n)}</p>`
        : `<p class="vtrans vtrans-empty" lang="en" data-v="${n}" title="This verse is not in ${esc(ed.edition)}"><span class="vnum">${n}</span>—</p>`;
    }).join('');
    body = `<div class="l2-head">
        <div class="l2-head-tr"><span class="l2-head-lang">${esc(lang.native)}</span>${creditHtml(ed)}${noteHtml(ed, s)}</div>
      </div>
      <div class="pane-verses">${rows}</div>
      <div class="pane-tail" aria-hidden="true"></div>`;
  }
  trans.innerHTML = body;
  trans.setAttribute('lang', code);
  trans.setAttribute('aria-labelledby', 'pane-tab-trans');
  bar.innerHTML = paneBarHtml(lang, view);
  bar.hidden = false;
  study.setAttribute('role', 'tabpanel');
  study.setAttribute('aria-labelledby', 'pane-tab-study');
  rail.classList.add('has-pane-bar');
  layout.classList.add('l2-pane');
  showPaneView(el, view);
}

function showPaneView(el, view) {
  const rail = el.querySelector('#speaker-rail');
  if (!rail || !rail.classList.contains('has-pane-bar')) return;
  rail.classList.toggle('pane-trans', view === 'trans');
  el.querySelector('#rail-trans').hidden = view !== 'trans';
  el.querySelector('#rail-study').hidden = view === 'trans';
  rail.querySelectorAll('.pane-tab').forEach(t => {
    const on = t.dataset.pane === view;
    t.classList.toggle('on', on);
    t.setAttribute('aria-selected', on ? 'true' : 'false');
    t.tabIndex = on ? 0 : -1;
  });
}

// paint (or remove) the second language in an already rendered chapter;
// place is 'inline' (beside each verse) or 'pane' (in the right-hand pane)
export function applySecond(el, c, second, place = 'inline', view = 'trans') {
  clear(el);
  const versesEl = el.querySelector('#verses');
  if (!versesEl || !second) return;
  if (place === 'pane' && el.querySelector('#rail-trans') && el.querySelector('#pane-bar')) {
    paintPane(el, c, second, view);
    return;
  }
  const { lang, ed } = second;
  const code = lang.code;
  const s = STR[code] || STR.es;

  if (second.failed) {
    versesEl.insertAdjacentHTML('beforebegin', failedHtml(lang));
    return;
  }

  if (ed.kind !== 'text') {
    versesEl.insertAdjacentHTML('beforebegin', linkPanelHtml(lang, ed, c, s));
    return;
  }

  versesEl.classList.add('l2-on');
  versesEl.insertAdjacentHTML('afterbegin', `<div class="l2-head">
    <div class="l2-head-en"><span class="l2-head-lang">English</span></div>
    <div class="l2-head-tr"><span class="l2-head-lang" lang="${esc(code)}">${esc(lang.native)}</span>${creditHtml(ed)}${noteHtml(ed, s)}</div>
  </div>`);

  versesEl.querySelectorAll('.vrow').forEach(row => {
    const n = +row.dataset.v;
    const t = typeof second.verses[n - 1] === 'string' ? second.verses[n - 1].trim() : '';
    const html = t
      ? `<p class="vtrans" lang="${esc(code)}" data-v="${n}"><span class="vnum" aria-hidden="true">${n}</span>${esc(t)}${vnoteHtml(ed, c, n)}</p>`
      : `<p class="vtrans vtrans-empty" data-v="${n}" title="This verse is not in ${esc(ed.edition)}"><span class="vnum" aria-hidden="true">${n}</span>—</p>`;
    const comm = row.querySelector('.vcomm, .vnotes');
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

/* ---- verse-linked scrolling between the English (the page) and the pane ----
   Every verse gives one anchor pair: how far the page must scroll to bring
   English verse N to the top of the reading area, and how far the pane must
   scroll to bring its verse N to the top. Between anchors the two positions
   are interpolated, so the panes glide together and the verse at the top of
   one is always at the top of the other, however differently the two
   languages wrap. Whichever side the reader scrolls drives the other. */
function makeScrollLink(el) {
  const rail = el.querySelector('#speaker-rail');
  const pane = el.querySelector('#rail-trans');
  let lastE = -1, lastT = -1, raf = 0, want = null;

  const live = () => rail.classList.contains('pane-trans') && !pane.hidden && !!pane.querySelector('.pane-verses');

  const anchors = () => {
    const pr = pane.getBoundingClientRect();
    if (!pr.height) return null;
    const rs = getComputedStyle(rail);
    let line;
    if (rs.position === 'sticky') line = (parseFloat(rs.top) || 0) + (pr.top - rail.getBoundingClientRect().top);
    else {
      // the pane sits under the text (laptop posture): align to just below the top bar
      const bar = document.getElementById('topbar');
      line = (bar ? bar.getBoundingClientRect().bottom : 0) + 8;
    }
    const E = [0], T = [0];
    pane.querySelectorAll('.vtrans').forEach(t => {
      const en = document.getElementById('v' + t.dataset.v);
      if (!en) return;
      const e = en.getBoundingClientRect().top + window.scrollY - line;
      const tt = t.getBoundingClientRect().top - pr.top + pane.scrollTop;
      if (e > E[E.length - 1] && tt > T[T.length - 1]) { E.push(e); T.push(tt); }
    });
    const maxE = document.documentElement.scrollHeight - window.innerHeight;
    const maxT = pane.scrollHeight - pane.clientHeight;
    if (maxE > E[E.length - 1] && maxT > T[T.length - 1]) { E.push(maxE); T.push(maxT); }
    return { E, T };
  };
  const interp = (xs, ys, x) => {
    const n = xs.length;
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1] + (x - xs[n - 1]); // past the last anchor: keep pace
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
    return ys[lo] + (x - xs[lo]) / (xs[hi] - xs[lo]) * (ys[hi] - ys[lo]);
  };

  const fromEnglish = () => {
    if (!live()) return;
    const a = anchors();
    if (!a) return;
    pane.scrollTop = interp(a.E, a.T, window.scrollY);
    lastT = pane.scrollTop;
    lastE = window.scrollY;
  };
  const fromPane = () => {
    if (!live()) return;
    const a = anchors();
    if (!a) return;
    window.scrollTo({ top: Math.max(0, interp(a.T, a.E, pane.scrollTop)), behavior: 'instant' });
    lastE = window.scrollY;
    lastT = pane.scrollTop;
  };
  const schedule = who => {
    want = who;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const w = want; want = null;
      if (w === 'pane') fromPane(); else fromEnglish();
    });
  };
  // a scroll event that only reports the position we just set is our own echo
  const onWin = () => { if (live() && Math.abs(window.scrollY - lastE) > 1) schedule('en'); };
  const onPane = () => { if (live() && Math.abs(pane.scrollTop - lastT) > 1) schedule('pane'); };
  window.addEventListener('scroll', onWin, { passive: true });
  pane.addEventListener('scroll', onPane, { passive: true });
  return {
    sync: fromEnglish,
    destroy() {
      window.removeEventListener('scroll', onWin);
      pane.removeEventListener('scroll', onPane);
      if (raf) cancelAnimationFrame(raf);
    },
  };
}

let teardown = null;

export function setupSecondLanguage(el, slug, c, active, second = null) {
  if (teardown) teardown();
  const ctl = el.querySelector('#l2-ctl');
  if (!ctl) return;
  const placeCtl = el.querySelector('#l2-place');
  const rail = el.querySelector('#speaker-rail');
  const hasPane = !!(rail && el.querySelector('#pane-bar') && el.querySelector('#rail-trans') && el.querySelector('#rail-study'));
  if (active) syncUrl(active);
  let current = active || null;
  let data = current ? second : null;
  let ticket = 0;
  let shown = null; // the placement now on screen
  const link = hasPane ? makeScrollLink(el) : null;

  const place = () => (current && hasPane && paneAvailable() ? preferredPlace() : 'inline');

  const paint = () => {
    ctl.querySelectorAll('.l2-opt').forEach(b => {
      const on = (b.dataset.l2 || null) === current;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (!placeCtl) return;
    const offer = !!current && hasPane && paneAvailable();
    placeCtl.hidden = !offer;
    if (!offer) { placeCtl.innerHTML = ''; return; }
    const now = place();
    const opt = (id, label, title) =>
      `<button type="button" class="l2-opt ${now === id ? 'on' : ''}" role="radio" data-place="${id}" aria-checked="${now === id ? 'true' : 'false'}" tabindex="${now === id ? '0' : '-1'}" title="${esc(title)}">${esc(label)}</button>`;
    const dual = isDualScreen();
    placeCtl.innerHTML = `<span class="l2-ctl-label" aria-hidden="true">Show</span>${
      opt('inline', 'Beside verses', 'The translation beside (or under) each English verse')}${
      opt('pane', dual ? 'Other screen' : 'Side pane', dual
        ? 'The translation on the other screen, where the study notes are — switch between them there'
        : 'The translation in the right-hand pane, where the study notes are — switch between them there')}`;
  };

  // keep the pane's switch clear of the top bar when its nav wraps to a second row
  const fitRail = () => {
    if (!hasPane) return;
    const bar = document.getElementById('topbar');
    const h = bar ? Math.ceil(bar.getBoundingClientRect().height) : 0;
    if (h > 62) rail.style.setProperty('--rail-top', (h + 4) + 'px'); else rail.style.removeProperty('--rail-top');
  };

  // (re)draw the translation where it belongs, holding the reader's place:
  // the English verse at the top of the window stays put
  const draw = () => {
    const anchor = [...el.querySelectorAll('.verse')].find(p => p.getBoundingClientRect().bottom > 70);
    const before = anchor && window.scrollY > 0 ? anchor.getBoundingClientRect().top : null;
    shown = place();
    applySecond(el, c, data, shown, paneView);
    paint();
    if (before != null) window.scrollBy({ top: anchor.getBoundingClientRect().top - before, behavior: 'instant' });
    if (link) link.sync();
  };

  const choose = async code => {
    if (code === current) return;
    current = code;
    sessionLang = code;
    storeLang(code);
    syncUrl(code);
    paneView = 'trans';
    paint();
    // the reader view listens: the commentary language follows a newly chosen language
    ctl.dispatchEvent(new CustomEvent('vs:l2', { detail: { code } }));
    const my = ++ticket;
    const got = code ? await loadSecond(code, slug, c) : null;
    if (my !== ticket || !el.contains(ctl)) return; // superseded, or the reader moved on
    data = got;
    draw();
  };

  ctl.addEventListener('click', e => {
    const b = e.target.closest('.l2-opt');
    if (b) choose(valid(b.dataset.l2));
  });

  const setPlace = (p, focusIt) => {
    if (!validPlace(p)) return;
    storePlace(p);
    paneView = 'trans';
    if (p !== shown) draw(); else paint();
    if (focusIt) {
      const b = placeCtl && placeCtl.querySelector(`[data-place="${p}"]`);
      if (b) b.focus({ preventScroll: true });
    }
  };
  if (placeCtl) {
    placeCtl.addEventListener('click', e => {
      const b = e.target.closest('[data-place]');
      if (b) setPlace(b.dataset.place, true);
    });
    placeCtl.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      if (!e.target.closest('[data-place]')) return;
      e.preventDefault();
      setPlace(place() === 'pane' ? 'inline' : 'pane', true);
    });
  }

  const setView = (view, focusIt) => {
    paneView = view === 'study' ? 'study' : 'trans';
    showPaneView(el, paneView);
    if (focusIt) {
      const t = rail.querySelector(`.pane-tab[data-pane="${paneView}"]`);
      if (t) t.focus({ preventScroll: true });
    }
    if (paneView === 'trans' && link) link.sync();
  };
  const onRailClick = e => {
    const tab = e.target.closest('.pane-tab');
    if (tab) { setView(tab.dataset.pane, false); return; }
    const act = e.target.closest('.pane-act');
    if (!act) return;
    if (act.dataset.act === 'inline') setPlace('inline', true);
    else if (act.dataset.act === 'off') {
      choose(null);
      const off = ctl.querySelector('.l2-opt[data-l2=""]');
      if (off) off.focus({ preventScroll: true });
    }
  };
  const onRailKey = e => {
    if (!e.target.closest('.pane-tab')) return;
    const next = { ArrowLeft: 'trans', ArrowUp: 'trans', Home: 'trans', ArrowRight: 'study', ArrowDown: 'study', End: 'study' }[e.key];
    if (!next) return;
    e.preventDefault();
    setView(next, true);
  };
  if (hasPane) {
    rail.addEventListener('click', onRailClick);
    rail.addEventListener('keydown', onRailKey);
  }

  // folding / unfolding / rotating / resizing: the pane may appear or go
  let rz = 0;
  const onResize = () => {
    cancelAnimationFrame(rz);
    rz = requestAnimationFrame(() => {
      if (!el.contains(ctl)) { if (teardown) teardown(); return; }
      fitRail();
      if (place() !== shown) draw(); else { paint(); if (link) link.sync(); }
    });
  };
  window.addEventListener('resize', onResize);
  const vp = window.viewport;
  if (vp && vp.addEventListener) vp.addEventListener('segmentschange', onResize);

  const stop = () => {
    if (teardown !== stop) return;
    teardown = null;
    window.removeEventListener('resize', onResize);
    window.removeEventListener('hashchange', stop);
    if (vp && vp.removeEventListener) vp.removeEventListener('segmentschange', onResize);
    cancelAnimationFrame(rz);
    if (link) link.destroy();
  };
  teardown = stop;
  window.addEventListener('hashchange', stop);

  fitRail();
  shown = place();
  applySecond(el, c, data, shown, paneView);
  paint();
  // lay the pane against the English once both have been laid out
  if (link) requestAnimationFrame(() => link.sync());
}
