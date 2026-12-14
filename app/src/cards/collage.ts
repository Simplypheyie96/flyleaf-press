/* The seven monthly-collage renderers — pure HTML-string generators over the
   month's finished reviews. Flexible to any month size; a month can be viewed
   (and shared) at any point, not only at its end. */

import type { Review, StyleId } from '../types'
import { SHAPE_CARD_W } from '../types'
import { escapeHtml, fmtRating, monthKey, monthName } from '../format'
const prettyShort = (iso: string) => { const d = new Date(`${iso}T12:00:00`); return isNaN(+d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }
import { BRAND, MRZ_BRAND, mark, starSvg } from './assets'

export interface MonthData {
  name: string
  books: Review[]
  /* A year is rendered by these same seven styles, and deliberately so: they
     are seven printed objects, not seven month-shaped ones, and a contact
     sheet or a listings board holds a year as readily as it holds a March.
     Seven more renderers would make twenty-one, triple the QA surface, and add
     no idea. What genuinely differs over a year is the arithmetic — "Mostly ·
     Physical" says almost nothing across a hundred books, while "Busiest ·
     March" says something no month card can — so the span changes the STATS
     and nothing else. */
  /* And a month's HOPEFULS are rendered by the same seven, for the same
     reason plus one more: the point of the list is to hand it to somebody, and
     the object it is handed on should be one of the seven this app already
     makes. What the span takes away is the VERDICT — a book nobody has read
     yet has no rating, and printing 0.0 under a row of empty stars would be
     inventing an opinion, which is the one thing the review form refuses to
     do. Each style says "not yet" in its own words instead. */
  /* And a fourth span, which is the only one that is not a LIST: one book,
     the one currently in hand, on a card shaped to be posted as a story. It
     earns a span rather than a flag because every branch that asks "is there
     a verdict here?" has to answer no for exactly the same reason hopefuls
     does, and because the head's count line has something else to say when
     the count is always one. */
  span?: 'month' | 'year' | 'hopefuls' | 'reading'
  /* a hopefuls-shaped list of the books in hand right now (several at once):
     counted and labelled as reading, not as waiting */
  inHand?: boolean
  /* a solo card for a book put down partway */
  stopped?: boolean
  /* a solo card standing in for a review with nothing written: it carries the
     stars when there are any, and the two dates */
  verdict?: boolean
  /* Whether this card is being composed on the BROAD column (Large card,
     988px) rather than the standard 688px one every screen shows.

     It is here because the wider card exists to hold MORE, not to draw the
     same thing bigger. The aspect fit below is scale-invariant — a cell and
     the row it sits in both grow with the card, so the leaf's proportions come
     out identical — which means the chooser, left to itself, hands the broad
     column the same column count and simply inflates every cover. That was the
     complaint. `wide` is the one fact that lets the count move. */
  wide?: boolean
  /* Set by the export only, which fits the grid to its frame: how many covers
     to a row, and whether the cells drop their captions because the covers
     have grown too small to carry them legibly. */
  cols?: number
  bare?: boolean
  /* a list style whose rows would run past the frame: drawn as the cover grid
     its hopefuls card already uses, each cell keeping its rating */
  packed?: boolean
  /* one image of a collage split across several: which, of how many, where
     its books start in the whole list, and the whole list, which the head and
     the stats still describe */
  part?: { no: number; of: number; start: number; all: Review[] }
  /* Who is reading it. Only the story card prints this, and only because a
     card somebody posts to their own feed is the one card in the app that is
     ABOUT its reader as much as about the book — every other card is a record
     of the reading and signs itself with the colophon alone. Optional
     throughout: a reader who never set a name gets a card that simply closes
     on the mark, which is what every other card does. */
  /* `face` is the drawn face as a DATA URI, already resolved — not the seed.
     The card is a template-literal string and cannot mount <Face/>, and
     reaching from a card renderer into a component to generate one would put
     the avatar library in this module's import graph for the sake of eleven
     characters. The page that builds the card already holds the settings row,
     so it does the lookup and hands over bytes. */
  reader?: { name: string; face?: string }
}

/* Whether this card is a list of intentions rather than a record of reading.
   Read at every site that would otherwise print a rating. */
function tbr(m: MonthData): boolean {
  return m.span === 'hopefuls' || m.span === 'reading'
}

/* One book, on a card with a fixed frame rather than a list that grows. */
function solo(m: MonthData): boolean {
  return m.span === 'reading'
}

/* A book put down partway stays on its month's card, marked DNF. It may carry
   stars (shown beside the mark) or none (the mark stands alone); either way
   no average counts it. */
const rated = (bs: Review[]) => bs.filter((b) => !b.dnf)
const avgOf = (bs: Review[]) => { const r = rated(bs); return r.reduce((s, b) => s + b.rating, 0) / (r.length || 1) }
function rateNum(b: Review): string { return b.dnf && !b.rating ? '' : fmtRating(b.rating) }
function rateStars(b: Review, size: number, fillCol: string, lineCol: string): string {
  const tag = '<span class="lbl dnf-mark">DNF</span>'
  if (!b.dnf) return starsS(b.rating, size, fillCol, lineCol)
  return b.rating ? starsS(b.rating, size, fillCol, lineCol) + tag : tag
}
function starsS(r: number, size: number, fillCol: string, lineCol: string): string {
  let out = ''
  for (let i = 0; i < 5; i++) out += starSvg(Math.max(0, Math.min(1, r - i)), size, fillCol, lineCol)
  return `<span class="stars-s" role="img" aria-label="${fmtRating(r)} out of 5">${out}</span>`
}

/* Same clipped patch as the review cards: the rosette is "clipped to the card
   rectangle" by design, and letting the collage copies bleed past the edge was
   an inconsistency — and the sole reason the export mat had to be 50px. */
function patchC(size: number): string {
  return `<span class="patch-wrap" aria-hidden="true"><span class="patch">${mark(size)}</span></span>`
}

/* Deliberately NOT loading="lazy". The covers ARE the collage — a month is at
   most ~20 small pictures and there is nothing below them worth deferring for.
   Worse, the card is first laid out inside `CollapsedCard`, which clamps it, so
   every cover past the clamp starts life outside the viewport and the browser
   simply never comes back for them: measured on a six-book month, ZERO requests
   for /covers/ after expanding the card AND scrolling it, with every <img> still
   at naturalWidth 0. The board rendered as a column of empty boxes. */
function cov(b: Review, cls?: string): string {
  const art = !b.cover
    ? `<div class="cov-miss ${cls || ''}">No cover</div>`
    : `<img class="cov ${cls || ''}" alt="Cover of ${escapeHtml(b.title)}" src="${b.cover}">`
  return b.dnf ? `<span class="dnf-on">${art}<span class="dnf-stamp" aria-label="Didn't finish">DNF</span></span>` : art
}

/* Each style heads itself. One shared masthead across all five made the top
   of every collage identical and the style picker feel like a colour swap —
   the styles are five different printed objects, and the first thing you read
   is where that has to be true. They keep the same two faces and the same
   rosette; what differs is the arrangement, the rule under it, and what the
   count is called, because a contact sheet counts frames and a ledger counts
   entries. */
type HeadId =
  | 'c1' | 'c2' | 'c3' | 'c4' | 'c5' | 'c6' | 'c7'
  | 'c8' | 'c9' | 'c10' | 'c11' | 'c12'
  | 'c13' | 'c14' | 'c15' | 'c16' | 'c17' | 'c18' | 'c19' | 'c20'

function moHead(m: MonthData, id: HeadId): string {
  const n = (m.part?.all ?? m.books).length
  /* A story card is headed by what it IS, not by when it is. The month is the
     subject of a collage — twelve covers under "September 2026" is a period of
     reading — and it is beside the point on a card carrying one book somebody
     is in the middle of: the useful line is that they are reading it now, and
     the date is already in the card's own arrival. So the masthead slot says
     so plainly, in every style, and the count line under it is dropped
     entirely, since the count is always one. Each style still names ITSELF
     above the line — that is the locked exemption — but none of them invents a
     reading word of its own, which would be a second phrase saying the same
     thing in language the reader has to translate back. */
  const one = solo(m)
  const t = one ? (m.stopped ? 'Didn’t finish' : 'Currently reading') : escapeHtml(m.part ? `${m.name} · ${m.part.no} of ${m.part.of}` : m.name)
  /* A hopefuls card counts hopefuls. The per-style nouns below describe the
     OBJECT the count is printed on — frames on a contact sheet, spines on a
     shelf — and a frame is still a frame whether the book behind it has been
     read; but "6 frames" on a list of intentions never says what the list is,
     and that is the first thing somebody handed the card needs to know. So the
     count phrase carries it, in every style. */
  const hope = m.inHand ? `${n} reading now` : `${n} hopeful${n === 1 ? '' : 's'}`
  const num = (noun: string) => (tbr(m) ? hope : noun)
  /* The count's whole element, so a story card drops the line rather than
     printing an empty one — each head hangs its own rule, border or margin off
     it, and a blank `.mo-sub` would leave that chrome standing over nothing.
     The rosette is not lost with it: every card signs off with the colophon. */
  const cnt = (el: string) => (one ? '' : el)

  /* C1 · a contact sheet is labelled on its own edge, so the kicker sits above
     the month and the count is in frames */
  if (id === 'c1')
    return `<div class="mo-head mo-head--c1">
      <div class="mo-kick">Contact sheet · ${BRAND}</div>
      <div class="mo-title">${t}</div>
      ${cnt(`<div class="mo-sub">${mark(13)}<span class="lbl">${num(`${n} frame${n === 1 ? '' : 's'}`)}</span></div>`)}
    </div>`

  /* C2 · the mark leads, and the head closes on a drawn shelf edge with the
     count sitting on it — the same rail the covers stand on below */
  if (id === 'c2')
    return `<div class="mo-head mo-head--c2">
      <div class="mo-line">${mark(15)}<div class="mo-title">${t}</div></div>
      <div class="mo-edge">${cnt(`<span class="lbl">${num(`${n} spine${n === 1 ? '' : 's'}`)}</span>`)}</div>
    </div>`

  /* C3 · centred and perforated, like the top of a stub book */
  if (id === 'c3')
    return `<div class="mo-head mo-head--c3">
      <div class="mo-kick">Box office · ${BRAND}</div>
      <div class="mo-title">${t}</div>
      <div class="mo-perf"></div>
      ${cnt(`<div class="mo-sub">${mark(13)}<span class="lbl">${num(`${n} stub${n === 1 ? '' : 's'}`)}</span></div>`)}
    </div>`

  /* C4 · a board has a card pinned to it rather than a masthead printed on it,
     so the head is a small tacked slip sitting at an angle */
  if (id === 'c4')
    return `<div class="mo-head mo-head--c4">
      <div class="mo-slip">
        <svg class="mo-tack" width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
          <circle cx="7" cy="7" r="5.4" fill="var(--accent)"/>
          <circle cx="5.4" cy="5.4" r="1.7" fill="rgba(255,255,255,.55)"/>
        </svg>
        <div class="mo-title">${t}</div>
        ${cnt(`<div class="mo-sub">${mark(12)}<span class="lbl">${num(`${n} pinned`)}</span></div>`)}
      </div>
    </div>`

  /* C6 · a customs slip: the airmail label to the left of the month, and the
     count in stamps, because that is what is stuck to the sheet below */
  if (id === 'c6')
    return `<div class="mo-head mo-head--c6">
      <div class="mo-air"><span class="lbl">Par avion</span><span class="lbl">By air mail</span></div>
      <span class="mo-bars" aria-hidden="true"></span>
      <div class="mo-line">${mark(14)}<div class="mo-title">${t}</div></div>
      ${cnt(`<div class="mo-sub"><span class="lbl">${num(`${n} stamp${n === 1 ? '' : 's'} affixed`)}</span></div>`)}
    </div>`

  /* C7 · a listings board is lit from its own frame, so the head sits between
     two runs of lamps and is centred under them — nothing else here centres */
  if (id === 'c7')
    return `<div class="mo-head mo-head--c7">
      <div class="mo-lamps" aria-hidden="true"></div>
      <div class="mo-kick">Now showing · ${BRAND}</div>
      <div class="mo-title">${t}</div>
      ${cnt(`<div class="mo-sub">${mark(13)}<span class="lbl">${num(`${n} feature${n === 1 ? '' : 's'}`)}</span></div>`)}
      <div class="mo-lamps" aria-hidden="true"></div>
    </div>`

  /* C8 · a cabinet sheet is identified by the label pasted to it, so the head
     IS that label: a ruled box, not a masthead. Sheets, because a herbarium
     counts the mounts rather than the plants. */
  if (id === 'c8')
    return `<div class="mo-head mo-head--c8">
      <div class="mo-label">
        <div class="mo-kick">Cabinet of read things · ${BRAND}</div>
        <div class="mo-title">${t}</div>
        ${cnt(`<div class="mo-sub">${mark(13)}<span class="lbl">${num(`${n} sheet${n === 1 ? '' : 's'}`)}</span></div>`)}
      </div>
    </div>`

  /* C9 · a bill is centred and hammered between two heavy rules, and the month
     is set in the poster's own uppercase — the only head of the twelve where
     the month is not in title case, because a broadside has no lower case in
     its largest size. Turns, because a bill counts performances. */
  if (id === 'c9')
    return `<div class="mo-head mo-head--c9">
      <hr class="mo-bill-rule">
      <div class="mo-kick">${cnt(`${num(`${n} turn${n === 1 ? '' : 's'}`)} · `)}${BRAND} presents</div>
      <div class="mo-title">${t}</div>
      <div class="mo-sub">${mark(13)}<span class="lbl">One night only</span></div>
      <hr class="mo-bill-rule">
    </div>`

  /* C10 · a cassette is titled on the label stuck to its shell, so the head is
     that label — the hubs at either end, the side letter, the month written
     across it. Tracks, because that is what a tape holds. */
  if (id === 'c10')
    return `<div class="mo-head mo-head--c10">
      <div class="mo-shell">
        <span class="mo-hub" aria-hidden="true"></span>
        <div class="mo-shell-mid">
          <div class="mo-kick">Side A${cnt(` · ${num(`${n} track${n === 1 ? '' : 's'}`)}`)}</div>
          <div class="mo-title">${t}</div>
        </div>
        <span class="mo-hub" aria-hidden="true"></span>
      </div>
      <div class="mo-sub">${mark(12)}<span class="lbl">${BRAND} · recorded at home</span></div>
    </div>`

  /* C11 · a data page states its own type and code before anything else, in
     the machine's register, and the month is the field written into it.
     Entries, because a visa page counts crossings. */
  if (id === 'c11')
    return `<div class="mo-head mo-head--c11">
      <div class="mo-doc">
        <span class="lbl">Type P · ${BRAND}</span>
        ${cnt(`<span class="lbl">${num(`${n} entr${n === 1 ? 'y' : 'ies'}`)}</span>`)}
      </div>
      <hr class="mo-doc-rule">
      <div class="mo-line">${mark(14)}<div class="mo-title">${t}</div></div>
    </div>`

  /* C12 · a specimen sheet names the face and then shows it, so the count sits
     on the month's own baseline as a size would, over one heavy rule. Sorts,
     because a case of type is counted in sorts. */
  if (id === 'c12')
    return `<div class="mo-head mo-head--c12">
      <div class="mo-kick">Specimen sheet · ${BRAND}</div>
      <div class="mo-set">
        <div class="mo-title">${t}</div>
        ${cnt(`<span class="lbl">${num(`${n} sort${n === 1 ? '' : 's'}`)}</span>`)}
      </div>
      <hr class="mo-set-rule">
    </div>`

  /* C13 · a till roll: the shop centred over the month, the item count under
     it, and the tear-off rule a receipt is cut along */
  if (id === 'c13')
    return `<div class="mo-head mo-head--c13">
      <div class="mo-kick">${BRAND} · Reading receipt</div>
      <div class="mo-title">${t}</div>
      ${cnt(`<span class="lbl">${num(`${n} item${n === 1 ? '' : 's'}`)}</span>`)}
      <hr class="mo-cut">
    </div>`

  /* C14 · the top of a borrower's card: the card's own name, the month as the
     borrower line, and the loan count right, over a doubled rule */
  if (id === 'c14')
    return `<div class="mo-head mo-head--c14">
      <div class="mo-kick">Library card · ${BRAND}</div>
      <div class="mo-set">
        <div class="mo-title">${t}</div>
        ${cnt(`<span class="lbl">${num(`${n} loan${n === 1 ? '' : 's'}`)}</span>`)}
      </div>
    </div>`

  /* C15 · a binder page's index tab: the set named left, the count in a
     printed foil chip right */
  if (id === 'c15')
    return `<div class="mo-head mo-head--c15">
      <div>
        <div class="mo-kick">Collector's binder</div>
        <div class="mo-title">${t}</div>
      </div>
      ${cnt(`<span class="lbl mo-chip">${num(`${n} card${n === 1 ? '' : 's'}`)}</span>`)}
    </div>`

  /* C16 · the booth's lit sign: centred, the shot count beneath on a plain
     line, no rule — the strips below are the rule */
  if (id === 'c16')
    return `<div class="mo-head mo-head--c16">
      <div class="mo-kick">Photo booth · Four for one</div>
      <div class="mo-title">${t}</div>
      ${cnt(`<span class="lbl">${num(`${n} shot${n === 1 ? '' : 's'}`)}</span>`)}
    </div>`

  /* C17 · the five letters across the top of every bingo card */
  if (id === 'c17')
    return `<div class="mo-head mo-head--c17">
      <div class="mo-bingo" aria-hidden="true">${['B', 'I', 'N', 'G', 'O'].map((x) => `<span>${x}</span>`).join('')}</div>
      <div class="mo-set">
        <div class="mo-title">${t}</div>
        ${cnt(`<span class="lbl">${num(`${n} square${n === 1 ? '' : 's'}`)}</span>`)}
      </div>
    </div>`

  /* C18 · the rack's header board: centred, with a dashed fold under it */
  if (id === 'c18')
    return `<div class="mo-head mo-head--c18">
      <div class="mo-kick">Seed rack · ${BRAND}</div>
      <div class="mo-title">${t}</div>
      ${cnt(`<span class="lbl">${num(`${n} packet${n === 1 ? '' : 's'}`)}</span>`)}
    </div>`

  /* C19 · a sampler's lettering, centred between two running stitches */
  if (id === 'c19')
    return `<div class="mo-head mo-head--c19">
      <div class="mo-kick">Stitched by hand</div>
      <div class="mo-title">${t}</div>
      ${cnt(`<span class="lbl">${num(`${n} hoop${n === 1 ? '' : 's'}`)}</span>`)}
    </div>`

  /* C20 · the place card on the cloth: the head sits on a cream card of its
     own, because type cannot be read off the sprigs */
  if (id === 'c20')
    return `<div class="mo-head mo-head--c20">
      <div class="mo-kick">Laid for tea · ${BRAND}</div>
      <div class="mo-title">${t}</div>
      ${cnt(`<span class="lbl">${num(`${n} book${n === 1 ? '' : 's'}`)}</span>`)}
    </div>`

  /* C5 · a register head: month left, the range of entries right, one heavy
     rule under the pair — and that rule is the only one, which is why the
     stats strip drops its own bottom border on this style */
  return `<div class="mo-head mo-head--c5">
    <div class="mo-line">${mark(13)}<div class="mo-title">${t}</div></div>
    ${cnt(`<span class="lbl">${num(`Entries 01–${String(n).padStart(2, '0')}`)}</span>`)}
  </div>`
}

type Stat = { label: string; value: string }

/* The month in numbers. Every figure is derived from what the rows actually
   hold — a stat whose source is missing is left out rather than printed as a
   zero, so a month where nobody recorded page counts simply yields fewer
   entries instead of claiming nought pages were read.

   This half only decides WHAT the figures are. How they are arranged is
   moStats() below, and that differs per style — the strip used to be one
   shared band called identically from all five renderers, which made the
   busiest part of every collage byte-identical whichever style you picked. */
function monthStats(m: MonthData): Stat[] {
  const books = m.part?.all ?? m.books
  if (!books.length) return []

  /* A story card carries no strip. Every figure in here is a figure ABOUT a
     list — how many books, how many pages across them, which is longest — and
     with one book each of those is the same number said twice: "Pages · 300"
     over "Longest · 300 pages" over a cover whose own line already reads 300
     pages. The one book's facts belong beside the book, which is where the
     story card prints them, and a strip of restatements between the head and
     the cover is exactly the band the contact sheet's comment above complains
     about. */
  if (solo(m)) return []

  const isYear = m.span === 'year'

  /* The count is the head's, not the strip's. Every style's count line already
     carries it in the object's own words — "7 hopefuls" — and pushing a
     "Hopefuls · 7" cell here printed the same figure twice on one card, inches
     apart. A month card does not have that problem: its head says "7 frames"
     and its strip says "Books · 7", which are two different facts. */
  const out: Stat[] = tbr(m) ? [] : [{ label: 'Books', value: String(books.length) }]

  const withPages = books.filter((b) => b.pages)
  if (withPages.length) {
    const total = withPages.reduce((s, b) => s + (b.pages || 0), 0)
    /* just the total. An earlier version appended "of 4" when only some books
       carried a count; on the card it read as a fraction rather than a caveat,
       so the figure is now plainly the pages we know about. */
    out.push({ label: 'Pages', value: total.toLocaleString() })
    out.push({ label: 'Longest', value: `${Math.max(...withPages.map((b) => b.pages || 0)).toLocaleString()} pages` })
  }

  /* Every figure from here down is derived from the ratings, and a hopefuls
     card has none — an average of nothing is not 0.0, it is nothing, and the
     same rule that drops a missing page total drops these. What a list of
     intentions can say instead is how many hands it spreads across, and only
     when that is more than one: "Authors · 1" beside a count line reading "1
     hopeful" is the same fact printed twice. */
  if (tbr(m)) {
    const who = new Set(books.map((b) => b.author.trim().toLowerCase())).size
    if (who > 1) out.push({ label: 'Authors', value: String(who) })
    return out
  }

  const avg = avgOf(books)
  out.push({ label: 'Average', value: fmtRating(Math.round(avg / 0.25) * 0.25) })

  const best = (rated(books).length ? rated(books) : books).reduce((a, b) => (b.rating > a.rating ? b : a))
  out.push({ label: 'Best', value: escapeHtml(best.title) })

  /* The last figure is the one the span changes.

     Over a month, the format it was mostly read in is a real characteristic of
     those few weeks. Over a year it is very nearly always whichever format the
     reader simply prefers, which the card's own owner already knows and a
     stranger learns nothing from — the sort of statistic that makes a year look
     like a long month. Which month carried the most books is the opposite: it
     only exists at this span, and it is the shape of the reading year. */
  if (isYear) {
    const per = new Map<string, number>()
    for (const b of books) {
      const k = monthKey(b.finished)
      per.set(k, (per.get(k) || 0) + 1)
    }
    const busiest = [...per.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]
    /* Every book in a year collage has a finished date by construction, so
       `busiest` is only ever missing when there are no books — and that case
       returned above. The guard is for the type, not for a real state. */
    if (busiest) {
      /* the month alone, not "March 2026" — the card's title is already the
         year, and repeating it inside a statistic reads as a mistake */
      out.push({ label: 'Busiest', value: `${escapeHtml(monthName(busiest[0]).split(' ')[0])} · ${busiest[1]}` })
    }
    return out
  }

  /* the format the month was mostly read in — a book counts once per format
     it carries, since a multi-format read genuinely happened in both */
  const tally = new Map<string, number>()
  for (const b of books) for (const f of b.formats) tally.set(f, (tally.get(f) || 0) + 1)
  const top = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]
  if (top) out.push({ label: 'Mostly', value: escapeHtml(top[0]) })

  return out
}

