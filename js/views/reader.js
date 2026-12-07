import { VOLUMES, bookBySlug, volumeOf, chapterWord, loadText, loadMeta, loadPlaces, loadPlacesHolyLand, loadPlacesUSA, loadPlates, loadTopics, loadCommentary, loadConference, entities, segmentFor, prevNextChapter, esc, themeName, safeColor } from '../data.js';
import { avatar } from '../portraits.js';
import { currentUser, getStudy, setHighlight, setNote, toggleBookmark, setLastRead, refOf } from '../account.js';
import { HL_COLORS, applyHighlight, refreshFlags, decorateVerses } from '../study-marks.js';
import { markerPositions, markerHtml, buildFootnotePop, buildFootnotesSection } from '../footnotes.js';
import { conferenceCard } from '../conference.js';
import { officialChapterUrl, officialVerseUrl } from '../official-links.js';
import { initialLang, loadSecond, l2ControlHtml, setupSecondLanguage } from '../reader-l2.js';
import { normalizeCommentary, verseNotesHtml, chapterNotesHtml, markPhrases, setupPhraseLinks, countKinds, noteFilterHtml, setupNoteFilter } from '../notes.js';
import { initialCommLang, storeCommLang, loadCommTranslation, commView, commUi, commLangControlHtml, paintCommNote, setupCommLangControl } from '../reader-comm.js';

let observer = null;

const MINI_RANGE = { ot: [-4000, -400], nt: [-5, 100], bom: [-600, 421], dc: [1820, 1920] };

