/* The guard for the Wrapped. It runs before every build, because a year in
   review is read once a year and a wrong figure on it is seen by everyone who
   shares it. It checks the dates Home shows it on, the figures a year adds up
   to, the word lists the Press Awards are judged by, and that every leaf
   renders without a hole in it. */

import 'fake-indexeddb/auto'
import type { Review } from '../src/types'
import { homeWrapYear, wrapOpen } from '../src/wrapped/season'
import { AWARD_PAGES, leavesFor, yearStats } from '../src/wrapped/stats'
import { pressAwards, writingHours } from '../src/wrapped/awards'
import { renderAnnualLeaf } from '../src/cards/wrapped'
import { AUTO_RATING } from '../src/import/goodreads'

const failures: string[] = []
const fail = (m: string) => failures.push(m)
const eq = (got: unknown, want: unknown, what: string) => {
  if (JSON.stringify(got) !== JSON.stringify(want)) fail(`${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`)
}

let no = 0
const NEUTRAL = 'We follow the family across four decades and the narration moves between them at an even pace, ' +
  'with each section opening on a new year and a new house and the same questions about who stays and who goes. '
const r = (o: Partial<Review>): Review => ({
  no: ++no, title: `Book ${no}`, author: `Author ${no}`, finished: '2026-05-10', formats: ['Physical'],
  rating: 4, body: NEUTRAL + NEUTRAL, plates: [], createdAt: Date.UTC(2026, 4, 10, 21), ...o,
} as Review)

/* ── Season: Home shows the Wrapped from 20 December to 7 January ── */
const at = (iso: string) => homeWrapYear(new Date(`${iso}T12:00:00`))
eq(at('2026-12-19'), null, 'Home on 19 Dec')
eq(at('2026-12-20'), 2026, 'Home on 20 Dec')
eq(at('2026-12-31'), 2026, 'Home on 31 Dec')
eq(at('2027-01-01'), 2026, 'Home on 1 Jan')
eq(at('2027-01-07'), 2026, 'Home on 7 Jan')
eq(at('2027-01-08'), null, 'Home on 8 Jan')
eq(at('2026-07-01'), null, 'Home in July')
eq(homeWrapYear(new Date(2026, 11, 20, 0, 0, 1)), 2026, 'Home just after midnight on 20 Dec')
eq(homeWrapYear(new Date(2027, 0, 7, 23, 59, 59)), 2026, 'Home just before midnight on 7 Jan')

/* ── Nothing opens before its own 20 December, anywhere ── */
const open = (y: number, iso: string) => wrapOpen(y, new Date(`${iso}T12:00:00`))
eq(open(2026, '2026-12-02'), false, '2026 opens on 2 Dec 2026')
eq(open(2026, '2026-12-19'), false, '2026 opens on 19 Dec 2026')
eq(open(2026, '2026-12-20'), true, '2026 opens on 20 Dec 2026')
eq(open(2026, '2027-01-08'), true, '2026 opens on 8 Jan 2027, the day it leaves Home')
eq(open(2025, '2027-06-01'), true, '2025 opens in mid 2027')
/* the launch: nothing of any year before 20 Dec 2026, everything due from then */
eq(open(2025, '2026-12-06'), false, '2025 opens before the launch')
eq(open(2024, '2026-12-19'), false, '2024 opens before the launch')
eq(wrapOpen(2025, new Date(2026, 11, 19, 23, 59, 59)), false, '2025 opens just before midnight on launch eve')
eq(wrapOpen(2025, new Date(2026, 11, 20, 0, 0, 1)), true, '2025 opens just after the launch')
eq(at('2026-01-10'), null, 'Home in January 2026, before the launch')
eq(open(2027, '2026-12-25'), false, 'A future year opens')
eq(open(Number('abc'), '2026-12-25'), false, 'A nonsense year opens')
for (const iso of ['2026-12-20', '2026-12-31', '2027-01-01', '2027-01-07']) {
  const y = homeWrapYear(new Date(`${iso}T12:00:00`))
  if (y === null || !open(y, iso)) fail(`Home offers a Wrapped on ${iso} that will not open.`)
}

/* ── A year with nothing in it has no leaves at all ── */
eq(leavesFor(yearStats('2026', [], [])).length, 0, 'Leaves for an empty year')
eq(leavesFor(yearStats('2026', [r({ finished: '2025-12-31' })], [])).length, 0, 'Leaves when the only book is last year')

/* ── One book: nothing that needs two to mean something ── */
{
  const one = yearStats('2026', [r({ rating: 4.5, formats: ['Ebook', 'Physical'], pages: 300 })], [], new Date('2027-01-02T12:00:00'))
  eq(leavesFor(one).map((l) => l.id), ['open', 'pages', 'best', 'writer', 'close'], 'Leaves for a one-book year')
  eq(one.days, 365, 'Days in 2026, once it is over')
  eq(one.fastest, undefined, 'Fastest read with one book')
  eq(one.awards.length, 0, 'Awards with one review')
}

