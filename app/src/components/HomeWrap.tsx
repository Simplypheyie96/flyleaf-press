import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import type { Review, Settings } from '../types'
import { leavesFor, yearStats, type LeafRef } from '../wrapped/stats'
import { renderAnnualLeaf } from '../cards/wrapped'
import { faceUri } from './Face'

/* The Wrapped on Home, in season (src/wrapped/season.ts): up to three of its
   real leaves fanned out — the cover, the book of the year, the first award. */

const W = 688
const H = 1248

/** A whole leaf at a fixed width, for looking at, not for tapping. */
function Thumb({ html, width }: { html: string; width: number }) {
  const k = width / W
  return (
    <div className="hw-thumb" style={{ width, height: H * k }} aria-hidden="true">
      <div className="card-wrap hw-scale" style={{ transform: `scale(${k})` }} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  )
}

export function HomeWrap({ year, reviews, settings }: { year: number; reviews: Review[]; settings: Settings }) {
  const y = String(year)
  const leaves = useMemo(() => {
    const s = yearStats(y, reviews, [])
    const refs = leavesFor(s)
    const who = { name: settings.name, face: settings.face ? faceUri(settings.face) : undefined }
    const pick = (r?: LeafRef) => (r ? renderAnnualLeaf(r, s, refs.indexOf(r), refs.length, who) : '')
    return [pick(refs[0]), pick(refs.find((r) => r.id === 'best')), pick(refs.find((r) => r.id === 'award'))].filter(Boolean)
  }, [y, reviews, settings.name, settings.face])

  return (
    <Link className="hw-fan" to={`/wrapped/${y}`}>
      <div className="hw-fan-stack">
        {leaves.map((h, k) => (
          <div key={k} className={`hw-fan-leaf hw-fan-leaf--${k}`}><Thumb html={h} width={118} /></div>
        ))}
      </div>
      <div className="hw-fan-txt">
        <div className="ui-lbl">The Annual · {y}</div>
        <div className="hw-fan-t">Your Wrapped is out</div>
        <span className="btn btn--sm">Read it</span>
      </div>
    </Link>
  )
}
