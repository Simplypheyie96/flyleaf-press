/* Home's hopefuls: this month's list as one card, a row of its covers. */
import { DnfCover } from '../components/DnfCover'
import { Link } from 'react-router-dom'
import type { Hopeful } from '../types'
import { monthName } from '../format'
import type { Hopes } from '../components/Hopes'

const Cover = ({ h, cls }: { h: Hopeful; cls?: string }) =>
  h.cover ? <img className={cls} src={h.cover} alt="" loading="lazy" /> : <span className={`${cls ?? ''} hp-miss`} />

export function HomeHopes({ hopes, month }: { hopes: Hopes; month: string }) {
  const all = hopes.ofMonth(month)
  const read = all.filter((h) => hopes.isRead(h)).length
  const list = `/hopefuls/${month}`
  const head = (
    <div className="sec-h">
      <span className="ui-lbl">Hopefuls · {monthName(month)}</span>
    </div>
  )
  /* no list this month: the section is not there at all */
  if (!all.length) return null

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