/* ── Days: leap years, and a year still running ── */
{
  const dnf = yearStats('2026', [r({ pages: 300 }), r({ pages: 250, dnf: true })], [])
  eq(dnf.books.length, 1, "A didn't-finish review is left out of the year's books")
}
eq(yearStats('2028', [], [], new Date('2029-01-05T12:00:00')).days, 366, 'Days in leap year 2028')
eq(yearStats('2026', [], [], new Date('2026-03-01T12:00:00')).days, 60, 'Days so far on 1 Mar 2026')
eq(yearStats('2026', [], [], new Date('2026-01-01T12:00:00')).days, 1, 'Days so far on 1 Jan')

/* ── Goodreads rows count everywhere but the writing clock ── */
{
  const gr = (o: Partial<Review>) => r({ source: 'goodreads', createdAt: Date.UTC(2026, 11, 1, 9), ...o } as Partial<Review>)
  const rows = [gr({ pages: 100 }), gr({ pages: 200 }), r({ pages: 50, createdAt: new Date(2026, 4, 9, 22).getTime() })]
  const s = yearStats('2026', rows, [])
  eq(s.books.length, 3, 'Books with Goodreads rows')
  eq(s.pages, 350, 'Pages with Goodreads rows')
  eq(writingHours(rows), undefined, 'Writing clock from one in-app review')
  const app = [0, 1, 2, 3].map((k) => r({ createdAt: new Date(2026, 4, 10 + k, 22).getTime() }))
  const h = writingHours([...app, ...rows])
  eq(h?.n, 5, 'Writing clock counts only in-app reviews')
  eq(h?.peak, 22, 'Writing clock peak hour')
}

/* ── A start date after the finish date is a typo, not a read ── */
{
  const s = yearStats('2026', [
    r({ started: '2026-05-20', finished: '2026-05-10' }),
    r({ started: '2026-05-01', finished: '2026-05-10' }),
    r({ started: '2026-05-10', finished: '2026-05-10' }),
  ], [])
  eq(s.timed.length, 2, 'Timed reads, typo left out')
  eq(s.fastest?.days, 1, 'Fastest read, same-day finish')
  eq(s.slowest?.days, 10, 'Slowest read')
}

/* ── Word lists: whole words only, never the inside of another word ── */
{
  const traps = [
    'The crystal clear plot with comics and a death scene, crystal again and the plot again, comics again with death.',
    'Gorgeously? No. The pretty-much-fine middle, then a prettyish end. Sadder sadly? Funnyman. Loveless. Shocker.',
  ]
  const rows = traps.map((t) => r({ body: `${t} ${NEUTRAL}${NEUTRAL}` }))
  const ids = pressAwards(rows).map((a) => a.id)
  for (const id of ['pretty', 'sad', 'funny', 'swoon', 'shock']) if (ids.includes(id as never)) fail(`"${id}" was won by words that are not on its list: ${ids.join(', ')}`)
  /* TBR, DNF and BBC are not shouting */
  const caps = pressAwards([r({ body: `TBR DNF BBC TBR DNF BBC ${NEUTRAL}` }), r({})])
  if (caps.some((a) => a.id === 'loud')) fail('Three-letter capitals won the loudest review.')
}

/* ── Each review wins once; quotes are escaped and point at their words ── */
{
  const both = r({ body: `It is gorgeous and lyrical, a beautiful heartbreaking book that left me sobbing and devastated. ${NEUTRAL}` })
  const pretty2 = r({ body: `A <script>alert(1)</script> & "quoted" gorgeous, luminous, lyrical, beautiful thing. ${NEUTRAL}` })
  const sad2 = r({ body: `I cried and I wept, grief on every page, heartbreaking. ${NEUTRAL}` })
  const awards = pressAwards([both, pretty2, sad2])
  const winners = awards.map((a) => a.b)
  if (new Set(winners).size !== winners.length) fail('A review won more than one award.')
  for (const a of awards) {
    if (/<(?!\/?mark>)/.test(a.quote)) fail(`The ${a.id} quote carries raw HTML: ${a.quote}`)
    if (['pretty', 'sad', 'funny', 'swoon', 'shock', 'rant'].includes(a.id) && !a.quote.includes('<mark>')) fail(`The ${a.id} quote marks none of its words.`)
    if (/&[a-z]*<mark>|<\/mark>[a-z]*;/.test(a.quote)) fail(`The ${a.id} quote marks inside an escape: ${a.quote}`)
    if (!a.rule) fail(`The ${a.id} award prints no rule.`)
  }
}

