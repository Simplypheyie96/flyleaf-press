import type { FormatName, Hopeful, Review } from '../types'
import { FORMAT_NAMES } from '../types'
import { readFor, sameBook } from '../hopefuls'
import { paragraphs } from '../format'
import { pressAwards, wordsOfYear, writingHours, type Award, type WordsOfYear } from './awards'

/* Everything a year's Wrapped can say, worked out once from the rows the app
   already keeps. Every figure is OPTIONAL in the sense that matters: a leaf
   asks whether its fact exists and is left out when it does not, because a
   derived stat never prints a zero (see CLAUDE.md). Nothing here is stored —
   a Wrapped is a reading of the shelf, so it is always current. */

export interface Pace { b: Review; days: number }
export interface Named { name: string; n: number }

export interface YearStats {
  year: string
  /** finished this year, oldest first */
  books: Review[]
  /** pages across the books that know their length */
  pages: number
  /** the days those pages were spread across, for the per-day figure */
  days: number
  longest?: Review
  shortest?: Review
  /** mean rating, on the app's own 0.25 grid */
  avg?: number
  best?: Review
  fives: number
  /** books finished in each month, Jan..Dec */
  months: number[]
  busiest?: { month: number; n: number }
  formats: { name: FormatName; n: number }[]
  fastest?: Pace
  slowest?: Pace
  /** every book with a usable start date, earliest start first */
  timed: Pace[]
  topAuthor?: Named
  /** the top author's books this year, newest first */
  authorBooks: Review[]
  series: Named[]
  topTag?: Named
  words: number
  longestReview?: { b: Review; words: number }
  plates: number
  hopes: { picked: Hopeful[]; read: Hopeful[]; waiting: Hopeful[] }
  /* books put down partway this year: reviewed ones (with or without stars) and stopped hopefuls */
  dnf: { title: string; author: string; cover?: string; rating: number }[]
  /** books per whole star, [1★..5★] by the rating's floor */
  stars: number[]
  awards: Award[]
  vocab?: WordsOfYear
  hours?: { hours: number[]; peak: number; n: number }
}

const DAY = 86400000
/* A start date after the finish date is a typo, not a one-day read, so it
   counts as no start date at all. */
const days = (r: Review) =>
  r.started && r.started <= r.finished ? Math.round((Date.parse(r.finished) - Date.parse(r.started)) / DAY) + 1 : 0
const wordsIn = (s: string) => paragraphs(s).join(' ').split(/\s+/).filter(Boolean).length

function top(items: string[]): Named | undefined {
  const m = new Map<string, number>()
  for (const s of items) m.set(s, (m.get(s) ?? 0) + 1)
  let out: Named | undefined
  for (const [name, n] of m) if (!out || n > out.n) out = { name, n }
  return out
}

/* How many days of the year the pages were spread over: the whole year once
   it is over (366 in a leap year), the days so far while it is running. */
function daysOf(year: string, today: Date): number {
  const y = Number(year)
  const start = Date.UTC(y, 0, 1)
  const end = Date.UTC(y + 1, 0, 1)
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) + DAY
  return Math.max(1, Math.round((Math.min(end, Math.max(start + DAY, now)) - start) / DAY))
}