export async function renderReader(el, slug, c, params) {
  const book = bookBySlug[slug];
  if (!book) { location.hash = '#/read/1-nephi/1'; return; }
  c = Math.min(c, book.chapters);
  const vol = volumeOf(slug);

  // side-by-side second language (off unless chosen, or asked for with ?l2=)
  const lang2 = initialLang(params);
  // the language of our own commentary: the reader's choice, else it follows lang2
  let commLang = initialCommLang(lang2);
  const [text, meta, ents, placesBom, placesHL, placesUSA, platesData, topicsData, commentary, conference, second, commTr] = await Promise.all([
    loadText(slug), loadMeta(slug), entities(), loadPlaces(), loadPlacesHolyLand(), loadPlacesUSA(), loadPlates(), loadTopics(),
    loadCommentary(slug, c), loadConference(slug, c), lang2 ? loadSecond(lang2, slug, c) : null,
    commLang !== 'en' ? loadCommTranslation(commLang, slug, c) : null,
  ]);
  const topicById = {};
  if (topicsData && topicsData.topics) for (const t of topicsData.topics) topicById[t.id] = t;
  const allPlaces = [
    ...placesBom.places,
    ...((placesHL && placesHL.places) || []),
    ...((placesUSA && placesUSA.places) || []),
  ];
  const verses = text.chapters[c - 1];
  const cm = meta.chapters[c - 1] || {};
  const platesKey = cm.plates || meta.plates;
  const pk = platesData.platesKeys[platesKey] || {};
  const place = cm.place ? allPlaces.find(p => p.id === cm.place) : null;
  // the Pearl of Great Price spans both ancient (Moses, Abraham) and modern
  // (Joseph Smith) settings — borrow the OT or D&C map/timeline per chapter
  const eraVol = vol.id === 'pgp' ? (cm.yearNum != null && cm.yearNum > 1700 ? 'dc' : 'ot') : vol.id;
  const mapParam = eraVol === 'bom' ? 'internal' : eraVol === 'dc' ? 'usa' : 'holy-land';
  const { prev, next } = prevNextChapter(slug, c);
  const narrator = ents.byId[meta.narrator];
  const cw = chapterWord(slug);
  const chapterLabel = (s, n) => s === 'dc' ? `Section ${n}` : `${bookBySlug[s].name} ${n}`;
  // this chapter's commentary (one entry per verse) — null until it's written.
  // Legacy files carry a plain-language note ("n") under every verse; format 2
  // (js/notes.js) carries kinds of notes ("x") only where one adds something,
  // plus notes on the chapter as a whole.
  const comm = normalizeCommentary(commentary);
  const notes = comm ? comm.v : null;
  const hasNotes = !!notes && notes.some(e => e && e.n);
  const kindCounts = countKinds(comm);
  const hasKinds = Object.keys(kindCounts).length > 0;
  const noteCtx = { slug, c };
  const officialUrl = officialChapterUrl(slug, c);
  // the commentary as shown: English with each translated piece swapped in
  let view = commView(commLang, notes, cm, commTr, comm ? comm.ch : null);
  // the words around the notes (filter, headings) follow the commentary language once any note is in it
  const noteUiLang = () => (view.lang !== 'en' && (view.ch.some(n => n.tl === view.lang)
    || (view.notes || []).some(e => e && e.x && e.x.some(n => n.tl === view.lang))) ? view.lang : 'en');
  const fnUi = () => ({ lang: view.lang, see: commUi(view.lang).see });
  const synLabel = () => commUi(view.synopsis.lang).synopsis;
  const hasCommLang = hasNotes || hasKinds || !!cm.title || !!cm.synopsis || (cm.segments || []).some(s => s && s.note);

  const bookColor = s => {
    const all = [].concat(platesData.books || [],
      (platesData.bibleBooks && platesData.bibleBooks.ot) || [],
      (platesData.bibleBooks && platesData.bibleBooks.nt) || [],
      (platesData.bibleBooks && platesData.bibleBooks.dc) || [],
      (platesData.bibleBooks && platesData.bibleBooks.pgp) || []);
    const entry = all.find(x => x.slug === s);
    return safeColor(entry && (platesData.platesKeys[entry.plates] || {}).color);
  };

  const toc = VOLUMES.map(v => {
    const curVol = v.id === vol.id;
    return `<div class="toc-volume ${curVol ? 'open' : ''}">
      <button type="button" class="toc-vol-btn" data-vol="${v.id}"><span class="dot" style="background:${v.color}"></span>${v.name}</button>
      <div class="toc-vol-books" ${curVol ? '' : 'hidden'}>
        ${v.books.map(b => {
          const cur = b.slug === slug;
          return `<div class="toc-book ${cur ? 'current' : ''}">
            <button type="button"><span class="dot" style="background:${bookColor(b.slug)}"></span>${b.name}</button>
            <div class="toc-chapters" ${cur ? '' : 'hidden'}>${Array.from({ length: b.chapters }, (_, i) =>
              `<a href="#/read/${b.slug}/${i + 1}" class="${cur && i + 1 === c ? 'current' : ''}">${i + 1}</a>`).join('')}</div>
          </div>`;
        }).join('')}
      </div>
    </div>`;
  }).join('');

  // the full cast of this chapter: flagged characters + everyone who speaks
  // (built before versesHtml so verse text can auto-link these names)
  const castIds = [];
  const castSeen = {};
  const addCast = id => {
    if (!id || id === 'reader' || castSeen[id]) return;
    const e = ents.byId[id];
    if (!e) return;
    castSeen[id] = true; castIds.push(id);
  };
  (cm.characters || []).forEach(addCast);
  (cm.segments || []).forEach(s => { addCast(s.speaker); });

  const nameMap = buildVerseNameMap(castIds, ents, place, mapParam);
  // each verse is a row: the scripture (with its lettered footnote markers)
  // and, when written, its plain-language commentary beside or beneath it
  const versesHtml = verses.map((v, i) => {
    const entry = (notes && notes[i]) || null;
    const markers = markerPositions(v, entry && entry.f);
    return `<div class="vrow" data-v="${i + 1}">
      <p class="verse" id="v${i + 1}" data-v="${i + 1}"><span class="vnum">${i + 1}</span>${linkifyVerse(v, nameMap, markers, i + 1)}</p>
      ${entry && entry.n ? `<div class="vcomm" lang="${esc(view.notes[i].nl)}"><span class="vcomm-v">${i + 1}</span><span class="vcomm-t">${esc(view.notes[i].n)}</span></div>` : ''}
      ${verseNotesHtml(view.notes && view.notes[i], i + 1, noteCtx)}
    </div>`;
  }).join('');
  const footnotesHtml = buildFootnotesSection(slug, c, view.notes, cw, fnUi());

  const themeIds = cm.themes || [];
  const themes = themeIds.map(t => `<a class="pill link" href="#/index?topic=${esc(t)}">✦ ${esc((topicById[t] || {}).name || themeName(t))}</a>`).join('');
  const chars = (cm.characters || []).map(id => {
    const e = ents.byId[id]; return e ? `<a class="pill link" href="#/character/${esc(id)}">${esc(e.name)}</a>` : '';
  }).join('');

  // topics touched on in this chapter — a standing sidebar card so a reader
  // can jump to the fuller topic entry (and every other chapter that raises it)
  const topicsCard = themeIds.length ? `<div class="context-card topics-card">
      <h4>Topics in this ${cw.toLowerCase()}</h4>
      ${themeIds.map(t => {
        const info = topicById[t] || { name: themeName(t) };
        return `<a class="topic-row" href="#/index?topic=${esc(t)}">
          <span class="topic-name">✦ ${esc(info.name)}</span>
          ${info.blurb ? `<span class="topic-blurb">${esc(info.blurb)}</span>` : ''}
        </a>`;
      }).join('')}
    </div>` : '';

  const castCard = castIds.length ? `<div class="context-card">
      <h4>Cast of this ${cw.toLowerCase()}</h4>
      <div class="reader-cast">${castIds.map(id => {
        const e = ents.byId[id];
        return `<a class="rc" href="#/character/${esc(id)}" title="${esc(e.title || e.name)}">${avatar(e)}<span class="rc-name">${esc(e.name)}</span></a>`;
      }).join('')}</div>
      <div class="rc-hint">Tap a face for their story &amp; every chapter they appear in.</div>
    </div>` : '';

  // General Conference talks citing this chapter (card omitted when none)
  const conf = conferenceCard(conference, c, cw);

  el.innerHTML = `
  <div class="wrap reader-wrap">
    <div class="reader-layout">
      <aside class="reader-toc" id="reader-toc">
        <div class="toc-head">
          <span>The Standard Works</span>
          <button type="button" id="toc-close" aria-label="Close panel">✕</button>
        </div>
        ${toc}
      </aside>
      <article>
        <section class="chapter-browser" id="chapter-browser">
          <button class="cb-toggle" id="cb-toggle" aria-expanded="false">
            <span class="cb-toggle-label">Browse all scripture</span>
            <span class="cb-here">${book.slug === 'dc' ? 'Doctrine &amp; Covenants' : esc(vol.name) + ' · ' + esc(book.name)}</span>
            <span class="cb-caret">▾</span>
          </button>
          <div class="cb-panel" id="cb-panel" hidden>
            <div class="cb-crumbs" id="cb-crumbs"></div>
            <div class="cb-grid" id="cb-grid"></div>
          </div>
        </section>
        <header class="chapter-head">
          <div class="crumbs">${esc(vol.name)} · ${pk.short || ''}${cm.years ? ' · ' + esc(cm.years) : ''}</div>
          <h1>${chapterLabel(slug, c)}</h1>
          ${cm.title ? `<h2 class="ctitle" id="ctitle" lang="${esc(view.title.lang)}">${esc(view.title.t)}</h2>` : ''}
          ${cm.synopsis ? `<div class="synopsis" id="synopsis" lang="${esc(view.synopsis.lang)}"><strong style="color:var(--gold-dim)"><span class="syn-k">${esc(synLabel())}</span> — </strong><span class="syn-t">${esc(view.synopsis.t)}</span></div>` : (meta.stub ? '<div class="synopsis" style="border-left-color:var(--line)">Study notes for this chapter are still being illuminated — the full text is below.</div>' : '')}
          <div class="chapter-meta">
            <button type="button" class="pill link bm-pill" id="bm-chapter">🔖 <span>Bookmark</span></button>
            <a class="pill link" href="#/plates?p=${esc(platesKey)}"><span class="dot" style="background:${safeColor(pk.color)}"></span>${esc(pk.short || 'Record')}</a>
            ${place ? `<a class="pill link" href="#/map?place=${esc(place.id)}&m=${mapParam}">📍 ${esc(place.name)}</a>` : ''}
            ${cm.yearNum != null ? `<a class="pill link" href="#/timeline?y=${cm.yearNum}&era=${eraVol === 'bom' ? 'lehite' : eraVol}">🕰 ${esc(cm.years || 'Timeline')}</a>` : ''}
            ${themes}
          </div>
          ${chars ? `<div class="chapter-meta" style="margin-top:8px">${chars}</div>` : ''}
          <div class="chapter-meta study-row">
            ${hasNotes ? `<button type="button" class="pill link comm-pill" id="comm-toggle" aria-pressed="true" title="Plain-language notes beside each verse">💬 Commentary: <span>On</span></button>` : ''}
            ${officialUrl ? `<a class="pill link" href="${officialUrl}" target="_blank" rel="noopener noreferrer" title="This ${cw.toLowerCase()} on ChurchofJesusChrist.org, with the official footnotes">Official footnotes ↗</a>` : ''}
            ${l2ControlHtml(lang2)}
            ${noteFilterHtml(kindCounts, noteUiLang())}
            ${hasCommLang ? commLangControlHtml(commLang) : ''}
          </div>
        </header>
        ${chapterNotesHtml(view.ch, noteUiLang(), cw, noteCtx)}
        <div class="verses ${hasNotes ? 'has-comm' : ''}" id="verses">${versesHtml}</div>
        ${footnotesHtml}
        <nav class="chapter-nav">
          ${prev ? `<a class="btn" href="#/read/${prev.slug}/${prev.c}">← ${chapterLabel(prev.slug, prev.c)}</a>` : '<span></span>'}
          ${next ? `<a class="btn" href="#/read/${next.slug}/${next.c}">${chapterLabel(next.slug, next.c)} →</a>` : '<span></span>'}
        </nav>
      </article>
      <aside class="speaker-rail" id="speaker-rail">
        <div class="rail-head">
          <span>Who's speaking</span>
          <button type="button" id="rail-close" aria-label="Close panel">✕</button>
        </div>
        <div class="pane-bar" id="pane-bar" hidden></div>
        <div class="rail-trans" id="rail-trans" role="tabpanel" tabindex="0" hidden></div>
        <div class="rail-study" id="rail-study">
        <div class="speaker-card" id="speaker-card"></div>
        ${conf ? conf.html : ''}
        ${topicsCard}
        <div class="context-card">
          <h4>${cw} context</h4>
          <div class="row"><span class="k">When</span><span class="v">${esc(cm.years || '—')}${cm.approx ? ' (approx.)' : ''}</span></div>
          <div class="row"><span class="k">Where</span><span class="v">${place ? `<a href="#/map?place=${esc(place.id)}&m=${mapParam}">${esc(place.name)}</a>` : '—'}</span></div>
          <div class="row"><span class="k">Record</span><span class="v"><a href="#/plates?p=${esc(platesKey)}">${esc(pk.short || '—')}</a></span></div>
          <div class="row"><span class="k">Narrator</span><span class="v">${narrator ? `<a href="#/character/${esc(narrator.id)}">${esc(narrator.name)}</a>` : '—'}</span></div>
          <div class="mini-timeline" id="mini-tl"></div>
        </div>
        ${castCard}
        </div>
      </aside>
      <button type="button" class="rail-handle" id="rail-handle" aria-expanded="false" aria-label="Show who is speaking, when and where" title="Who's speaking">
        <span class="rh-chev">‹</span>
        <span class="rh-avatar" id="rh-avatar"></span>
      </button>
      <div class="rail-scrim" id="rail-scrim"></div>
      <button type="button" class="toc-handle" id="toc-handle" aria-expanded="false" aria-label="Browse the standard works — volumes, books &amp; chapters" title="Browse books &amp; chapters">
        <span class="th-icon">📖</span>
        <span class="th-chev">›</span>
      </button>
      <div class="toc-scrim" id="toc-scrim"></div>
    </div>
  </div>`;

  el.querySelectorAll('.toc-vol-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const wrap = btn.parentElement.querySelector('.toc-vol-books');
      wrap.hidden = !wrap.hidden;
      btn.parentElement.classList.toggle('open', !wrap.hidden);
    });
  });
  el.querySelectorAll('.toc-book > button').forEach(btn => {
    btn.addEventListener('click', () => {
      const wrap = btn.parentElement.querySelector('.toc-chapters');
      wrap.hidden = !wrap.hidden;
    });
  });
  const curBtn = el.querySelector('.toc-book.current');
  if (curBtn) curBtn.scrollIntoView({ block: 'center' });

  // paints the second language beside the verses or in the right pane, and wires its controls
  setupSecondLanguage(el, slug, c, lang2, second);
  setupChapterBrowser(el, vol, book, c);
  setupRailDrawer(el);
  setupTocDrawer(el);
  setupStudyTools(el, slug, c, book, cm);
  setupCommentaryToggle(el);
  // format-2 notes: underline the phrases they hang on, and wire the filter
  const versesBox = el.querySelector('#verses');
  markPhrases(versesBox, notes);
  setupPhraseLinks(versesBox);
  // hiding or showing notes changes the height of the page: let the side pane re-align
  const noteFilter = setupNoteFilter(el, el.querySelector('.reader-layout > article'), kindCounts, () => window.dispatchEvent(new Event('resize')));
  setupFootnotes(el, slug, c, () => view.notes, fnUi);
  const confCtl = conf ? conf.setup(el) : null;

  renderMiniTimeline(el.querySelector('#mini-tl'), cm.yearNum, { id: eraVol });

  const cardEl = el.querySelector('#speaker-card');
  const handleAvatar = el.querySelector('#rh-avatar');
  let activeSeg;
  const setSegment = seg => {
    if (seg === activeSeg) return;
    activeSeg = seg;
    renderSpeakerCard(cardEl, seg, ents, meta);
    const spk = seg && ents.byId[seg.speaker];
    if (handleAvatar) handleAvatar.innerHTML = avatar(spk);
    el.querySelectorAll('.verse').forEach(p => {
      const v = +p.dataset.v;
      const on = !!seg && v >= seg.s && v <= seg.e;
      p.classList.toggle('seg-active', on);
      if (seg) {
        const spk = ents.byId[seg.speaker];
        p.style.borderLeftColor = on ? ((spk && spk.portrait && spk.portrait.accent) || 'var(--gold-dim)') : 'transparent';
      }
    });
  };
  // segments carry their note in the commentary language (see commView)
  let topVerse = 1;
  const segAt = v => segmentFor({ segments: view.segments }, v) || defaultSeg(meta, verses.length);
  setSegment(segAt(1));
  if (confCtl) confCtl.setVerse(1);

  // ---- commentary language: repaint the notes in place, English text untouched ----
  paintCommNote(el, view, commLang);
  const paintComm = () => {
    // hold the reader's place: the verse at the top of the window stays put
    const anchor = [...el.querySelectorAll('.verse')].find(p => p.getBoundingClientRect().bottom > 70);
    const before = anchor && window.scrollY > 0 ? anchor.getBoundingClientRect().top : null;
    const title = el.querySelector('#ctitle');
    if (title) { title.textContent = view.title.t; title.setAttribute('lang', view.title.lang); }
    const syn = el.querySelector('#synopsis');
    if (syn) {
      syn.setAttribute('lang', view.synopsis.lang);
      syn.querySelector('.syn-k').textContent = synLabel();
      syn.querySelector('.syn-t').textContent = view.synopsis.t;
    }
    el.querySelectorAll('#verses .vrow').forEach(row => {
      const entry = view.notes && view.notes[+row.dataset.v - 1];
      const box = row.querySelector('.vcomm');
      if (entry && box) {
        box.setAttribute('lang', entry.nl);
        box.querySelector('.vcomm-t').textContent = entry.n;
      }
      const kinds = row.querySelector('.vnotes');
      if (entry && kinds) kinds.outerHTML = verseNotesHtml(entry, +row.dataset.v, noteCtx);
    });
    const chBox = el.querySelector('#chnotes');
    if (chBox) chBox.outerHTML = chapterNotesHtml(view.ch, noteUiLang(), cw, noteCtx);
    if (noteFilter) noteFilter.relabel(noteUiLang());
    el.querySelectorAll('#verses .fnpop').forEach(p => p.remove());
    const sec = el.querySelector('#footnotes');
    if (sec) sec.outerHTML = buildFootnotesSection(slug, c, view.notes, cw, fnUi());
    activeSeg = undefined;
    setSegment(segAt(topVerse));
    paintCommNote(el, view, commLang);
    if (before != null) window.scrollBy({ top: anchor.getBoundingClientRect().top - before, behavior: 'instant' });
    // the notes changed height: let the side pane re-align its verses to the English
    window.dispatchEvent(new Event('resize'));
  };
  let commTicket = 0;
  const showCommLang = async code => {
    commLang = code;
    storeCommLang(code);
    const my = ++commTicket;
    const tr = code !== 'en' ? await loadCommTranslation(code, slug, c) : null;
    if (my !== commTicket || !el.contains(cardEl)) return; // superseded, or the reader moved on
    view = commView(code, notes, cm, tr, comm ? comm.ch : null);
    paintComm();
  };
  const commCtl = setupCommLangControl(el, commLang, showCommLang);
  // choosing a side-by-side language brings the commentary along (turning it off does not)
  const l2Ctl = el.querySelector('#l2-ctl');
  if (l2Ctl && commCtl) l2Ctl.addEventListener('vs:l2', e => {
    const code = e.detail && e.detail.code;
    if (!code || code === commLang) return;
    commCtl.set(code);
    showCommLang(code);
  });

  // remember where this profile is reading (debounced — fires as you scroll)
  let lrTimer = null;
  const saveLastRead = v => {
    clearTimeout(lrTimer);
    lrTimer = setTimeout(() => setLastRead({ slug, c, v }), 900);
  };

  if (observer) observer.disconnect();
  const visible = new Set();
  observer = new IntersectionObserver(entriesList => {
    for (const en of entriesList) {
      const v = +en.target.dataset.v;
      if (en.isIntersecting) visible.add(v); else visible.delete(v);
    }
    if (visible.size) {
      const top = Math.min(...visible);
      topVerse = top;
      setSegment(segAt(top));
      if (confCtl) confCtl.setVerse(top);
      saveLastRead(top);
    }
  }, { rootMargin: '-15% 0px -55% 0px', threshold: 0 });
  el.querySelectorAll('.verse').forEach(p => observer.observe(p));
  // leaving the reader (any hash change) drops the observer, the document-level
  // Escape handlers and the pending last-read write, so the old chapter's DOM
  // can be collected and a late timer can't overwrite the new chapter's position
  window.addEventListener('hashchange', function cleanup() {
    if (observer) { observer.disconnect(); observer = null; }
    if (railEscHandler) { document.removeEventListener('keydown', railEscHandler); railEscHandler = null; }
    if (tocEscHandler) { document.removeEventListener('keydown', tocEscHandler); tocEscHandler = null; }
    clearTimeout(lrTimer);
  }, { once: true });

  const vParam = parseInt(params.get('v') || '', 10);
  const vEl = vParam && document.getElementById(`v${vParam}`);
  if (vEl) vEl.scrollIntoView({ block: 'center' });
  setLastRead({ slug, c, v: vParam || 1 }); // record the visit at once; scrolling refines it
}

