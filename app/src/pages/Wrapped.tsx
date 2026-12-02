import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import type { Hopeful, Review, Settings } from '../types'
import { faceUri } from '../components/Face'
import { leavesFor, yearStats } from '../wrapped/stats'
import { wrapOpen } from '../wrapped/season'
import { renderAnnualLeaf, type Reader } from '../cards/wrapped'
import { ExportSheet } from '../components/ExportSheet'
import { useUnlocked } from '../unlock'
import { buildWrappedPages, shareWrapped, wrappedBaseName, type ExportMode } from '../share/export'

/* A year's Wrapped — The Annual. One leaf at a time, tapped through like a
   story: the right two thirds go forward, the left third goes back. */

const W = 688
const H = 1248

/** A fixed-size leaf, scaled to fit the box it sits in. */
function Leaf({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [k, setK] = useState(0.5)
  useLayoutEffect(() => {
    const box = ref.current?.parentElement
    if (!box) return
    const go = () => setK(Math.min(box.clientWidth / W, box.clientHeight / H))
    go()
    const ro = new ResizeObserver(go)
    ro.observe(box)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={ref} className="wa-slot" style={{ width: W * k, height: H * k }}>
      <div className="card-wrap wa-scale" style={{ transform: `scale(${k})` }} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  )
}

/* Dev server only: the edge states without touching the database. */
function fixture(kind: string | null, books: Review[], hopes: Hopeful[], year: string, fun?: (b: Review[], y: string) => Review[]) {
  if (!import.meta.env.DEV || !kind) return { books, hopes }
  if (kind === 'empty') return { books: [], hopes: [] }
  if (kind === 'one') return { books: books.filter((b) => b.finished.startsWith(year)).slice(0, 1), hopes: [] }
  if (kind === 'fun' && fun) return { books: fun(books, year), hopes }
  return { books, hopes }
}

export function Wrapped({ settings }: { settings: Settings }) {
  const { year = String(new Date().getFullYear()) } = useParams()
  const [params] = useSearchParams()
  const reviews = useLiveQuery(() => db.reviews.toArray(), [])
  const hopefuls = useLiveQuery(() => db.hopefuls.toArray(), [])
  const [at, setAt] = useState(0)
  /* which leaves the sheet is sending: the one on screen, or the whole issue */
  const [sharing, setSharing] = useState<'one' | 'all' | null>(null)
  const unlocked = useUnlocked()
  const [fun, setFun] = useState<((b: Review[], y: string) => Review[]) | undefined>()
  useEffect(() => {
    if (import.meta.env.DEV && params.get('data') === 'fun') import('../wrapped/demo').then((m) => setFun(() => m.funShelf))
  }, [params])

  const who: Reader = useMemo(
    () => ({ name: settings.name, face: settings.face ? faceUri(settings.face) : undefined }),
    [settings.name, settings.face])
  const s = useMemo(() => {
    if (!reviews || !hopefuls) return null
    const d = fixture(params.get('data'), reviews, hopefuls, year, fun)
    return yearStats(year, d.books, d.hopes)
  }, [reviews, hopefuls, params, year, fun])
  const leaves = useMemo(() => {
    if (!s) return []
    const refs = leavesFor(s)
    return refs.map((r, i) => renderAnnualLeaf(r, s, i, refs.length, who))
  }, [s, who])

  const i = Math.min(at, Math.max(0, leaves.length - 1))
  const sending = sharing === 'one' ? leaves.slice(i, i + 1) : leaves
  const base = wrappedBaseName(year, sharing === 'one' ? { no: i + 1, of: leaves.length } : undefined)
  const build = useCallback((host: HTMLDivElement) => buildWrappedPages(sending, host), [sending.join('')])

  if (!s) return null

  /* not before its own 20 December, so the reveal happens on Home. The dev
     server opens any year, or follows ?today=YYYY-MM-DD to test the gate. */
  const devDay = import.meta.env.DEV ? params.get('today') : null
  const open = devDay ? wrapOpen(Number(year), new Date(`${devDay}T12:00:00`)) : import.meta.env.DEV || wrapOpen(Number(year), new Date())
  if (!open) return <Navigate to="/" replace />

  return (
    <div className="page">
      <div className="page-inner">
        <header className="app-head">
          <h1>Wrapped {year}</h1>
          <span>{params.get('from') === 'settings'
            ? <Link to="/settings" style={{ color: 'inherit', textDecoration: 'none' }}>← Settings</Link>
            : <Link to="/" style={{ color: 'inherit', textDecoration: 'none' }}>← Home</Link>}</span>
        </header>

        {leaves.length === 0 ? (
          <div className="empty">
            <div className="ui-h">Nothing finished in {year}</div>
            <p>Finish a book and your year starts here.</p>
            <Link className="btn" to="/add">Add a book</Link>
          </div>
        ) : (
          <div className="wa-player">
            <div className="wa-ticks" aria-hidden="true">
              {leaves.map((_, k) => <i key={k} className={k <= i ? 'on' : ''} />)}
            </div>
            <div className="wa-stage">
              <Leaf key={i} html={leaves[i]} />
              <button className="wa-tap wa-tap--prev" aria-label="Previous page" disabled={i === 0} onClick={() => setAt(i - 1)} />
              <button className="wa-tap wa-tap--next" aria-label="Next page" disabled={i === leaves.length - 1} onClick={() => setAt(i + 1)} />
            </div>
            <div className="detail-acts">
              <button className="btn btn--ghost" onClick={() => setSharing('one')}>Share this page</button>
              <button className="btn" onClick={() => setSharing('all')}>Share all {leaves.length}</button>
            </div>
          </div>
        )}
      </div>

      {sharing && (
        <ExportSheet
          heading={sharing === 'one' ? `Wrapped ${year} · page ${i + 1}` : `Wrapped ${year}`}
          baseName={base}
          shape="phone"
          shapes={['phone']}
          onShape={() => {}}
          build={build}
          exportImages={(mode: ExportMode) => shareWrapped(sending, base, mode)}
          locked={unlocked ? undefined : 'Wrapped comes with the unlock, like the collages. Reviews in Archive and Masthead share free.'}
          onClose={() => setSharing(null)}
        />
      )}
    </div>
  )
}
