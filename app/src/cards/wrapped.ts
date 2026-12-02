/* THE ANNUAL — a year's Wrapped, as a special issue of the press.

   Picked by the owner on 2026-12-02 from three directions (the other two live
   on the local branch prototype/wrapped-directions). One fact per leaf, a huge
   Playfair figure, and every leaf printed on a different stock, so flipping
   through reads as turning the pages of one magazine.

   Every leaf is a fixed 688 × 1248 card: a 720 × 1280 leaf with the mat, saved
   at 2× as 1440 × 2560 — 9:16, the shape a story is posted in. Pure HTML
   strings, like every other card in the app, so the export path that already
   rasterizes reviews and collages takes these unchanged.

   The die-cut stickers follow DESIGN.md's sticker rule: a colour and a shape,
   drawn, with a white rim on its own path. Never emoji, never on a cover. */

import { escapeHtml as e, fmtRating } from '../format'
import { handVars } from '../fonts'
import { BRAND, mark, starSvg } from './assets'
import type { Award, AwardId } from '../wrapped/awards'
import { MONTH_LONG, MONTH_SHORT, type LeafRef, type YearStats } from '../wrapped/stats'

export interface Reader { name: string; face?: string }

const n = (x: number) => x.toLocaleString('en-GB')
const plural = (k: number, one: string, many = one + 's') => `${n(k)} ${k === 1 ? one : many}`
const stars = (r: number, size: number) => {
  let out = ''
  for (let i = 0; i < 5; i++) out += starSvg(Math.max(0, Math.min(1, r - i)), size)
  return `<span class="wa-stars" role="img" aria-label="${fmtRating(r)} out of 5">${out}</span>`
}
const cov = (b: { title: string; cover?: string }, cls = '') =>
  b.cover ? `<img class="wa-cov ${cls}" alt="Cover of ${e(b.title)}" src="${b.cover}">` : ''
const cols = (k: number) => (k <= 4 ? Math.max(1, k) : k <= 9 ? 3 : k <= 16 ? 4 : 6)
function wall(books: { title: string; cover?: string }[], max: number, cls: string) {
  const shown = books.filter((b) => b.cover)
  const cells = shown.slice(0, max).map((b) => cov(b)).join('')
  const more = shown.length > max ? `<span class="lbl ${cls}-more">+${shown.length - max} more</span>` : ''
  return { html: cells, more, count: Math.min(shown.length, max) }
}
/* deterministic lean, from the content and never random — the card rule */
const lean = (seed: string, span = 14) => {
  let h = 0
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) | 0
  return (((((h % 1000) + 1000) % 1000) / 1000 - 0.5) * span).toFixed(1)
}

/* ── Die-cut stickers ───────────────────────────────────────── */

