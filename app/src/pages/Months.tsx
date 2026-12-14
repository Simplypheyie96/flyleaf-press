import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { CollageWall, byMonth } from './CollageWall'
import { Link } from 'react-router-dom'

export function Months() {
  const reviews = useLiveQuery(() => db.reviews.orderBy('finished').reverse().toArray(), [])
  if (!reviews) return null
  const months = byMonth(reviews.filter((r) => !r.dnf))
  return (
    <div className="page">
      <div className="page-inner">
        <header className="app-head">
          <h1>Collage</h1>
          <span id="collage-head-slot" className="cl-head-slot" />
        </header>
        {months.length ? <CollageWall months={months} years={[...new Set(months.map((x) => x.key.slice(0, 4)))]} /> : (
          <div className="empty">
            <div className="ui-h">No months yet</div>
            <p>Finish a book and this month's collage starts.</p>
            <Link className="btn" to="/add">Add a book</Link>
          </div>
        )}
      </div>
    </div>
  )
}
