// Advent: a family candle calendar for the four Sundays before Christmas and
// Christmas Eve — Hope, Peace, Joy, Love, and the Christ candle. Each week has
// scripture readings (full verse text, linked into the reader), a question for
// family discussion, Tabernacle Choir recordings, and the General Conference
// talks that cite the week's passages.
//
// Readings and music live in data/advent.json; dates come from js/advent-dates.js.
import { bookBySlug, esc, isSlugLike, loadText, loadConference } from '../data.js';
import { adventState } from '../advent-dates.js';

const CANDLE = { purple: '#7b4fa8', rose: '#d77ea0', white: '#f4ecd8' };
const fmt = d => d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
const short = d => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

// only ever link to a YouTube watch page built from a plain video id
const ytUrl = id => typeof id === 'string' && /^[\w-]{11}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;

function verseRange(vs) {
  const s = vs.slice().sort((a, b) => a - b), out = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? `${s[i]}–${s[j]}` : `${s[i]}`);
    i = j;
  }
  return out.join(', ');
}
const refLabel = ([slug, c, vs]) => {
  const b = bookBySlug[slug];
  const head = slug === 'dc' ? `D&C ${c}` : `${b ? b.name : slug} ${c}`;
  return vs.length ? `${head}:${verseRange(vs)}` : head;
};

// the wreath: four candles in a ring, the Christ candle in the middle
function wreath(weeks, state) {
  const pos = [[78, 92], [134, 92], [246, 92], [302, 92], [190, 70]];
  const candles = weeks.map((w, i) => {
    const [x, top] = pos[i];
    const lit = i < state.lit;
    const h = 150 - top;
    const fill = CANDLE[w.candle] || CANDLE.purple;
    return `<a href="#advent-${esc(w.id)}" class="adv-candle${lit ? ' lit' : ''}${i === state.current && state.lit ? ' now' : ''}" data-jump="${esc(w.id)}" aria-label="${esc(w.name)} candle${lit ? ', lit' : ''}">
      <title>${esc(w.name)} — ${esc(fmt(state.dates[i]))}</title>
      ${lit ? `<ellipse class="adv-glow" cx="${x}" cy="${top - 16}" rx="26" ry="30"/>` : ''}
      <rect x="${x - 13}" y="${top}" width="26" height="${h}" rx="4" fill="${fill}"/>
      <rect x="${x - 13}" y="${top}" width="7" height="${h}" rx="3" fill="#fff" opacity=".14"/>
      <line x1="${x}" y1="${top}" x2="${x}" y2="${top - 7}" stroke="#2a2218" stroke-width="2"/>
      ${lit ? `<path class="adv-flame" d="M${x} ${top - 30} q9 12 0 23 q-9 -11 0 -23Z"/>` : ''}
      <text x="${x}" y="${170}" text-anchor="middle">${esc(w.name)}</text>
    </a>`;
  }).join('');
  return `<svg class="adv-wreath" viewBox="0 20 380 165" role="img" aria-label="Advent wreath, ${state.lit} of 5 candles lit">
    <ellipse cx="190" cy="152" rx="172" ry="22" fill="#1f3a26"/>
    <g fill="#2f5a36">${Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * Math.PI * 2;
      return `<ellipse cx="${(190 + Math.cos(a) * 160).toFixed(1)}" cy="${(152 + Math.sin(a) * 18).toFixed(1)}" rx="20" ry="7" transform="rotate(${(Math.cos(a) * 25).toFixed(1)} ${(190 + Math.cos(a) * 160).toFixed(1)} ${(152 + Math.sin(a) * 18).toFixed(1)})"/>`;
    }).join('')}</g>
    <g fill="#b8524f">${[40, 105, 160, 225, 285, 345].map((x, i) => `<circle cx="${x}" cy="${i % 2 ? 160 : 146}" r="4.5"/>`).join('')}</g>
    ${candles}
  </svg>`;
}