/* Five arrangements of the same figures, one per style — the same fix the
   masthead got, for the same reason. Each is a thing that style's own object
   would actually carry: a rebate code, a shelf tail plate, a receipt total, a
   pinned chit, a register head. None hardcodes a count; they all take however
   many figures survived the test above. */
function moStats(m: MonthData, id: HeadId): string {
  /* a split collage prints the whole list's figures once, on its first image */
  if (m.part && m.part.no > 1) return ''
  const st = monthStats(m)
  if (!st.length) return ''

  /* C1 · the codes printed along the rebate of a strip of film: figure first,
     name of the figure after it, all on one running line. The tightest of the
     five on purpose — a contact sheet is mostly frames, and a tall band of
     cells above them is the thing pushing the frames down the card. */
  if (id === 'c1')
    return `<div class="mo-stats mo-stats--frame">
      ${st.map((x) => `<span class="mo-fr"><b>${x.value}</b><span class="lbl">${x.label}</span></span>`).join('')}
    </div>`

  /* C2 · the tail plate on a shelf: name left, a run of leader dots, figure
     hard right. Two columns, because a shelf is wide and a single column of
     six rows would stand taller than the rail underneath it. */
  if (id === 'c2')
    return `<div class="mo-stats mo-stats--plate">
      ${st.map((x) => `<div class="mo-pl"><span class="lbl">${x.label}</span><i></i><b>${x.value}</b></div>`).join('')}
    </div>`

  /* C3 · the totals block on a stub — narrow, right-aligned, boxed, with one
     line set below a doubled rule the way a total is. That line is the month's
     average, not simply the last figure: a total is a number, and whichever
     stat happened to be pushed last is usually "Mostly · Physical", which set
     large under a total rule reads as an accident rather than a sum. */
  if (id === 'c3') {
    /* on a hopefuls stub there is no average, and the pages ahead are the
       figure a total rule belongs under */
    const i = st.findIndex((x) => x.label === (tbr(m) ? 'Pages' : 'Average'))
    const tail = i >= 0 ? st[i] : st[st.length - 1]
    const head = st.filter((x) => x !== tail)
    return `<div class="mo-stats mo-stats--stub">
      <div class="mo-stub-box">
        ${head.map((x) => `<div class="mo-sr"><span class="lbl">${x.label}</span><i></i><b>${x.value}</b></div>`).join('')}
        <div class="mo-sr is-total"><span class="lbl">${tail.label}</span><i></i><b>${tail.value}</b></div>
      </div>
    </div>`
  }

  /* C4 · a board does not print a strip, it has slips tacked to it. Each
     figure is its own chit at a slight alternating tilt, so the row reads as
     things put up by hand rather than as a table. */
  if (id === 'c4')
    return `<div class="mo-stats mo-stats--chits">
      ${st.map((x, i) => `<div class="mo-chit" style="--cr:${(i % 2 ? 1 : -1) * (1 + (i % 3) * 0.5)}deg"><b>${x.value}</b><span class="lbl">${x.label}</span></div>`).join('')}
    </div>`

  /* C6 · a customs declaration: a boxed form of ruled cells, each with its
     name printed small in the corner and the figure written into the cell.
     The grid is what makes it a form rather than a list. */
  if (id === 'c6')
    return `<div class="mo-stats mo-stats--customs">
      <div class="mo-cn"><span class="lbl">Declaration</span><span class="lbl">${BRAND} · CN22</span></div>
      <div class="mo-cells">
        ${st.map((x) => `<div class="mo-cell"><span class="lbl">${x.label}</span><b>${x.value}</b></div>`).join('')}
      </div>
    </div>`

  /* C7 · the lit ticker under a listings board: figures large and centred in
     their own columns, names beneath them, a run of lamps top and bottom. */
  if (id === 'c7')
    return `<div class="mo-stats mo-stats--ticker">
      <div class="mo-tick-row">
        ${st.map((x) => `<div class="mo-tick"><b>${x.value}</b><span class="lbl">${x.label}</span></div>`).join('')}
      </div>
    </div>`

  /* C8 · the determination label a mounted sheet carries: one ruled box with a
     printed header strip and the figures set as a two-column table inside it.
     Not the stub's totals block — no leaders, no doubled rule, nothing summed.
     A label states; a receipt adds up. */
  if (id === 'c8')
    return `<div class="mo-stats mo-stats--label">
      <div class="mo-lab-head"><span class="lbl">Summary</span><span class="lbl">${BRAND}</span></div>
      <div class="mo-lab-grid">
        ${st.map((x) => `<div class="mo-lab"><span class="lbl">${x.label}</span><b>${x.value}</b></div>`).join('')}
      </div>
    </div>`

  /* C9 · the billing under a poster's title: each figure on its own centred
     line, value first and its name after it in small caps, the whole block
     hanging between the head's rules and the bill itself. */
  if (id === 'c9')
    return `<div class="mo-stats mo-stats--billing">
      ${st.map((x) => `<div class="mo-bill"><b>${x.value}</b><span class="lbl">${x.label}</span></div>`).join('')}
    </div>`

  /* C10 · the line handwritten along the bottom of a cassette label: one
     running strip of name/figure pairs cut by slashes, on the label's own
     tinted ground. It is the only stats block of the twelve that is a single
     line by construction rather than by luck. */
  if (id === 'c10')
    return `<div class="mo-stats mo-stats--strip">
      ${st.map((x) => `<span class="mo-st"><span class="lbl">${x.label}</span><b>${x.value}</b></span>`).join('<span class="mo-slash" aria-hidden="true">/</span>')}
    </div>`

  /* C11 · the data fields of a passport page: the field name printed above the
     value it holds, the fields divided by vertical hairlines rather than by
     ruled rows. The register (C5) is a table read across; this is a form read
     down, which is why the rules run the other way. */
  if (id === 'c11')
    return `<div class="mo-stats mo-stats--fields">
      ${st.map((x) => `<div class="mo-fld"><span class="lbl">${x.label}</span><b>${x.value}</b></div>`).join('')}
    </div>`

  /* C12 · the figures as loose sorts laid out along the top of the case:
     left-aligned, unframed, each cut from the next by a single thin rule. No
     box, no fill, no centring — a specimen sheet spends its ink on the
     showing, not on the furniture around it. */
  if (id === 'c12')
    return `<div class="mo-stats mo-stats--sorts">
      ${st.map((x) => `<div class="mo-sort"><b>${x.value}</b><span class="lbl">${x.label}</span></div>`).join('')}
    </div>`

  /* C13 · totted up the way a till prints them: label, dotted leader, figure */
  if (id === 'c13')
    return `<div class="mo-stats mo-stats--till">
      ${st.map((x) => `<div class="mo-till"><span class="lbl">${x.label}</span><b>${x.value}</b></div>`).join('')}
    </div>`

  /* C14 · the card's ruled columns, each figure in its own box */
  if (id === 'c14')
    return `<div class="mo-stats mo-stats--cols">
      ${st.map((x) => `<div class="mo-col"><span class="lbl">${x.label}</span><b>${x.value}</b></div>`).join('')}
    </div>`

  /* C15 · the stats box printed on the back of a card: cream, rounded, ruled */
  if (id === 'c15')
    return `<div class="mo-stats mo-stats--back">
      ${st.map((x) => `<div class="mo-bk"><b>${x.value}</b><span class="lbl">${x.label}</span></div>`).join('')}
    </div>`

  /* C16 · four figures, one to a frame, the way the booth gives four shots */
  if (id === 'c16')
    return `<div class="mo-stats mo-stats--frames">
      ${st.map((x) => `<div class="mo-fr"><b>${x.value}</b><span class="lbl">${x.label}</span></div>`).join('')}
    </div>`

  /* C17 · the figures in a row of called balls */
  if (id === 'c17')
    return `<div class="mo-stats mo-stats--balls">
      ${st.map((x) => `<div class="mo-ball"><b>${x.value}</b><span class="lbl">${x.label}</span></div>`).join('')}
    </div>`

  /* C18 · the back of a packet: the growing facts in a plain two-column table */
  if (id === 'c18')
    return `<div class="mo-stats mo-stats--grow">
      ${st.map((x) => `<div class="mo-gr"><span class="lbl">${x.label}</span><b>${x.value}</b></div>`).join('')}
    </div>`

  /* C19 · centred, each figure ringed in a running stitch */
  if (id === 'c19')
    return `<div class="mo-stats mo-stats--stitch">
      ${st.map((x) => `<div class="mo-sti"><b>${x.value}</b><span class="lbl">${x.label}</span></div>`).join('')}
    </div>`

  /* C20 · on the place card with the head, under a hairline */
  if (id === 'c20')
    return `<div class="mo-stats mo-stats--place">
      ${st.map((x) => `<div class="mo-pl"><b>${x.value}</b><span class="lbl">${x.label}</span></div>`).join('')}
    </div>`

  /* C5 · a register head: column names ruled across the top, figures aligned
     beneath them in tabular numerals. The ledger owns exactly one heavy rule
     and it lives under moHead, which is why this drops its own bottom border.

     It is also the one style whose card carries a TOTAL line of its own, and
     that line is the page total — so the strip drops its Pages cell rather
     than printing 3,129 twice on one card, a foot apart. The same relocation
     the stub makes, which pulls Pages out of the box and sets it under the
     doubled rule. */
  const reg = st.filter((x) => x.label !== 'Pages')
  return `<div class="mo-stats mo-stats--register">
    <div class="mo-reg-row">${reg.map((x) => `<span class="lbl">${x.label}</span>`).join('')}</div>
    <div class="mo-reg-row is-v">${reg.map((x) => `<b>${x.value}</b>`).join('')}</div>
  </div>`
}

