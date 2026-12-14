import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { HomeWrap } from '../components/HomeWrap'
import { homeWrapYear } from '../wrapped/season'
import { db } from '../db'
import type { Hopeful, Settings, StyleId } from '../types'
import { STYLE_GROUNDS, liveStyle } from '../types'
import { Face } from '../components/Face'
import { InstallNotice } from '../components/InstallNotice'
import { BRAND, storeApp } from '../native'
import { StoryShare, ListShare } from './HopefulsDetail'
import { HomeHopes, HOPE_VIEWS, useHopeView } from './HomeProto'
import { Switcher } from './ShelfProto'
import { CarryOver, HopeRail, HopeRow, ReadingList, shiftMonth, useHopes } from '../components/Hopes'
import { fmtRating, monthKey, monthName, currentMonthKey } from '../format'
import calendar from '../assets/emoji/tear-off-calendar.svg'
import books from '../assets/emoji/books.svg'
import star from '../assets/emoji/glowing-star.svg'

/* Home is the reader's, not the library's: a greeting with their face on it,
   the books in hand, this month's hopefuls, and only the latest few reviews.
   Everything in full lives on the Shelf's three tabs. */

/* Fluent Emoji (flat), one per stat cell */
const StatIcon = ({ src }: { src: string }) => <img className="home-stat-i" src={src} alt="" />

