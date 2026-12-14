import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { dropHopeful, hopefulPrint } from '../sync/backup'
import type { ExportShape, Hopeful, Review, Settings, StyleId } from '../types'
import { STYLE_IDS, STYLE_NAMES, STYLE_GROUNDS, liveStyle } from '../types'
import { CoverModal } from '../components/CoverModal'
import { CarryOver } from '../components/Hopes'
import { ExportSheet } from '../components/ExportSheet'
import { StylePicker } from '../components/StylePicker'
import { styleFree, useUnlocked } from '../unlock'
import { faceUri } from '../components/Face'
import { type MonthData } from '../cards/collage'
import {
  shareCollageImage, buildCollagePage, collageBaseName, SPLIT_FROM,
  shareStoryImage, buildStoryPage, storyBaseName, type ExportMode,
} from '../share/export'
import { monthName, currentMonthKey } from '../format'
import { coverToDataUrl, isIsbn, searchBooks, type Candidate, type SearchResult } from '../catalog'
import { useReviewed, writeState } from '../hopefuls'

const DEBOUNCE = 350
const MIN_CHARS = 3

/* The story card composes on ONE column and only one: 688px of card on a
   720px leaf is 1440 x 1800, which is 4:5 to the pixel, and the broad column
   would be a different aspect and therefore not a story. Module-level because
   `ExportSheet` measures on a dependency of this array — an inline literal is
   a new array every render, so the whole card would be rebuilt and remeasured
   on every keystroke anywhere on the page. */
const STORY_SHAPES = ['phone'] as const


/* A hopeful stands in for a Review only where the card is concerned. The
   collage renderers are typed on Review because that is what they print for a
   month and a year, and a fourth set of renderers for a list that wants the
   exact same seven objects would be three hundred lines saying nothing new.
   The made-up fields are all ones a hopefuls card never reads: the rating is
   suppressed by `span: 'hopefuls'` at every site, there are no formats to
   print, and `finished` exists only so nothing that sorts by it throws — it is
   never shown, because the book has not been finished. */
export function asReview(h: Hopeful): Review {
  return {
    id: h.id,
    no: 0,
    title: h.title,
    author: h.author,
    series: h.series,
    finished: `${h.month}-01`,
    formats: [],
    rating: 0,
    cover: h.cover,
    covers: h.covers,
    isbn: h.isbn,
    pages: h.pages,
    body: '',
    plates: [],
    style: 'archive',
    createdAt: h.createdAt,
  }
}

/* One book in a portrait frame, shared from its month's list and from Reading
   now on Home. It is the only card in the app that carries the reader's name —
   so the face is resolved to a data URI HERE, in React, where the cache lives.
   The renderer is a template literal and cannot call a hook or hold a cache of
   its own. */
export function StoryShare({ h, settings, style, onStyle, onClose, stopped }: {
  h: Hopeful
  stopped?: boolean
  settings: Settings
  style: StyleId
  onStyle: (s: StyleId) => void
  onClose: () => void
}) {
  const unlocked = useUnlocked()
  const story: MonthData = {
    name: monthName(h.month),
    books: [{ ...asReview(h), dnf: stopped }],
    span: 'reading',
    stopped,
    reader: { name: settings.name, face: settings.face ? faceUri(settings.face) : undefined },
  }
  const build = useCallback(
    (host: HTMLDivElement) => buildStoryPage(story, style, host),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [h, style, settings.name, settings.face, stopped]
  )
  return (
    <ExportSheet
      heading={h.title}
      baseName={storyBaseName(story)}
      picker={
        <StylePicker
          ids={STYLE_IDS}
          names={STYLE_NAMES}
          grounds={STYLE_GROUNDS}
          value={style}
          onChange={onStyle}
          label="Card style"
          free={unlocked ? undefined : styleFree}
        />
      }
      build={build}
      shape="phone"
      shapes={STORY_SHAPES}
      onShape={() => {}}
      exportImages={(mode: ExportMode) => shareStoryImage(story, style, mode)}
      locked={unlocked || styleFree(style) ? undefined : 'Archive and Masthead share free. The other styles come with the unlock.'}
      onClose={onClose}
    />
  )
}