/* HOW MANY TO A ROW, AND HOW THE ROWS SPLIT.

   A grid of covers is posted, so it has to read as a picture.

   A SHORT grid splits evenly: every row holds the same number of books or one
   fewer, the fuller rows on top, the short ones centred under them (see
   `rowSizes`). Six books are 3 + 3, never 4 + 2; seven are 4 + 3, never 6 + 1;
   ten are 5 + 5 or 4 + 3 + 3.

   A LONG grid — a year — does not. Split evenly, a hundred and four books on
   six columns came out as fourteen rows of six and four of five, and every one
   of those short rows sat half a cover in: a block of rows marching out of
   step with the columns above them, which reads as a mistake rather than as a
   centred row. Past three rows a grid is read as a shelf filled in order, so
   every row is full and the books left over start the last one from the LEFT
   — 17 rows of six and then two, under the first two columns. Centring a short
   row only looks right when the grid is small enough to see whole; two books
   floated mid-row under seventeen full ones look lost, not placed. A width
   that would leave ONE book alone on that row is passed over when any other
   avoids it.

   Among the counts that pass, the one whose finished card lands nearest 4:5
   (1.25), the tallest shape a feed shows uncropped. The card's height is
   overwhelmingly rows / columns, because a cell is a cover at a fixed aspect
   and the head, the statistics and the colophon are a constant: `0.31 + 1.75 ·
   rows/cols`, fitted against real exports. Three or more covers fill the
   card's width on either shape (`--cap` is a share of it), so the Large card
   is the same picture drawn bigger and the shape is the same. A light charge on
   empty seats keeps a full split ahead of a short one when the shapes are close.

   Two caps keep a cover a cover rather than a thumbnail: never more than four
   in a single row (six books in one line is a strip, not a shelf), and no row
   past five on the standard card or six on the Large one. */
