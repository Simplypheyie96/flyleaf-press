/* PROTOTYPE (branch proto/shelf-fold) — three ways to fold the shelf's months.
   Switch with ?variant=A|B|C on /shelf. Dev only; never merge this file. */
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { db } from '../db'
import { BRAND } from '../native'
import { dropHopeful } from '../sync/backup'
import { sameBook, writeState } from '../hopefuls'
import { BookDrawer, type DrawerAct } from '../components/Hopes'
import { Confirm } from '../components/Confirm'
import { DnfCover } from '../components/DnfCover'
import type { Hopeful, Review } from '../types'
import { monthName, fmtRating } from '../format'
import { YearFold, type MonthGroup } from './ShelfYears'
const SHARE_D = 'M13.1202 17.0228L8.92129 14.7324C8.19135 15.5125 7.15261 16 6 16C3.79086 16 2 14.2091 2 12C2 9.79086 3.79086 8 6 8C7.15255 8 8.19125 8.48746 8.92118 9.26746L13.1202 6.97713C13.0417 6.66441 13 6.33707 13 6C13 3.79086 14.7909 2 17 2C19.2091 2 21 3.79086 21 6C21 8.20914 19.2091 10 17 10C15.8474 10 14.8087 9.51251 14.0787 8.73246L9.87977 11.0228C9.9583 11.3355 10 11.6629 10 12C10 12.3371 9.95831 12.6644 9.87981 12.9771L14.0788 15.2675C14.8087 14.4875 15.8474 14 17 14C19.2091 14 21 15.7909 21 18C21 20.2091 19.2091 22 17 22C14.7909 22 13 20.2091 13 18C13 17.6629 13.0417 17.3355 13.1202 17.0228ZM6 14C7.10457 14 8 13.1046 8 12C8 10.8954 7.10457 10 6 10C4.89543 10 4 10.8954 4 12C4 13.1046 4.89543 14 6 14ZM17 8C18.1046 8 19 7.10457 19 6C19 4.89543 18.1046 4 17 4C15.8954 4 15 4.89543 15 6C15 7.10457 15.8954 8 17 8ZM17 20C18.1046 20 19 19.1046 19 18C19 16.8954 18.1046 16 17 16C15.8954 16 15 16.8954 15 18C15 19.1046 15.8954 20 17 20Z'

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
            <div className="pf-fold-top">
              <button type="button" className={`pf-fold-h${on ? ' no-fan has-share' : ''}`} aria-expanded={on} onClick={() => setOpen((o) => ({ ...o, [g.key]: !on }))}>
                {!on && <span className="mo-covers pf-fan" aria-hidden="true">{g.rows.slice(0, 3).map((r) => r.cover ? <img key={r.id} src={r.cover} alt="" /> : <span key={r.id} className="pf-fan-miss" />)}</span>}
                <span className="pf-fold-name">{monthName(g.key).split(' ')[0]}</span>
                <span className="pf-fold-meta">{plural(g.rows.length, 'book')} · {fmtRating(avg(g.rows))}</span>
                {on && <span aria-hidden="true" />}
                <Chev open={on} />
              </button>
              {on && <Link className="pf-fold-share" to={`/collage/${g.key}`} state={{ share: true }} aria-label={`Share ${monthName(g.key)}`}><svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M13.1202 17.0228L8.92129 14.7324C8.19135 15.5125 7.15261 16 6 16C3.79086 16 2 14.2091 2 12C2 9.79086 3.79086 8 6 8C7.15255 8 8.19125 8.48746 8.92118 9.26746L13.1202 6.97713C13.0417 6.66441 13 6.33707 13 6C13 3.79086 14.7909 2 17 2C19.2091 2 21 3.79086 21 6C21 8.20914 19.2091 10 17 10C15.8474 10 14.8087 9.51251 14.0787 8.73246L9.87977 11.0228C9.9583 11.3355 10 11.6629 10 12C10 12.3371 9.95831 12.6644 9.87981 12.9771L14.0788 15.2675C14.8087 14.4875 15.8474 14 17 14C19.2091 14 21 15.7909 21 18C21 20.2091 19.2091 22 17 22C14.7909 22 13 20.2091 13 18C13 17.6629 13.0417 17.3355 13.1202 17.0228ZM6 14C7.10457 14 8 13.1046 8 12C8 10.8954 7.10457 10 6 10C4.89543 10 4 10.8954 4 12C4 13.1046 4.89543 14 6 14ZM17 8C18.1046 8 19 7.10457 19 6C19 4.89543 18.1046 4 17 4C15.8954 4 15 4.89543 15 6C15 7.10457 15.8954 8 17 8ZM17 20C18.1046 20 19 19.1046 19 18C19 16.8954 18.1046 16 17 16C15.8954 16 15 16.8954 15 18C15 19.1046 15.8954 20 17 20Z" /></svg></Link>}
            </div>
            {on && (
              <div className="pf-fold-body">
                {rowsView(g.rows)}
              </div>
            )}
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

/* ── Each shelf's identity: a printed ground, a drawn die-cut sticker and a
   faint pattern of its own shape. Printed palette, so it stays put in dark mode. */
const SHAPES = {
  /* an open book, for what's in your hands */
  reading: { outline: 'M4 16C13 12 23 14 32 19C41 14 51 12 60 16V50C51 46 41 48 32 53C23 48 13 46 4 50Z', rot: -6, parts: [
    ['M4 16C13 12 23 14 32 19V53C23 48 13 46 4 50Z', '#F6EBD9'], ['M32 19C41 14 51 12 60 16V50C51 46 41 48 32 53Z', '#FFFDF7'],
    ['M31 19H33V53H31Z', '#2F6B5A'],
  ] },
  /* a pencil, for writing reviews */
  reviews: { outline: 'M6 26H46L58 32L46 38H6Z', rot: -35, parts: [
    ['M6 26H15V38H6Z', '#F3B6BF'], ['M15 26H19V38H15Z', '#B9B1A4'], ['M19 26H46V38H19Z', '#F6EBD9'],
    ['M46 26L58 32L46 38Z', '#E8C9A0'], ['M53.5 29.7L58 32L53.5 34.3Z', '#221E1B'],
  ] },
  /* a star, for books you're hoping to read */
  hopefuls: { outline: 'M32 7L38.5 24.1L56.7 25L42.5 36.4L47.3 54L32 44L16.7 54L21.5 36.4L7.3 25L25.5 24.1Z', rot: -8, parts: [
    ['M32 7L38.5 24.1L56.7 25L42.5 36.4L47.3 54L32 44L16.7 54L21.5 36.4L7.3 25L25.5 24.1Z', '#C08D22'],
  ] },
  /* a bookmark, left where you stopped */
  dnf: { outline: 'M20 6H44V58L32 47L20 58Z', rot: 8, parts: [['M20 6H44V58L32 47L20 58Z', '#C2410C']] },
} as const
export type DoorId = keyof typeof SHAPES

export function Sticker({ id, size = 56 }: { id: DoorId; size?: number }) {
  const sh = SHAPES[id]
  return (
    <svg className="door-sticker" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <g transform={`rotate(${sh.rot} 32 32)`}>
        <path d={sh.outline} fill="#fff" stroke="#fff" strokeWidth="7" strokeLinejoin="round" />
        {sh.parts.map(([d, c], i) => <path key={i} d={d} fill={c} />)}
        <path d={sh.outline} fill="none" stroke="#1B1917" strokeWidth="1.3" strokeLinejoin="round" />
      </g>
    </svg>
  )
}
/* the shape's outline, small and faint, scattered */
const patCache: Partial<Record<DoorId, string>> = {}
export function doorPattern(id: DoorId) {
  if (patCache[id]) return patCache[id]!
  const o = SHAPES[id].outline
  const one = (x: number, y: number, k: number, r: number) =>
    `<path transform='translate(${x} ${y}) rotate(${r} 32 32) scale(${k})' d='${o}' vector-effect='non-scaling-stroke'/>`
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='150' height='150' fill='none' stroke='#000' stroke-width='1.2' stroke-linejoin='round'>${one(8, 10, .42, -20)}${one(92, 52, .32, 25)}${one(30, 100, .36, 10)}</svg>`
  return (patCache[id] = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`)
}
/* real covers, tilted and cropped by the card's edge */
export const TiltCovers = ({ covers }: { covers: (string | undefined)[] }) => (
  <span className="door-covers" aria-hidden="true">
    {covers.filter(Boolean).slice(0, 3).map((c, i) => <img key={i} src={c} alt="" loading="lazy" />)}
  </span>
)

