import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { CoverModal } from './CoverModal'
import { Confirm } from './Confirm'
import { dropHopeful, moveHopefuls } from '../sync/backup'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import type { Hopeful } from '../types'
import { currentMonthKey, monthName } from '../format'
import { dayOf, useReviewed, writeState } from '../hopefuls'
import { BRAND } from '../native'

/* The two things the Shelf tabs and Home both show from the hopefuls table:
   the books in hand, and a month's list as one card. */

export function useHopes() {
  const all = useLiveQuery(() => db.hopefuls.orderBy('createdAt').toArray(), [])
  const reviewed = useReviewed(all)
  if (!all || !reviewed) return null
  const isRead = (h: Hopeful) => reviewed.has(h.id!)
  return {
    all,
    isRead,
    reading: all.filter((h) => h.startedAt && !h.dnfAt && !isRead(h)).sort((a, b) => b.startedAt! - a.startedAt!),
    /* a book you stopped leaves its month's hopefuls; it lives on the Didn't finish shelf */
    ofMonth: (m: string) => all.filter((h) => h.month === m && !h.dnfAt),
  }
}
export type Hopes = NonNullable<ReturnType<typeof useHopes>>

/* The month after this one, as a key. A hopefuls list is written BEFORE the
   month it is for, so next month has to be reachable. */
export const shiftMonth = (k: string, by: number) => {
  const [y, m] = k.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7)
}
export const nextMonthKey = () => shiftMonth(currentMonthKey(), 1)

/* this month, next month, and any month a list was started for — newest first */
export function hopeMonths(h: Hopes) {
  return [...new Set([nextMonthKey(), currentMonthKey(), ...h.all.map((b) => b.month)])].sort().reverse()
}

/* A row of covers; a cover, as on a shelf, says what it is and nothing else */
export function CoverTile({ h, sub, onClick }: { h: Hopeful; sub?: string; onClick: () => void }) {
  return (
    <button type="button" className="cover-tile" onClick={onClick}>
      {h.cover ? <img className="lib-cover" src={h.cover} alt="" /> : <span className="lib-cover-miss">No cover</span>}
      <span className="cover-tile-t">{h.title}</span>
      {sub && <span className="cover-tile-s">{sub}</span>}
    </button>
  )
}

export interface DrawerAct { label: string; onClick: () => void; danger?: boolean }

/* A book's options rise from the bottom edge, under the thumb, with the book
   itself at the top so it is clear which one they act on. */