const TARGET_ASPECT = 1.25
/* leafHeight / leafWidth ~ ASPECT_BASE + ASPECT_PER_ROW · rows/cols */
const ASPECT_BASE = 0.31
const ASPECT_PER_ROW = 1.75
const EMPTY_WEIGHT = 0.25
const ONE_ROW_MAX = 4
/* past this many rows a grid stops splitting evenly and fills every row */
const EVEN_ROWS_MAX = 3

/* A HOPEFULS cell is not a bare cover. It carries a title, a byline and a
   status word under the jacket, which is about sixty device pixels of type per
   ROW that the cover-only fit above knows nothing about — so the same rule,
   applied to it, believes the card is shorter than it is and buys too few
   columns. Measured off real exports of the three converted styles: a two-row
   card the model put at 1.02 came out 1.35 and 1.43, which is a per-row
   coefficient of ~2.2 rather than 1.48. Passed in rather than branched on,
   because it is the only thing that differs. */
const ASPECT_PER_ROW_CAPTIONED = 2.2

/* How much broader the Large card is than the standard one. Derived from the
   two card widths rather than written down, so re-sizing either moves it. */
const WIDE_FACTOR = SHAPE_CARD_W.wide / SHAPE_CARD_W.phone

/**
 * The list styles on the broad column, at the same CELL SIZE: a card 1.44x
 * wider holds 1.44x as many columns before a bar is any bigger than it was.
 * Where that would leave one book alone under a full row, it steps back one.
 */
function widen(base: number, n: number, wide: boolean | undefined, max: number): number {
  if (!wide || base < 2) return base
  let c = Math.min(n, max, Math.round(base * WIDE_FACTOR))
  if (c > base && n % c === 1 && n % (c - 1) !== 1) c--
  return Math.max(base, c)
}

/** How many books stand on each row of an n-book grid `cols` wide. */
function rowSizes(n: number, cols: number): number[] {
  const rows = Math.ceil(n / cols)
  const empty = rows * cols - n
  /* even where the rows can differ by one; otherwise full rows and the rest */
  if (rows <= EVEN_ROWS_MAX && empty < rows) return Array.from({ length: rows }, (_, i) => (i < rows - empty ? cols : cols - 1))
  return Array.from({ length: rows }, (_, i) => (i < rows - 1 ? cols : cols - empty))
}

/* whether a grid this wide lays n books out in a way worth posting */
function fits(n: number, c: number): boolean {
  const rows = Math.ceil(n / c)
  const empty = rows * c - n
  if (rows === 1) return c <= ONE_ROW_MAX
  /* short grids: the rows may differ by one book and no more */
  if (rows <= EVEN_ROWS_MAX) return empty < rows
  /* long grids: the leftovers start the last row, but not one book alone */
  return c - empty >= 2
}

function gridCols(m: MonthData, perRow: number = ASPECT_PER_ROW): number {
  /* the export fits the grid to its frame and says how wide (see fitCols) */
  if (m.cols) return m.cols
  const n = m.books.length
  if (n <= 1) return 1
  const max = m.wide ? 6 : 5
  const pick = (ok: (c: number) => boolean) => {
    let best = 0
    let bestScore = Infinity
    for (let c = 2; c <= Math.min(n, max); c++) {
      if (!ok(c)) continue
      const rows = Math.ceil(n / c)
      const empty = rows * c - n
      const aspect = ASPECT_BASE + perRow * rows / c
      const score = Math.abs(aspect - TARGET_ASPECT) / TARGET_ASPECT + EMPTY_WEIGHT * empty / (rows * c)
      /* strictly-less keeps the NARROWER count on a tie: bigger covers */
      if (score < bestScore) { bestScore = score; best = c }
    }
    return best
  }
  /* A count every width strands one book on (61 on the standard card is one
     past a multiple of 2, 3, 4 and 5) takes the best-shaped width anyway. */
  return pick((c) => fits(n, c)) || pick((c) => Math.ceil(n / c) > EVEN_ROWS_MAX) || Math.min(n, max)
}

/* The widths an export may try, narrowest (biggest covers) first. Three is
   the floor because two across draws the same size of cover as three (the
   grid's cap is a third of the card) in a taller, narrower card. Sixteen is
   the ceiling: a year of 150 books on the Small card lands at eleven. */
export function fitCols(n: number): number[] {
  const out: number[] = []
  for (let c = Math.min(n, 3); c <= Math.min(n, 16); c++) if (fits(n, c)) out.push(c)
  return out
}

/* A cover grid, with its short rows centred — on a SHORT grid only. Every
   grid runs on DOUBLED tracks and a cover spans two, so a row one book short
   starts on the second track, half a cover in, and sits dead centre. The first
   cover of each such row is marked `data-sr`; the CSS does the rest. A long
   grid's last row is left where it falls, flush left (see above). */
function seat(cells: string[], cols: number, centre: boolean): string {
  const out: string[] = []
  let i = 0
  for (const size of rowSizes(cells.length, cols)) {
    for (let j = 0; j < size; j++, i++) {
      out.push(centre && j === 0 && size < cols ? cells[i].replace(/<([a-z][\w-]*)/i, '<$1 data-sr') : cells[i])
    }
  }
  return out.join('')
}

/* whether an n-book grid this wide is short enough to centre its short rows */
function centred(n: number, cols: number): boolean {
  return Math.ceil(n / cols) <= EVEN_ROWS_MAX
}

function grid(cls: string, cols: number, cells: string[]): string {
  return `<div class="${cls}" data-grid style="--cols:${cols}">${seat(cells, cols, centred(cells.length, cols))}</div>`
}

/* The row-per-book styles have the OPPOSITE fault, and the old threshold made
   it worse rather than better. Their rows are full-width bars, so a column of
   them is short and wide: eight tickets in one column measure 1.16, and the old
   rule split them in two at seven and produced 0.72 — a letterbox. Splitting is
   what fixes a card that has grown too TALL, so it has to happen when the card
   is actually too tall, which measurement puts at thirteen books rather than
   seven. Two is the cap: across tickets, ledger and marquee at every count up
   to twenty, on both export leaves, three columns was never once the closest
   shape.

   Same target, different geometry, and no ragged term. A bar's height barely
   changes when the list is split, so the leaf tracks the ROW COUNT alone —
   `0.38 + 0.096 · rows`, fitted across all SIX measured series: three styles ×
   both export leaves. Both halves of that matter. The styles differ (tickets
   runs 0.098 a row at 1020px, marquee 0.068), and so do the leaves — the same
   sixteen tickets measure 1.95 on the 1020px column and 2.76 on the 720px one,
   because a narrower bar wraps taller. The fit is the average of the two
   rather than either, so it splits a little early for the wide leaf and a
   little late for the narrow one, and the bias is deliberately toward
   splitting: a card left at 2.34 is cropped by the feed, while one at 0.78
   merely leaves height on the table. The broad column's EXTRA columns are not
   part of this fit — they are applied afterwards by `widen`, which is about
   cell size rather than leaf shape.

   The ragged term is left out on purpose: half a final row in a two-column list
   of bars is ordinary rather than a hole, and scoring it made the count jump
   1 → 3 → 2 as a month gained single books. */
const LIST_BASE = 0.38
const LIST_PER_ROW = 0.096
/* Three is the ceiling and TWO is the floor. The floor is the same rule the
   grids run on and for the same reason: a column of full-width bars is the
   most wasteful shape a card can take — one book per row draws a 688px bar for
   a 40px cover, so a short month stands as tall as a long one and posts as a
   banner. It was also the only place left in the app where a card was still one
   thing across. The ceiling moved 2 -> 3 for the long lists alone: at twenty
   books two columns is still the closest shape, and three only wins once the
   list is long enough that two would run past twice its own width. Three is
   also the most a list may ever be, on the broad column too — a fourth column
   of bars leaves each one too narrow to carry a title. */
const LIST_MAX_COLS = 3
const LIST_MIN_COLS = 2

function listCols(n: number, wide?: boolean): number {
  if (n <= 1) return 1
  let best = LIST_MIN_COLS
  let bestErr = Infinity
  for (let c = LIST_MIN_COLS; c <= Math.min(LIST_MAX_COLS, n); c++) {
    const aspect = LIST_BASE + LIST_PER_ROW * Math.ceil(n / c)
    const err = Math.abs(aspect - TARGET_ASPECT)
    if (err < bestErr) { bestErr = err; best = c }
  }
  return widen(best, n, wide, LIST_MAX_COLS)
}

function fmts(b: Review): string {
  return b.formats.join(' · ')
}

/* A byline joined on the parts that exist. The three list styles wrote
   `${author} · ${fmts(b)}` inline, which is correct for a review — every one
   carries at least one format, since a review cannot be saved without one —
   and leaves a separator hanging with nothing after it on a hopeful, which
   carries none. */
function meta(...parts: (string | false | undefined)[]): string {
  return parts.filter(Boolean).join(' · ')
}

const leans = [-1.6, 0.8, -0.6, 1.4, -1, 0.6]