export type Door = { id: DoorId; label: string; count: number; covers: (string | undefined)[]; line?: string }

const countLine = (d: Door) => d.count ? plural(d.count, 'book') : 'None yet'

/* The Shelf's front: one card per kind of book; each opens its own list. */
export const LOOKS = [
  { id: 'stack', label: 'Stack', d: 'M19 11V5H5V11H19ZM19 13H5V19H19V13ZM4 3H20C20.5523 3 21 3.44772 21 4V20C21 20.5523 20.5523 21 20 21H4C3.44772 21 3 20.5523 3 20V4C3 3.44772 3.44772 3 4 3Z' },
  { id: 'feature', label: 'Feature', d: 'M22 20C22 20.5523 21.5523 21 21 21H3C2.44772 21 2 20.5523 2 20V4C2 3.44772 2.44772 3 3 3H21C21.5523 3 22 3.44772 22 4V20ZM11 15H4V19H11V15ZM20 11H13V19H20V11ZM11 5H4V13H11V5ZM20 5H13V9H20V5Z' },
  { id: 'tiles', label: 'Tiles', d: 'M11 5H5V19H11V5ZM13 5V19H19V5H13ZM4 3H20C20.5523 3 21 3.44772 21 4V20C21 20.5523 20.5523 21 20 21H4C3.44772 21 3 20.5523 3 20V4C3 3.44772 3.44772 3 4 3Z' },
  { id: 'rail', label: 'On a shelf', d: 'M4 3C3.44772 3 3 3.44772 3 4V20C3 20.5523 3.44772 21 4 21H14C14.5523 21 15 20.5523 15 20V15.2973L15.9995 19.9996C16.1143 20.5398 16.6454 20.8847 17.1856 20.7699L21.0982 19.9382C21.6384 19.8234 21.9832 19.2924 21.8684 18.7522L18.9576 5.0581C18.8428 4.51788 18.3118 4.17304 17.7716 4.28786L14.9927 4.87853C14.9328 4.38353 14.5112 4 14 4H10C10 3.44772 9.55228 3 9 3H4ZM10 6H13V14H10V6ZM10 19V16H13V19H10ZM8 5V15H5V5H8ZM8 17V19H5V17H8ZM17.3321 16.6496L19.2884 16.2338L19.7042 18.1898L17.7479 18.6057L17.3321 16.6496ZM16.9163 14.6933L15.253 6.86789L17.2092 6.45207L18.8726 14.2775L16.9163 14.6933Z' },
  { id: 'paper', label: 'Paper', d: 'M4 5V19H20V7H11.5858L9.58579 5H4ZM12.4142 5H21C21.5523 5 22 5.44772 22 6V20C22 20.5523 21.5523 21 21 21H3C2.44772 21 2 20.5523 2 20V4C2 3.44772 2.44772 3 3 3H10.4142L12.4142 5Z' },
] as const
export type Look = (typeof LOOKS)[number]['id']

