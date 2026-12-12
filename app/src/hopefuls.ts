import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import type { Hopeful } from './types'
import type { Candidate } from './catalog'

/* What the hopefuls list, and Home all need to know about a
   picked book: has it been reviewed yet, and how to open the editor on it. */

/** The same flattening the Goodreads dedupe uses, for the same reason: two
    catalogues, or a catalogue and a hand edit, disagree about spacing and case
    long before they disagree about the book. */
export const flat = (s: string) => (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

/* The people on a credit line, each flattened. Catalogues pad it with
   narrators and co-authors ("Nora Roberts, Angela Dawe"), so a review signed
   "Nora Roberts" must still match. */
const people = (s: string) => flat(s).split(/\s*(?:,|&|;|\band\b)\s*/).filter(Boolean)

/* A review only crosses a hopeful off if it was finished once the book was on
   a list: from the day it was added or the first of its month, whichever came
   first. An older review of the same book is a past read, and a reread has to
   be startable. Undated reviews (old imports) never count. */
const day = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const readFor = (h: Hopeful, r: { title: string; author: string; isbn?: string; finished?: string }) => {
  if (!r.finished || !sameBook(h, r)) return false
  // createdAt is a real time on every saved hopeful; demo rows carry an order index
  const from = h.createdAt > 1e12 ? [`${h.month}-01`, day(h.createdAt)].sort()[0] : `${h.month}-01`
  return r.finished >= from
}

/** Same book: same title, and the same ISBN or at least one shared name. */
export const sameBook = (
  a: { title: string; author: string; isbn?: string },
  b: { title: string; author: string; isbn?: string },
) => {
  if (flat(a.title) !== flat(b.title)) return false
  if (a.isbn && a.isbn === b.isbn) return true
  const theirs = people(b.author)
  return people(a.author).some((n) => theirs.includes(n))
}

/* A hopeful stops being a hopeful when the book gets read, and a review can be
   written from anywhere — so the match is on content, not on an id: title and
   author, flattened, exactly as the sync fold and the Goodreads import match.

   It reads the TITLE INDEX KEYS first and fetches only the rows whose title
   flattens onto one we are asking about. `db.reviews.toArray()` would pull every
   body and cover data URL to read two fields off each row. Returns hopeful id →
   review id. */
export function useReviewed(rows: Hopeful[] | undefined) {
  const stamp = (rows ?? []).map((h) => `${h.id}:${h.month}:${flat(h.title)}|${flat(h.author)}`).join('~')
  return useLiveQuery(async () => {
    const found = new Map<number, number>()
    const want = rows ?? []
    if (want.length === 0) return found
    const wanted = new Set(want.map((h) => flat(h.title)))
    const keys = (await db.reviews.orderBy('title').keys()) as string[]
    const hits = [...new Set(keys.filter((t) => wanted.has(flat(t))))]
    if (hits.length === 0) return found
    const mine = await db.reviews.where('title').anyOf(hits).toArray()
    for (const h of want) {
      if (h.id == null) continue
      const hit = mine.find((r) => readFor(h, r))
      if (hit?.id != null) found.set(h.id, hit.id)
    }
    return found
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp])
}

/* Route state that opens the editor on its second step, filled in, with the
   cover already chosen. The id deliberately does NOT travel: saving a review
   never removes a hopeful — it is matched by content instead. */
export const writeState = (h: Hopeful) => ({
  candidate: {
    title: h.title,
    author: h.author,
    series: h.series,
    isbn: h.isbn,
    pages: h.pages,
    covers: h.covers ?? [],
    source: 'openlibrary',
  } satisfies Candidate,
  cover: h.cover,
})

/* Days since a book was started, counting the first day as day 1. */
export const dayOf = (startedAt: number) => Math.max(1, Math.floor((Date.now() - startedAt) / 86400000) + 1)