/* a cell's running number, counted across every image of a split collage */
const skip = (m: MonthData): number => m.part?.start ?? 0

/* whether a list style draws its books as a cover grid rather than rows */
/* A short month is packed too: three or four books as list rows came out as
   thumbnails in a wide band of type, and the covers are the point of a collage. */
const FEW = 4
const packs = (m: MonthData): boolean => tbr(m) || !!m.packed || (m.books.length > 1 && m.books.length <= FEW && !m.part)

/* THE THREE LIST STYLES, PACKED AS GRIDS — for hopefuls only.

   A month card gives each book a row because the row has something to say: a
   numeral, a run of stars, the formats it was read in. A hopeful has none of
   that, so the same row is a jacket the size of a thumbnail with two thirds of
   the bar left as empty paper, and seven of them run the card into a ribbon
   nothing can post. What there IS to look at is the cover.

   So every style packs its hopefuls into the counted grid the cover styles
   already use — same `gridCols`, same arithmetic — and keeps its own clothing
   on the cell: the stub is still a plate with a perforated foot, the register
   is still ruled, the board still numbers its features. */
function hopeGrid(m: MonthData, cls: string, cell: (b: Review, i: number) => string): string {
  return grid(`hg ${cls}`, gridCols(m, ASPECT_PER_ROW_CAPTIONED), m.books.map(cell))
}

/* The hopefuls word, one per style, in one place — the grid cell prints it and
   nothing else does. Each style saying it in its own words is the locked rule
   that kept Pending, Soon, Queued and "No entry yet" from being flattened into
   one Unread, and none of them is jargon a reader has to translate back, which
   is the other half of that rule.

   Four styles are absent, and that is the fact rather than an oversight: the
   contact sheet, the shelf rail, the pinboard and the frank print NOTHING
   under a hopeful. They suppress the verdict rather than replacing it, and a
   word on every cell there would be a line of identical text repeated across
   the whole sheet. */
const HOPE_WORDS: Partial<Record<HeadId, string>> = {
  c3: 'Unread',
  c5: 'Pending',
  c7: 'Soon',
  c8: 'Not read yet',
  c9: 'Coming soon',
  c10: 'Queued',
  c11: 'No entry yet',
  c12: 'To read',
  c13: 'On order',
  c14: 'On hold',
  c15: 'Unopened',
  c16: 'Still developing',
  c17: 'Not called yet',
  c18: 'Not sown yet',
  c19: 'Not stitched yet',
  c20: 'Saved for later',
}

/* What a hopefuls cell says under the book it is carrying. */
function hopeSay(id: HeadId, m?: MonthData): string {
  return `<span class="lbl">${m?.inHand ? 'Reading' : HOPE_WORDS[id] ?? ''}</span>`
}

/* the two lines every hopefuls cell carries under its cover — the title, and
   whatever else is actually known. A hopeful has no formats, so the byline is
   the author and the length when a catalogue knew it. */
function hopeCap(b: Review): string {
  return `<div class="hg-name">${escapeHtml(b.title)}</div>
    <div class="hg-by">${meta(escapeHtml(b.author), b.pages ? `${b.pages} pages` : '')}</div>`
}

/* C1 · Catalogue (coal) — the month as a proof grid */
function catalogue(m: MonthData): string {
  /* Through the ground's own tokens, never literals. Both of these used to be
     hardcoded here and on C7, which is how Marquee kept cream star outlines
     across a ground change from velvet to a pale blue: the card's stars were
     the one thing the ground could not reach. */
  const ink = 'var(--star)', line = 'var(--star-line)'
  return `<article class="card c1" style="--rot:-.6deg">
    ${patchC(150)}
    ${moHead(m, 'c1')}
    ${moStats(m, 'c1')}
    ${grid('c1-grid', gridCols(m), m.books.map((b, i) => `
        <div class="c1-cell">
          <div class="c1-no">FR ${String(i + 1 + skip(m)).padStart(2, '0')}A</div>
          ${cov(b)}
          ${tbr(m) ? '' : `<div class="c1-meta">
            <span class="r-num">${rateNum(b)}</span>
            ${rateStars(b, 11, ink, line)}
          </div>`}
        </div>`))}
  </article>`
}

/* C2 · Airmail (butter) — front-facing covers on drawn rails, three to a rail */
function airmail(m: MonthData): string {
  const per = gridCols(m)
  /* the same rows as every other grid, one rail each */
  const rows: Review[][] = []
  let at = 0
  for (const size of rowSizes(m.books.length, per)) rows.push(m.books.slice(at, (at += size)))
  const mid = centred(m.books.length, per)
  return `<article class="card c2" style="--rot:.5deg; --cols:${per}">
    ${patchC(140)}
    ${moHead(m, 'c2')}
    ${moStats(m, 'c2')}
    ${rows.map((row) => `
      <div class="c2-rail" data-grid>
        ${seat(row.map((b, i) => `
          <div class="c2-book" style="--lean:${leans[i % leans.length]}deg">
            ${cov(b)}
          </div>`), per, mid)}
      </div>
      <div class="c2-edge"></div>
      <div class="c2-rail" data-grid style="align-items:start; margin-bottom:26px">
        ${tbr(m)
          /* the rail under a shelf says one thing per spine, and on a month
             card that is the verdict. A hopeful has none — so the rail carries
             the title, which is otherwise printed nowhere on this style and
             is not readable off a 100px jacket. */
          ? seat(row.map((b) => `<div class="c2-meta"><span class="lbl">${escapeHtml(b.title)}</span></div>`), per, mid)
          : seat(row.map((b) => `
            <div class="c2-meta">
              <span class="r-num">${rateNum(b)}</span>
              <div class="c2-stars">${rateStars(b, 10, 'var(--ink)', 'rgba(27,25,23,.5)')}</div>
            </div>`), per, mid)}
      </div>`).join('')}
  </article>`
}

/* C3 · Scrapbook (sea-glass) — the month as a run of admission stubs */
function scrapbook(m: MonthData): string {
  const cols = listCols(m.books.length, m.wide)
  return `<article class="card c3" style="--rot:-.8deg">
    ${patchC(150)}
    ${moHead(m, 'c3')}
    ${moStats(m, 'c3')}
    ${packs(m)
      ? hopeGrid(m, 'hg--c3', (b, i) => `
        <div class="hg-c" style="--tr:${leans[i % leans.length] * 0.7}deg">
          ${cov(b)}
          <div class="hg-cap">${hopeCap(b)}</div>
          <div class="hg-end">${verdict(m, b, 'c3')}</div>
        </div>`)
      : `
    <div class="c3-stack ${cols > 1 ? 'is-split' : ''}" style="--cols:${cols}">
      ${m.books.map((b, i) => `
        <div class="c3-t" style="--tr:${leans[i % leans.length] * 0.7}deg">
          ${cov(b)}
          <div style="min-width:0; padding-right:14px">
            <div class="c3-name">${escapeHtml(b.title)}</div>
            <div class="c3-adm">${meta(escapeHtml(b.author), fmts(b), tbr(m) && b.pages ? `${b.pages} pages` : '')}</div>
          </div>
          <div class="c3-end">
            <span class="r-num">${rateNum(b)}</span>
            <div>${rateStars(b, 10, 'var(--accent)', 'rgba(27,25,23,.4)')}</div>
          </div>
        </div>`).join('')}
    </div>`}
  </article>`
}

/* C4 · Field Notes (blue) — pinned prints, no cover ever hidden */
function fieldnotes(m: MonthData): string {
  return `<article class="card c4" style="--rot:.7deg">
    ${patchC(130)}
    ${moHead(m, 'c4')}
    ${moStats(m, 'c4')}
    ${grid('c4-board', gridCols(m), m.books.map((b, i) => `
        <div class="c4-pin" style="--pr:${leans[i % leans.length] * 1.6}deg">
          <svg class="c4-tack" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <circle cx="7" cy="7" r="5.4" fill="var(--accent)"/>
            <circle cx="5.4" cy="5.4" r="1.7" fill="rgba(255,255,255,.55)"/>
          </svg>
          <div class="c4-photo">
            ${cov(b)}
            ${tbr(m) ? '' : `<div class="c4-cap"><span class="r-num">${rateNum(b)}</span>${rateStars(b, 10, 'var(--ink)', 'rgba(27,25,23,.45)')}</div>`}
          </div>
        </div>`))}
  </article>`
}

/* C5 · Archive (mustard) — the reading register */
function archive(m: MonthData): string {
  const cols = listCols(m.books.length, m.wide)
  const avg = avgOf(m.books)
  const pages = m.books.reduce((s, b) => s + (b.pages || 0), 0)
  return `<article class="card c5" style="--rot:-.5deg">
    ${patchC(140)}
    ${moHead(m, 'c5')}
    ${moStats(m, 'c5')}
    ${packs(m)
      ? hopeGrid(m, 'hg--c5', (b) => `
        <div class="hg-c">
          ${cov(b)}
          <div class="hg-cap">${hopeCap(b)}</div>
          <div class="hg-end">${verdict(m, b, 'c5')}</div>
        </div>`)
      : `
    <div class="c5-tbl ${cols > 1 ? 'is-split' : ''}" style="--cols:${cols}">
      ${m.books.map((b) => `
        <div class="c5-r">
          ${cov(b)}
          <div style="min-width:0">
            <div class="c5-name">${escapeHtml(b.title)}</div>
            <div class="c5-fmt">${meta(escapeHtml(b.author), fmts(b), b.pages ? `${b.pages} pages` : '')}</div>
          </div>
          <div class="c5-rate">
            <span class="r-num">${rateNum(b)}</span>
            <div>${rateStars(b, 10, 'var(--ink)', 'rgba(27,25,23,.55)')}</div>
          </div>
        </div>`).join('')}
    </div>`}
    <div class="c5-total">
      <span class="lbl">${
        pages ? (tbr(m) ? 'Pages to read' : 'Pages this month') : tbr(m) ? 'Books to read' : 'Month average'
      }</span>
      <span class="r-num" style="font-size:20px">${
        pages
          ? pages.toLocaleString()
          : tbr(m)
            ? String(m.books.length)
            : fmtRating(Math.round(avg / 0.25) * 0.25)
      }</span>
    </div>
  </article>`
}

/* C6 · Dust Jacket (lilac) — each book franked and stuck down */
function jacket(m: MonthData): string {
  return `<article class="card c6" style="--rot:.6deg">
    ${patchC(140)}
    ${moHead(m, 'c6')}
    ${moStats(m, 'c6')}
    ${grid('c6-sheet', gridCols(m), m.books.map((b, i) => `
        <div class="c6-stamp" style="--sr:${leans[i % leans.length]}deg">
          <div class="c6-face">
            ${cov(b)}
            <span class="c6-perf" aria-hidden="true"></span>
          </div>
          <div class="c6-cap">
            <div class="c6-name">${escapeHtml(b.title)}</div>
            <div class="c6-by">${escapeHtml(b.author)}</div>
            ${tbr(m) ? '' : `<div class="c6-rate">${rateStars(b, 10, 'var(--ink)', 'rgba(27,25,23,.5)')}<span class="c6-val">${rateNum(b)}</span></div>`}
          </div>
        </div>`))}
  </article>`
}