// either off-canvas drawer (speaker rail or TOC) can be open at once on a
// narrow screen — only drop the scroll lock once neither one is
function syncDrawerScrollLock(el) {
  const anyOpen = !!el.querySelector('.speaker-rail.open') || !!el.querySelector('.reader-toc.open');
  document.body.classList.toggle('no-scroll', anyOpen);
}

/* ---- mobile: the speaker rail as a pull-over drawer ------------------- */
// On phones in portrait the right-hand rail (who is speaking, when, where)
// has no room, so it becomes an off-canvas drawer. A handle hugging the
// right edge — showing the current speaker's face — pulls it over the text.
function setupRailDrawer(el) {
  const rail = el.querySelector('#speaker-rail');
  const handle = el.querySelector('#rail-handle');
  const scrim = el.querySelector('#rail-scrim');
  const closeBtn = el.querySelector('#rail-close');
  if (!rail || !handle || !scrim) return;

  const set = open => {
    rail.classList.toggle('open', open);
    scrim.classList.toggle('open', open);
    handle.classList.toggle('tucked', open);
    handle.setAttribute('aria-expanded', open ? 'true' : 'false');
    syncDrawerScrollLock(el);
  };
  handle.addEventListener('click', () => set(true));
  scrim.addEventListener('click', () => set(false));
  closeBtn.addEventListener('click', () => set(false));
  // tapping any link inside the drawer navigates away — close it first
  rail.addEventListener('click', e => { if (e.target.closest('a')) set(false); });

  // swipe right on the drawer to push it back off-screen
  let x0 = null, y0 = null;
  rail.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  rail.addEventListener('touchend', e => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    const dy = e.changedTouches[0].clientY - y0;
    if (dx > 70 && Math.abs(dy) < 60) set(false);
    x0 = y0 = null;
  }, { passive: true });

  if (railEscHandler) document.removeEventListener('keydown', railEscHandler);
  railEscHandler = e => {
    if (e.key === 'Escape' && document.body.contains(rail) && rail.classList.contains('open')) set(false);
  };
  document.addEventListener('keydown', railEscHandler);
}
let railEscHandler = null;