/* Several hopefuls on one card: the books in hand, shared together. Same list
   card and sheet as a month's hopefuls, counted as reading. */
export function ListShare({ books: hs, name, settings, onClose }: {
  books: Hopeful[]
  name: string
  settings: Settings
  onClose: () => void
}) {
  const unlocked = useUnlocked()
  const [style, setStyle] = useState<StyleId>(liveStyle(settings.defaultCollage))
  const books = hs.map(asReview)
  const data: MonthData = { name, books, span: 'hopefuls', inHand: true }
  const build = useCallback(
    (host: HTMLDivElement, shape: ExportShape, parts: number) => buildCollagePage({ name, books, span: 'hopefuls', inHand: true }, style, host, shape, parts),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hs.map((h) => h.id).join(), style, name]
  )
  return (
    <ExportSheet
      heading={name}
      baseName={collageBaseName(data)}
      picker={<StylePicker ids={STYLE_IDS} names={STYLE_NAMES} grounds={STYLE_GROUNDS} value={style} onChange={setStyle} label="Card style" />}
      build={build}
      splits={books.length > SPLIT_FROM}
      shape={settings.exportShape}
      onShape={(s) => db.settings.update(1, { exportShape: s })}
      exportImages={(mode: ExportMode, shape: ExportShape, parts: number) => shareCollageImage(data, style, mode, shape, parts)}
      locked={unlocked ? undefined : 'Collages come with the unlock. Reviews in Archive and Masthead share free.'}
      onClose={onClose}
    />
  )
}

/**
 * One month's hopefuls — the books picked for it before they are read.
 *
 * The page is a list you build and a card you hand out, in that order: the
 * search adds a row the moment you press it (there is no form and no save
 * button, because a hopeful is three facts and a picture), and everything
 * below the list is the same share machinery the month collage uses.
 */
