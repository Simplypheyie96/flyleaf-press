/* PROTOTYPE (proto) — three ways into the collages. ?view=A|B|C on /collage.
   Dev only; never merge this file. */
import { useState } from 'react'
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
  return import.meta.env.DEV && COLLAGE_VIEWS.some((x) => x.key === v) ? v : null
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
  if (!months.length) return null

  if (view === 'A') return (
    <YearFold years={years} summary={(y) => `${plural(inYear(y).length, 'month')} · ${plural(books(y), 'book')}`}>
      {(y) => <div className="cl-wall" key={y}>{inYear(y).map((m) => <Thumb key={m.key} m={m} short />)}</div>}
    </YearFold>
  )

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
