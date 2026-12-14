/* PROTOTYPE (proto) — three ways into the collages. ?view=A|B|C on /collage.
   Dev only; never merge this file. */
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import type { Review } from '../types'
import { monthName, fmtRating, currentMonthKey } from '../format'
import { YearFold } from './ShelfYears'

export const COLLAGE_VIEWS = [
  { key: 'A', name: 'Wall of months' },
  { key: 'B', name: 'Year poster' },
  { key: 'C', name: 'Flip through' },
] as const
export function useCollageView(): string | null {
  const [p] = useSearchParams()
  const v = p.get('view')
  /* picked: A (wall of months) is the default in dev */
  return import.meta.env.DEV ? (COLLAGE_VIEWS.some((x) => x.key === v) ? v : 'A') : null
}

type M = { key: string; rows: Review[] }
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
const avg = (rows: Review[]) => Math.round((rows.reduce((s, r) => s + r.rating, 0) / rows.length) * 4) / 4
const pages = (rows: Review[]) => rows.reduce((s, r) => s + (r.pages ?? 0), 0)
/* the printed grounds, one per month in turn, as the collage cards use them */
const GROUNDS = ['#DCA94C', '#F6EBD9', '#F3D9DD', '#DAE4EE', '#221E1B']
const ground = (key: string) => GROUNDS[(Number(key.slice(5, 7)) - 1) % GROUNDS.length]
const Cv = ({ r }: { r: Review }) => r.cover ? <img src={r.cover} alt="" loading="lazy" /> : <span className="cl-miss" />
const Open = () => <span className="cl-open">In progress</span>

function byMonth(read: Review[]): M[] {
  const out: M[] = []
  for (const r of read) {
    const k = r.finished.slice(0, 7)
    const m = out.find((x) => x.key === k)
    if (m) m.rows.push(r); else out.push({ key: k, rows: [r] })
  }
  return out.sort((a, b) => b.key.localeCompare(a.key))
}

function Thumb({ m, short }: { m: M; short?: boolean }) {
  const dark = ground(m.key) === '#221E1B'
  return (
    <Link to={`/collage/${m.key}`} className="cl-thumb">
      <span className={`cl-sheet${dark ? ' is-dark' : ''}`} style={{ background: ground(m.key) }} aria-hidden="true">
        {m.rows.slice(0, 6).map((r) => <Cv key={r.id} r={r} />)}
      </span>
      <span className="cl-thumb-t">{short ? monthName(m.key).split(' ')[0] : monthName(m.key)}</span>
      <span className="lib-a">{plural(m.rows.length, 'book')} · {fmtRating(avg(m.rows))}{m.key === currentMonthKey() ? ' · now' : ''}</span>
    </Link>
  )
}

export function CollageViews({ view, read }: { view: string; read: Review[] }) {
  const months = byMonth(read)
  const years = [...new Set(months.map((m) => m.key.slice(0, 4)))]
  const inYear = (y: string) => months.filter((m) => m.key.startsWith(y))
  const books = (y: string) => inYear(y).reduce((n, m) => n + m.rows.length, 0)
  if (!months.length) return (
    <div className="empty">
      <div className="ui-h">No months yet</div>
      <p>Finish a book and this month's collage starts.</p>
      <Link className="btn" to="/add">Add a book</Link>
    </div>
  )

  if (view === 'A') return <YearWall months={months} years={years} />

  if (view === 'B') return <YearPosters years={years} inYear={inYear} books={books} />

  return (
    <>
      <div className="cl-deck" role="list">
        {months.map((m) => {
          const dark = ground(m.key) === '#221E1B'
          return (
            <Link key={m.key} role="listitem" to={`/collage/${m.key}`} className={`cl-card${dark ? ' is-dark' : ''}`} style={{ background: ground(m.key) }}>
              <span className="cl-card-h"><span className="cl-card-t">{monthName(m.key)}</span>{m.key === currentMonthKey() && <Open />}</span>
              <span className="cl-card-grid" aria-hidden="true">{m.rows.slice(0, 9).map((r) => <Cv key={r.id} r={r} />)}</span>
              <span className="cl-card-stats">
                <span><b>{m.rows.length}</b>books</span>
                <span><b>{fmtRating(avg(m.rows))}</b>average</span>
                {pages(m.rows) > 0 && <span><b>{pages(m.rows).toLocaleString()}</b>pages</span>}
              </span>
            </Link>
          )
        })}
      </div>
      <p className="mo-note cl-hint">Swipe for older months.</p>
    </>
  )
}