/* ── An unrated Goodreads import can never win the hot take ── */
{
  const rows = [1, 2, 3, 4].map(() => r({ rating: AUTO_RATING, source: 'goodreads' } as Partial<Review>))
  if (pressAwards(rows).some((a) => a.id === 'hottake')) fail(`A ${AUTO_RATING}-star import won the hot take.`)
  const low = pressAwards([...rows, r({ rating: 2 })])
  if (!low.some((a) => a.id === 'hottake' && a.b.rating === 2)) fail('A 2-star review did not win the hot take.')
}

/* ── The shortest review is clipped honestly ── */
{
  const words = Array.from({ length: 50 }, (_, k) => `w${k}`).join(' ')
  const brief = pressAwards([r({ body: words }), r({}), r({})]).find((a) => a.id === 'brief')
  if (!brief?.quote.endsWith('…')) fail('A clipped shortest review does not end in an ellipsis.')
}

/* ── Every leaf renders whole, in order, for a full year ── */
{
  const months = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12']
  const rows = months.flatMap((m, k) => [
    r({ finished: `2026-${m}-12`, started: `2026-${m}-0${1 + (k % 9)}`, pages: 200 + k * 30, rating: 1 + (k % 5), formats: k % 3 ? ['Ebook'] : ['Physical', 'Audiobook'], author: k % 4 ? `A${k}` : 'Same Author', tags: ['x'] }),
    r({ finished: `2026-${m}-20`, body: k % 2 ? `Gorgeous, lyrical, luminous. I cried, grief and heartbreak. ${NEUTRAL}` : 'Short.', createdAt: new Date(2026, k, 20, 22).getTime() }),
  ])
  const hop = [{ month: '2026-01', title: rows[0].title, author: rows[0].author, createdAt: 1 }, { month: '2026-04', title: 'Unread', author: 'Nobody', createdAt: 1 }]
  const s = yearStats('2026', rows, hop as never)
  const refs = leavesFor(s)
  const ORDER = ['open', 'pages', 'best', 'rhythm', 'awards', 'award', 'writer', 'people', 'hopes', 'close']
  const seen = refs.map((l) => ORDER.indexOf(l.id))
  if (seen.some((k, i) => k < 0 || (i > 0 && k < seen[i - 1]))) fail(`Leaves out of order: ${refs.map((l) => l.id).join(' ')}`)
  for (const id of ORDER) if (!refs.some((l) => l.id === id)) fail(`A full year is missing its "${id}" leaf.`)
  eq(s.hopes.read.length, 1, 'Hopefuls read')
  refs.forEach((ref, i) => {
    const html = renderAnnualLeaf(ref, s, i, refs.length, { name: 'Reader' })
    const label = ref.award ? `award:${ref.award.id}` : ref.id
    if (/undefined|NaN|\[object |Infinity/.test(html.replace(/data:[^"]+/g, ''))) fail(`The ${label} leaf prints undefined, NaN or Infinity.`)
    if (!html.includes(`/ ${String(refs.length).padStart(2, '0')}`)) fail(`The ${label} leaf has the wrong page count.`)
    if (ref.id === 'award' && !html.includes('wa-rule')) fail(`The ${label} leaf hides its rule.`)
  })
}

/* ── Formats are shown as counts, never as a winner; awards are capped ── */
{
  const s = yearStats('2026', [r({ formats: ['Ebook'], pages: 100 }), r({ formats: ['Physical'], pages: 100 })], [])
  const ref = leavesFor(s).find((l) => l.id === 'pages')!
  const html = renderAnnualLeaf(ref, s, 0, 1, {})
  if (!html.includes('Ebook · 1') || !html.includes('Physical · 1')) fail('The pages leaf does not list every format with its count.')
  const many = yearStats('2026', [
    r({ body: `Gorgeous, lyrical, luminous, beautiful. ${NEUTRAL}` }), r({ body: `I cried, grief, heartbreaking, devastated. ${NEUTRAL}` }),
    r({ body: `Hilarious, I laughed, so funny, witty. ${NEUTRAL}` }), r({ body: `Swoon, I melted, yearning, romance. ${NEUTRAL}` }),
    r({ body: `Shocked, gasped, twist, jaw dropped. ${NEUTRAL}` }),
  ], [])
  const pages = leavesFor(many).filter((l) => l.id === 'award').length
  if (many.awards.length > AWARD_PAGES && pages !== AWARD_PAGES) fail(`${many.awards.length} awards gave ${pages} award pages, want ${AWARD_PAGES}.`)
  if (leavesFor(many).length > 12) fail(`A year runs to ${leavesFor(many).length} leaves; the cap is 12.`)
}

if (failures.length) {
  console.error(`Wrapped check failed:\n${failures.map((f) => `  • ${f}`).join('\n')}`)
  process.exit(1)
}
console.log('Wrapped check passed: season dates, year figures, award word lists and every leaf.')