const RIM = 'stroke="#fff" stroke-width="7" stroke-linejoin="round" paint-order="stroke"'
const INK = '#1B1917', CREAM = '#FAF8F4'
function burstPath(pts: number, r1: number, r2: number, c = 100) {
  let d = ''
  for (let i = 0; i < pts * 2; i++) {
    const a = (Math.PI * i) / pts - Math.PI / 2
    const r = i % 2 ? r2 : r1
    d += `${i ? 'L' : 'M'}${(c + r * Math.cos(a)).toFixed(1)} ${(c + r * Math.sin(a)).toFixed(1)}`
  }
  return d + 'Z'
}
function scallopPath(lobes: number, r: number, bump: number, c = 100) {
  let d = ''
  for (let i = 0; i <= lobes; i++) {
    const a = (2 * Math.PI * i) / lobes
    const x = c + r * Math.cos(a), y = c + r * Math.sin(a)
    d += i ? `A${bump} ${bump} 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}` : `M${x.toFixed(1)} ${y.toFixed(1)}`
  }
  return d + 'Z'
}
const SHAPES: Record<string, { d: string; fill: string; ink: string; ty?: number; fs?: number }> = {
  pretty: { d: scallopPath(14, 78, 17), fill: '#FAF8F4', ink: '#C2410C' },
  sad: { d: 'M100 14C100 14 40 88 40 124a60 60 0 0 0 120 0C160 88 100 14 100 14Z', fill: '#2C4A6B', ink: CREAM, ty: 132 },
  funny: { d: 'M40 40h120a20 20 0 0 1 20 20v62a20 20 0 0 1-20 20H92l-34 30 6-30H40a20 20 0 0 1-20-20V60a20 20 0 0 1 20-20Z', fill: '#F6EBD9', ink: INK, ty: 100 },
  swoon: { d: 'M100 172C46 130 18 100 18 68 18 42 38 24 62 24c17 0 30 9 38 23 8-14 21-23 38-23 24 0 44 18 44 44 0 32-28 62-82 104Z', fill: '#C2410C', ink: CREAM, ty: 98 },
  shock: { d: burstPath(12, 88, 62), fill: '#DCA94C', ink: INK },
  rant: { d: burstPath(9, 90, 50), fill: INK, ink: CREAM, fs: 24 },
  loud: { d: 'M22 70h156a14 14 0 0 1 14 14v32a14 14 0 0 1-14 14H22a14 14 0 0 1-14-14V84a14 14 0 0 1 14-14Z', fill: '#C2410C', ink: CREAM },
  brief: { d: 'M30 64h112l38 36-38 36H30a12 12 0 0 1-12-12V76a12 12 0 0 1 12-12Z M138 100a9 9 0 1 0 .1 0Z', fill: '#DAE4EE', ink: INK, ty: 108 },
  hottake: { d: scallopPath(10, 76, 22), fill: '#8F958C', ink: CREAM },
  wow: { d: burstPath(12, 88, 64), fill: '#DCA94C', ink: INK },
  one: { d: scallopPath(16, 70, 14), fill: '#C2410C', ink: CREAM, fs: 34 },
  winner: { d: scallopPath(18, 74, 13), fill: '#DCA94C', ink: INK, fs: 22 },
}

function sticker(kind: keyof typeof SHAPES, word: string, size: number, cls = '') {
  const s = SHAPES[kind]
  const fs = s.fs ?? (word.length > 5 ? 22 : 28)
  /* the ribbon tails sit under the winner's rosette, cut from the same sheet */
  const tails = kind === 'winner'
    ? `<path d="M70 150l-18 46 26-10 14 22 12-52Z M130 150l18 46-26-10-14 22-12-52Z" fill="#C2410C" ${RIM}/>`
    : ''
  return `<svg class="wa-sticker ${cls}" width="${size}" height="${size}" viewBox="0 0 200 220" style="--lean:${lean(word)}deg" aria-hidden="true">
    ${tails}<path d="${s.d}" fill="${s.fill}" fill-rule="evenodd" ${RIM}/>
    <text x="100" y="${s.ty ?? 109}" text-anchor="middle" fill="${s.ink}" font-family="'IBM Plex Mono',monospace"
      font-size="${fs}" font-weight="500" letter-spacing="2">${e(word.toUpperCase())}</text>
  </svg>`
}

/* ── The shell ──────────────────────────────────────────────── */

const GROUND: Record<string, string> = {
  open: 'card--coal', pages: 'card--canary', best: '', ratings: 'card--seaglass', months: 'card--mint',
  formats: 'card--tangerine', awards: 'card--lilac', words: 'card--teal', clock: 'card--cobalt',
  pace: 'card--periwinkle', people: 'card--salmon', hopes: 'card--rose', close: 'card--mustard',
}
const AWARD_GROUND: Record<AwardId, string> = {
  pretty: 'card--rose', sad: 'card--blue', funny: 'card--canary', swoon: 'card--salmon', shock: 'card--tangerine',
  rant: 'card--curtain', loud: 'card--coal', brief: 'card--pistachio', hottake: 'card--quartz',
}

function shell(cls: string, s: YearStats, i: number, total: number, inner: string) {
  return `<article class="card ${cls} wa">
    <span class="patch-wrap" aria-hidden="true"><span class="patch wa-patch">${mark(360)}</span></span>
    <header class="wa-mast">
      <span class="lbl">The Annual · ${s.year}</span>
      <span class="lbl">Nº ${String(i + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}</span>
    </header>
    ${inner}
    <div class="colo wa-colo">${mark(13)}<span>${BRAND} · Wrapped ${s.year}</span></div>
  </article>`
}
const big = (label: string, figure: string, line: string, cls = '') => `<div class="wa-big">
    <div class="lbl wa-k">${label}</div>
    <div class="wa-num ${cls}">${figure}</div>
    ${line ? `<div class="wa-line">${line}</div>` : ''}
  </div>`
