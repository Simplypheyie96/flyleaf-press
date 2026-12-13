/* PROTOTYPE (branch proto/shelf-fold) — three ways to fold the shelf's months.
   Switch with ?variant=A|B|C on /shelf. Dev only; never merge this file. */
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { Hopeful, Review } from '../types'
import { monthName, fmtRating } from '../format'
import { YearFold, type MonthGroup } from './ShelfYears'

export const VARIANTS = [
  { key: 'A', name: 'Folded months' },
  { key: 'B', name: 'Cover strips' },
  { key: 'C', name: 'Month grid' },
] as const
export type VariantKey = (typeof VARIANTS)[number]['key']

export function useVariant(): VariantKey | null {
  const [p] = useSearchParams()
  if (!import.meta.env.DEV) return null
  const v = p.get('variant')
  return VARIANTS.some((x) => x.key === v) ? (v as VariantKey) : null
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
const avg = (rows: Review[]) => {
  const r = rows.filter((x) => x.rating > 0)
  return r.length ? Math.round((r.reduce((s, x) => s + x.rating, 0) / r.length) * 4) / 4 : 0
}
const Chev = ({ open }: { open: boolean }) => (
  /* Remix arrow-down-s-line */
  <svg className={`pf-chev${open ? ' is-open' : ''}`} viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true">
    <path d="M11.9999 13.1714L16.9497 8.22168L18.3639 9.63589L11.9999 15.9999L5.63599 9.63589L7.0502 8.22168L11.9999 13.1714Z" />
  </svg>
)

type P = { groups: MonthGroup[]; rowsView: (list: Review[]) => ReactNode }

/* A — every month is one line; the newest is open. */
function FoldMonthsYear({ groups, rowsView }: P) {
  const [open, setOpen] = useState<Record<string, boolean>>({})
  return (
    <div className="pf-folds">
      {groups.map((g, i) => {
        const on = open[g.key] ?? i === 0
        return (
          <section key={g.key} className="pf-fold">
            <button type="button" className="pf-fold-h" aria-expanded={on} onClick={() => setOpen((o) => ({ ...o, [g.key]: !on }))}>
              <span className="mo-covers pf-fan" aria-hidden="true">{g.rows.slice(0, 3).map((r) => r.cover ? <img key={r.id} src={r.cover} alt="" /> : <span key={r.id} className="pf-fan-miss" />)}</span>
              <span className="pf-fold-name">{monthName(g.key).split(' ')[0]}</span>
              <span className="pf-fold-meta">{plural(g.rows.length, 'book')} · {fmtRating(avg(g.rows))}</span>
              <Chev open={on} />
            </button>
            {on && <div className="pf-fold-body">{rowsView(g.rows)}</div>}
          </section>
        )
      })}
    </div>
  )
}

/* B — a folded month is a strip of its covers; tap it to open the list. */
function StripMonthsYear({ groups, rowsView }: P) {
  const [open, setOpen] = useState<string | null>(groups[0]?.key ?? null)
  return (
    <div className="pf-strips">
      {groups.map((g) => {
        const on = open === g.key
        return (
          <section key={g.key} className="pf-strip">
            <button type="button" className="pf-strip-h" aria-expanded={on} onClick={() => setOpen(on ? null : g.key)}>
              <span className="pf-fold-name">{monthName(g.key).split(' ')[0]}</span>
              <span className="pf-fold-meta">{plural(g.rows.length, 'book')}</span>
              {!on && (
                <span className="pf-strip-covers" aria-hidden="true">
                  {g.rows.slice(0, 7).map((r) => r.cover ? <img key={r.id} src={r.cover} alt="" loading="lazy" /> : <span key={r.id} className="pf-strip-miss" />)}
                  {g.rows.length > 7 && <span className="pf-strip-more">+{g.rows.length - 7}</span>}
                </span>
              )}
            </button>
            {on && <div className="pf-fold-body">{rowsView(g.rows)}</div>}
          </section>
        )
      })}
    </div>
  )
}

/* C — the year as twelve tiles; one month open beneath, the newest by default. */
function IndexMonthsYear({ groups, rowsView }: P) {
  const years = [...new Set(groups.map((g) => g.key.slice(0, 4)))]
  const [year, setYear] = useState(years[0])
  const byKey = new Map(groups.map((g) => [g.key, g]))
  const [pick, setPick] = useState<string | undefined>(groups[0]?.key)
  const sel = pick ? byKey.get(pick) : undefined
  return (
    <div className="pf-index">
      {years.length > 1 && (
        <div className="seg seg--full pf-years" role="tablist" aria-label="Year">
          {years.map((y) => (
            <button key={y} role="tab" aria-selected={y === year}
              onClick={() => { setYear(y); setPick(groups.find((g) => g.key.startsWith(y))?.key) }}>{y}</button>
          ))}
        </div>
      )}
      <div className="shelf-cal">
        {Array.from({ length: 12 }, (_, m) => {
          const key = `${year}-${String(m + 1).padStart(2, '0')}`
          const g = byKey.get(key)
          return (
            <button key={key} type="button" className="shelf-cal-m" disabled={!g} aria-pressed={pick === key}
              aria-label={`${monthName(key)}, ${plural(g?.rows.length ?? 0, 'book')}`} onClick={() => setPick(pick === key ? undefined : key)}>
              <span className="shelf-cal-n">{monthName(key).slice(0, 3)}</span>
              <span className="shelf-cal-c">{g ? g.rows.length : '–'}</span>
            </button>
          )
        })}
      </div>
      {sel && (
        <section>
          <div className="sec-h">
            <span className="ui-lbl">{monthName(sel.key).split(' ')[0]} · {plural(sel.rows.length, 'book')}</span>
            <Link className="ui-lbl" to={`/collage/${sel.key}`}>Collage</Link>
          </div>
          {rowsView(sel.rows)}
        </section>
      )}
    </div>
  )
}

export const CARDS = [
  { key: '1', name: 'Stacked doors' },
  { key: '2', name: 'Feature + pair' },
  { key: '3', name: 'Three tiles' },
] as const
export type CardsKey = (typeof CARDS)[number]['key']
export function useCards(): CardsKey | null {
  const [p] = useSearchParams()
  if (!import.meta.env.DEV) return null
  const v = p.get('cards')
  return CARDS.some((x) => x.key === v) ? (v as CardsKey) : null
}

export type Door = { id: 'reviews' | 'hopefuls' | 'dnf'; label: string; count: number; covers: (string | undefined)[]; line?: string }

const Cov = ({ src }: { src?: string }) => src ? <img src={src} alt="" loading="lazy" /> : <span className="hub-miss" />
const Arrow = () => (
  /* Remix arrow-right-s-line */
  <svg className="hub-arrow" viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M13.1717 12.0007L8.22192 7.05093L9.63614 5.63672L16.0001 12.0007L9.63614 18.3646L8.22192 16.9504L13.1717 12.0007Z" /></svg>
)
const countLine = (d: Door) => d.count ? plural(d.count, 'book') : 'None yet'

/* The Shelf's front: one card per kind of book; each opens its own list. */
export function ShelfHub({ cards, doors, open }: { cards: CardsKey; doors: Door[]; open: (id: Door['id']) => void }) {
  if (cards === '1') return (
    <div className="hub1">
      {doors.map((d) => (
        <button key={d.id} type="button" className="hub-card hub1-card" onClick={() => open(d.id)}>
          <span className="hub-txt">
            <span className="hub-t">{d.label}</span>
            <span className="hub-n">{countLine(d)}</span>
            {d.line && <span className="hub-line">{d.line}</span>}
          </span>
          <span className="hub1-fan" aria-hidden="true">{d.covers.slice(0, 3).map((c, i) => <Cov key={i} src={c} />)}</span>
          <Arrow />
        </button>
      ))}
    </div>
  )
  if (cards === '2') {
    const [lead, ...rest] = doors
    return (
      <div className="hub2">
        <button type="button" className="hub-card hub2-lead" onClick={() => open(lead.id)}>
          <span className="hub2-row" aria-hidden="true">{lead.covers.slice(0, 5).map((c, i) => <Cov key={i} src={c} />)}</span>
          <span className="hub2-foot">
            <span className="hub-txt"><span className="hub-t">{lead.label}</span>{lead.line && <span className="hub-line">{lead.line}</span>}</span>
            <span className="hub-big">{lead.count}</span>
          </span>
        </button>
        <div className="hub2-pair">
          {rest.map((d) => (
            <button key={d.id} type="button" className="hub-card hub2-small" onClick={() => open(d.id)}>
              <span className="hub-big">{d.count || '–'}</span>
              <span className="hub-t">{d.label}</span>
              <span className="hub2-mini" aria-hidden="true">{d.covers.slice(0, 3).map((c, i) => <Cov key={i} src={c} />)}</span>
            </button>
          ))}
        </div>
      </div>
    )
  }
  return (
    <div className="hub3">
      {doors.map((d) => (
        <button key={d.id} type="button" className="hub-card hub3-tile" onClick={() => open(d.id)}>
          <span className="hub3-mosaic" aria-hidden="true">
            {d.covers.length ? d.covers.slice(0, 4).map((c, i) => <Cov key={i} src={c} />) : <span className="hub3-empty">None yet</span>}
          </span>
          <span className="hub-t">{d.label}</span>
          <span className="hub-n">{d.count ? plural(d.count, 'book') : '0 books'}</span>
        </button>
      ))}
    </div>
  )
}

/* Didn't finish: reviewed ones open their review, the rest their month's list. */
type DnfItem = { key: string; month: string; title: string; author: string; cover?: string; to: string; note: string }
export function dnfItems(reviews: Review[], hopes: Hopeful[]): DnfItem[] {
  const local = (t: number) => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 7)
  return [
    ...reviews.filter((r) => r.dnf).map((r) => ({ key: `r${r.id}`, month: r.finished.slice(0, 7), title: r.title, author: r.author, cover: r.cover, to: `/review/${r.id}`, note: 'Reviewed' })),
    ...hopes.filter((h) => h.dnfAt).map((h) => ({ key: `h${h.id}`, month: local(h.dnfAt!), title: h.title, author: h.author, cover: h.cover, to: `/hopefuls/${h.month}`, note: 'No review' })),
  ].sort((a, b) => b.month.localeCompare(a.month))
}
export function DnfList({ items }: { items: DnfItem[] }) {
  const [open, setOpen] = useState<Record<string, boolean>>({})
  if (!items.length) return <p className="mo-note">Books you stop partway land here, by the month you stopped.</p>
  const months = [...new Set(items.map((x) => x.month))]
  const years = [...new Set(months.map((m) => m.slice(0, 4)))]
  return (
    <YearFold years={years} summary={(y) => plural(items.filter((x) => x.month.startsWith(y)).length, 'book')}>
      {(y) => (
        <div className="pf-folds" key={y}>
          {months.filter((m) => m.startsWith(y)).map((m, i) => {
            const rows = items.filter((x) => x.month === m)
            const on = open[m] ?? i === 0
            return (
              <section key={m} className="pf-fold">
                <button type="button" className="pf-fold-h" aria-expanded={on} onClick={() => setOpen((o) => ({ ...o, [m]: !on }))}>
                  <span className="mo-covers pf-fan" aria-hidden="true">{rows.slice(0, 3).map((x) => x.cover ? <img key={x.key} src={x.cover} alt="" /> : <span key={x.key} className="pf-fan-miss" />)}</span>
                  <span className="pf-fold-name">{monthName(m).split(' ')[0]}</span>
                  <span className="pf-fold-meta">{plural(rows.length, 'book')}</span>
                  <Chev open={on} />
                </button>
                {on && (
                  <div className="lib pf-fold-body">
                    {rows.map((x) => (
                      <Link key={x.key} to={x.to} className="lib-row">
                        {x.cover ? <img className="lib-cover" src={x.cover} alt="" /> : <span className="lib-cover-miss">No cover</span>}
                        <div><div className="lib-t">{x.title}</div><div className="lib-a">{x.author}</div></div>
                        <div className="lib-r"><span className="pf-fold-meta">{x.note}</span></div>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      )}
    </YearFold>
  )
}

export function Switcher({ param, options, current }: { param: string; options: readonly { key: string; name: string }[]; current: string }) {
  const [, setP] = useSearchParams()
  const i = options.findIndex((v) => v.key === current)
  const go = (d: number) => setP((p) => { p.set(param, options[(i + d + options.length) % options.length].key); return p }, { replace: true })
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,[contenteditable]')) return
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })
  return (
    <div className="pf-switch" role="group" aria-label="Prototype version">
      <button type="button" aria-label="Previous version" onClick={() => go(-1)}>
        <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M10.8284 12.0007L15.7782 16.9504L14.364 18.3646L8 12.0007L14.364 5.63672L15.7782 7.05093L10.8284 12.0007Z" /></svg>
      </button>
      <span>{param === 'cards' ? 'Cards' : 'Months'} {current} · {options[i].name}</span>
      <button type="button" aria-label="Next version" onClick={() => go(1)}>
        <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M13.1717 12.0007L8.22192 7.05093L9.63614 5.63672L16.0001 12.0007L9.63614 18.3646L8.22192 16.9504L13.1717 12.0007Z" /></svg>
      </button>
    </div>
  )
}
/* Years fold to one line, the newest open — the way the Hopefuls tab does. */
function byYear(Inner: (p: P) => ReactNode) {
  return function Years({ groups, rowsView }: P) {
    const years = [...new Set(groups.map((g) => g.key.slice(0, 4)))]
    const inYear = (y: string) => groups.filter((g) => g.key.startsWith(y))
    return (
      <YearFold years={years} summary={(y) => plural(inYear(y).reduce((n, g) => n + g.rows.length, 0), 'book')}>
        {(y) => <Inner key={y} groups={inYear(y)} rowsView={rowsView} />}
      </YearFold>
    )
  }
}
export const FoldMonths = byYear(FoldMonthsYear)
export const StripMonths = byYear(StripMonthsYear)
export const IndexMonths = byYear(IndexMonthsYear)