export function yearStats(year: string, all: Review[], hopefuls: Hopeful[], today = new Date()): YearStats {
  const books = all.filter((r) => !r.dnf && r.finished.startsWith(year)).sort((a, b) => a.finished.localeCompare(b.finished))
  const paged = books.filter((b) => b.pages)
  const byPages = [...paged].sort((a, b) => b.pages! - a.pages!)
  const rated = books.filter((b) => b.rating > 0)
  const avg = rated.length ? Math.round((rated.reduce((s, b) => s + b.rating, 0) / rated.length) * 4) / 4 : undefined
  /* the highest rating; a tie goes to the later book, the one fresher in mind */
  const best = rated.reduce<Review | undefined>((w, b) => (!w || b.rating >= w.rating ? b : w), undefined)

  const months = Array.from({ length: 12 }, () => 0)
  for (const b of books) months[Number(b.finished.slice(5, 7)) - 1]++
  const peak = Math.max(...months)
  const busiest = peak > 0 ? { month: months.lastIndexOf(peak), n: peak } : undefined

  const formats = FORMAT_NAMES.map((name) => ({ name, n: books.filter((b) => b.formats.includes(name)).length }))
    .filter((f) => f.n > 0)
    .sort((a, b) => b.n - a.n)

  const timed = books.filter((b) => days(b) > 0).map((b) => ({ b, days: days(b) })).sort((a, b) => a.days - b.days)

  const author = top(books.map((b) => b.author))
  const seriesMap = new Map<string, number>()
  for (const b of books) if (b.series) seriesMap.set(b.series, (seriesMap.get(b.series) ?? 0) + 1)
  const series = [...seriesMap].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n)
  const tag = top(books.flatMap((b) => b.tags ?? []))

  const counted = books.map((b) => ({ b, words: wordsIn(b.body) }))
  const words = counted.reduce((s, c) => s + c.words, 0)
  const longestReview = counted.reduce<{ b: Review; words: number } | undefined>(
    (w, c) => (c.words > 0 && (!w || c.words > w.words) ? c : w), undefined)

  /* A hopeful counts as read by the same rule the hopefuls list uses
     (readFor): a review of the same book, finished once it was listed. */
  const picked = hopefuls.filter((h) => h.month.startsWith(year))
  const isRead = (h: Hopeful) => all.some((r) => readFor(h, r))
  /* read means finished: a Didn't finish review crosses the book off but is not a read */
  const finished = (h: Hopeful) => all.some((r) => !r.dnf && readFor(h, r))
  const stoppedH = (h: Hopeful) => !!h.dnfAt || all.some((r) => !!r.dnf && readFor(h, r))
  const localMonth = (t: number) => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 4)
  const finishedSome = (b: { title: string; author: string; isbn?: string }) => books.some((r) => sameBook(r, b))
  const dnf = [
    ...all.filter((r) => r.dnf && r.finished.startsWith(year) && !finishedSome(r)),
    ...hopefuls.filter((h) => h.dnfAt && localMonth(h.dnfAt) === year && !isRead(h) && !finishedSome(h)).map((h) => ({ ...h, rating: 0 })),
  ].map((b) => ({ title: b.title, author: b.author, cover: b.cover, rating: b.rating }))

  return {
    year,
    books,
    pages: paged.reduce((s, b) => s + b.pages!, 0),
    days: daysOf(year, today),
    longest: byPages[0],
    shortest: byPages.length > 1 ? byPages[byPages.length - 1] : undefined,
    avg,
    best,
    fives: books.filter((b) => b.rating === 5).length,
    months,
    busiest,
    formats,
    fastest: timed.length > 1 ? timed[0] : undefined,
    slowest: timed.length > 1 ? timed[timed.length - 1] : undefined,
    topAuthor: author && author.n > 1 ? author : undefined,
    authorBooks: author && author.n > 1 ? books.filter((b) => b.author === author.name).reverse() : [],
    timed: [...timed].sort((a, b) => a.b.started!.localeCompare(b.b.started!)),
    series,
    topTag: tag && tag.n > 1 ? tag : undefined,
    words,
    longestReview,
    plates: books.reduce((s, b) => s + b.plates.length, 0),
    hopes: { picked, read: picked.filter(finished), waiting: picked.filter((h) => !finished(h) && !stoppedH(h)) },
    dnf,
    stars: [1, 2, 3, 4, 5].map((k) => rated.filter((b) => Math.max(1, Math.floor(b.rating)) === k).length),
    awards: pressAwards(books),
    vocab: wordsOfYear(books),
    hours: writingHours(books),
  }
}

/* The leaves, in reading order, and whether this year has the facts for each.
   A leaf with nothing to say is left out rather than printed with a zero. */
export type LeafId =
  | 'open' | 'pages' | 'best' | 'rhythm' | 'awards' | 'award' | 'writer' | 'people' | 'hopes' | 'dnf' | 'close'
export interface LeafRef { id: LeafId; award?: Award }

/* Twelve leaves at most (with three award pages): a Wrapped is read in one
   sitting, so related facts share a page rather than taking one each. */
export const AWARD_PAGES = 3

export function leavesFor(s: YearStats): LeafRef[] {
  if (s.books.length === 0) return []
  const out: LeafRef[] = [{ id: 'open' }]
  const add = (ok: unknown, id: LeafId) => { if (ok) out.push({ id }) }
  add(s.pages > 0, 'pages')
  add(s.best, 'best')
  add(s.books.length > 1, 'rhythm')
  if (s.awards.length > 0) {
    out.push({ id: 'awards' })
    /* the wins with the most words behind them; ties keep the press order */
    const top = [...s.awards].sort((a, b) => b.score - a.score).slice(0, AWARD_PAGES)
    for (const a of s.awards) if (top.includes(a)) out.push({ id: 'award', award: a })
  }
  add(s.words > 0, 'writer')
  add(s.topAuthor || s.series.length > 0, 'people')
  add(s.hopes.picked.length > 0, 'hopes')
  add(s.dnf.length > 0, 'dnf')
  out.push({ id: 'close' })
  return out
}

export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
