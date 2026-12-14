import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { Review } from '../types'
import { monthName } from '../format'

/* A library that outlives its first year: the newest year reads as the list
   it always was, and every year before it folds to one line, as on the
   Collage page. Open a past year and it becomes twelve month tiles — a year
   of reviews is a scroll nobody makes; a month is the thing remembered.
   A search or a rating/title sort never comes through here: it crosses every
   year. */

export type MonthGroup = { key: string; rows: Review[] }

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

/* PROTOTYPE (?yh=1|2|3): three ways to head a year.
   1 Big year — the year set large like the Collage page, its count beneath.
   2 Year card — each year is a card with its covers fanned; months open inside.
   3 Year chips — no fold at all: pick a year, see only its months. */
export const YEAR_HEADS = [
  { key: '1', name: 'Big year' },
  { key: '2', name: 'Year card' },
  { key: '3', name: 'Year chips' },
] as const
export function useYearHead() {
  const [p] = useSearchParams()
  const v = p.get('yh')
  return YEAR_HEADS.some((x) => x.key === v) ? v! : '1'
}

const Chev = ({ open }: { open: boolean }) => (
  <svg className={`yf-chev${open ? ' is-open' : ''}`} viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M11.9997 13.1714L16.9495 8.22168L18.3637 9.63589L11.9997 15.9999L5.63574 9.63589L7.04996 8.22168L11.9997 13.1714Z" /></svg>
)

/* One heading per year, the newest open. With a single year there is nothing
   to fold, so the year's content shows bare. */
export function YearFold({ years, summary, covers, children }: {
  /** in the list's own order; the first is open */
  years: string[]
  summary: (y: string) => string
  covers?: (y: string) => (string | undefined)[]
  children: (y: string, newest: boolean) => ReactNode
}) {
  const head = useYearHead()
  const [flipped, setFlipped] = useState<Record<string, boolean>>({})
  const [chosen, setChosen] = useState<string | null>(null)
  if (years.length < 2) return <>{years[0] && children(years[0], true)}</>
  const fan = (y: string) => (
    <span className="yf-fan" aria-hidden="true">
      {(covers?.(y) ?? []).slice(0, 4).map((c, i) => c ? <img key={i} src={c} alt="" /> : <span key={i} className="yf-fan-miss" />)}
    </span>
  )

  if (head === '3') {
    const y = chosen && years.includes(chosen) ? chosen : years[0]
    return (
      <>
        <div className="yf-chips" role="radiogroup" aria-label="Year">
          {years.map((x) => (
            <button key={x} type="button" role="radio" aria-checked={x === y} onClick={() => setChosen(x)}>
              <span className="yf-chip-y">{x}</span><span className="yf-chip-n">{summary(x)}</span>
            </button>
          ))}
        </div>
        {children(y, y === years[0])}
      </>
    )
  }

  return (
    <>
      {years.map((y, i) => {
        const open = flipped[y] ?? i === 0
        const toggle = () => setFlipped((f) => ({ ...f, [y]: !open }))
        if (head === '2') return (
          <section className={`yf-card${open ? ' is-open' : ''}`} key={y}>
            <button type="button" className="yf-card-h" aria-expanded={open} onClick={toggle}>
              <span className="yf-txt"><span className="yf-y">{y}</span><span className="ui-lbl">{summary(y)}</span></span>
              {fan(y)}
              <Chev open={open} />
            </button>
            {open && <div className="yf-card-body">{children(y, i === 0)}</div>}
          </section>
        )
        return (
          <section className={`yf-big${open ? ' is-open' : ''}`} key={y}>
            <button type="button" className="yf-big-h" aria-expanded={open} onClick={toggle}>
              <span className="yf-y">{y}</span>
              <span className="ui-lbl">{summary(y)}</span>
              <Chev open={open} />
            </button>
            {open && children(y, i === 0)}
          </section>
        )
      })}
    </>
  )
}

function Month({ g, rowsView, bare }: { g: MonthGroup; rowsView: (list: Review[]) => ReactNode; bare?: boolean }) {
  const name = monthName(g.key)
  return (
    <section>
      <div className="sec-h">
        <span className="ui-lbl">{bare ? name.split(' ')[0] : name} · {plural(g.rows.length, 'book')}</span>
        <Link className="ui-lbl" to={`/collage/${g.key}`}>Collage →</Link>
      </div>
      {rowsView(g.rows)}
    </section>
  )
}

function MonthTiles({ y, mine, rowsView }: { y: string; mine: MonthGroup[]; rowsView: (list: Review[]) => ReactNode }) {
  const [pick, setPick] = useState<string | null>(null)
  const byKey = new Map(mine.map((g) => [g.key, g]))
  const sel = pick ? byKey.get(pick) : undefined
  return (
    <>
      <div className="shelf-cal">
        {Array.from({ length: 12 }, (_, m) => {
          const key = `${y}-${String(m + 1).padStart(2, '0')}`
          const g = byKey.get(key)
          return (
            <button key={key} type="button" className="shelf-cal-m" disabled={!g}
              aria-pressed={sel?.key === key} aria-label={`${monthName(key)}, ${plural(g?.rows.length ?? 0, 'book')}`}
              onClick={() => setPick((p) => (p === key ? null : key))}>
              <span className="shelf-cal-n">{monthName(key).slice(0, 3)}</span>
              <span className="shelf-cal-c">{g ? g.rows.length : '–'}</span>
            </button>
          )
        })}
      </div>
      {sel && <Month g={sel} rowsView={rowsView} />}
    </>
  )
}

export function ShelfYears({ groups, rowsView }: { groups: MonthGroup[]; rowsView: (list: Review[]) => ReactNode }) {
  const years = [...new Set(groups.map((g) => g.key.slice(0, 4)))]
  const inYear = (y: string) => groups.filter((g) => g.key.startsWith(y))
  return (
    <YearFold years={years}
      summary={(y) => plural(inYear(y).reduce((n, g) => n + g.rows.length, 0), 'book')}>
      {(y, newest) => newest
        ? inYear(y).map((g) => <Month key={g.key} g={g} rowsView={rowsView} bare={years.length > 1} />)
        : <MonthTiles key={y} y={y} mine={inYear(y)} rowsView={rowsView} />}
    </YearFold>
  )
}