const rows = (r: [string, string][]) => r.length
  ? `<dl class="wa-rows">${r.map(([k, v]) => `<div><dt class="lbl">${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`
  : ''
const row = (ok: unknown, k: string, v: () => string): [string, string][] => (ok ? [[k, v()]] : [])

const HOUR = (h: number) => (h === 0 ? 'midnight' : h === 12 ? 'noon' : h < 12 ? `${h} am` : `${h - 12} pm`)
const SHIFT = (h: number) =>
  h >= 5 && h < 12 ? 'Early bird' : h < 17 && h >= 12 ? 'Afternoon writer' : h >= 17 && h < 21 ? 'Evening writer' : 'Night owl'

/* ── The leaves ─────────────────────────────────────────────── */

export function renderAnnualLeaf(ref: LeafRef, s: YearStats, i: number, total: number, who: Reader): string {
  const B = s.books.length
  const sh = (inner: string) => shell(GROUND[ref.id] ?? '', s, i, total, inner)
  switch (ref.id) {
    case 'open': {
      const w = wall(s.books, 30, 'wa-wall')
      return sh(`
        <div class="wa-open">
          <div class="lbl wa-k">${who.name ? `${e(who.name)}’s year in reading` : 'A year in reading'}</div>
          <div class="wa-year">${s.year}</div>
          <div class="wa-line">${plural(B, 'book')}, finished and written up.</div>
        </div>
        <div class="wa-wall" style="--cols:${cols(w.count)}">${w.html}</div>${w.more}`)
    }
    case 'pages': {
      /* the pile: one spine per book, as long as the book is, lying flat */
      const paged = s.books.filter((b) => b.pages)
      const pile = paged.length > 26 ? [...paged].sort((a, b) => b.pages! - a.pages!).slice(0, 26) : paged
      const most = Math.max(...pile.map((b) => b.pages!))
      const spines = pile.map((b, k) => {
        const w = 38 + (b.pages! / most) * 62
        const off = (((k * 37) % 9) - 4) * 1.6
        return `<i class="wa-spine wa-spine--${k % 6}" style="width:${w.toFixed(1)}%;margin-left:${(50 - w / 2 + off).toFixed(1)}%"></i>`
      }).join('')
      const mm = s.pages * 0.05
      const tall = mm >= 1000 ? `${(mm / 1000).toFixed(1)} m` : `${Math.max(1, Math.round(mm / 10))} cm`
      return sh(`
        ${sticker('wow', 'Wow', 150, 'wa-sticker--tr')}
        <div class="wa-top">
          <div class="lbl wa-k">Pages read</div>
          <div class="wa-num">${n(s.pages)}</div>
          <div class="wa-line">About ${n(Math.max(1, Math.round(s.pages / s.days)))} a day, every day ${s.days >= 365 ? 'of the year' : 'so far'}.</div>
        </div>
        <div class="wa-pile" style="--k:${pile.length}">${spines}</div>
        <div class="wa-pile-cap">
          <span class="lbl">About ${tall} of paper</span>
          <span class="lbl">${paged.length > pile.length ? `${pile.length} longest of ${paged.length}` : plural(pile.length, 'book')}</span>
        </div>
        ${rows([
          ...row(s.longest, 'Longest', () => `${e(s.longest!.title)} · ${n(s.longest!.pages!)}`),
          ...row(s.shortest, 'Shortest', () => `${e(s.shortest!.title)} · ${n(s.shortest!.pages!)}`),
        ])}`)
    }
    case 'best': {
      const b = s.best!
      return sh(`
        <div class="lbl wa-k wa-k--top">Book of the year</div>
        <div class="wa-hero">${cov(b, 'wa-hero-cov')}${sticker('one', 'Nº 1', 140, 'wa-sticker--hero')}</div>
        <div class="wa-bestline">
          <div><div class="title wa-t">${e(b.title)}</div><div class="by">${e(b.author)}</div></div>
          <div class="wa-rate"><span class="wa-rnum">${fmtRating(b.rating)}</span>${stars(b.rating, 20)}</div>
        </div>
        ${rows([
          ...row(s.avg, 'Average', () => `${fmtRating(s.avg!)} / 5`),
          ...row(s.fives, 'Five stars', () => plural(s.fives, 'book')),
        ])}`)
    }
    case 'ratings': {
      const max = Math.max(...s.stars)
      const who2 = (s.avg ?? 0) >= 4 ? 'A generous reader' : (s.avg ?? 0) <= 3 ? 'A tough crowd' : 'A fair judge'
      const bars = [5, 4, 3, 2, 1].map((k) => `<div class="wa-hist">
          ${stars(k, 26)}<span class="wa-hist-bar"><i style="width:${max ? (s.stars[k - 1] / max) * 100 : 0}%"></i></span>
          <span class="wa-hist-n">${s.stars[k - 1]}</span></div>`).join('')
      const fives = s.books.filter((b) => b.rating === 5 && b.cover).reverse()
      return sh(`
        <div class="wa-top">
          <div class="lbl wa-k">How you rated</div>
          <div class="wa-num wa-num--words">${who2}</div>
          <div class="wa-line">Your average was ${fmtRating(s.avg ?? 0)} out of 5.</div>
        </div>
        <div class="wa-hists">${bars}</div>
        ${fives.length ? `<div class="wa-fives">
          <div class="lbl wa-k">Five stars · ${fives.length}</div>
          <div class="wa-fives-row">${fives.slice(0, 6).map((b) => cov(b)).join('')}</div>
          ${fives.length > 6 ? `<span class="lbl wa-fives-more">+${fives.length - 6} more</span>` : ''}
        </div>` : ''}`)
    }
    case 'months': {
      const max = Math.max(...s.months)
      const bars = s.months.map((k, m) => `<div class="wa-bar${m === s.busiest!.month ? ' is-peak' : ''}">
          <span class="wa-bar-n">${k || ''}</span><i style="height:${max ? (k / max) * 100 : 0}%"></i><span class="lbl">${MONTH_SHORT[m][0]}</span></div>`).join('')
      return sh(`
        <div class="wa-top">
          <div class="lbl wa-k">Busiest month</div>
          <div class="wa-num wa-num--word">${MONTH_LONG[s.busiest!.month]}</div>
          <div class="wa-line">${plural(s.busiest!.n, 'book')} finished in one month.</div>
        </div>
        <div class="wa-bars wa-bars--tall">${bars}</div>`)
    }
    case 'formats': {
      const f = s.formats[0]
      /* two ways read the same number of times: name both, never pick one */
      const tied = s.formats.filter((x) => x.n === f.n)
      const tie = tied.length > 1 ? tied : undefined
      const sum = s.formats.reduce((t, x) => t + x.n, 0)
      const R = 150, C = 2 * Math.PI * R
      let at = 0
      const arcs = s.formats.map((x, k) => {
        const len = (x.n / sum) * C
        const gap = s.formats.length > 1 ? 6 : 0
        const out = `<circle cx="200" cy="200" r="${R}" class="wa-ring wa-ring--${k}" stroke-dasharray="${Math.max(0, len - gap).toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${(-at).toFixed(1)}"/>`
        at += len
        return out
      }).join('')
      return sh(`
        <div class="wa-top">
          <div class="lbl wa-k">How you read</div>
          ${tie
            ? `<div class="wa-num wa-num--words">${tie.slice(0, -1).map((x) => x.name).join(', ')} and ${tie[tie.length - 1].name}</div>
          <div class="wa-line">Neck and neck, ${plural(f.n, 'book')} each.</div>`
            : `<div class="wa-num wa-num--word">${f.name === 'Audiobook' ? 'Audio' : f.name}</div>
          <div class="wa-line">More than any other way, ${plural(f.n, 'book')} of ${n(B)}.</div>`}
        </div>
        <div class="wa-ringbox">
          <svg class="wa-ringsvg" viewBox="0 0 400 400" aria-hidden="true"><g transform="rotate(-90 200 200)">${arcs}</g></svg>
          <div class="wa-ringmid"><span class="wa-ringn">${n(B)}</span><span class="lbl">${B === 1 ? 'Book' : 'Books'}</span></div>
        </div>
        <div class="wa-legend">${s.formats.map((x, k) => `<div><i class="wa-key wa-key--${k}"></i><span class="lbl">${x.name}</span><b>${n(x.n)}</b></div>`).join('')}</div>
        ${s.formats.length > 1 && sum > B ? `<p class="wa-rule">Some books were read in more than one way, so the parts add up to more than ${n(B)}.</p>` : ''}`)
    }
    case 'awards': {
      /* every winner's cover, sized so one prize or nine fill the leaf the same */
      const A = s.awards.length
      const cols = A <= 2 ? A : 3
      const rowsN = Math.ceil(A / cols)
      const gridH = A <= 3 ? 560 : 760
      const tileH = (gridH - (rowsN - 1) * 20) / rowsN
      const colW = (584 - (cols - 1) * 16) / cols
      const w = Math.round(Math.min(colW, ((tileH - 70) * 2) / 3))
      const tiles = s.awards.map((a) => `<figure class="wa-awtile">
          ${a.b.cover ? `<img class="wa-cov" style="width:${w}px" alt="Cover of ${e(a.b.title)}" src="${a.b.cover}">` : `<div class="wa-hope-miss" style="width:${w}px">${e(a.b.title)}</div>`}
          <figcaption><span class="lbl">${e(a.title)}</span><span class="wa-awtile-t">${e(a.b.title)}</span></figcaption>
        </figure>`).join('')
      return sh(`
        <div class="wa-awards${A > 3 ? ' wa-awards--many' : ''}">
          ${sticker('winner', 'Winner', A > 3 ? 132 : 210, 'wa-sticker--centre')}
          <div class="title wa-awt">The Press Awards</div>
          <div class="wa-line">${plural(A, 'review')} took home a prize this year.</div>
        </div>
        <div class="wa-awgrid" style="--cols:${cols}">${tiles}</div>
        <p class="wa-rule wa-rule--c">Picked from the words in your reviews. Each review wins once.</p>`)
    }
    case 'award':
      return awardLeaf(ref.award!, s, i, total)
    case 'words': {
      const v = s.vocab
      const rest = v ? v.top.slice(1, 12) : []
      return sh(`
        ${big('Words written', n(s.words), 'in reviews nobody cut short.')}
        ${v ? `<div class="wa-wotd"><span class="lbl">Word of the year</span>
          <span class="wa-wotd-w">${e(v.top[0].w)}</span><span class="wa-wotd-n">used ${v.top[0].n} times</span></div>
          <div class="wa-cloud">${rest.map((x, k) => `<span style="font-size:${Math.round(40 - k * 2.4)}px">${e(x.w)}</span>`).join('<i>·</i>')}</div>` : ''}
        ${rows([
          ...row(s.longestReview, 'Longest review', () => `${e(s.longestReview!.b.title)} · ${n(s.longestReview!.words)}`),
          ...row(v?.bangs, 'Exclamation marks', () => n(v!.bangs)),
          ...row(s.plates, 'Plates pasted', () => n(s.plates)),
        ])}`)
    }
    case 'clock': {
      const h = s.hours!
      const max = Math.max(...h.hours)
      const spokes = h.hours.map((k, hr) => {
        const a = (hr / 24) * 2 * Math.PI - Math.PI / 2
        const r0 = 80, r1 = r0 + (max ? (k / max) * 140 : 0)
        const c = (r: number) => `${(230 + r * Math.cos(a)).toFixed(1)} ${(230 + r * Math.sin(a)).toFixed(1)}`
        return `<path d="M${c(r0)}L${c(Math.max(r0 + 3, r1))}" class="${hr === h.peak ? 'is-peak' : ''}"/>`
      }).join('')
      const lbl = [0, 6, 12, 18].map((hr) => {
        const a = (hr / 24) * 2 * Math.PI - Math.PI / 2
        return `<text x="${(230 + 56 * Math.cos(a)).toFixed(1)}" y="${(236 + 56 * Math.sin(a)).toFixed(1)}">${hr === 0 ? '12a' : hr === 12 ? '12p' : hr < 12 ? hr + 'a' : hr - 12 + 'p'}</text>`
      }).join('')
      return sh(`
        <div class="wa-top">
          <div class="lbl wa-k">When you write</div>
          <div class="wa-num wa-num--words">${SHIFT(h.peak)}</div>
          <div class="wa-line">Most reviews were written around ${HOUR(h.peak)}.</div>
        </div>
        <svg class="wa-clock" viewBox="0 0 460 460" aria-hidden="true">
          <circle cx="230" cy="230" r="74" class="wa-clock-face"/>${spokes}${lbl}
        </svg>
        <p class="wa-rule wa-rule--foot">From the ${plural(h.n, 'review')} written in the app. Goodreads imports carry no time of day.</p>`)
    }
    case 'pace': {
      /* the race: every book with a start date, fastest at the top, each bar as
         long as the read took. Past 16 books, an even sample keeps both ends. */
      const all = [...s.timed].sort((x, y) => x.days - y.days)
      const N = 16
      const lane = all.length > N ? Array.from({ length: N }, (_, k) => all[Math.round((k * (all.length - 1)) / (N - 1))]) : all
      const most = all[all.length - 1].days
      const bars = lane.map((p) => {
        const cls = p.b === s.fastest!.b && p.days === s.fastest!.days ? ' is-fast' : p.b === s.slowest!.b && p.days === s.slowest!.days ? ' is-slow' : ''
        return `<div class="wa-lane"><i class="wa-run${cls}" style="width:calc((100% - 64px) * ${Math.max(0.015, p.days / most).toFixed(4)})"></i><span class="wa-run-n">${n(p.days)}d</span></div>`
      }).join('')
      return sh(`
        <div class="wa-top">
          <div class="lbl wa-k">Fastest read</div>
          <div class="wa-num wa-num--words">${plural(s.fastest!.days, 'day')}</div>
          <div class="wa-line">${e(s.fastest!.b.title)}, start to finish.</div>
        </div>
        <div class="wa-track">${bars}</div>
        <div class="wa-legend wa-legend--pace">
          <div><i class="wa-key wa-key--fast"></i><span class="lbl">Fastest</span><b>${e(s.fastest!.b.title)} · ${plural(s.fastest!.days, 'day')}</b></div>
          <div><i class="wa-key wa-key--slow"></i><span class="lbl">Slowest</span><b>${e(s.slowest!.b.title)} · ${plural(s.slowest!.days, 'day')}</b></div>
        </div>
        <p class="wa-rule wa-rule--foot">${all.length > lane.length ? `${lane.length} of the ${all.length} books with a start date, fastest to slowest.` : `Every book with a start date, fastest to slowest.`}</p>`)
    }
    case 'people': {
      const a = s.topAuthor
      const shelf = (a ? s.authorBooks : s.books.filter((b) => b.series)).filter((b) => b.cover)
      return sh(`
        <div class="wa-top">
          <div class="lbl wa-k">${a ? 'Most read author' : 'Series kept up'}</div>
          <div class="wa-num wa-num--words">${a ? e(a.name) : plural(s.series.length, 'series', 'series')}</div>
          <div class="wa-line">${a ? `${plural(a.n, 'book')} by the same hand this year.` : 'followed from one book to the next.'}</div>
        </div>
        ${shelf.length ? `<div class="wa-shelf" style="--cols:${Math.min(4, shelf.length)}">${shelf.slice(0, 8).map((b) => cov(b)).join('')}</div>` : ''}
        ${s.series.length ? `<div class="lbl wa-k wa-k--gap">Series</div>${rows(s.series.slice(0, 4).map((x) => [e(x.name), plural(x.n, 'book')] as [string, string]))}` : ''}`)
    }
    case 'hopes': {
      const h = s.hopes
      const read = new Set(h.read)
      const tiles = h.picked.slice(0, 12).map((x) => `<div class="wa-hope">
          ${x.cover ? `<img class="wa-cov" alt="Cover of ${e(x.title)}" src="${x.cover}">` : `<div class="wa-hope-miss">${e(x.title)}</div>`}
          <span class="wa-hope-tag${read.has(x) ? ' is-read' : ''}">${read.has(x) ? 'Read' : 'Waiting'}</span>
        </div>`).join('')
      return sh(`
        <div class="wa-top">
          <div class="lbl wa-k">Hopefuls</div>
          <div class="wa-num wa-num--words">${h.read.length} of ${h.picked.length}</div>
          <div class="wa-line">picked to read, and actually read.</div>
        </div>
        <div class="wa-hopes" style="--cols:${h.picked.length <= 4 ? Math.max(2, h.picked.length) : h.picked.length <= 9 ? 3 : 4}">${tiles}</div>
        ${h.picked.length > 12 ? `<p class="wa-rule">The first 12 of ${h.picked.length} picked.</p>` : ''}`)
    }
    case 'close': {
      /* the back cover: the year at a glance, then the sign-off */
      const tiles: [string, string][] = [
        ['Books', n(B)],
        ...row(s.pages, 'Pages', () => n(s.pages)),
        ...row(s.words, 'Words written', () => n(s.words)),
        ...row(s.fives, 'Five stars', () => n(s.fives)),
        ...row(s.busiest && B > 1, 'Busiest month', () => MONTH_LONG[s.busiest!.month]),
        ...row(s.vocab, 'Word of the year', () => e(s.vocab!.top[0].w)),
        ...row(s.awards.length, 'Awards given', () => n(s.awards.length)),
        ...row(s.hopes.picked.length, 'Hopefuls read', () => `${s.hopes.read.length}/${s.hopes.picked.length}`),
      ]
      /* a short year has room for its books on the back cover too */
      const shelfOf = s.books.filter((b) => b.cover).slice(-4)
      return sh(`
        <div class="wa-back">
          ${who.face ? `<img class="wa-face" src="${who.face}" alt="">` : ''}
          <div class="title wa-backt">That was the year</div>
          ${who.name ? `<div class="wa-line">Read and written up by ${e(who.name)}.</div>` : ''}
        </div>
        <div class="wa-glance">${tiles.map(([k, v]) => `<div><span class="lbl">${k}</span><b>${v}</b></div>`).join('')}</div>
        ${tiles.length <= 4 && shelfOf.length ? `<div class="wa-shelf" style="--cols:${Math.max(3, shelfOf.length)}">${shelfOf.map((b) => cov(b)).join('')}</div>` : ''}
        <div class="wa-signoff">${mark(64)}<span class="title wa-signoff-t">See you in ${Number(s.year) + 1}</span></div>`)
    }
  }
}

function awardLeaf(a: Award, s: YearStats, i: number, total: number): string {
  const b = a.b
  /* the quote sets the type size; a short one becomes the poster and pushes
     the book to the foot, and every other prize flips too, so a run of nine
     awards never reads as one page nine times */
  const words = a.quote.replace(/<[^>]+>/g, '').split(/\s+/).filter(Boolean).length
  const size = words <= 9 ? ' wa-quote--big' : words <= 24 ? ' wa-quote--mid' : ''
  const flip = words <= 9 || s.awards.indexOf(a) % 2 === 1
  return shell(`${AWARD_GROUND[a.id]} wa--award wa--${a.id}${flip ? ' wa--flip' : ''}`, s, i, total, `
    <div class="wa-aw-head">
      <div><div class="lbl wa-k">The Press Awards</div><div class="title wa-awt">${e(a.title)}</div></div>
      ${sticker(a.id, a.sticker, 196)}
    </div>
    <div class="wa-aw-book">
      ${cov(b, 'wa-aw-cov')}
      <div><div class="title wa-aw-t">${e(b.title)}</div><div class="by">${e(b.author)}</div>
        ${b.rating > 0 ? `<div class="wa-aw-rate">${stars(b.rating, 18)}</div>` : ''}</div>
    </div>
    <blockquote class="wa-quote${size}" style="${handVars(b.hand)}" data-hand="${b.hand ?? 'kalam'}"><span class="wa-qmark" aria-hidden="true">“</span>${a.quote}</blockquote>
    ${a.by.length ? `<div class="wa-by"><span class="lbl">Won on</span>${a.by.map((w) => `<span class="wa-chip">${e(w)}</span>`).join('')}</div>` : ''}
    <p class="wa-rule">${e(a.rule)}</p>`)
}