function YearPosters({ years, inYear, books }: { years: string[]; inYear: (y: string) => M[]; books: (y: string) => number }) {
  const [year, setYear] = useState(years[0])
  const by = new Map(inYear(year).map((m) => [m.key, m]))
  return (
    <>
      {years.length > 1 && (
        <div className="seg seg--full" role="tablist" aria-label="Year">
          {years.map((y) => <button key={y} role="tab" aria-selected={y === year} onClick={() => setYear(y)}>{y}</button>)}
        </div>
      )}
      <div className="cl-poster">
        <div className="cl-poster-h">
          <span className="cl-poster-y">{year}</span>
          <span className="lib-a">{plural(books(year), 'book')} · {plural(inYear(year).length, 'month')}</span>
        </div>
        <div className="cl-poster-grid">
          {Array.from({ length: 12 }, (_, i) => {
            const key = `${year}-${String(i + 1).padStart(2, '0')}`
            const m = by.get(key)
            const label = monthName(key).slice(0, 3)
            return m ? (
              <Link key={key} to={`/collage/${key}`} className="cl-slot" style={{ background: ground(key) }} aria-label={`${monthName(key)}, ${plural(m.rows.length, 'book')}`}>
                <span className="cl-slot-covers" aria-hidden="true">{m.rows.slice(0, 3).map((r) => <Cv key={r.id} r={r} />)}</span>
                <span className={`cl-slot-l${ground(key) === '#221E1B' ? ' is-dark' : ''}`}>{label} · {m.rows.length}</span>
              </Link>
            ) : (
              <span key={key} className="cl-slot is-empty"><span className="cl-slot-l">{label}</span></span>
            )
          })}
        </div>
      </div>
    </>
  )
}

export const YEAR_SHAPES = [
  { key: '1', name: 'Year tile' },
  { key: '2', name: 'Year banner' },
  { key: '3', name: 'One timeline' },
] as const
export function useYearShape() {
  const [p] = useSearchParams()
  const v = p.get('years')
  /* picked: 1 (year tile with a full Share button) */
  return YEAR_SHAPES.some((x) => x.key === v) ? v! : '1'
}
const SHARE = 'M13.1202 17.0228L8.92129 14.7324C8.19135 15.5125 7.15261 16 6 16C3.79086 16 2 14.2091 2 12C2 9.79086 3.79086 8 6 8C7.15255 8 8.19125 8.48746 8.92118 9.26746L13.1202 6.97713C13.0417 6.66441 13 6.33707 13 6C13 3.79086 14.7909 2 17 2C19.2091 2 21 3.79086 21 6C21 8.20914 19.2091 10 17 10C15.8474 10 14.8087 9.51251 14.0787 8.73246L9.87977 11.0228C9.9583 11.3355 10 11.6629 10 12C10 12.3371 9.95831 12.6644 9.87981 12.9771L14.0788 15.2675C14.8087 14.4875 15.8474 14 17 14C19.2091 14 21 15.7909 21 18C21 20.2091 19.2091 22 17 22C14.7909 22 13 20.2091 13 18C13 17.6629 13.0417 17.3355 13.1202 17.0228ZM6 14C7.10457 14 8 13.1046 8 12C8 10.8954 7.10457 10 6 10C4.89543 10 4 10.8954 4 12C4 13.1046 4.89543 14 6 14ZM17 8C18.1046 8 19 7.10457 19 6C19 4.89543 18.1046 4 17 4C15.8954 4 15 4.89543 15 6C15 7.10457 15.8954 8 17 8ZM17 20C18.1046 20 19 19.1046 19 18C19 16.8954 18.1046 16 17 16C15.8954 16 15 16.8954 15 18C15 19.1046 15.8954 20 17 20Z'
const ShareIcon = () => <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d={SHARE} /></svg>
const Prev = () => <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M10.8284 12.0007L15.7782 16.9504L14.364 18.3646L8 12.0007L14.364 5.63672L15.7782 7.05093L10.8284 12.0007Z" /></svg>
const Next = () => <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M13.1717 12.0007L8.22192 7.05093L9.63614 5.63672L16.0001 12.0007L9.63614 18.3646L8.22192 16.9504L13.1717 12.0007Z" /></svg>