/* C7 · Masthead (sage) — the month as a listings board, one line a film */
function masthead(m: MonthData): string {
  /* a listings line carries a numeral, a title, a byline and a rating, and in
     a third of the standard card it ran ~100px past the edge */
  const cols = Math.min(listCols(m.books.length, m.wide), m.wide ? 3 : 2)
  const ink = 'var(--star)', line = 'var(--star-line)'
  return `<article class="card c7" style="--rot:-.4deg">
    ${patchC(150)}
    ${moHead(m, 'c7')}
    ${moStats(m, 'c7')}
    ${packs(m)
      ? hopeGrid(m, 'hg--c7', (b, i) => `
        <div class="hg-c">
          <div class="hg-no">${String(i + 1 + skip(m)).padStart(2, '0')}</div>
          ${cov(b)}
          <div class="hg-cap">${hopeCap(b)}</div>
          <div class="hg-end">${verdict(m, b, 'c7')}</div>
        </div>`)
      : `
    <div class="c7-board ${cols > 1 ? 'is-split' : ''}" style="--cols:${cols}">
      ${m.books.map((b, i) => `
        <div class="c7-line">
          <span class="c7-no">${String(i + 1 + skip(m)).padStart(2, '0')}</span>
          ${cov(b, 'c7-cov')}
          <div class="c7-mid">
            <div class="c7-name">${escapeHtml(b.title)}</div>
            <div class="c7-by">${meta(escapeHtml(b.author), fmts(b), tbr(m) && b.pages ? `${b.pages} pages` : '')}</div>
          </div>
          <div class="c7-rate">
            <span class="r-num">${rateNum(b)}</span>
            <div>${rateStars(b, 10, ink, line)}</div>
          </div>
        </div>`).join('')}
    </div>`}
  </article>`
}

/* The initial a book is filed under — the leading article is not part of the
   sort, which is why a shelf puts "The Fifth Season" under F. */
function initial(t: string): string {
  const s = t.replace(/^(the|a|an)\s+/i, '').trim()
  return (s[0] || '?').toUpperCase()
}

/* C8 · Herbarium (mint) — every book mounted on its own sheet, four paper
   corners a side, and filed under a plain number. The herbarium review card
   at collage scale. */
function herbarium(m: MonthData): string {
  const corners = [0, 1, 2, 3]
    .map((k) => `<span class="hb-corner hb-corner--sm hb-corner--${k}" aria-hidden="true"></span>`)
    .join('')
  return `<article class="card card--mint c8" style="--rot:-.4deg">
    ${patchC(150)}
    ${moHead(m, 'c8')}
    ${moStats(m, 'c8')}
    ${grid('cb-grid', gridCols(m, ASPECT_PER_ROW_CAPTIONED), m.books.map((b, i) => `
        <div class="cb-cell">
          <div class="cb-mount">${cov(b)}${corners}</div>
          <div class="cb-acc lbl">Nº ${String(i + 1 + skip(m)).padStart(3, '0')}</div>
          <div class="cb-t">${escapeHtml(b.title)}</div>
          <div class="cb-a">${escapeHtml(b.author)}</div>
          ${tbr(m)
            ? `<div class="cb-r">${hopeSay('c8', m)}</div>`
            : `<div class="cb-r">
                <span class="r-num">${rateNum(b)}</span>
                ${rateStars(b, 10, 'var(--star)', 'var(--star-line)')}
              </div>`}
        </div>`))}
  </article>`
}

/* C9 · Broadside (salmon) — the month as a bill, top billing to the book that
   earned it. The name is set at a size taken from its rating, so the shape of
   the month is legible from across a room; the cut beside it is what stops the
   bill being a list of words. */
function broadside(m: MonthData): string {
  if (packs(m))
    return `<article class="card card--salmon c9" style="--rot:.5deg">
      ${patchC(170)}
      ${moHead(m, 'c9')}
      ${moStats(m, 'c9')}
      ${hopeGrid(m, 'hg--c9', (b) => `
        <div class="hg-c">
          ${cov(b)}
          <div class="hg-cap">${hopeCap(b)}</div>
          <div class="hg-end">${verdict(m, b, 'c9')}</div>
        </div>`)}
    </article>`

  const billed = [...m.books].sort((a, b) => Number(!!a.dnf) - Number(!!b.dnf) || b.rating - a.rating)
  /* Billing size is taken from the rating — that is the whole conceit — but it
     has to be taken from the COLUMN too. The range used to be a flat 18→34px
     whatever the layout, and a bill that splits into columns gives each title a
     fraction of the room the one-column bill gave it, so a long word
     ("CHRONICLE" at 31.6px) overran its column and broke mid-word, leaving an
     orphaned letter on a line of its own.

     Two things fix it. First, this style caps at two columns on the standard
     card where the shared listCols would allow three: every other list style
     sets its titles at a fixed 15px, and playbill sets them up to 34, so the
     column that comfortably carries one cannot carry the other — at 688px a
     third column leaves ~64px of title, which no size fits. Same reasoning as
     the LIST_MAX_COLS note above, one step earlier, because the type is bigger.
     Second, the range is derived from the width the title actually gets rather
     than from a table, so it stays right if any of those figures move. Both
     figures below are MEASURED off the rendered card, not estimated: the cover,
     the gaps and the rating column eat a constant 132px of the column (299 - 167
     at two columns, 288 - 156 at three), and the widest word a book title
     realistically carries runs about 7.8em at Playfair's uppercase advance
     (measured: REMEMBRANCE 7.74, INTERPRETER 6.91, CHRONICLE 5.93). An earlier
     pass used 124 and 6.82 and measured clean only because the longest word in
     the fixture happens to be CHRONICLE — a month holding REMEMBRANCE would
     have broken at exactly the sizes that pass. Anything longer than 7.8em
     still falls through to the hyphens:auto in cards.css, which breaks at a
     syllable rather than mid-word; that is the fallback, not the plan. */
  const cols = Math.min(listCols(m.books.length, m.wide), m.wide ? 3 : 2)
  const colW = ((m.wide ? 988 : 688) - 56 - (cols - 1) * 34) / cols
  const titleW = Math.max(60, colW - 132) // less cover, gaps and the rating column
  const hi = Math.max(15, Math.min(34, titleW / 7.8))
  const lo = Math.max(12, hi * 0.53)
  /* The size runs across the month's OWN rating spread, not across 0-5. Ratings
     cluster in the top half of the scale — a shelf of 3.5s and 5s is the normal
     shape of a year's reading — so interpolating over the full scale spent most
     of the range on values no real month contains, and measured out at a 1.27x
     spread between the best book and the worst. Every title came out the same
     size, which is the one thing this style exists not to do. Relative standing
     is also what top billing MEANS on a real bill: the name at the top is the
     biggest because it is the biggest name here, not because it cleared some
     absolute bar. A month whose books all scored the same has no billing order
     to draw, so they all take the top size. */
  const rs = (rated(billed).length ? rated(billed) : billed).map((b) => b.rating)
  const rMin = Math.min(...rs), rSpread = Math.max(...rs) - rMin
  const sizeOf = (r: number) =>
    (rSpread === 0 ? hi : lo + ((r - rMin) / rSpread) * (hi - lo)).toFixed(1)
  return `<article class="card card--salmon c9" style="--rot:.5deg">
    ${patchC(170)}
    ${moHead(m, 'c9')}
    ${moStats(m, 'c9')}
    <div class="pb-bill" style="--cols:${cols}">
      ${billed.map((b) => `
        <div class="pb-line">
          <div class="pb-cov">${cov(b)}</div>
          <div class="pb-txt">
            <div class="pb-t" style="font-size:${sizeOf(b.dnf ? rMin : b.rating)}px">${escapeHtml(b.title)}</div>
            <div class="pb-a">${meta(escapeHtml(b.author), fmts(b))}</div>
          </div>
          <div class="pb-r">
            <span class="r-num">${rateNum(b)}</span>
            <div>${rateStars(b, 10, 'var(--star)', 'var(--star-line)')}</div>
          </div>
        </div>`).join('')}
    </div>
  </article>`
}

/* C10 · J-Card (apricot) — the month as a side of tape. Numbered tracks, a
   run of leader dots to the rating, and the sleeve art of each one at the head
   of its own line: a tracklist without the record is just handwriting. */
function jcard(m: MonthData): string {
  if (packs(m))
    return `<article class="card card--apricot c10" style="--rot:-.6deg">
      ${patchC(140)}
      ${moHead(m, 'c10')}
      ${moStats(m, 'c10')}
      ${hopeGrid(m, 'hg--c10', (b) => `
        <div class="hg-c">
          ${cov(b)}
          <div class="hg-cap">${hopeCap(b)}</div>
          <div class="hg-end">${verdict(m, b, 'c10')}</div>
        </div>`)}
    </article>`

  return `<article class="card card--apricot c10" style="--rot:-.6deg">
    ${patchC(140)}
    ${moHead(m, 'c10')}
    ${moStats(m, 'c10')}
    <div class="mx-list" style="--cols:${listCols(m.books.length, m.wide)}">
      ${m.books.map((b, i) => `
        <div class="mx-row">
          <span class="mx-no">${String(i + 1 + skip(m)).padStart(2, '0')}</span>
          <div class="mx-cov">${cov(b)}</div>
          <div class="mx-txt">
            <div class="mx-t">${escapeHtml(b.title)}</div>
            <div class="mx-a">${meta(escapeHtml(b.author), fmts(b))}</div>
          </div>
          <i class="mx-dots" aria-hidden="true"></i>
          <span class="r-num mx-r">${rateNum(b)}</span>
        </div>`).join('')}
    </div>
  </article>`
}

/* C11 · Passport (quartz) — the month as the inside of a passport: a security
   lattice, every book a framed photograph with its own crossing code, and one
   machine-readable strip closing the page.

   Deliberately NOT a sheet of postage. The round cancellation ring, the
   perforated stamp and the par-avion bars all belong to Postmark, and a second
   collage wearing them made the two read as one style with two grounds — which
   is what was reported. Nothing postal survives here; what a passport and a
   postmark share is only that both are stamped, and this one is stamped by a
   border, in rectangles. */