export function BookDrawer({ h, sub, acts, onClose }: { h: { title: string; author: string; cover?: string }; sub?: string; acts: DrawerAct[]; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(
    <div className="share-scrim drawer-scrim" onClick={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true" aria-label={h.title}>
      <div className="drawer">
        <div className="drawer-book">
          {h.cover ? <img className="lib-cover" src={h.cover} alt="" /> : <span className="lib-cover-miss">No cover</span>}
          <span>
            <span className="res-t" style={{ display: 'block' }}>{h.title}</span>
            <span className="res-a" style={{ display: 'block' }}>{h.author}</span>
            {sub && <span className="cover-tile-s">{sub}</span>}
          </span>
        </div>
        {/* the first option is the likeliest, so it is the filled one */}
        <div className="drawer-acts">
          {acts.map((a, i) => (
            <button key={a.label} type="button" className={`btn${a.danger ? ' btn--danger' : i ? ' btn--ghost' : ''}`} onClick={() => { a.onClick(); onClose() }}>
              {a.label}
            </button>
          ))}
          <button type="button" className="btn btn--ghost drawer-cancel" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/* Books in hand are not one more row of covers: the latest sits large on an
   ink panel with its Review button in front of it; any others wait as pills. */
/* Everything a book in hand can do — its options, the Didn't finish question,
   Remove or Delete — shared by Home's card and the Reading now shelf. */
function useReadingActions(onShare: (h: Hopeful) => void) {
  const nav = useNavigate()
  const [menuFor, setMenuFor] = useState<Hopeful | null>(null)
  const [dnfAsk, setDnfAsk] = useState<Hopeful | null>(null)
  const [binFor, setBinFor] = useState<Hopeful | null>(null)
  const [deleting, setDeleting] = useState<Hopeful | null>(null)
  /* back to the month's hopefuls, to read later; nothing is lost, so no confirm */
  const shelve = (b: Hopeful) => db.hopefuls.update(b.id!, { startedAt: undefined, editedAt: Date.now() })
  const h = menuFor
  const sheets = (
    <>
      {h && (
        <BookDrawer
          h={h}
          sub={`Day ${dayOf(h.startedAt!)}`}
          acts={[
            { label: 'Review it', onClick: () => nav('/write', { state: writeState(h) }) },
            { label: "Didn't finish", onClick: () => setDnfAsk(h) },
            { label: 'Share', onClick: () => onShare(h) },
            { label: 'Remove from Reading now', onClick: () => shelve(h) },
            { label: `Delete from ${BRAND}`, danger: true, onClick: () => setDeleting(h) },
          ]}
          onClose={() => setMenuFor(null)}
        />
      )}
      {dnfAsk && (
        <BookDrawer
          h={dnfAsk}
          sub="Didn't finish. Write a review anyway?"
          acts={[
            { label: 'Write a review', onClick: () => nav('/write', { state: writeState(dnfAsk, { dnf: true }) }) },
            { label: 'Not now', onClick: () => db.hopefuls.update(dnfAsk.id!, { dnfAt: Date.now(), editedAt: Date.now() }) },
          ]}
          onClose={() => setDnfAsk(null)}
        />
      )}
      {binFor && (
        <BookDrawer
          h={binFor}
          acts={[
            { label: 'Remove from Reading now', onClick: () => shelve(binFor) },
            { label: `Delete from ${BRAND}`, danger: true, onClick: () => setDeleting(binFor) },
          ]}
          onClose={() => setBinFor(null)}
        />
      )}
      {deleting && (
        <Confirm
          title={`Delete ${deleting.title}?`}
          body={`It comes off Reading now and your ${monthName(deleting.month)} hopefuls, on every device. This can't be undone.`}
          action="Delete"
          onConfirm={() => { dropHopeful(deleting); setDeleting(null) }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  )
  return { openMenu: setMenuFor, openBin: setBinFor, review: (b: Hopeful) => nav('/write', { state: writeState(b) }), sheets }
}

export function ReadingList({ books, onShare, onShareAll }: { books: Hopeful[]; onShare: (h: Hopeful) => void; onShareAll: () => void }) {
  const [id, setId] = useState(books[0].id)
  const [pick, setPick] = useState<Hopeful | null>(null)
  const act = useReadingActions(onShare)
  const h = books.find((b) => b.id === id) ?? books[0]
  return (
    <>
      <div className="hero-read">
        <button type="button" className="hero-read-x" aria-label="Remove or delete" title="Remove or delete"
          onClick={() => act.openBin(h)}>
          {/* Remix delete-bin-line */}
          <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M17 6H22V8H20V21C20 21.5523 19.5523 22 19 22H5C4.44772 22 4 21.5523 4 21V8H2V6H7V3C7 2.44772 7.44772 2 8 2H16C16.5523 2 17 2.44772 17 3V6ZM18 8H6V20H18V8ZM9 11H11V17H9V11ZM13 11H15V17H13V11ZM9 4V6H15V4H9Z" /></svg>
        </button>
        <button type="button" className="hero-read-open" aria-label={`${h.title}: options`} onClick={() => act.openMenu(h)}>
          {h.cover ? <img className="lib-cover" src={h.cover} alt="" /> : <span className="lib-cover-miss">No cover</span>}
        </button>
        <div className="hero-read-txt">
          <div className="hero-read-day">Day {dayOf(h.startedAt!)}</div>
          <button type="button" className="hero-read-open hero-read-t" tabIndex={-1} onClick={() => act.openMenu(h)}>{h.title}</button>
          <div className="hero-read-a">{h.author}</div>
          <div className="hero-read-go">
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => act.review(h)}>Review it</button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => (books.length > 1 ? setPick(h) : onShare(h))}>Share</button>
          </div>
        </div>
      </div>
      {act.sheets}
      {pick && (
        <BookDrawer
          h={pick}
          sub="Share"
          acts={[
            { label: 'Just this book', onClick: () => onShare(pick) },
            { label: books.length === 2 ? 'Both books' : `All ${books.length} books`, onClick: onShareAll },
          ]}
          onClose={() => setPick(null)}
        />
      )}
      {books.length > 1 && (
        <div className="hero-pills" role="radiogroup" aria-label="Books in hand">
          {books.map((b) => (
            <button key={b.id} type="button" role="radio" aria-checked={b.id === h.id} onClick={() => setId(b.id)}>
              {b.cover ? <img src={b.cover} alt="" /> : null}
              <span>{b.title}</span>
            </button>
          ))}
        </div>
      )}
    </>
  )
}

/* The Reading now shelf has room: every book in hand is its own row. */
export function ReadingRows({ books, onShare, onShareAll }: { books: Hopeful[]; onShare: (h: Hopeful) => void; onShareAll: () => void }) {
  const act = useReadingActions(onShare)
  return (
    <>
      {books.length > 1 && (
        <div className="read-rows-h">
          <span className="ui-lbl">{books.length} books</span>
          <button type="button" className="btn btn--ghost btn--sm read-share-all" onClick={onShareAll}><svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M13.1202 17.0228L8.92129 14.7324C8.19135 15.5125 7.15261 16 6 16C3.79086 16 2 14.2091 2 12C2 9.79086 3.79086 8 6 8C7.15255 8 8.19125 8.48746 8.92118 9.26746L13.1202 6.97713C13.0417 6.66441 13 6.33707 13 6C13 3.79086 14.7909 2 17 2C19.2091 2 21 3.79086 21 6C21 8.20914 19.2091 10 17 10C15.8474 10 14.8087 9.51251 14.0787 8.73246L9.87977 11.0228C9.9583 11.3355 10 11.6629 10 12C10 12.3371 9.95831 12.6644 9.87981 12.9771L14.0788 15.2675C14.8087 14.4875 15.8474 14 17 14C19.2091 14 21 15.7909 21 18C21 20.2091 19.2091 22 17 22C14.7909 22 13 20.2091 13 18C13 17.6629 13.0417 17.3355 13.1202 17.0228ZM6 14C7.10457 14 8 13.1046 8 12C8 10.8954 7.10457 10 6 10C4.89543 10 4 10.8954 4 12C4 13.1046 4.89543 14 6 14ZM17 8C18.1046 8 19 7.10457 19 6C19 4.89543 18.1046 4 17 4C15.8954 4 15 4.89543 15 6C15 7.10457 15.8954 8 17 8ZM17 20C18.1046 20 19 19.1046 19 18C19 16.8954 18.1046 16 17 16C15.8954 16 15 16.8954 15 18C15 19.1046 15.8954 20 17 20Z" /></svg>{books.length === 2 ? 'Share both' : 'Share all'}</button>
        </div>
      )}
      {/* each book in hand is its own card: the book on top, what to do with it underneath */}
      <div className="read-cards">
        {books.map((b) => (
          <article key={b.id} className="read-card">
            <button type="button" className="read-card-top" aria-label={`${b.title}: options`} onClick={() => act.openMenu(b)}>
              {b.cover ? <img className="lib-cover" src={b.cover} alt="" /> : <span className="lib-cover-miss">No cover</span>}
              <span className="read-card-txt">
                <span className="ui-lbl">Day {dayOf(b.startedAt!)}</span>
                <span className="lib-t">{b.title}</span>
                <span className="lib-a">{b.author}</span>
              </span>
            </button>
            <div className="read-card-acts">
              <button type="button" className="btn btn--sm" onClick={() => act.review(b)}>Review it</button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => onShare(b)}>Share</button>
              <button type="button" className="btn btn--ghost btn--sm read-card-more" aria-label={`More for ${b.title}`} onClick={() => act.openMenu(b)}>
                <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M4.5 10.5C3.675 10.5 3 11.175 3 12C3 12.825 3.675 13.5 4.5 13.5C5.325 13.5 6 12.825 6 12C6 11.175 5.325 10.5 4.5 10.5ZM19.5 10.5C18.675 10.5 18 11.175 18 12C18 12.825 18.675 13.5 19.5 13.5C20.325 13.5 21 12.825 21 12C21 11.175 20.325 10.5 19.5 10.5ZM12 10.5C11.175 10.5 10.5 11.175 10.5 12C10.5 12.825 11.175 13.5 12 13.5C12.825 13.5 13.5 12.825 13.5 12C13.5 11.175 12.825 10.5 12 10.5Z" /></svg>
              </button>
            </div>
          </article>
        ))}
      </div>
      {act.sheets}
    </>
  )
}

/* A month's books still to read; each opens the same options its row has on
   the month's page, less Share, which needs that page's card builder. */
export function HopeRail({ books, month }: { books: Hopeful[]; month: string }) {
  const nav = useNavigate()
  const [openId, setOpenId] = useState<number | null>(null)
  const [coverFor, setCoverFor] = useState<number | null>(null)
  const open = books.find((b) => b.id === openId)
  const editing = useLiveQuery(() => (coverFor == null ? undefined : db.hopefuls.get(coverFor)), [coverFor])
  return (
    <>
      <div className="cover-rail">
        {books.map((h) => <CoverTile key={h.id} h={h} onClick={() => setOpenId(h.id!)} />)}
      </div>
      {open && (
        <BookDrawer
          h={open}
          acts={[
            { label: 'Start reading', onClick: () => db.hopefuls.update(open.id!, { startedAt: Date.now(), editedAt: Date.now() }) },
            { label: 'Review it', onClick: () => nav('/write', { state: writeState(open) }) },
            { label: 'Change cover', onClick: () => setCoverFor(open.id!) },
            { label: `Open ${monthName(month)}`, onClick: () => nav(`/hopefuls/${month}`) },
            { label: 'Remove', danger: true, onClick: () => dropHopeful(open) },
          ]}
          onClose={() => setOpenId(null)}
        />
      )}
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
    </>
  )
}

export function HopeRow({ k, hopes }: { k: string; hopes: Hopes }) {
  const books = hopes.ofMonth(k)
  const count = books.length
  const covers = books.filter((b) => b.cover).slice(0, 3)
  const tag = k === currentMonthKey() ? 'This month' : k === nextMonthKey() ? 'Next month' : undefined
  return (
    <Link className="mo-row" to={`/hopefuls/${k}`}>
      {covers.length > 0 && (
        <span className="mo-covers" aria-hidden>
          {covers.map((b) => <img key={b.id} src={b.cover} alt="" />)}
        </span>
      )}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="mo-row-t" style={{ display: 'block' }}>{monthName(k)}</span>
        <span className="mo-row-s">
          {count === 0 ? 'Nothing picked yet' : `${count} hopeful${count === 1 ? '' : 's'}`}
        </span>
        {tag && <span className="mo-open-tag mo-open-tag--under">{tag}</span>}
      </span>
    </Link>
  )
}

/* A month that ran out before its books did: carry the unread ones over to
   the month after it in one go. In-hand books travel too; they stay in hand.
   Only once the month is over or in its last three days: earlier, its books
   are simply still to be read. */
const closing = (month: string) => {
  const now = currentMonthKey()
  if (month !== now) return month < now
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate() < 3
}

export function CarryOver({ month }: { month: string }) {
  const hopes = useHopes()
  const left = hopes?.ofMonth(month).filter((h) => !hopes.isRead(h) && !h.dnfAt) ?? []
  if (!left.length || !closing(month)) return null
  const to = shiftMonth(month, 1)
  return (
    <div className="notice">
      <div className="notice-txt"><p>{left.length} book{left.length === 1 ? '' : 's'} from {monthName(month).split(' ')[0]} not read yet.</p></div>
      <button type="button" className="btn btn--ghost btn--sm" onClick={() => moveHopefuls(left, to)}>
        Move to {monthName(to).split(' ')[0]}
      </button>
    </div>
  )
}
