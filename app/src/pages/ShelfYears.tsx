import { useState, type ReactNode } from 'react'
import type { Review } from '../types'

/* A library that outlives its first year: the newest year reads as the list
   it always was, and every year before it folds to one line, as on the
   Collage page. Open a past year and it becomes twelve month tiles — a year
   of reviews is a scroll nobody makes; a month is the thing remembered.
   A search or a rating/title sort never comes through here: it crosses every
   year. */

export type MonthGroup = { key: string; rows: Review[] }


const Chev = ({ open }: { open: boolean }) => (
  <svg className={`yf-chev${open ? ' is-open' : ''}`} viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M11.9997 13.1714L16.9495 8.22168L18.3637 9.63589L11.9997 15.9999L5.63574 9.63589L7.04996 8.22168L11.9997 13.1714Z" /></svg>
)

/* Each year is a card: the year and its count, its Share, and a round button
   that opens it; open, its months sit inside. With a single
   year there is nothing to fold, so the content shows bare. */
export function YearFold({ years, summary, action, children }: {
  /** in the list's own order; the first is open */
  years: string[]
  summary: (y: string) => string
  /** sits in the year's header, beside its open/close button (the year's Share) */
  action?: (y: string) => ReactNode
  children: (y: string, newest: boolean) => ReactNode
}) {
  const [flipped, setFlipped] = useState<Record<string, boolean>>({})
  if (years.length < 2) return <>{years[0] && children(years[0], true)}</>
  return (
    <>
      {years.map((y, i) => {
        const open = flipped[y] ?? i === 0
        return (
          <section className={`yf-card${open ? ' is-open' : ''}`} key={y}>
            <div className="yf-card-h">
              <button type="button" className="yf-txt-btn" aria-expanded={open} onClick={() => setFlipped((f) => ({ ...f, [y]: !open }))}>
                <span className="yf-y">{y}</span><span className="ui-lbl">{summary(y)}</span>
              </button>
              {action?.(y)}
              <button type="button" className="yf-toggle" aria-expanded={open} aria-label={open ? `Close ${y}` : `Open ${y}`} onClick={() => setFlipped((f) => ({ ...f, [y]: !open }))}>
                <Chev open={open} />
              </button>
            </div>
            {open && <div className="yf-card-body">{children(y, i === 0)}</div>}
          </section>
        )
      })}
    </>
  )
}