export function HopefulsDetail({ settings }: { settings: Settings }) {
  const nav = useNavigate()
  const { month } = useParams()
  const key = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : currentMonthKey()

  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<SearchResult | null>(null)
  const [adding, setAdding] = useState(false)
  /* three catalogues answering at their own pace can land out of order */
  const seq = useRef(0)

  const [style, setStyle] = useState<StyleId>(liveStyle(settings.defaultCollage))
  /* The page does two jobs — building the list, and handing the card out — and
     they are not done at the same time. Stacked, the second is pushed off the
     bottom by the first: a twenty-book month puts the style picker and the
     Share button twenty rows down, so the half of the page that exists to be
     SHARED is the half nobody scrolls to. Two tabs, and each job gets the whole
     screen while it is the one being done. */
  const [sharing, setSharing] = useState(false)
  const unlocked = useUnlocked()
  /* which row's cover is being changed — an id, so the modal always reads the
     live row rather than a copy taken when it opened */
  const [coverFor, setCoverFor] = useState<number | null>(null)
  /* and which row is being shared as a story, for the same reason. The style
     is its own state rather than the collage tab's: a hopefuls list and one
     book in a portrait frame are two different objects, and the style that
     suits twelve covers in a grid is not necessarily the one that suits a
     single cover at 500px. It still OPENS on the same default. */
  const [storyFor, setStoryFor] = useState<number | null>(null)
  const [storyStyle, setStoryStyle] = useState<StyleId>(liveStyle(settings.defaultCollage))

  const rows = useLiveQuery(
    () => db.hopefuls.where('month').equals(key).sortBy('createdAt').then((rs) => rs.filter((h) => !h.dnfAt)),
    [key]
  )

  /* A hopeful stops being a hopeful when the book gets read, and the list has
     no way of noticing on its own. Writing it up FROM here removes the row —
     `write()` carries the id and the editor buries it on save — but that is
     only one of the two ways a book gets reviewed. Search the shelf, add it,
     write it up, and the hopefuls list is untouched: the row sits there
     offering to review a book that is already on the shelf, which is the
     reported fault.

     The match is on content, not on the id, exactly as the sync fold and the
     Goodreads import match: title and author, flattened, with no date in the
     key — a hopeful has no finished date, and any review of that book means it
     has been read.

     It reads the TITLE INDEX KEYS first and fetches only the rows whose title
     flattens onto one we are asking about. `db.reviews.toArray()` would be the
     obvious way to write this and is the wrong one: a review row carries its
     body and its cover as a data URL, so a two-hundred-book shelf is tens of
     megabytes pulled in order to read two fields off each row, on a page that
     redraws whenever anything in the database changes. Index keys are strings
     and nothing else, and the second query is normally nought or one row. */
  const reviewed = useReviewed(rows)

  /* A REVIEWED HOPEFUL SINKS. The list is read from the top, and the top is
     where the books still to be read belong: a row whose only remaining
     control says "Reviewed" is a receipt, and a month's worth of receipts
     above the one book you have not started is the list failing at its one
     job. They are not removed — the book was picked for this month and it
     belongs on the month's card — they simply go last.

     The sort is by that flag alone, so it is Array#sort's stability that keeps
     the order the query asked for (createdAt, oldest first) inside each half.
     Stability is guaranteed by the spec, not luck.

     `reviewed` resolves a tick after `rows`, so the first paint is unsorted
     and the reviewed rows drop on the next one. That is preferred to holding
     the whole list back on every database change for a reorder that touches
     only the rows already marked. */
  const done = (h: Hopeful) => h.id != null && reviewed?.get(h.id) != null
  const ordered = [...(rows ?? [])].sort((a, b) => Number(done(a)) - Number(done(b)))
  const unread = ordered.filter((h) => !done(h) && !h.dnfAt).length
  /* a string rather than the Map, because the Map is a new object on every
     live-query pass and the card would be rebuilt for an order that had not
     changed */
  const doneKey = ordered.map((h) => `${h.id}${done(h) ? '!' : ''}`).join(',')

  const run = async (term: string) => {
    const mine = ++seq.current
    setBusy(true)
    try {
      const res = await searchBooks(term)
      if (seq.current === mine) setResult(res)
    } finally {
      if (seq.current === mine) setBusy(false)
    }
  }

  useEffect(() => {
    const term = q.trim()
    if (term.length < MIN_CHARS && !isIsbn(term)) {
      seq.current++
      setResult(null)
      setBusy(false)
      return
    }
    const t = setTimeout(() => run(term), DEBOUNCE)
    return () => clearTimeout(t)
  }, [q])

  const add = async (c: Candidate) => {
    setAdding(true)
    try {
      /* The candidate's art is a URL on somebody else's host. It is converted
         here, at add time, for the same reason a review's is: the card is
         rasterized into a file, and a file cannot hold a link. */
      /* Already on this month's list: a twin would share its headstone, so
         removing one would take the other with it on the next sync. */
      const print = hopefulPrint({ month: key, title: c.title, author: c.author })
      const twin = (await db.hopefuls.where('month').equals(key).toArray()).some((h) => hopefulPrint(h) === print)
      if (twin) {
        setQ('')
        setResult(null)
        return
      }
      const cover = c.covers[0] ? await coverToDataUrl(c.covers[0]) : undefined
      await db.hopefuls.add({
        month: key,
        title: c.title,
        author: c.author,
        series: c.series,
        isbn: c.isbn,
        cover,
        covers: c.covers,
        pages: c.pages,
        createdAt: Date.now(),
      })
      setQ('')
      setResult(null)
    } finally {
      setAdding(false)
    }
  }

  /* A hopeful is a book you have already looked up: the title, the author,
     the series, the ISBN, the length and the jacket are all sitting on the
     row. Writing it up should therefore cost nothing that has already been
     paid for — the editor opens on the second step, filled in, with the
     cover you chose here already chosen there. The row's id deliberately does
     NOT travel: saving a review never removes a hopeful. The row is matched
     by content and sunk to the bottom instead, which is also what happens
     when the same book is reviewed from the shelf. */
  const write = (h: Hopeful) => nav('/write', { state: writeState(h) })

  /* the card takes the list's order, so what you hand out is arranged the way
     the page you built it on is */
  const books = ordered.map(asReview)
  const data: MonthData = { name: monthName(key), books, span: 'hopefuls' }

  const build = useCallback(
    (host: HTMLDivElement, shape: ExportShape, parts: number) =>
      buildCollagePage({ name: monthName(key), books, span: 'hopefuls' }, style, host, shape, parts),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, style, rows, doneKey]
  )

  const told = (rows ?? []).find((r) => r.id === storyFor)

  if (!rows) return null

  const editing = rows.find((r) => r.id === coverFor)

  return (
    <div className="page">
      <div className="page-inner">
        <header className="app-head">
          <h1>{monthName(key)}</h1>
          <span>
            <Link to="/shelf?tab=hopefuls" style={{ color: 'inherit', textDecoration: 'none' }}>← Hopefuls</Link>
          </span>
        </header>


        {(
          <>
            {/* finding a book is its own job, in its own card, above the list it adds to */}
            <section className="sec-card">
            <div className="field sec-card-field">
              <label className="sec-card-h" htmlFor="hq">Add a hopeful</label>
              <input
                id="hq"
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Title, author, or ISBN"
              />
              <p className="field-hint" aria-live="polite">
                {adding ? 'Adding…' : busy ? 'Searching…' : 'Results appear as you type.'}
              </p>
            </div>

            {result && (
              <div className="res">
                <p className="field-hint" role="status">
                  {result.answered === 0
                    ? result.limited > 0
                      ? 'The catalogues are rate-limiting us. Wait a few seconds and try again.'
                      : 'No catalogue answered. Check your connection and try again.'
                    : result.candidates.length === 0
                      ? `Not in these catalogues (${result.answered} of ${result.asked} answered).`
                      : `${result.candidates.length} match${result.candidates.length > 1 ? 'es' : ''} · ${result.answered} of ${result.asked} catalogues answered.` +
                        (result.limited > 0 ? ' One is rate-limiting us.' : '')}
                </p>
                {result.candidates.map((c, i) => (
                  <button key={i} className="res-row" disabled={adding} onClick={() => add(c)}>
                    {c.covers[0] ? <img src={c.covers[0]} alt="" loading="lazy" /> : <span />}
                    <span>
                      <span className="res-t">{c.title}</span>
                      <span className="res-a" style={{ display: 'block' }}>
                        {c.author}
                        {c.year ? ` · ${c.year}` : ''}
                      </span>
                    </span>
                    <span className="res-src">Add</span>
                  </button>
                ))}
              </div>
            )}
            </section>

            {rows.length === 0 ? (
              <div className="empty">
                <div className="ui-h">No hopefuls yet</div>
                <p>Search above for a book you mean to read this month.</p>
              </div>
            ) : (
              <div className="field">
                <div className="hope-count">
                  <span className="ui-lbl">
                    {rows.length} hopeful{rows.length === 1 ? '' : 's'}
                    {unread < rows.length && ` · ${unread} still to read`}
                  </span>
                  <button type="button" className="btn btn--ghost btn--sm hope-share" onClick={() => setSharing(true)}>
                    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M13.1202 17.0228L8.92129 14.7324C8.19135 15.5125 7.15261 16 6 16C3.79086 16 2 14.2091 2 12C2 9.79086 3.79086 8 6 8C7.15255 8 8.19125 8.48746 8.92118 9.26746L13.1202 6.97713C13.0417 6.66441 13 6.33707 13 6C13 3.79086 14.7909 2 17 2C19.2091 2 21 3.79086 21 6C21 8.20914 19.2091 10 17 10C15.8474 10 14.8087 9.51251 14.0787 8.73246L9.87977 11.0228C9.9583 11.3355 10 11.6629 10 12C10 12.3371 9.95831 12.6644 9.87981 12.9771L14.0788 15.2675C14.8087 14.4875 15.8474 14 17 14C19.2091 14 21 15.7909 21 18C21 20.2091 19.2091 22 17 22C14.7909 22 13 20.2091 13 18C13 17.6629 13.0417 17.3355 13.1202 17.0228ZM6 14C7.10457 14 8 13.1046 8 12C8 10.8954 7.10457 10 6 10C4.89543 10 4 10.8954 4 12C4 13.1046 4.89543 14 6 14ZM17 8C18.1046 8 19 7.10457 19 6C19 4.89543 18.1046 4 17 4C15.8954 4 15 4.89543 15 6C15 7.10457 15.8954 8 17 8ZM17 20C18.1046 20 19 19.1046 19 18C19 16.8954 18.1046 16 17 16C15.8954 16 15 16.8954 15 18C15 19.1046 15.8954 20 17 20Z" /></svg>
                    Share list
                  </button>
                </div>
                <div className="mo-list">
                  {ordered.map((h) => (
                    <div className="hope-row" key={h.id}>
                      {h.cover
                        ? <img src={h.cover} alt="" />
                        : <span className="hope-miss">No cover</span>}
                      <span className="hope-txt">
                        <span className="res-t">{h.title}</span>
                        <span className="res-a" style={{ display: 'block' }}>{h.author}</span>
                      </span>
                      <span className="hope-acts">
                        {reviewed?.get(h.id!) != null ? (
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            onClick={() => nav(`/review/${reviewed.get(h.id!)}`)}
                          >
                            Reviewed
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            onClick={() => write(h)}
                          >
                            Review it
                          </button>
                        )}
                        {/* in hand: it shows under Reading now on Home, and
                            stays on this month's list either way */}
                        {reviewed?.get(h.id!) == null && (
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            aria-pressed={!!h.startedAt || !!h.dnfAt}
                            onClick={() => db.hopefuls.update(h.id!, h.dnfAt
                              ? { dnfAt: undefined, editedAt: Date.now() }
                              : { startedAt: h.startedAt ? undefined : Date.now(), editedAt: Date.now() })}
                          >
                            {h.dnfAt ? "Didn't finish" : h.startedAt ? 'Reading' : 'Start'}
                          </button>
                        )}
                        {/* A Share here is not the hopefuls card — that is
                            the whole list, and it lives on the other tab — it
                            is THIS book in a portrait frame. It is hidden once
                            the book has been reviewed, because a finished book
                            has its own page to share from. */}
                        {reviewed?.get(h.id!) == null && (
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            onClick={() => setStoryFor(h.id!)}
                          >
                            Share
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => setCoverFor(h.id!)}
                        >
                          Cover
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => dropHopeful(h)}
                        >
                          Remove
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <CarryOver month={key} />
          </>
        )}

      </div>

      {editing && (
        <CoverModal
          covers={editing.covers ?? []}
          current={editing.cover}
          seed={`${editing.title} ${editing.author}`}
          onCovers={(next) => db.hopefuls.update(editing.id!, { covers: next, editedAt: Date.now() })}
          onPick={(cover) => db.hopefuls.update(editing.id!, { cover, editedAt: Date.now() })}
          onClose={() => setCoverFor(null)}
        />
      )}

      {told && (
        <StoryShare h={told} settings={settings} style={storyStyle} onStyle={setStoryStyle} onClose={() => setStoryFor(null)} />
      )}

      {sharing && (
        <ExportSheet
          heading={`${monthName(key)} hopefuls`}
          baseName={collageBaseName(data)}
          /* the same picker the month and year sheets carry, on the same
             `style` state as the one on the page — so the clothes can be
             changed with the card in front of you, without closing the sheet */
          picker={
            <StylePicker
              ids={STYLE_IDS}
              names={STYLE_NAMES}
              grounds={STYLE_GROUNDS}
              value={style}
              onChange={setStyle}
              label="Collage style"
            />
          }
          build={build}
          splits={books.length > SPLIT_FROM}
          shape={settings.exportShape}
          onShape={(s) => db.settings.update(1, { exportShape: s })}
          exportImages={(mode: ExportMode, shape: ExportShape, parts: number) =>
            shareCollageImage(data, style, mode, shape, parts)}
          locked={unlocked ? undefined : 'Collages come with the unlock. Reviews in Archive and Masthead share free.'}
          onClose={() => setSharing(false)}
        />
      )}
    </div>
  )
}