function partOfDay(): string {
  const hour = new Date().getHours()
  if (hour < 5) return 'Still awake'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

export function Home({ settings }: { settings: Settings }) {
  const reviews = useLiveQuery(() => db.reviews.orderBy('finished').reverse().toArray(), [])
  const hopes = useHopes()
  const hopeView = useHopeView()
  const [sharing, setSharing] = useState<Hopeful | null>(null)
  const [sharingAll, setSharingAll] = useState(false)
  const [storyStyle, setStoryStyle] = useState<StyleId>(liveStyle(settings.defaultCollage))
  if (!reviews || !hopes) return null
  /* Wrapped season comes from the device's own date. The dev server can be
     told another day with ?today=2026-12-20, to see the season out of season. */
  const dev = import.meta.env.DEV && new URLSearchParams(location.search).get('today')
  const wrapYear = homeWrapYear(dev ? new Date(`${dev}T12:00:00`) : new Date())
  const wrapOn = wrapYear != null && reviews.some((r) => !r.dnf && r.finished.startsWith(String(wrapYear)))

  const nowKey = currentMonthKey()
  const year = new Date().getFullYear()
  const thisMonth = reviews.filter((r) => !r.dnf && monthKey(r.finished) === nowKey)
  const thisYear = reviews.filter((r) => !r.dnf && r.finished.startsWith(String(year)))
  const rated = reviews.filter((r) => !r.dnf)
  const avg = rated.length
    ? Math.round((rated.reduce((s, r) => s + r.rating, 0) / rated.length) * 4) / 4
    : 0
  const latest = reviews.slice(0, 3)
  // in hand already shows under Reading now
  const toRead = hopes.ofMonth(nowKey).filter((h) => !hopes.isRead(h) && !h.startedAt && !h.dnfAt)

  return (
    <div className="page">
      <div className="page-inner">
        <header className="home-mast">
          <div>
            <div className="home-hello">{partOfDay()}{settings.name ? ',' : ''}</div>
            {settings.name && <div className="home-who">{settings.name}</div>}
            <div className="home-tally">{BRAND} · {year}</div>
          </div>
          {settings.face && <Face seed={settings.face} size={54} />}
        </header>

        {reviews.length > 0 && (
          <div className="home-stats">
            <div className="home-stat">
              <StatIcon src={calendar} />
              <div className="home-stat-n">{thisMonth.length}</div>
              <div className="ui-lbl">This month</div>
            </div>
            <div className="home-stat">
              <StatIcon src={books} />
              <div className="home-stat-n">{thisYear.length}</div>
              <div className="ui-lbl">This year</div>
            </div>
            <div className="home-stat">
              <StatIcon src={star} />
              <div className="home-stat-n">{fmtRating(avg)}</div>
              <div className="ui-lbl">Avg rating</div>
            </div>
          </div>
        )}

        {wrapOn && <HomeWrap year={wrapYear!} reviews={reviews} settings={settings} />}

        {!storeApp && <InstallNotice />}

        <div className="sec-h">
          <span className="ui-lbl">Reading now</span>
        </div>
        {hopes.reading.length ? (
          <ReadingList books={hopes.reading} onShare={setSharing} onShareAll={() => setSharingAll(true)} />
        ) : (
          <div className="notice">
            <div className="notice-txt"><p>Nothing in your hands. Start a book and it waits here until you review it.</p></div>
            <Link className="btn btn--ghost btn--sm" to="/add?for=reading">Start reading</Link>
          </div>
        )}

        {hopeView ? <HomeHopes view={hopeView} hopes={hopes} month={nowKey} /> : <>
        <div className="sec-h">
          <span className="ui-lbl">Hopefuls · {monthName(nowKey)}</span>
          <Link className="ui-lbl" to={`/hopefuls/${nowKey}`}>Open list →</Link>
        </div>
        {/* this month's books still to read, as a row of covers */}
        {toRead.length ? (
          <HopeRail books={toRead} month={nowKey} />
        ) : (
          <div className="field"><div className="mo-list"><HopeRow k={nowKey} hopes={hopes} /></div></div>
        )}
        </>}
        {/* last month's leftovers, once the month has turned */}
        <CarryOver month={shiftMonth(nowKey, -1)} />

        {thisMonth.length > 0 && (
          <div className="notice">
            <div className="notice-txt">
              <div className="ui-lbl">{monthName(nowKey)} · in progress</div>
              <p>
                {thisMonth.length} book{thisMonth.length > 1 ? 's' : ''} finished so far.
              </p>
            </div>
            <Link className="btn btn--ghost btn--sm" to={`/collage/${nowKey}`}>
              View collage
            </Link>
          </div>
        )}

        {reviews.length === 0 && (
          <div className="empty">
            <div className="ui-h">No reviews yet</div>
            <p>Finish a book, search it, and write as much as you want.</p>
            <Link className="btn" to="/add">Write the first review</Link>
          </div>
        )}

        {latest.length > 0 && (
          <>
            <div className="sec-h">
              <span className="ui-lbl">Latest reviews</span>
              <Link className="ui-lbl" to="/shelf">Shelf →</Link>
            </div>
            <div className="lib">
              {latest.map((r) => (
                <Link key={r.id} className="lib-row" to={`/review/${r.id}`}>
                  {r.cover ? (
                    <img className="lib-cover" src={r.cover} alt="" />
                  ) : (
                    <span className="lib-cover-miss">No cover</span>
                  )}
                  <span>
                    <span className="lib-t">{r.title}</span>
                    <span className="lib-a" style={{ display: 'block' }}>{r.author}{r.dnf ? ' · Didn’t finish' : ''}</span>
                  </span>
                  <span className="lib-r">
                    {!(r.dnf && !r.rating) && <span className="r-num">{fmtRating(r.rating)}</span>}
                    <span className="lib-dot" style={{ background: STYLE_GROUNDS[r.style] }} />
                  </span>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>

      {sharingAll && <ListShare books={hopes.reading} name="Reading now" settings={settings} onClose={() => setSharingAll(false)} />}
      {sharing && (
        <StoryShare h={sharing} settings={settings} style={storyStyle} onStyle={setStoryStyle} onClose={() => setSharing(null)} />
      )}
      {hopeView && new URLSearchParams(location.search).has('hopes') && <Switcher param="hopes" options={HOPE_VIEWS} current={hopeView} />}
    </div>
  )
}