/* how the front is laid out is the reader's choice; the icons are Remix layout glyphs */
export function LookPick({ look, onLook }: { look: Look; onLook: (l: Look) => void }) {
  return (
    <div className="seg look-pick" role="radiogroup" aria-label="Shelf look">
      {LOOKS.map((l) => (
        <button key={l.id} type="button" role="radio" aria-checked={look === l.id} aria-label={l.label} title={l.label} onClick={() => onLook(l.id)}>
          <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d={l.d} /></svg>
        </button>
      ))}
    </div>
  )
}

const doorStyle = (id: DoorId) => ({ ['--door-pat' as string]: doorPattern(id) })

/* The Shelf's front: one printed card per kind of book; each opens its own list. */
export const CARD_STYLES = [
  { key: 'A', name: 'On a shelf' },
  { key: 'B', name: 'Paper objects' },
  { key: 'C', name: 'Polaroids' },
] as const
export function useCardStyle(): string | null {
  const [p] = useSearchParams()
  const v = p.get('cardstyle')
  return import.meta.env.DEV && CARD_STYLES.some((x) => x.key === v) ? v : null
}

function CreativeDoors({ style, doors, open }: { style: string; doors: Door[]; open: (id: Door['id']) => void }) {
  const real = (d: Door) => d.covers.filter(Boolean) as string[]
  if (style === 'A') return (
    <div className="hub1">
      {doors.map((d) => (
        <button key={d.id} type="button" className={`door door--${d.id} cs-rail`} style={doorStyle(d.id)} onClick={() => open(d.id)}>
          <span className="door-txt"><span className="door-t">{d.label}</span><span className="door-n">{countLine(d)}</span></span>
          <span className="cs-rail-books" aria-hidden="true">
            <span className="cs-rail-lean"><Sticker id={d.id} size={34} /></span>
            {real(d).slice(0, 5).map((c, i) => <img key={i} src={c} alt="" loading="lazy" />)}
          </span>
          <span className="cs-rail-bar" aria-hidden="true" />
        </button>
      ))}
    </div>
  )
  if (style === 'B') return (
    <div className="cs-papers">
      {doors.map((d) => (
        <button key={d.id} type="button" className={`cs-paper cs-paper--${d.id} door--${d.id}`} onClick={() => open(d.id)}>
          <span className="cs-peek" aria-hidden="true">{real(d).slice(0, 3).map((c, i) => <img key={i} src={c} alt="" loading="lazy" />)}</span>
          {d.id === 'reviews' && <span className="cs-tab" aria-hidden="true" />}
          <span className="door cs-front" style={doorStyle(d.id)}>
            {d.id === 'hopefuls' && <svg className="cs-flap" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0L50 18L100 0" fill="none" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" /></svg>}
            <Sticker id={d.id} size={36} />
            <span className="door-txt"><span className="door-t">{d.label}</span><span className="door-n">{countLine(d)}</span></span>
          </span>
          {d.id === 'dnf' && <span className="cs-ribbon" aria-hidden="true" />}
        </button>
      ))}
    </div>
  )
  return (
    <div className="cs-polas">
      {doors.map((d, i) => (
        <button key={d.id} type="button" className={`cs-pola door--${d.id}`} style={{ rotate: `${[-1.5, 1.2, -0.8][i]}deg` }} onClick={() => open(d.id)}>
          <span className="cs-tape" aria-hidden="true" />
          <span className="door cs-photo" style={doorStyle(d.id)}>
            {real(d).length ? real(d).slice(0, 4).map((c, j) => <img key={j} src={c} alt="" loading="lazy" />) : <Sticker id={d.id} size={44} />}
          </span>
          <span className="cs-cap">{d.label} · {d.count}</span>
        </button>
      ))}
    </div>
  )
}