/* ---- tablet/mobile: the volume→book→chapter TOC as a pull-over drawer - */
// Below 1020px the left-hand table of contents has no room either, so it
// becomes an off-canvas drawer of its own — a handle hugging the left edge
// pulls it over the text. Expanding a volume or book only toggles a panel
// open (no navigation), so the reader stays on this page; only tapping an
// actual chapter number is a real link and leaves.
function setupTocDrawer(el) {
  const toc = el.querySelector('#reader-toc');
  const handle = el.querySelector('#toc-handle');
  const scrim = el.querySelector('#toc-scrim');
  const closeBtn = el.querySelector('#toc-close');
  if (!toc || !handle || !scrim) return;

  const set = open => {
    toc.classList.toggle('open', open);
    scrim.classList.toggle('open', open);
    handle.classList.toggle('tucked', open);
    handle.setAttribute('aria-expanded', open ? 'true' : 'false');
    syncDrawerScrollLock(el);
  };
  handle.addEventListener('click', () => set(true));
  scrim.addEventListener('click', () => set(false));
  closeBtn.addEventListener('click', () => set(false));
  // tapping a chapter number navigates away — close first; expanding a
  // volume/book toggle button (not a link) leaves the drawer open
  toc.addEventListener('click', e => { if (e.target.closest('a')) set(false); });

  // swipe left on the drawer to push it back off-screen
  let x0 = null, y0 = null;
  toc.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  toc.addEventListener('touchend', e => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    const dy = e.changedTouches[0].clientY - y0;
    if (dx < -70 && Math.abs(dy) < 60) set(false);
    x0 = y0 = null;
  }, { passive: true });

  if (tocEscHandler) document.removeEventListener('keydown', tocEscHandler);
  tocEscHandler = e => {
    if (e.key === 'Escape' && document.body.contains(toc) && toc.classList.contains('open')) set(false);
  };
  document.addEventListener('keydown', tocEscHandler);
}
let tocEscHandler = null;

