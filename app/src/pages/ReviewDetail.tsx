import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import type { Settings, StyleId, ExportShape } from '../types'
import { STYLE_IDS, STYLE_NAMES, STYLE_GROUNDS } from '../types'
import { CollapsedCard } from '../components/CollapsedCard'
import { Confirm } from '../components/Confirm'
import { BookDrawer } from '../components/Hopes'
import { ExportSheet } from '../components/ExportSheet'
import { StylePicker } from '../components/StylePicker'
import { renderReviewCard } from '../cards/review'
import { bury } from '../sync/backup'
import { styleFree, useUnlocked } from '../unlock'
import {
  paginateReview, shareReviewImages, printReviewPdf, reviewBaseName,
  buildStoryPage, shareStoryImage, storyBaseName,
  type ExportMode,
} from '../share/export'
import { type MonthData } from '../cards/collage'
import { paragraphs } from '../format'

const STORY_SHAPES = ['phone'] as const

/* The one-book card laid out exactly as it exports, then scaled to the column. */
function StoryPreview({ story, style }: { story: MonthData; style: StyleId }) {
  const ref = useRef<HTMLDivElement>(null)
  const b = story.books[0]
  useLayoutEffect(() => {
    const host = ref.current
    if (!host?.parentElement) return
    const wrap = host.parentElement
    const fit = () => {
      buildStoryPage(story, style, host)
      const s = wrap.clientWidth / host.offsetWidth
      host.style.transform = `scale(${s})`
      wrap.style.height = `${host.offsetHeight * s}px`
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(wrap)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.id, b.rating, b.cover, style])
  return <div className="story-prev"><div ref={ref} style={{ transformOrigin: 'top left' }} /></div>
}

/* One review. The card shows COLLAPSED to hand size — a long review would
   otherwise run the whole phone — and opens on request. Sharing is one button
   opening one sheet: the card as it will go out, the style, the shape, and then
   either hand it to an app or save it. */

export function ReviewDetail({ settings }: { settings: Settings }) {
  const { id } = useParams()
  const nav = useNavigate()
  /* null for "looked and it isn't there", undefined for "still looking" — a
     get() that resolves to undefined is otherwise indistinguishable from the
     first render, and a stale link would sit on a blank page forever */
  const rec = useLiveQuery(() => db.reviews.get(Number(id)).then((r) => r ?? null), [id])
  const arrived = useLocation().state as { share?: boolean } | null
  const [sharing, setSharing] = useState(!!arrived?.share)
  const [confirming, setConfirming] = useState(false)
  const [more, setMore] = useState(false)
  const unlocked = useUnlocked()

  /* The preview builds in the review's own saved style — the picker inside the
     sheet writes the pick straight to the record, so there is only ever one
     answer to "which style is this card". */
  /* A book you didn't finish and wrote nothing about has no review to set:
     the full card would be a frame round empty space. It goes out as the
     one-book card instead — cover, title, Didn't finish, stars if any. */
  const bare = !!rec && !!rec.dnf && !paragraphs(rec.body).length && !rec.plates.length
  const story: MonthData | null = rec && bare ? { name: '', books: [rec], span: 'reading', stopped: true, verdict: true } : null
  const build = useCallback(
    (host: HTMLDivElement, shape: ExportShape) =>
      !rec ? [] : story ? buildStoryPage(story, rec.style, host) : paginateReview(rec, rec.style, host, shape),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rec, bare]
  )
  const setShape = (s: ExportShape) => db.settings.update(1, { exportShape: s })

  if (rec === undefined) return null
  if (rec === null)
    return (
      <div className="page">
        <div className="page-inner">
          <header className="app-head">
            <h1>Not here</h1>
            <span>
              <Link to="/shelf" style={{ color: 'inherit', textDecoration: 'none' }}>← Shelf</Link>
            </span>
          </header>
          <div className="empty">
            <div className="ui-h">This review isn’t on the shelf</div>
            <p>It was deleted, or the link came from another device.</p>
            <Link className="btn" to="/shelf">Back to the shelf</Link>
          </div>
        </div>
      </div>
    )

  /* in-app confirm, never window.confirm() — that silently no-ops in some
     installed-PWA webviews, which read as "the delete button does nothing" */
  const del = async () => {
    /* the headstone first, so the deletion can travel to the other device
       instead of being undone by it on the next merge */
    await bury(rec)
    await db.reviews.delete(rec.id!)
    nav('/shelf', { replace: true })
  }

  return (
    <div className="page">
      <div className="page-inner">
        {/* The book, not the serial. "Nº 24" as the page's largest text told
            nobody anything — it's this review's place in the shelf's running
            order, which is worth printing on the colophon and worth a caption
            here, but never worth being the headline. */}
        <header className="app-head">
          <div className="head-id">
            <h1>{rec.title}</h1>
            <span className="ui-lbl">{rec.author} · Review Nº {rec.no}{rec.dnf ? ' · Didn\'t finish' : ''}</span>
          </div>
          <span>
            <Link to={rec?.dnf ? '/shelf?tab=dnf' : '/shelf?tab=reviews'} style={{ color: 'inherit', textDecoration: 'none' }}>← Shelf</Link>
          </span>
        </header>

        {/* read it or share it; Edit and Delete wait behind ⋯ */}
        {story ? <>
          <StoryPreview story={story} style={rec.style} />
          <div className="detail-acts card-acts card-acts--more card-acts--fits">
            <button className="btn" onClick={() => setSharing(true)}>Share</button>
            <button className="btn btn--ghost card-acts-more" aria-label="More" onClick={() => setMore(true)}><svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M4.5 10.5C3.675 10.5 3 11.175 3 12C3 12.825 3.675 13.5 4.5 13.5C5.325 13.5 6 12.825 6 12C6 11.175 5.325 10.5 4.5 10.5ZM19.5 10.5C18.675 10.5 18 11.175 18 12C18 12.825 18.675 13.5 19.5 13.5C20.325 13.5 21 12.825 21 12C21 11.175 20.325 10.5 19.5 10.5ZM12 10.5C11.175 10.5 10.5 11.175 10.5 12C10.5 12.825 11.175 13.5 12 13.5C12.825 13.5 13.5 12.825 13.5 12C13.5 11.175 12.825 10.5 12 10.5Z" /></svg></button>
          </div>
        </> : <CollapsedCard html={renderReviewCard(rec)} more="Read" onShare={() => setSharing(true)} onMore={() => setMore(true)} />}
      </div>

      {sharing && (
        <ExportSheet
          heading={rec.title}
          baseName={story ? storyBaseName(story) : reviewBaseName(rec)}
          picker={
            <StylePicker
              ids={STYLE_IDS}
              names={STYLE_NAMES}
              grounds={STYLE_GROUNDS}
              value={rec.style}
              onChange={(style: StyleId) => db.reviews.update(rec.id!, { style, editedAt: Date.now() })}
              free={unlocked ? undefined : styleFree}
            />
          }
          shape={story ? 'phone' : settings.exportShape}
          shapes={story ? STORY_SHAPES : undefined}
          onShape={story ? () => {} : setShape}
          build={build}
          exportImages={(mode: ExportMode, shape: ExportShape) =>
            story ? shareStoryImage(story, rec.style, mode) : shareReviewImages(rec, rec.style, mode, shape)}
          printPdf={!story && settings.pdfEnabled && unlocked ? () => printReviewPdf(rec, rec.style) : undefined}
          locked={unlocked || styleFree(rec.style) ? undefined : 'Archive and Masthead share free. The other styles come with the unlock.'}
          /* a Share tapped elsewhere (a shelf row) returns there when closed */
          onClose={() => (arrived?.share ? nav(-1) : setSharing(false))}
        />
      )}

      {more && (
        <BookDrawer
          h={rec}
          sub={rec.dnf ? "Didn't finish" : undefined}
          acts={[
            { label: 'Edit', onClick: () => nav(`/review/${rec.id}/edit`) },
            { label: 'Delete', danger: true, onClick: () => setConfirming(true) },
          ]}
          onClose={() => setMore(false)}
        />
      )}

      {confirming && (
        <Confirm
          title="Delete this review?"
          body={rec.dnf ? `“${rec.title}” comes off your Didn’t finish shelf and its month’s card. This can't be undone.` : `“${rec.title}” comes off the shelf and out of its month's collage. This can't be undone.`}
          action="Delete"
          onConfirm={del}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  )
}
