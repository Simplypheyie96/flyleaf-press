import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import type { Hopeful, Review, Settings } from '../types'
import { faceUri } from '../components/Face'
import { leavesFor, yearStats } from '../wrapped/stats'
import { wrapOpen } from '../wrapped/season'
import { renderAnnualLeaf, type Reader } from '../cards/wrapped'
import { renderInterlude } from '../cards/interludes'
import { FitLeaf, WrappedPlayer, type Screen } from './WrappedPlayer'
import { ExportSheet, type VideoOption } from '../components/ExportSheet'
import { makeWrappedVideo } from '../share/video'
import { useUnlocked } from '../unlock'
import { buildWrappedPages, shareWrapped, wrappedBaseName, type ExportMode } from '../share/export'

/* A year's Wrapped — The Annual. Full screen, an interlude before each page;
   how you move through it is in WrappedPlayer.tsx. */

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
  const navigate = useNavigate()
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
  const { leaves, screens } = useMemo(() => {
    if (!s) return { leaves: [] as string[], screens: [] as Screen[] }
    const refs = leavesFor(s)
    const leaves = refs.map((r, i) => renderAnnualLeaf(r, s, i, refs.length, who))
    const screens: Screen[] = []
    refs.forEach((r, i) => {
      const int = renderInterlude(r, s, i, refs.length, who)
      if (int) screens.push({ html: int, leaf: i, int: true })
      screens.push({ html: leaves[i], leaf: i, int: false })
    })
    return { leaves, screens }
  }, [s, who])
  const back = params.get('from') === 'settings' ? '/settings' : '/'
  const close = useCallback(() => navigate(back), [navigate, back])

  const i = Math.min(at, Math.max(0, leaves.length - 1))
  const shareAt = useCallback((leaf: number) => { setAt(leaf); setSharing('one') }, [])
  const shareAll = useCallback(() => setSharing('all'), [])
  /* the whole Wrapped, interludes and all, as one MP4 */
  const video: VideoOption = useMemo(() => ({
    name: wrappedBaseName(year),
    heading: `Wrapped ${year}`,
    make: (p, signal) => makeWrappedVideo(screens, p, signal),
  }), [screens, year])
  const sending = sharing === 'one' ? leaves.slice(i, i + 1) : leaves
  const base = wrappedBaseName(year, sharing === 'one' ? { no: i + 1, of: leaves.length } : undefined)
  const build = useCallback((host: HTMLDivElement) => buildWrappedPages(sending, host), [sending.join('')])

  /* the dev fixture loads a beat later; render nothing until it is in, or the
     first page plays on the real shelf and then starts again on the fixture */
  if (!s || (import.meta.env.DEV && params.get('data') === 'fun' && !fun)) return null

  /* not before its own 20 December, so the reveal happens on Home. The dev
     server opens any year, or follows ?today=YYYY-MM-DD to test the gate. */
  const devDay = import.meta.env.DEV ? params.get('today') : null
  const open = devDay ? wrapOpen(Number(year), new Date(`${devDay}T12:00:00`)) : import.meta.env.DEV || wrapOpen(Number(year), new Date())
  if (!open) return <Navigate to="/" replace />

  const sheet = import.meta.env.DEV && params.get('sheet')
  if (leaves.length === 0 || sheet) return (
    <div className="page">
      <div className="page-inner">
        <header className="app-head">
          <h1>Wrapped {year}</h1>
          <span><Link to={back} style={{ color: 'inherit', textDecoration: 'none' }}>← {back === '/' ? 'Home' : 'Settings'}</Link></span>
        </header>
        {leaves.length === 0 ? (
          <div className="empty">
            <div className="ui-h">Nothing finished in {year}</div>
            <p>Finish a book and your year starts here.</p>
            <Link className="btn" to="/add">Add a book</Link>
          </div>
        ) : (
          /* dev only: every screen at once, still, for review */
          <div className="wa-sheet">{screens.map((x, k) => <div key={k} className="wa-sheet-cell"><FitLeaf html={x.html} /></div>)}</div>
        )}
      </div>
    </div>
  )

  return (
    <>
      <WrappedPlayer screens={screens} leaves={leaves.length} onShare={shareAt} onShareAll={shareAll} onClose={close} paused={sharing !== null}
        start={import.meta.env.DEV ? Number(params.get('screen') ?? 0) : 0} />
      {sharing && (
        <ExportSheet
          heading={sharing === 'one' ? `Wrapped ${year} · page ${i + 1}` : `Wrapped ${year}`}
          baseName={base}
          shape="phone"
          shapes={['phone']}
          onShape={() => {}}
          build={build}
          exportImages={(mode: ExportMode) => shareWrapped(sending, base, mode)}
          video={video}
          locked={unlocked ? undefined : 'Wrapped comes with the unlock, like the collages. Reviews in Archive and Masthead share free.'}
          onClose={() => setSharing(null)}
        />
      )}
    </>
  )
}