/* ---- study tools: highlights, notes & bookmarks on each verse --------- */
function setupStudyTools(el, slug, c, book, cm) {
  const versesEl = el.querySelector('#verses');
  const study = getStudy();
  decorateVerses(versesEl, study, slug, c);

  // chapter bookmark pill
  const bmPill = el.querySelector('#bm-chapter');
  const chRef = refOf(slug, c);
  const paintPill = on => {
    bmPill.classList.toggle('on', !!on);
    bmPill.querySelector('span').textContent = on ? 'Bookmarked' : 'Bookmark';
  };
  const d0 = getStudy();
  paintPill(d0 && d0.bookmarks.some(b => refOf(b.slug, b.c, b.v) === chRef));
  bmPill.addEventListener('click', () => {
    if (!currentUser()) { location.hash = '#/study'; return; }
    paintPill(toggleBookmark({ slug, c, title: cm.title || `${book.name} ${c}` }));
  });

  // tap a verse -> tools popover (highlight colours, note, bookmark)
  let openTools = null;
  const closeTools = () => { if (openTools) { openTools.remove(); openTools = null; } };
  versesEl.addEventListener('click', e => {
    if (e.target.closest('.vtools') || e.target.closest('.fnpop') || e.target.closest('.fn') || e.target.closest('a')) return;
    const p = e.target.closest('.verse');
    if (!p) { closeTools(); return; }
    const sel = window.getSelection && window.getSelection();
    if (sel && String(sel).length) return; // don't hijack text selection
    const v = +p.dataset.v;
    const already = openTools && openTools.dataset.v === String(v);
    closeTools();
    if (already) return;
    openTools = buildVerseTools(p, slug, c, v);
    p.insertAdjacentElement('afterend', openTools);
    openTools.dataset.v = v;
  });
}