function passport(m: MonthData): string {
  const mrz = (s: string, n: number) =>
    (s.toUpperCase().replace(/[^A-Z0-9]+/g, '<').slice(0, n) + '<'.repeat(n))
      .slice(0, n)
      .replace(/</g, '&lt;')
  const n = m.books.length
  return `<article class="card card--quartz c11" style="--rot:.4deg">
    <div class="pp-guilloche" aria-hidden="true"></div>
    <div class="vp-in">
      ${patchC(150)}
      ${moHead(m, 'c11')}
      ${moStats(m, 'c11')}
      ${grid('vp-sheet', gridCols(m, ASPECT_PER_ROW_CAPTIONED), m.books.map((b, i) => `
          <div class="vp-cell">
            <div class="vp-photo">${cov(b)}</div>
            <div class="vp-code lbl">FP·${String(i + 1 + skip(m)).padStart(3, '0')} · ${initial(b.title)}${initial(b.author)}</div>
            <div class="vp-t">${escapeHtml(b.title)}</div>
            <div class="vp-a">${escapeHtml(b.author)}</div>
            ${tbr(m)
              ? `<div class="vp-r">${hopeSay('c11', m)}</div>`
              : `<div class="vp-r">
                  <span class="r-num">${rateNum(b)}</span>
                  ${rateStars(b, 10, 'var(--star)', 'var(--star-line)')}
                </div>`}
          </div>`))}
      <div class="pp-mrz vp-mrz">
        <div>P&lt;${MRZ_BRAND}&lt;${mrz(m.name, 30)}</div>
        <div>${mrz(`${n}${tbr(m) ? 'HOPEFULS' : 'BOOKS'}`, 20)}${mrz(monthKey(m.books[0]?.finished || ''), 14)}</div>
      </div>
    </div>
  </article>`
}

/* C12 · Specimen (teal) — the month as a case of type. Every book is a
   sort in its own compartment, filed under the letter it sorts by, with the
   jacket set into the compartment over that letter. The glyph is painted
   FIRST in the DOM and the cover after it, both positioned: paint order does
   the layering, because a negative z-index survives on screen and vanishes in
   the file. */
function specimen(m: MonthData): string {
  return `<article class="card card--teal c12" style="--rot:-.3deg">
    ${patchC(180)}
    ${moHead(m, 'c12')}
    ${moStats(m, 'c12')}
    ${grid('cs-grid', gridCols(m, ASPECT_PER_ROW_CAPTIONED), m.books.map((b, i) => `
        <div class="cs-cell">
          <span class="cs-back" aria-hidden="true">${escapeHtml(initial(b.title))}</span>
          <div class="cs-mount">${cov(b)}</div>
          <div class="cs-line">
            <span class="lbl">${String(i + 1 + skip(m)).padStart(2, '0')}</span>
            ${tbr(m) ? hopeSay('c12', m) : `<span class="r-num">${rateNum(b)}</span>`}
          </div>
          <div class="cs-t">${escapeHtml(b.title)}</div>
          <div class="cs-a">${escapeHtml(b.author)}</div>
        </div>`))}
  </article>`
}

/* The verdict as every new style prints it on a cell: numeral, then stars in
   the ground's own pair. On a hopefuls card the style's own word stands in. */
function verdict(m: MonthData, b: Review, id: HeadId): string {
  return tbr(m)
    ? hopeSay(id, m)
    : `<span class="r-num">${rateNum(b)}</span>${rateStars(b, 10, 'var(--star)', 'var(--star-line)')}`
}

/* The month's bottom line, the figure both list styles total under their
   rows: pages when any were recorded, else the count of books, else the
   average a month of verdicts comes to. */
function bottomLine(m: MonthData): { label: string; value: string } {
  const n = m.books.length
  const pages = m.books.reduce((s, b) => s + (b.pages || 0), 0)
  const avg = avgOf(m.books)
  if (pages) return { label: tbr(m) ? 'Pages to read' : 'Pages read', value: pages.toLocaleString() }
  if (tbr(m)) return { label: 'Books to read', value: String(n) }
  return { label: 'Average', value: fmtRating(Math.round(avg / 0.25) * 0.25) }
}

/* C13 · Receipt (canary) — the month rung up: one line per book, numbered as
   items, with the bottom line totalled under a tear-off rule. */
function receipt(m: MonthData): string {
  const cols = listCols(m.books.length, m.wide)
  const tot = bottomLine(m)
  return `<article class="card card--canary c13" style="--rot:.4deg">
    ${patchC(150)}
    ${moHead(m, 'c13')}
    ${moStats(m, 'c13')}
    ${packs(m)
      ? hopeGrid(m, 'hg--c13', (b) => `
        <div class="hg-c">${cov(b)}<div class="hg-cap">${hopeCap(b)}</div><div class="hg-end">${verdict(m, b, 'c13')}</div></div>`)
      : `<div class="c13-items ${cols > 1 ? 'is-split' : ''}" style="--cols:${cols}">
      ${m.books.map((b, i) => `
        <div class="c13-r">
          <span class="lbl c13-q">${String(i + 1 + skip(m)).padStart(2, '0')}</span>
          ${cov(b)}
          <div style="min-width:0">
            <div class="c13-name">${escapeHtml(b.title)}</div>
            <div class="c13-by">${meta(escapeHtml(b.author), fmts(b))}</div>
          </div>
          <div class="c13-rate">${verdict(m, b, 'c13')}</div>
        </div>`).join('')}
    </div>`}
    <div class="c13-total">
      <span class="lbl">${tot.label}</span>
      <span class="r-num">${tot.value}</span>
    </div>
    <div class="c13-thanks lbl">Thank you for reading</div>
  </article>`
}

/* the date-due stamp: day, month, year, the way a library dater sets it */
function dueStamp(iso: string): string {
  if (!iso) return '—'
  const [y, mo, d] = iso.split('-')
  const mon = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][Number(mo) - 1] || ''
  return `${d} ${mon} ${y.slice(2)}`
}

/* C14 · Library card (manila) — one stamped line per book: the date it came
   back in the stamp column, the book beside it, the verdict right. */
function library(m: MonthData): string {
  const cols = listCols(m.books.length, m.wide)
  return `<article class="card card--manila c14" style="--rot:-.5deg">
    ${patchC(140)}
    ${moHead(m, 'c14')}
    ${moStats(m, 'c14')}
    ${packs(m)
      ? hopeGrid(m, 'hg--c14', (b) => `
        <div class="hg-c">${cov(b)}<div class="hg-cap">${hopeCap(b)}</div><div class="hg-end">${verdict(m, b, 'c14')}</div></div>`)
      : `<div class="c14-loans ${cols > 1 ? 'is-split' : ''}" style="--cols:${cols}">
      ${m.books.map((b) => `
        <div class="c14-r">
          <span class="c14-stamp">${dueStamp(b.finished)}</span>
          ${cov(b)}
          <div style="min-width:0">
            <div class="c14-name">${escapeHtml(b.title)}</div>
            <div class="c14-by">${meta(escapeHtml(b.author), fmts(b))}</div>
          </div>
          <div class="c14-rate">${verdict(m, b, 'c14')}</div>
        </div>`).join('')}
    </div>`}
  </article>`
}

/* C15 · Trading card (cobalt) — a binder page: every book a card in its own
   sleeve, the sleeves in counted rows. */
function trading(m: MonthData): string {
  return `<article class="card card--cobalt c15" style="--rot:.5deg">
    ${patchC(150)}
    ${moHead(m, 'c15')}
    ${moStats(m, 'c15')}
    ${grid('c15-binder', gridCols(m, ASPECT_PER_ROW_CAPTIONED), m.books.map((b, i) => `
        <div class="c15-sleeve"><div class="c15-card">
          <div class="c15-top"><span class="lbl">Nº ${String(i + 1 + skip(m)).padStart(3, '0')}</span></div>
          ${cov(b)}
          <div class="c15-t">${escapeHtml(b.title)}</div>
          <div class="c15-a">${escapeHtml(b.author)}</div>
          <div class="c15-r">${verdict(m, b, 'c15')}</div>
        </div></div>`))}
  </article>`
}

/* C16 · Photo booth (curtain) — strips of frames, joined top to bottom down
   each column, the caption printed in the white under each shot. */
function booth(m: MonthData): string {
  return `<article class="card card--curtain c16" style="--rot:-.4deg">
    ${patchC(150)}
    ${moHead(m, 'c16')}
    ${moStats(m, 'c16')}
    ${grid('c16-strips', gridCols(m, ASPECT_PER_ROW_CAPTIONED), m.books.map((b) => `
        <div class="c16-fr">
          ${cov(b)}
          <div class="c16-t">${escapeHtml(b.title)}</div>
          <div class="c16-a">${escapeHtml(b.author)}</div>
          <div class="c16-r">${verdict(m, b, 'c16')}</div>
        </div>`))}
  </article>`
}

/* C17 · Bingo card (tangerine) — every book a square, ruled cell by cell. A
   read book is a square with its cover daubed; a hopeful is a square still
   open, its cover there but no daub on it yet. */
function bingo(m: MonthData): string {
  return `<article class="card card--tangerine c17" style="--rot:.6deg">
    ${patchC(150)}
    ${moHead(m, 'c17')}
    ${moStats(m, 'c17')}
    ${grid('c17-board', gridCols(m, ASPECT_PER_ROW_CAPTIONED), m.books.map((b, i) => `
        <div class="c17-sq">
          <span class="lbl c17-no${tbr(m) ? '' : ' c17-no--daub'}"><span>${String(i + 1 + skip(m)).padStart(2, '0')}</span></span>
          <div class="c17-mount">${cov(b)}</div>
          <div class="c17-t">${escapeHtml(b.title)}</div>
          <div class="c17-r">${verdict(m, b, 'c17')}</div>
        </div>`))}
  </article>`
}

/* C18 · Seed packet (pistachio) — a rack of packets: each book a cream packet
   with its fold, its window, and its name printed under it. */
function seedpacket(m: MonthData): string {
  return `<article class="card card--pistachio c18" style="--rot:-.6deg">
    ${patchC(150)}
    ${moHead(m, 'c18')}
    ${moStats(m, 'c18')}
    ${grid('c18-rack', gridCols(m, ASPECT_PER_ROW_CAPTIONED), m.books.map((b, i) => `
        <div class="c18-pk">
          <div class="c18-fold"><span class="lbl">Nº ${String(i + 1 + skip(m)).padStart(2, '0')}</span></div>
          ${cov(b)}
          <div class="c18-t">${escapeHtml(b.title)}</div>
          <div class="c18-a">${escapeHtml(b.author)}</div>
          <div class="c18-r">${verdict(m, b, 'c18')}</div>
        </div>`))}
  </article>`
}

/* C19 · Embroidery hoop (periwinkle) — every cover worked inside its own
   wooden hoop, the name stitched under it. */
function hoop(m: MonthData): string {
  return `<article class="card card--periwinkle c19" style="--rot:.4deg">
    ${patchC(150)}
    ${moHead(m, 'c19')}
    ${moStats(m, 'c19')}
    ${grid('c19-hoops', gridCols(m, ASPECT_PER_ROW_CAPTIONED), m.books.map((b) => `
        <div class="c19-c">
          <div class="c19-ring">${cov(b)}</div>
          <div class="c19-t">${escapeHtml(b.title)}</div>
          <div class="c19-a">${escapeHtml(b.author)}</div>
          <div class="c19-r">${verdict(m, b, 'c19')}</div>
        </div>`))}
  </article>`
}

/* C20 · Chintz (rose) — the month laid out on a sprigged cloth: a cream place
   card heads it, and every book sits on a cream card of its own, because
   type cannot be read off the pattern. */
