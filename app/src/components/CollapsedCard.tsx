import { useLayoutEffect, useRef, useState } from 'react'
import { CardHtml } from './CardHtml'

/* A card shown at hand size, with the rest a tap away. Long reviews and long
   months both run past the height of a phone; clamping keeps the page a page
   and the actions reachable without a scroll to the bottom of a paper leaf.
   The threshold is measured, not assumed — a card that already fits gets no
   button at all, and the 40px of slack keeps a card that only just runs over
   from sprouting a button that reveals almost nothing. */
/* With onShare, the card's actions sit in one row under it: open the rest
   (only when there is a rest), Share, and ⋯ when the page has more. */
export function CollapsedCard({ html, clamp = 420, onShare, onMore, more = 'Show the full card' }: { html: string; clamp?: number; onShare?: () => void; onMore?: () => void; more?: string }) {
  const [open, setOpen] = useState(false)
  const [overflows, setOverflows] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const check = () => setOverflows(el.scrollHeight > clamp + 40)
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [html, clamp])

  const clamped = overflows && !open
  return (
    <>
      <div
        ref={ref}
        className={clamped ? 'card-clamp' : undefined}
        style={{ ['--clamp' as string]: `${clamp}px` }}
      >
        <CardHtml html={html} />
      </div>
      {onShare && (
        <div className={`detail-acts card-acts${onMore ? ' card-acts--more' : ''}${overflows ? '' : ' card-acts--fits'}`}>
          {overflows && <button className="btn btn--ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Collapse' : more}</button>}
          <button className="btn" onClick={onShare}>Share</button>
          {onMore && <button className="btn btn--ghost card-acts-more" aria-label="More" onClick={onMore}><svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M4.5 10.5C3.675 10.5 3 11.175 3 12C3 12.825 3.675 13.5 4.5 13.5C5.325 13.5 6 12.825 6 12C6 11.175 5.325 10.5 4.5 10.5ZM19.5 10.5C18.675 10.5 18 11.175 18 12C18 12.825 18.675 13.5 19.5 13.5C20.325 13.5 21 12.825 21 12C21 11.175 20.325 10.5 19.5 10.5ZM12 10.5C11.175 10.5 10.5 11.175 10.5 12C10.5 12.825 11.175 13.5 12 13.5C12.825 13.5 13.5 12.825 13.5 12C13.5 11.175 12.825 10.5 12 10.5Z" /></svg></button>}
        </div>
      )}
      {!onShare && overflows && (
        <div className="card-clamp-btn">
          <button className="btn btn--ghost btn--sm" onClick={() => setOpen(!open)}>
            {open ? 'Collapse card' : 'Show the full card'}
          </button>
        </div>
      )}
    </>
  )
}