function buildVerseTools(p, slug, c, v) {
  const box = document.createElement('div');
  box.className = 'vtools';

  const official = officialVerseUrl(slug, c, v);
  const officialLink = official ? `<a class="vt-official" href="${official}" target="_blank" rel="noopener noreferrer" title="Verse ${v} on ChurchofJesusChrist.org, with the official footnotes">Official footnotes ↗</a>` : '';

  if (!currentUser()) {
    box.innerHTML = `<div class="vt-signin">
      <a class="btn primary" href="#/study">Sign in</a>
      <span>to highlight this verse, write a note, or bookmark it. Free — kept in your browser.</span>
      ${officialLink}
    </div>`;
    return box;
  }

  const ref = refOf(slug, c, v);
  const d = getStudy();
  const cur = d.highlights[ref] && d.highlights[ref].color;
  const note = d.notes[ref];
  const bm = d.bookmarks.some(b => refOf(b.slug, b.c, b.v) === ref);

  box.innerHTML = `
    <div class="vt-row">
      <span class="vt-vlabel">v.&thinsp;${v}</span>
      ${HL_COLORS.map(cc => `<button type="button" class="vt-swatch ${cur === cc.id ? 'on' : ''}" data-color="${cc.id}" title="Highlight — ${cc.name}" style="background:${cc.hex}"></button>`).join('')}
      <button type="button" class="vt-swatch clear ${cur ? '' : 'on'}" data-color="" title="Remove highlight">⊘</button>
      <span class="vt-gap"></span>
      <button type="button" class="vt-act" data-act="note">✎ <span>${note ? 'Edit note' : 'Note'}</span></button>
      <button type="button" class="vt-act ${bm ? 'on' : ''}" data-act="bm">🔖 <span>${bm ? 'Saved' : 'Save'}</span></button>
      ${officialLink}
    </div>
    <div class="vt-note" ${note ? '' : 'hidden'}>
      <textarea rows="3" placeholder="Your note on verse ${v}…">${note ? esc(note.text) : ''}</textarea>
      <div class="vt-note-btns">
        <button type="button" class="btn primary vt-save">Save note</button>
        <button type="button" class="btn vt-del" ${note ? '' : 'hidden'}>Delete note</button>
        <span class="vt-saved" hidden>Saved ✓</span>
      </div>
    </div>`;

  const ta = box.querySelector('textarea');
  const refresh = () => refreshFlags(p, getStudy(), ref);

  box.addEventListener('click', e => {
    const sw = e.target.closest('.vt-swatch');
    if (sw) {
      const color = sw.dataset.color || null;
      setHighlight(ref, color);
      applyHighlight(p, color);
      box.querySelectorAll('.vt-swatch').forEach(b => b.classList.toggle('on', b === sw));
      return;
    }
    const act = e.target.closest('.vt-act');
    if (act && act.dataset.act === 'note') {
      const ed = box.querySelector('.vt-note');
      ed.hidden = !ed.hidden;
      if (!ed.hidden) ta.focus();
      return;
    }
    if (act && act.dataset.act === 'bm') {
      const on = toggleBookmark({ slug, c, v });
      act.classList.toggle('on', !!on);
      act.querySelector('span').textContent = on ? 'Saved' : 'Save';
      refresh();
      return;
    }
    if (e.target.closest('.vt-save')) {
      setNote(ref, ta.value);
      const hasText = !!ta.value.trim();
      box.querySelector('.vt-del').hidden = !hasText;
      box.querySelector('[data-act=note] span').textContent = hasText ? 'Edit note' : 'Note';
      const ok = box.querySelector('.vt-saved');
      ok.hidden = false;
      setTimeout(() => { ok.hidden = true; }, 1400);
      refresh();
      return;
    }
    if (e.target.closest('.vt-del')) {
      setNote(ref, '');
      ta.value = '';
      box.querySelector('.vt-note').hidden = true;
      box.querySelector('.vt-del').hidden = true;
      box.querySelector('[data-act=note] span').textContent = 'Note';
      refresh();
    }
  });

  return box;
}

/* ---- commentary toggle (remembered across visits) ---------------------- */
const COMM_KEY = 'vs:commentary';
function setupCommentaryToggle(el) {
  const btn = el.querySelector('#comm-toggle');
  const versesEl = el.querySelector('#verses');
  if (!btn || !versesEl) return;
  let on = true;
  try { on = localStorage.getItem(COMM_KEY) !== '0'; } catch (e) { /* private mode etc. */ }
  const paint = () => {
    versesEl.classList.toggle('comm-off', !on);
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.querySelector('span').textContent = on ? 'On' : 'Off';
  };
  paint();
  btn.addEventListener('click', () => {
    on = !on;
    try { localStorage.setItem(COMM_KEY, on ? '1' : '0'); } catch (e) { /* ignore */ }
    paint();
  });
}

/* ---- footnotes: tap a lettered marker to see that note under the verse -- */
// getNotes()/getUi() give the notes in the commentary language now showing
function setupFootnotes(el, slug, c, getNotes, getUi) {
  const versesEl = el.querySelector('#verses');
  if (!versesEl || !getNotes()) return;
  let openPop = null;
  const close = () => { if (openPop) { openPop.remove(); openPop = null; } };
  // keyboard: Enter/Space on a marker acts like a tap
  versesEl.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('fn')) { e.preventDefault(); e.target.click(); }
  });
  versesEl.addEventListener('click', e => {
    if (e.target.closest('.fnpop-x')) { close(); return; }
    if (e.target.closest('.fnpop-all')) {
      close();
      const sec = el.querySelector('#footnotes');
      if (sec) sec.scrollIntoView({ block: 'start' });
      return;
    }
    const btn = e.target.closest('.fn');
    if (!btn) return;
    const p = btn.closest('.verse');
    const v = +p.dataset.v;
    const letter = btn.textContent.trim();
    const entry = getNotes()[v - 1];
    const f = entry && entry.f && entry.f[+btn.dataset.i];
    const same = openPop && openPop.isConnected && openPop.dataset.fn === btn.dataset.fn;
    close();
    if (same || !f) return;
    openPop = buildFootnotePop(slug, c, v, letter, f, getUi());
    openPop.dataset.fn = btn.dataset.fn;
    // sits right under the verse, inside the verse column — the study-tools
    // popover (if open) stays where it is
    p.insertAdjacentElement('afterend', openPop);
  });
}