export function ShelfHub({ look, doors, open, style }: { look: Look; doors: Door[]; open: (id: Door['id']) => void; style?: string | null }) {
  if (style) return <CreativeDoors style={style} doors={doors} open={open} />
  if (look === 'rail') return <CreativeDoors style="A" doors={doors} open={open} />
  if (look === 'paper') return <CreativeDoors style="B" doors={doors} open={open} />
  if (look === 'feature') {
    const [lead, ...rest] = doors
    return (
      <div className="hub2">
        <button type="button" className={`door door--${lead.id} hub2-lead`} style={doorStyle(lead.id)} onClick={() => open(lead.id)}>
          <Sticker id={lead.id} size={52} />
          <span className="door-txt">
            <span className="door-t">{lead.label}</span>
            <span className="door-n">{countLine(lead)}</span>
            {lead.line && <span className="door-line">{lead.line}</span>}
          </span>
          <TiltCovers covers={lead.covers} />
        </button>
        <div className="hub2-pair">
          {rest.map((d) => (
            <button key={d.id} type="button" className={`door door--${d.id} hub2-small`} style={doorStyle(d.id)} onClick={() => open(d.id)}>
              <Sticker id={d.id} size={40} />
              <span className="door-txt">
                <span className="door-t">{d.label}</span>
                <span className="door-n">{countLine(d)}</span>
              </span>
              <TiltCovers covers={d.covers} />
            </button>
          ))}
        </div>
      </div>
    )
  }
  if (look === 'tiles') return (
    <div className="hub3">
      {doors.map((d) => (
        <button key={d.id} type="button" className={`door door--${d.id} hub3-tile`} style={doorStyle(d.id)} onClick={() => open(d.id)}>
          <Sticker id={d.id} size={44} />
          <TiltCovers covers={d.covers} />
          <span className="door-txt">
            <span className="door-t">{d.label}</span>
            <span className="door-n">{countLine(d)}</span>
          </span>
        </button>
      ))}
    </div>
  )
  return (
    <div className="hub1">
      {doors.map((d) => (
        <button key={d.id} type="button" className={`door door--${d.id} hub1-card`} style={doorStyle(d.id)} onClick={() => open(d.id)}>
          <Sticker id={d.id} size={44} />
          <span className="door-txt">
            <span className="door-t">{d.label}</span>
            <span className="door-n">{countLine(d)}</span>
            {d.line && <span className="door-line">{d.line}</span>}
          </span>
          <TiltCovers covers={d.covers} />
        </button>
      ))}
    </div>
  )
}

