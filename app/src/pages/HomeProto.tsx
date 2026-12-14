/* PROTOTYPE (proto) — three ways to show this month's hopefuls on Home.
   ?hopes=A|B|C on /. Dev only; never merge this file. */
import { DnfCover } from '../components/DnfCover'
import { Link, useSearchParams } from 'react-router-dom'
import { db } from '../db'
import type { Hopeful } from '../types'
import { monthName } from '../format'
import type { Hopes } from '../components/Hopes'

export const HOPE_VIEWS = [
  { key: 'A', name: 'Up next' },
  { key: 'B', name: 'Month progress' },
  { key: 'C', name: 'Fanned stack' },
] as const
export function useHopeView(): string | null {
  const [p] = useSearchParams()
  const v = p.get('hopes')
  /* picked: C (fanned stack) is the default in dev; ?hopes=A|B still shows the others */
  return import.meta.env.DEV ? (HOPE_VIEWS.some((x) => x.key === v) ? v : 'C') : null
}

const Cover = ({ h, cls }: { h: Hopeful; cls?: string }) =>
  h.cover ? <img className={cls} src={h.cover} alt="" loading="lazy" /> : <span className={`${cls ?? ''} hp-miss`} />

export function HomeHopes({ view, hopes, month }: { view: string; hopes: Hopes; month: string }) {
  const all = hopes.ofMonth(month)
  const toRead = all.filter((h) => hopes.isOpen(h) && !h.startedAt)
  const read = all.filter((h) => hopes.isRead(h)).length
  const list = `/hopefuls/${month}`
  const start = (h: Hopeful) => db.hopefuls.update(h.id!, { startedAt: Date.now(), editedAt: Date.now() })
  const head = (
    <div className="sec-h">
      <span className="ui-lbl">Hopefuls · {monthName(month)}</span>
    </div>
  )
  /* no list this month: the section is not there at all */
  if (!all.length) return null

  if (view === 'A') {
    const [next, ...rest] = toRead
    return (
      <>
        {head}
        {next ? (
          <div className="hp-next">
            <Cover h={next} cls="hp-next-cover" />
            <div className="hp-next-txt">
              <span className="ui-lbl">Up next</span>
              <span className="hp-next-t">{next.title}</span>
              <span className="lib-a">{next.author}</span>
              <button type="button" className="btn btn--sm" onClick={() => start(next)}>Start reading</button>
            </div>
            {rest.length > 0 && (
              <Link className="hp-more" to={list} aria-label={`${rest.length} more hopefuls`}>
                <span className="hp-mini">{rest.slice(0, 3).map((h) => <Cover key={h.id} h={h} />)}</span>
                <span className="ui-lbl">+{rest.length} more</span>
              </Link>
            )}
          </div>
        ) : <p className="mo-note">Every hopeful this month is started or read.</p>}
      </>
    )
  }
  if (view === 'B') return (
    <>
      {head}
      <div className="hp-prog">
        <div className="hp-prog-h">
          <span className="hp-prog-n">{read} of {all.length} read</span>
          <span className="ui-lbl">{all.length - read} to go</span>
        </div>
        <div className="hp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={all.length} aria-valuenow={read}><span style={{ width: `${(read / all.length) * 100}%` }} /></div>
        <div className="hp-row">
          {all.map((h) => (
            <Link key={h.id} to={list} className={`hp-row-c${hopes.isRead(h) ? ' is-read' : ''}`} aria-label={`${h.title}${hopes.isRead(h) ? ', read' : ''}`}>
              <Cover h={h} />
              {hopes.isRead(h) && (
                /* Remix check-line */
                <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M9.9997 15.1709L19.1921 5.97852L20.6063 7.39273L9.9997 17.9993L3.63574 11.6354L5.04996 10.2212L9.9997 15.1709Z" /></svg>
              )}
            </Link>
          ))}
        </div>
      </div>
    </>
  )
  /* every book on the month's list, in a row across the card: still to read first, then the rest marked */
  const open = all.filter((h) => hopes.isOpen(h))
  const order = [...open, ...all.filter((h) => !hopes.isOpen(h))]
  const cols = Math.min(Math.max(order.length, 4), 6)
  const shown = order.length > cols ? order.slice(0, cols - 1) : order
  const stopped = all.filter((h) => hopes.isDnf(h)).length
  return (
    <>
      {head}
      <Link className="hp-row-card" to={list}>
        <span className="hp-row-card-h">
          <span className="hp-next-t">{open.length ? `${open.length} to go` : 'All done'}</span>
          <span className="ui-lbl">{[read && `${read} read`, stopped && `${stopped} didn't finish`].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="hp-covers" style={{ ['--cols' as string]: cols }} aria-hidden="true">
          {shown.map((h) => (
            <span key={h.id} className={`hp-cov${hopes.isRead(h) ? ' is-read' : ''}`}>
              {hopes.isDnf(h) ? <DnfCover src={h.cover} dnf /> : <Cover h={h} />}
              {hopes.isRead(h) && <span className="hp-cov-check"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M9.9997 15.1709L19.1921 5.97852L20.6063 7.39273L9.9997 17.9993L3.63574 11.6354L5.04996 10.2212L9.9997 15.1709Z" /></svg></span>}
            </span>
          ))}
          {order.length > cols && <span className="hp-cov hp-cov-more">+{order.length - shown.length}</span>}
        </span>
      </Link>
    </>
  )
}