const defaultSeg = (meta, n) => ({ s: 1, e: n, speaker: meta.narrator, to: 'reader', note: `${meta.book}: the narrator addresses the reader` });

function renderSpeakerCard(cardEl, seg, ents, meta) {
  if (!seg) { cardEl.innerHTML = ''; return; }
  const spk = ents.byId[seg.speaker];
  const aud = ents.byId[seg.to];
  cardEl.innerHTML = `
    <div class="sc-label">Now speaking — verses ${seg.s}–${seg.e}</div>
    <div class="sc-duo">
      <a class="sc-portrait" href="#/character/${esc(seg.speaker)}">
        ${avatar(spk)}
        <div class="who">${spk ? esc(spk.name) : esc(seg.speaker)}</div>
        <div class="role">${spk ? esc(spk.title || '') : ''}</div>
      </a>
      <div class="sc-arrow"><span class="to-label">speaking to</span>➤</div>
      <a class="sc-portrait small" href="#/character/${esc(seg.to)}">
        ${avatar(aud)}
        <div class="who">${aud ? esc(aud.name) : esc(seg.to || '')}</div>
      </a>
    </div>
    ${seg.note ? `<div class="sc-note"${seg.noteLang ? ` lang="${esc(seg.noteLang)}"` : ''}>${esc(seg.note)}</div>` : ''}
    <div class="sc-verses">Voices change as you scroll — from ${esc(meta.book)}'s segment notes.</div>`;
}