/* opening a card: the same header every page has — title left, the way back
   right, a hairline under — with the shelf's sticker beside the title */
export function DoorHero({ door }: { door: Door }) {
  return (
    <header className="app-head door-head">
      <h1><Sticker id={door.id} size={30} />{door.label}</h1>
      <span><Link to="/shelf" style={{ color: 'inherit', textDecoration: 'none' }}>← Shelf</Link></span>
    </header>
  )
}

/* Didn't finish: reviewed ones open their review, the rest their month's list. */
type DnfItem = { key: string; month: string; title: string; author: string; cover?: string; note: string; r?: Review; h?: Hopeful }
/* One place per book. A finished review anywhere (a reread, or a stop that was
   later finished) keeps the book off this shelf; a stopped hopeful that was then
   reviewed is listed once, as its review. */
export function dnfItems(reviews: Review[], hopes: Hopeful[], isRead: (h: Hopeful) => boolean): DnfItem[] {
  const local = (t: number) => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 7)
  const finished = reviews.filter((r) => !r.dnf)
  const done = (b: { title: string; author: string; isbn?: string }) => finished.some((f) => sameBook(f, b))
  return [
    ...reviews.filter((r) => r.dnf && !done(r)).map((r) => ({ key: `r${r.id}`, month: r.finished.slice(0, 7), title: r.title, author: r.author, cover: r.cover, note: r.rating ? `${fmtRating(r.rating)} stars` : 'Reviewed', r })),
    ...hopes.filter((h) => h.dnfAt && !isRead(h) && !done(h)).map((h) => ({ key: `h${h.id}`, month: local(h.dnfAt!), title: h.title, author: h.author, cover: h.cover, note: 'No review', h })),
  ].sort((a, b) => b.month.localeCompare(a.month))
}
export function DnfList({ items, onShareStopped, view, onView }: { items: DnfItem[]; onShareStopped: (h: Hopeful) => void; view: 'list' | 'covers'; onView: (v: 'list' | 'covers') => void }) {
  const nav = useNavigate()
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [menu, setMenu] = useState<DnfItem | null>(null)
  const [deleting, setDeleting] = useState<Hopeful | null>(null)
  if (!items.length) return <p className="mo-note">Books you stop partway land here, by the month you stopped.</p>
  const months = [...new Set(items.map((x) => x.month))]
  const years = [...new Set(months.map((m) => m.slice(0, 4)))]
  const acts = (x: DnfItem): DrawerAct[] => x.r
    ? [
        { label: 'Open the review', onClick: () => nav(`/review/${x.r!.id}`) },
        { label: 'Share', onClick: () => nav(`/review/${x.r!.id}`, { state: { share: true } }) },
        { label: 'I finished it after all', onClick: () => nav(`/review/${x.r!.id}/edit`, { state: { finished: true } }) },
      ]
    : [
        { label: 'Write a review', onClick: () => nav('/write', { state: writeState(x.h!, { dnf: true }) }) },
        { label: 'Back to reading', onClick: () => db.hopefuls.update(x.h!.id!, { dnfAt: undefined, editedAt: Date.now() }) },
        { label: 'Share', onClick: () => onShareStopped(x.h!) },
        { label: `Delete from ${BRAND}`, danger: true, onClick: () => setDeleting(x.h!) },
      ]
  return (
    <>
      <div className="shelf-tools-row dnf-tools">
        <span className="pf-fold-meta">{plural(items.length, 'book')}</span>
        <div className="seg" role="group" aria-label="Didn't finish display">
          <button aria-pressed={view === 'list'} onClick={() => onView('list')}>List</button>
          <button aria-pressed={view === 'covers'} onClick={() => onView('covers')}>Covers</button>
        </div>
      </div>
      <YearFold years={years} summary={(y) => plural(items.filter((x) => x.month.startsWith(y)).length, 'book')}>
        {(y) => (
          <div className="pf-folds" key={y}>
            {months.filter((m) => m.startsWith(y)).map((m, i) => {
              const rows = items.filter((x) => x.month === m)
              const on = open[m] ?? i === 0
              return (
                <section key={m} className="pf-fold">
                  <button type="button" className={`pf-fold-h${on ? ' no-fan' : ''}`} aria-expanded={on} onClick={() => setOpen((o) => ({ ...o, [m]: !on }))}>
                    {!on && <span className="mo-covers pf-fan" aria-hidden="true">{rows.slice(0, 3).map((x) => x.cover ? <img key={x.key} src={x.cover} alt="" /> : <span key={x.key} className="pf-fan-miss" />)}</span>}
                    <span className="pf-fold-name">{monthName(m).split(' ')[0]}</span>
                    <span className="pf-fold-meta">{plural(rows.length, 'book')}</span>
                    <Chev open={on} />
                  </button>
                  {on && view === 'covers' && (
                    <div className="shelf-grid pf-fold-body">
                      {rows.map((x) => (
                        <button key={x.key} type="button" className="shelf-cell" onClick={() => setMenu(x)}>
                          <DnfCover src={x.cover} dnf />
                          <span className="shelf-cell-t">{x.title}</span>
                          <span className="shelf-cell-r" style={{ display: 'block' }}>{x.note}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {on && view === 'list' && (
                    /* each book is its own card, the same as Reading now; tapping it opens its options */
                    <div className="read-cards pf-fold-body">
                      {rows.map((x) => (
                        <article key={x.key} className="read-card">
                          <button type="button" className="read-card-top" aria-label={`${x.title}: options`} onClick={() => setMenu(x)}>
                            <DnfCover src={x.cover} dnf className="lib-cover" />
                            <span className="read-card-txt">
                              <span className="ui-lbl">{x.note}</span>
                              <span className="lib-t">{x.title}</span>
                              <span className="lib-a">{x.author}</span>
                            </span>
                            <svg className="read-card-dots" viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M4.5 10.5C3.675 10.5 3 11.175 3 12C3 12.825 3.675 13.5 4.5 13.5C5.325 13.5 6 12.825 6 12C6 11.175 5.325 10.5 4.5 10.5ZM19.5 10.5C18.675 10.5 18 11.175 18 12C18 12.825 18.675 13.5 19.5 13.5C20.325 13.5 21 12.825 21 12C21 11.175 20.325 10.5 19.5 10.5ZM12 10.5C11.175 10.5 10.5 11.175 10.5 12C10.5 12.825 11.175 13.5 12 13.5C12.825 13.5 13.5 12.825 13.5 12C13.5 11.175 12.825 10.5 12 10.5Z" /></svg>
                          </button>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )
            })}
          </div>
        )}
      </YearFold>
      {menu && <BookDrawer h={menu} sub="Didn’t finish" acts={acts(menu)} onClose={() => setMenu(null)} />}
      {deleting && (
        <Confirm
          title={`Delete ${deleting.title}?`}
          body={`It comes off your Didn’t finish shelf and its ${monthName(deleting.month)} hopefuls, on every device. This can't be undone.`}
          action="Delete"
          onConfirm={() => { dropHopeful(deleting); setDeleting(null) }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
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
      <span>{({ cardstyle: 'Cards', hopes: 'Hopefuls', view: 'Collage', years: 'Collage', yh: 'Years' } as Record<string, string>)[param] ?? 'Months'} {current} · {options[i].name}</span>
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
      <YearFold years={years} summary={(y) => plural(inYear(y).reduce((n, g) => n + g.rows.length, 0), 'book')}
        action={(y) => inYear(y).length > 1 ? <Link className="btn btn--ghost btn--sm yf-share" to={`/collage/${y}`} state={{ share: true }}>Share {y}</Link> : null}>
        {(y) => <Inner key={y} groups={inYear(y)} rowsView={rowsView} />}
      </YearFold>
    )
  }
}
export const FoldMonths = byYear(FoldMonthsYear)
export const StripMonths = byYear(StripMonthsYear)
export const IndexMonths = byYear(IndexMonthsYear)