/* Collage with no tabs: the year's own card is always one obvious thing to share. */
function YearWall({ months, years }: { months: M[]; years: string[] }) {
  const shape = useYearShape()
  const [year, setYear] = useState(years[0])
  const inY = (y: string) => months.filter((m) => m.key.startsWith(y))
  const rows = (y: string) => inY(y).flatMap((m) => m.rows)
  const shareable = (y: string) => inY(y).length > 1
  const sum = (y: string) => `${plural(rows(y).length, 'book')} · ${plural(inY(y).length, 'month')} · avg ${fmtRating(avg(rows(y)))}`
  const at = years.indexOf(year)
  const [allOpen, setAllOpen] = useState(false)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => setSlot(document.getElementById('collage-head-slot')), [])
  const yearsBtn = slot && createPortal(
    <button type="button" className="cl-all-btn" onClick={() => setAllOpen(true)}>All years <span>{years.length}</span></button>, slot)
  const yearsSheet = allOpen && createPortal(
    <div className="share-scrim drawer-scrim" role="dialog" aria-modal="true" aria-label="All years" onClick={(e) => e.target === e.currentTarget && setAllOpen(false)}>
      <div className="drawer cl-all">
        <div className="cl-all-h"><span className="ui-lbl">All years</span><button type="button" className="btn btn--ghost btn--sm" onClick={() => setAllOpen(false)}>Close</button></div>
        <div className="cl-all-list">
          {years.map((y) => (
            <div key={y} className={`cl-all-card${y === year ? ' is-on' : ''}`}>
              <button type="button" className="cl-all-open" onClick={() => { setYear(y); setAllOpen(false); window.scrollTo({ top: 0 }) }}>
                <span className="cl-all-covers" aria-hidden="true">{rows(y).slice(0, 4).map((r) => <Cv key={r.id} r={r} />)}</span>
                <span className="cl-all-txt">
                  <span className="cl-thumb-t">{y}</span>
                  <span className="lib-a">{plural(rows(y).length, 'book')} · {plural(inY(y).length, 'month')}</span>
                </span>
              </button>
              {shareable(y) && <Link className="btn btn--ghost btn--sm" to={`/collage/${y}`} state={{ share: true }}>Share</Link>}
            </div>
          ))}
        </div>
      </div>
    </div>, document.body)
  const arrows = (cls = '') => (
    <div className={`cl-arrows ${cls}`}>
      <button type="button" aria-label="Newer year" disabled={at <= 0} onClick={() => setYear(years[at - 1])}><Prev /></button>
      <span className="cl-arrows-y"><span className="cl-poster-y">{year}</span><span className="lib-a">{sum(year)}</span></span>
      <button type="button" aria-label="Older year" disabled={at >= years.length - 1} onClick={() => setYear(years[at + 1])}><Next /></button>
    </div>
  )
  const banner = (y: string, withArrows: boolean) => (
    <div className="cl-banner" id={`y-${y}`}>
      {withArrows ? arrows('cl-arrows--banner') : (
        <div className="cl-banner-h"><span className="cl-poster-y">{y}</span><span className="lib-a">{sum(y)}</span></div>
      )}
      {shareable(y) && (
        <Link className="cl-banner-share" to={`/collage/${y}`} state={{ share: true }}><ShareIcon /> Share {y}</Link>
      )}
    </div>
  )

  if (shape === '3') return (
    <>
      {yearsBtn}{yearsSheet}
      {years.length > 1 && (
        <div className="cl-chips" aria-label="Jump to a year">
          {years.map((y) => <button key={y} type="button" onClick={() => document.getElementById(`y-${y}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{y}<span>{rows(y).length}</span></button>)}
        </div>
      )}
      {years.map((y) => (
        <section key={y} className="cl-tl">
          {banner(y, false)}
          <div className="cl-wall">{inY(y).map((m) => <Thumb key={m.key} m={m} short />)}</div>
        </section>
      ))}
    </>
  )
  if (shape === '2') return (
    <>
      {yearsBtn}{yearsSheet}
      {banner(year, true)}
      <div className="cl-wall">{inY(year).map((m) => <Thumb key={m.key} m={m} short />)}</div>
    </>
  )
  return (
    <>
      {yearsBtn}{yearsSheet}
      {arrows()}
      <div className="cl-wall">
        {shareable(year) && (
          <div className="cl-yeartile">
            <span className="cl-thumb-t">The whole of {year}</span>
            <span className="lib-a">{plural(rows(year).length, 'book')} on one card</span>
            <Link className="btn cl-year-share" to={`/collage/${year}`} state={{ share: true }}><ShareIcon /> Share {year}</Link>
          </div>
        )}
        {inY(year).map((m) => <Thumb key={m.key} m={m} short />)}
      </div>
    </>
  )
}