function renderMiniTimeline(el, yearNum, vol) {
  if (!el) return;
  const [min, max] = MINI_RANGE[vol.id] || [-600, 421];
  const w = 260, h = 46;
  const x = v => 12 + (Math.max(min, Math.min(max, v)) - min) / (max - min) * (w - 24);
  const step = Math.round((max - min) / 4);
  let marks = '';
  for (let i = 0; i <= 4; i++) {
    const y = min + i * step;
    const lab = vol.id === 'dc' ? y : (y < 0 ? -y + ' BC' : 'AD ' + y);
    marks += `<line x1="${x(y)}" y1="18" x2="${x(y)}" y2="26" stroke="#3a3225" stroke-width="1"/>
      <text x="${x(y)}" y="40" fill="#8a8069" font-size="8" text-anchor="middle">${lab}</text>`;
  }
  const pos = yearNum == null ? null : x(yearNum);
  const era = vol.id === 'bom' ? 'lehite' : vol.id;
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}">
    <line x1="12" y1="22" x2="${w - 12}" y2="22" stroke="#3a3225" stroke-width="2"/>${marks}
    ${pos != null ? `<circle cx="${pos}" cy="22" r="5" fill="var(--gold)"/><circle cx="${pos}" cy="22" r="8" fill="none" stroke="var(--gold)" stroke-opacity=".4"/>` : ''}
  </svg>
  <div style="text-align:center"><a href="#/timeline${yearNum != null ? `?y=${yearNum}&era=${era}` : ''}" style="font-size:11.5px">Open full timeline →</a></div>`;
}

// ---- drill-up/drill-down chapter browser (below the reader) ----
// Levels: volumes (the standard works) -> books of a volume -> chapters of a book.
// You can back up from your current chapter to its sibling books, up again to the
// standard works, then drill into any volume, book, and chapter.
function setupChapterBrowser(el, vol, book, curChapter) {
  const toggle = el.querySelector('#cb-toggle');
  const panel = el.querySelector('#cb-panel');
  const crumbs = el.querySelector('#cb-crumbs');
  const grid = el.querySelector('#cb-grid');
  if (!toggle || !panel) return;

  const state = { level: 'chapters', volId: vol.id, bookSlug: book.slug };

  const render = () => {
    const v = VOLUMES.find(x => x.id === state.volId) || vol;
    const b = bookBySlug[state.bookSlug] || book;
    const isDC = slug => slug === 'dc';
    // breadcrumb trail — each crumb jumps to that level
    const trail = [`<button class="cb-crumb" data-to="volumes">The Standard Works</button>`];
    if (state.level === 'books' || state.level === 'chapters') {
      trail.push('<span class="cb-sep">›</span>');
      trail.push(`<button class="cb-crumb" data-to="books">${esc(v.name)}</button>`);
    }
    if (state.level === 'chapters') {
      trail.push('<span class="cb-sep">›</span>');
      trail.push(`<span class="cb-crumb current">${isDC(b.slug) ? 'Sections' : esc(b.name)}</span>`);
    }
    const upTo = state.level === 'chapters' ? 'books' : state.level === 'books' ? 'volumes' : null;
    crumbs.innerHTML = (upTo ? `<button class="cb-up" data-to="${upTo}">↑ Up</button>` : '') + `<div class="cb-trail">${trail.join('')}</div>`;

    if (state.level === 'volumes') {
      grid.className = 'cb-grid cb-volumes';
      grid.innerHTML = VOLUMES.map(x => `<button class="cb-vol ${x.id === vol.id ? 'here' : ''}" data-vol="${x.id}" style="border-left:3px solid ${x.color}">
          <span class="cb-vol-name" style="color:${x.color}">${esc(x.name)}</span>
          <span class="cb-vol-sub">${x.id === 'dc' ? '138 sections' : x.books.length + ' books'}</span>
        </button>`).join('');
    } else if (state.level === 'books') {
      grid.className = 'cb-grid cb-books';
      grid.innerHTML = v.books.map(bk => `<button class="cb-book ${bk.slug === book.slug ? 'here' : ''}" data-book="${bk.slug}">
          ${esc(bk.name)}<span class="cb-book-n">${bk.chapters}</span>
        </button>`).join('');
    } else {
      grid.className = 'cb-grid cb-chapters';
      const word = isDC(b.slug) ? 'Section' : 'Chapter';
      grid.innerHTML = `<div class="cb-chapters-head">${esc(b.name)} — ${b.chapters} ${word.toLowerCase()}${b.chapters > 1 ? 's' : ''}</div>`
        + Array.from({ length: b.chapters }, (_, i) =>
          `<a class="cb-ch ${b.slug === book.slug && i + 1 === curChapter ? 'here' : ''}" href="#/read/${b.slug}/${i + 1}">${i + 1}</a>`).join('');
    }
  };

  toggle.addEventListener('click', () => {
    const open = panel.hidden;
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.classList.toggle('open', open);
    if (open) render();
  });

  el.querySelector('#chapter-browser').addEventListener('click', e => {
    const crumb = e.target.closest('[data-to]');
    if (crumb) { state.level = crumb.dataset.to; render(); return; }
    const volBtn = e.target.closest('[data-vol]');
    if (volBtn) { state.volId = volBtn.dataset.vol; state.level = 'books'; render(); return; }
    const bookBtn = e.target.closest('[data-book]');
    if (bookBtn) { state.bookSlug = bookBtn.dataset.book; state.level = 'chapters'; render(); return; }
    // chapter links are real <a> hashes — the router handles them
  });
}

// ---- auto-link recognized names inside the verse text --------------------
// Scoped to THIS chapter's cast (already computed for the "Cast of this
// chapter" card), so "Jacob" in a Book of Mormon chapter links to Jacob son
// of Lehi, not the Old Testament patriarch — no cross-volume ambiguity.

const VERSE_NAME_BLOCK = new Set([
  'god', 'jesus', 'christ', 'lord', 'angel', 'king', 'queen', 'father', 'mother',
  'son', 'daughter', 'man', 'woman', 'land', 'city', 'people', 'church', 'spirit',
  'multitude', 'house', 'word', 'day', 'night', 'voice', 'brother', 'sister',
  'elder', 'elders', 'saints', 'nations', 'disciples', 'reader', 'records', 'plates',
]);
const VERSE_DIVINE_IDS = new Set(['jesus-christ', 'god-the-father', 'holy-ghost', 'the-lord', 'angel']);
const VERSE_GROUP_NAMES = {
  nephites: 'Nephites', lamanites: 'Lamanites', jaredites: 'Jaredites', zoramites: 'Zoramites',
  israelites: 'Israelites', philistines: 'Philistines', babylonians: 'Babylonians', pharisees: 'Pharisees',
};

// "Alma the Younger" -> "Alma"; "Ammon (of Zarahemla)" -> "Ammon"; "Mosiah₂" -> "Mosiah" —
// strips titles/subscripts/parentheticals so the name matches how scripture text actually reads.
function shortCharacterName(name) {
  return name
    .replace(/^(King|Queen|Captain|Chief|Bishop|President|Brother|Sister|Elder|Prophet|Governor|An|The)\s+/i, '')
    .replace(/[₀-₉]+/g, '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .split(/\s+the\s+/i)[0]
    .trim();
}

function buildVerseNameMap(castIds, ents, place, mapParam) {
  const map = {};
  const collided = new Set();
  const claim = (name, href) => {
    if (!name || name.length < 3 || VERSE_NAME_BLOCK.has(name.toLowerCase())) return;
    if (map[name] && map[name] !== href) { collided.add(name); return; }
    map[name] = href;
  };
  for (const id of castIds) {
    if (VERSE_DIVINE_IDS.has(id)) continue;
    const e = ents.byId[id];
    if (!e) continue;
    const short = e.isGroup ? VERSE_GROUP_NAMES[id] : shortCharacterName(e.name);
    if (short) claim(short, `#/character/${esc(id)}`);
  }
  if (place && place.name && place.name.length >= 4) claim(place.name, `#/map?place=${esc(place.id)}&m=${mapParam}`);
  for (const n of collided) delete map[n];
  return map;
}

// Also drops the lettered footnote markers (from footnotes.js) into the text
// at their character positions — a marker that lands inside a linked name is
// emitted right after the link, so links and HTML escaping stay intact.
function linkifyVerse(text, nameMap, markers = [], v = 0) {
  let mi = 0;
  const marks = [...markers].sort((a, b) => a.pos - b.pos);
  // plain text from..to, with any markers that fall in it dropped in place
  const plain = (from, to) => {
    let out = '', at = from;
    while (mi < marks.length && marks[mi].pos <= to) {
      const pos = Math.max(at, marks[mi].pos);
      out += esc(text.slice(at, pos)) + markerHtml(v, marks[mi].letter, marks[mi].i);
      at = pos; mi++;
    }
    return out + esc(text.slice(at, to));
  };
  const names = Object.keys(nameMap).sort((a, b) => b.length - a.length);
  if (!names.length) return plain(0, text.length);
  const pattern = names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const re = new RegExp('\\b(' + pattern + ')\\b', 'g');
  let out = '', last = 0, m;
  while ((m = re.exec(text))) {
    out += plain(last, m.index);
    out += `<a class="vname" href="${nameMap[m[1]]}">${esc(m[1])}</a>`;
    last = re.lastIndex;
    // markers whose word ends inside the link follow it immediately
    while (mi < marks.length && marks[mi].pos <= last) { out += markerHtml(v, marks[mi].letter, marks[mi].i); mi++; }
  }
  out += plain(last, text.length);
  return out;
}