function chintz(m: MonthData): string {
  return `<article class="card card--rose cz c20" style="--rot:-.3deg">
    <div class="c20-label">
      ${moHead(m, 'c20')}
      ${moStats(m, 'c20')}
    </div>
    ${grid('c20-table', gridCols(m, ASPECT_PER_ROW_CAPTIONED), m.books.map((b) => `
        <div class="c20-c">
          ${cov(b)}
          <div class="c20-t">${escapeHtml(b.title)}</div>
          <div class="c20-a">${escapeHtml(b.author)}</div>
          <div class="c20-r">${verdict(m, b, 'c20')}</div>
        </div>`))}
  </article>`
}

/* ─────────────────────────────────────────────────────────────
   THE STORY CARD — one book, currently in hand, on a portrait sheet.

   Everything else this file makes is a list that GROWS: a month of six books
   and a year of two hundred are the same renderer at two lengths, and the leaf
   simply gets taller. This one is the opposite and has to be, because it is
   made to be posted as a story — a shape with a fixed frame, where what varies
   is how much paper is left around the cover rather than how long the card is.

   It falls out of constants that already exist. The standard card is 688px and
   the mat is 16 a side, so the leaf is 720; at a card height of 868 the leaf
   is 900, and 720 × 900 doubled is 1440 × 1800 — exactly 4:5, at exactly
   what the Small card option already exports at. So no new column width, no
   new type scale, and every size on it is a size these twelve styles are
   already tuned for. The one genuinely new thing is that the height is FIXED.

   There are twelve of these rather than one because the twelve are twelve
   printed objects and a reader who has picked the ledger for their months
   should not be handed a contact sheet the moment the card is about one book.
   The shell, the head and the ornament around the cover are the style's own;
   the block under it is shared, because a title, an author and a line about
   why you picked it are the same three facts in every one of them. */

const HEAD_OF: Record<StyleId, HeadId> = {
  catalogue: 'c1', airmail: 'c2', scrapbook: 'c3', fieldnotes: 'c4',
  archive: 'c5', jacket: 'c6', masthead: 'c7', herbarium: 'c8',
  broadside: 'c9', jcard: 'c10', passport: 'c11', specimen: 'c12',
  receipt: 'c13', library: 'c14', trading: 'c15', booth: 'c16',
  bingo: 'c17', seedpacket: 'c18', hoop: 'c19', chintz: 'c20',
}

/* The shell each style wears, lifted from its own renderer so the story card
   and the collage card are the same object — same ground modifier, same lean,
   same rosette size. The lean is kept even though the export flattens every
   card to 0deg, because the sheet's live preview does not. */
const STORY_SHELL: Record<StyleId, { cls: string; rot: string; patch: number }> = {
  catalogue: { cls: 'c1', rot: '-.6', patch: 150 },
  airmail: { cls: 'c2', rot: '.5', patch: 140 },
  scrapbook: { cls: 'c3', rot: '-.8', patch: 150 },
  fieldnotes: { cls: 'c4', rot: '.7', patch: 130 },
  archive: { cls: 'c5', rot: '-.5', patch: 140 },
  jacket: { cls: 'c6', rot: '.6', patch: 140 },
  masthead: { cls: 'c7', rot: '-.4', patch: 150 },
  herbarium: { cls: 'card--mint c8', rot: '-.4', patch: 150 },
  broadside: { cls: 'card--salmon c9', rot: '.5', patch: 170 },
  jcard: { cls: 'card--apricot c10', rot: '-.6', patch: 140 },
  passport: { cls: 'card--quartz c11', rot: '.4', patch: 150 },
  specimen: { cls: 'card--teal c12', rot: '-.3', patch: 150 },
  receipt: { cls: 'card--canary c13', rot: '.4', patch: 150 },
  library: { cls: 'card--manila c14', rot: '-.5', patch: 140 },
  trading: { cls: 'card--cobalt c15', rot: '.5', patch: 150 },
  booth: { cls: 'card--curtain c16', rot: '-.4', patch: 150 },
  bingo: { cls: 'card--tangerine c17', rot: '.6', patch: 150 },
  seedpacket: { cls: 'card--pistachio c18', rot: '-.6', patch: 150 },
  hoop: { cls: 'card--periwinkle c19', rot: '.4', patch: 150 },
  chintz: { cls: 'card--rose cz c20', rot: '-.3', patch: 140 },
}

/* The cover at hero scale, in each style's own chrome. Every class here is one
   the style already uses on its grid cells — the tack and the plate are the
   pinboard's, the paper corners are the cabinet's, the punched edge is the
   frank's — so nothing new is invented for the story card, it is the same
   ornament given room. `.st-frame` is the only addition, and it exists solely
   to hold the width the cover's own aspect ratio decides. */
function storyHero(b: Review, id: HeadId): string {
  const art = cov(b, 'st-cov')
  if (id === 'c1')
    return `<figure class="st-frame st-frame--c1">
      <figcaption class="c1-no st-no">FR 01A · ${escapeHtml(initial(b.title))}${escapeHtml(initial(b.author))}</figcaption>
      ${art}
    </figure>`
  if (id === 'c2')
    return `<figure class="st-frame st-frame--c2">${art}<i class="c2-edge" aria-hidden="true"></i></figure>`
  if (id === 'c3')
    return `<figure class="st-frame st-frame--c3">${art}<i class="st-perf" aria-hidden="true"></i></figure>`
  if (id === 'c4')
    return `<figure class="st-frame st-frame--c4">
      <svg class="c4-tack st-tack" width="20" height="20" viewBox="0 0 14 14" aria-hidden="true">
        <circle cx="7" cy="7" r="5.4" fill="var(--accent)"/>
        <circle cx="5.4" cy="5.4" r="1.7" fill="rgba(255,255,255,.55)"/>
      </svg>
      <span class="st-photo">${art}</span>
    </figure>`
  if (id === 'c5') return `<figure class="st-frame st-frame--c5">${art}</figure>`
  if (id === 'c6')
    return `<figure class="st-frame st-frame--c6">${art}<span class="c6-perf" aria-hidden="true"></span></figure>`
  if (id === 'c7')
    return `<figure class="st-frame st-frame--c7">
      <figcaption class="hg-no st-no">Feature 01</figcaption>
      ${art}
    </figure>`
  if (id === 'c8')
    return `<figure class="st-frame st-frame--c8">
      ${art}
      ${[0, 1, 2, 3].map((k) => `<span class="hb-corner hb-corner--${k}" aria-hidden="true"></span>`).join('')}
    </figure>`
  if (id === 'c9') return `<figure class="st-frame st-frame--c9">${art}</figure>`
  if (id === 'c10') return `<figure class="st-frame st-frame--c10">${art}</figure>`
  if (id === 'c11') return `<figure class="st-frame st-frame--c11">${art}</figure>`
  if (id === 'c13') return `<figure class="st-frame st-frame--c13">${art}</figure>`
  if (id === 'c14')
    return `<figure class="st-frame st-frame--c14">
      <figcaption class="lbl st-no">Date due</figcaption>
      ${art}
    </figure>`
  if (id === 'c15')
    return `<figure class="st-frame st-frame--c15"><span class="c15-top"><span class="lbl">Nº 001</span></span>${art}</figure>`
  if (id === 'c16') return `<figure class="st-frame st-frame--c16">${art}</figure>`
  if (id === 'c17')
    return `<figure class="st-frame st-frame--c17"><span class="lbl c17-no">01</span>${art}</figure>`
  if (id === 'c18')
    return `<figure class="st-frame st-frame--c18"><span class="c18-fold"><span class="lbl">Nº 01</span></span>${art}</figure>`
  if (id === 'c19') return `<figure class="st-frame st-frame--c19">${art}</figure>`
  if (id === 'c20') return `<figure class="st-frame st-frame--c20">${art}</figure>`
  return `<figure class="st-frame st-frame--c12">
    <span class="cs-back st-back" aria-hidden="true">${escapeHtml(initial(b.title))}</span>
    ${art}
  </figure>`
}

export function renderStory(m: MonthData, style: StyleId): string {
  const b = m.books[0]
  if (!b) return ''
  const id = HEAD_OF[style]
  const sh = STORY_SHELL[style]
  const r = m.reader
  /* The one place in the app a card carries a name. Every other card signs
     itself with the colophon alone, and that is right for a record of reading
     — but this one is posted to a feed, where the interesting fact is not that
     Flyleaf Press made the card, it is who is reading the book. The colophon
     still closes it; the name simply gets there first. */
  const sig = r && (r.name || r.face)
    ? `<div class="st-who">
        ${r.face ? `<img class="st-face" src="${r.face}" alt="">` : ''}
        ${r.name ? `<span class="st-name">${escapeHtml(r.name)}</span>` : ''}
      </div>`
    : ''
  const series = b.series ? escapeHtml(b.series) : ''
  const pages = b.pages ? `${b.pages.toLocaleString()} pages` : ''
  const facts = meta(series, pages)
  const inner = `
    ${patchC(sh.patch)}
    ${moHead(m, id)}
    <div class="st-hero">${storyHero(b, id)}</div>
    <div class="st-book">
      <div class="title st-title">${escapeHtml(b.title)}</div>
      <div class="by st-by">${escapeHtml(b.author)}</div>
      ${facts ? `<div class="st-facts"><span class="lbl">${facts}</span></div>` : ''}
      ${m.verdict && b.rating ? `<div class="st-rate"><span class="r-num">${fmtRating(b.rating)}</span>${starsS(b.rating, 14, 'var(--star, var(--ink))', 'var(--star-line, rgba(27,25,23,.4))')}</div>` : ''}
      ${m.verdict ? `<div class="st-facts"><span class="lbl">${meta(b.started ? `Started ${prettyShort(b.started)}` : '', `${m.stopped ? 'DNF’ed' : 'Finished'} ${prettyShort(b.finished)}`)}</span></div>` : ''}
    </div>
    <div class="st-foot">
      ${sig}
      <div class="colo st-colo">${mark(13)}<span>${BRAND}</span></div>
    </div>`

  /* Chintz sets its type on a cream place card, because nothing can be read
     off the sprigs — the cloth shows round it as a margin. */
  if (id === 'c20')
    return `<article class="card ${sh.cls} card--story" style="--rot:${sh.rot}deg">
      <div class="cz-label st-in">${inner}</div>
    </article>`

  /* The passport lays everything inside its own security page, so the story
     card has to go in there too or the guilloche would sit over the cover. */
  if (id === 'c11')
    return `<article class="card ${sh.cls} card--story" style="--rot:${sh.rot}deg">
      <div class="pp-guilloche" aria-hidden="true"></div>
      <div class="vp-in st-in">${inner}</div>
    </article>`

  return `<article class="card ${sh.cls} card--story" style="--rot:${sh.rot}deg">${inner}</article>`
}

export const COLLAGE_RENDERERS: Record<StyleId, (m: MonthData) => string> = {
  archive,
  masthead,
  catalogue,
  scrapbook,
  fieldnotes,
  jacket,
  airmail,
  herbarium,
  broadside,
  jcard,
  passport,
  specimen,
  receipt,
  library,
  trading,
  booth,
  bingo,
  seedpacket,
  hoop,
  chintz,
}

export function renderCollage(m: MonthData, style: StyleId): string {
  const html = COLLAGE_RENDERERS[style](m)
  return m.bare ? html.replace('class="card ', 'class="card card--bare ') : html
}