export async function renderAdvent(el) {
  const data = await fetch('data/advent.json').then(r => r.json());
  const weeks = data.weeks.slice(0, 5);
  const state = adventState();
  const { dates, lit, current, daysToChristmas, year } = state;

  let status;
  if (lit === 0) status = `Advent ${year} begins ${fmt(dates[0])}. Light the first candle — Hope — that evening.`;
  else if (daysToChristmas > 0) status = `This week: <strong>${esc(weeks[current].name)}</strong> · ${lit} of 5 candles lit · ${daysToChristmas} day${daysToChristmas === 1 ? '' : 's'} until Christmas.`;
  else status = `All five candles are lit — Merry Christmas!`;

  const weekHtml = (w, i) => `
    <section class="adv-week${i === current && lit && daysToChristmas >= 0 ? ' now' : ''}" id="advent-${esc(w.id)}" style="--cc:${CANDLE[w.candle] || CANDLE.purple}">
      <header>
        <div class="adv-week-when">${i < 4 ? `Week ${i + 1}` : 'Christmas Eve'} · ${esc(fmt(dates[i]))}${i < lit ? ' · <span class="adv-lit">lit</span>' : ''}</div>
        <h2><span class="adv-dot"></span>${esc(w.name)}<small>${esc(w.symbol)}</small></h2>
        <p class="adv-intro">${esc(w.intro)}</p>
      </header>
      <div class="adv-cols">
        <div class="adv-readings">
          <h3>Read together</h3>
          ${w.readings.map(r => {
            const [slug, c, vs] = r.ref;
            if (!isSlugLike(slug) || !bookBySlug[slug]) return '';
            return `<article class="adv-reading">
              <div class="adv-ref"><a href="#/read/${slug}/${+c}${vs.length ? `?v=${+vs[0]}` : ''}">${esc(refLabel(r.ref))}</a><span>${esc(r.note || '')}</span></div>
              <div class="adv-text" data-ref="${esc(JSON.stringify(r.ref))}"></div>
            </article>`;
          }).join('')}
          <div class="adv-question"><strong>Talk about it:</strong> ${esc(w.question)}</div>
        </div>
        <aside class="adv-side">
          <h3>Sing &amp; listen</h3>
          <p class="adv-small">The Tabernacle Choir at Temple Square</p>
          ${w.music.map(m => {
            const u = ytUrl(m.yt);
            return u ? `<a class="adv-song" href="${u}" target="_blank" rel="noopener noreferrer">
              <span class="adv-play" aria-hidden="true">▶</span>
              <span><strong>${esc(m.title)}</strong><small>${esc(m.why || '')}</small></span></a>` : '';
          }).join('')}
          <h3>In General Conference</h3>
          <div class="adv-conf" data-week="${i}"><span class="adv-small">Looking for talks on these verses…</span></div>
        </aside>
      </div>
    </section>`;

  el.innerHTML = `<div class="wrap adv">
    <div class="eyebrow">A family Advent calendar · ${year}</div>
    <h1 class="page-title">Advent</h1>
    <p class="section-intro">On each of the four Sundays before Christmas, light a candle and read about the Savior’s coming —
      <strong>Hope</strong>, <strong>Peace</strong>, <strong>Joy</strong> and <strong>Love</strong> — then the Christ candle on Christmas Eve.
      Each week has passages from the Bible and the Book of Mormon to read aloud, a question to talk about, and music from the Tabernacle Choir.</p>
    <div class="adv-top">
      ${wreath(weeks, state)}
      <div class="adv-plan">
        <p class="adv-status">${status}</p>
        <ol>${weeks.map((w, i) => `<li class="${i < lit ? 'done' : ''}${i === current && lit ? ' now' : ''}"><a href="#advent-${esc(w.id)}" data-jump="${esc(w.id)}"><span class="adv-dot" style="--cc:${CANDLE[w.candle]}"></span>${esc(short(dates[i]))} — ${esc(w.name)}</a></li>`).join('')}</ol>
      </div>
    </div>
    ${weeks.map(weekHtml).join('')}
    <p class="gc-credit">Scripture text: public-domain editions. Music links open the Tabernacle Choir’s official YouTube channel.
      Conference citations: BYU Scripture Citation Index. Candle meanings follow a common Advent tradition; families name and order them in different ways.</p>
  </div>`;

  // in-page jumps without disturbing the hash route
  el.querySelectorAll('[data-jump]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    const t = el.querySelector('#advent-' + a.dataset.jump);
    if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  if (lit && daysToChristmas >= 0 && current > 0) {
    setTimeout(() => { const t = el.querySelector('#advent-' + weeks[current].id); if (t) t.scrollIntoView({ block: 'start' }); }, 0);
  }

  fillVerses(el);
  fillConference(el, weeks);
}

// verse text, one fetch per book; long passages fold after six verses
async function fillVerses(el) {
  const nodes = [...el.querySelectorAll('.adv-text')];
  const slugs = [...new Set(nodes.map(n => JSON.parse(n.dataset.ref)[0]))];
  const texts = Object.fromEntries(await Promise.all(slugs.map(async s => [s, await loadText(s).catch(() => null)])));
  for (const n of nodes) {
    const [slug, c, vs] = JSON.parse(n.dataset.ref);
    const ch = texts[slug] && texts[slug].chapters[c - 1];
    if (!ch) continue;
    const list = vs.length ? vs : ch.map((_, i) => i + 1);
    const lines = list.filter(v => ch[v - 1]).map((v, k) => `<p${k > 0 && v !== list[k - 1] + 1 ? ' class="gap"' : ''}><sup>${v}</sup>${esc(ch[v - 1])}</p>`);
    if (lines.length > 6) {
      n.innerHTML = lines.slice(0, 5).join('') + `<div class="adv-more" hidden>${lines.slice(5).join('')}</div><button type="button" class="conf-show-more">Show all ${lines.length} verses</button>`;
      const b = n.querySelector('button');
      b.addEventListener('click', () => { n.querySelector('.adv-more').hidden = false; b.remove(); });
    } else n.innerHTML = lines.join('');
  }
}

// talks citing the most of a week's passages (from the reader's conference files)
async function fillConference(el, weeks) {
  await Promise.all(weeks.map(async (w, i) => {
    const box = el.querySelector(`.adv-conf[data-week="${i}"]`);
    const score = new Map();
    await Promise.all(w.readings.map(async r => {
      const [slug, c, vs] = r.ref;
      const conf = await loadConference(slug, c);
      if (!conf || !Array.isArray(conf.cites)) return;
      for (const [ti, cvs] of conf.cites) {
        const t = conf.talks[ti];
        if (!t || !isSlugLike(t.id)) continue;
        const hit = !vs.length || !cvs.length || cvs.some(v => vs.includes(v));
        if (!hit) continue;
        const s = score.get(t.id) || { t, n: 0 };
        s.n++;
        score.set(t.id, s);
      }
    }));
    const top = [...score.values()].sort((a, b) => b.n - a.n || b.t.y - a.t.y || (b.t.s === 'O') - (a.t.s === 'O')).slice(0, 4);
    if (!box) return;
    box.innerHTML = top.length ? top.map(({ t, n }) => `<a class="adv-talk" href="#/conference/talk/${t.id}">
        <strong>${esc(t.ti)}</strong><small>${t.s === 'A' ? 'April' : 'October'} ${esc(t.y)} · ${esc(t.sp)}${n > 1 ? ` · cites ${n} of these passages` : ''}</small></a>`).join('')
      : '<span class="adv-small">No talks cite these exact verses.</span>';
  }));
}
