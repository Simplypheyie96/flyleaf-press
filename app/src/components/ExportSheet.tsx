import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { EXPORT_SHAPES, EXPORT_SHAPE_NAMES, SHAPE_W, type ExportShape } from '../types'
import {
  canShareFiles, fileName, pixelSize, savesViaSystemSheet,
  type ExportMode, type ExportResult,
} from '../share/export'
import { androidApp, storeApp } from '../native'
import { UnlockSheet, LockIcon } from './UnlockSheet'
import { canMakeVideo, sendVideo } from '../share/video'

/** A card that can also go out as a video (the Wrapped): how to make it. */
export interface VideoOption {
  /** filename without the extension */
  name: string
  /** what the sheet is titled while the video is picked: it is all of it, not the page */
  heading: string
  make: (progress: (p: number) => void, signal: AbortSignal) => Promise<Blob>
}

/* One sheet for both ways out. Share and Save used to be two buttons on the
   page with a preview behind only one of them, so sharing — the thing the app
   exists for — was the path that never showed you what you were about to hand
   over, and never let you choose its size. They are the same act up to the
   last step now: look at the card, pick the size, then either hand it to
   another app or write it to the device.
   The style picker rides along, because the preview is right here and the
   moment of sending is the moment you care what it looks like. Both pages pass
   one; each drives the same state its own page picker drives, so the two
   copies can never disagree. */
export function ExportSheet({
  heading,
  baseName,
  picker,
  shape,
  onShape,
  shapes = EXPORT_SHAPES,
  splits,
  build,
  exportImages,
  printPdf,
  locked,
  video,
  onClose,
}: {
  heading: string
  /** filename without the extension or page number */
  baseName: string
  /** the card's own style control, when it has one */
  picker?: ReactNode
  shape: ExportShape
  onShape: (s: ExportShape) => void
  /* The shapes this card is actually offered in. A review and a collage
     compose on either column; the story card has ONE, because its whole
     definition is a 4:5 frame and the broad column is a different aspect.
     Where there is one, the picker is replaced by the plain figure — a
     control with a single option is a control that decides nothing, and a
     pressed button nobody can unpress reads as broken. */
  shapes?: readonly ExportShape[]
  /** a long collage: offer it as one, two or three images */
  splits?: boolean
  /** lays the paper pages out into the host, in the given shape and split */
  build: (host: HTMLDivElement, shape: ExportShape, parts: number) => HTMLElement[]
  exportImages: (mode: ExportMode, shape: ExportShape, parts: number) => Promise<ExportResult>
  /** present only when the Settings PDF toggle is on */
  printPdf?: () => void
  /** store apps, before the unlock: why this card waits for it */
  locked?: string
  /** offer the whole thing as a video as well as images */
  video?: VideoOption
  onClose: () => void
}) {
  const [kind, setKind] = useState<'images' | 'video'>('images')
  const [unlocking, setUnlocking] = useState(false)
  /* desktop browsers mostly can't hand files to another app — Share stays
     visible there and says why, rather than vanishing */
  const [shareable] = useState(canShareFiles)
  /* iOS reaches the camera roll only through the system sheet, so what Save
     does there is worth saying before it is pressed */
  const viaSheet = savesViaSystemSheet()
  const [pages, setPages] = useState(1)
  const [parts, setParts] = useState(1)
  const split = splits ? parts : 1
  const [busy, setBusy] = useState(false)
  const [building, setBuilding] = useState(true)
  const [done, setDone] = useState('')
  /* both shapes, not just the selected one — two figures side by side are what
     make this a like-for-like choice rather than a leap of faith */
  const [px, setPx] = useState<Partial<Record<ExportShape, { w: number; h: number; n: number }>>>({})
  const wrapRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)

  /* A split review saves several leaves and they are not the same height, so a
     lone "900 × 1936" would describe one of three files as if it were all of
     them. Where that happens the figure drops to the part that is true of every
     image — its width — and the count carries the rest. */
  const figure = (m?: { w: number; h: number; n: number }) =>
    !m ? '…' : m.n > 1 ? `${m.w} px wide · ${m.n} images` : `${m.w} × ${m.h} px`

  /* The preview is the real export pipeline at a smaller scale — same
     composition width, same pagination, same card — so what is measured here
     is what gets sent. A year of covers takes a moment to lay out, so the sheet
     paints first with a "Laying out" note, the chosen size is built and shown,
     and only then is the other size measured (off screen) for its figure.
     Resizing the sheet only rescales; nothing about the card depends on it. */
  useEffect(() => {
    const wrap = wrapRef.current
    const host = hostRef.current
    if (!wrap || !host) return
    let live = true
    let built: HTMLElement[] = []
    const fit = () => {
      if (!built.length) return
      /* by the leaf actually built */
      const k = Math.min(1, wrap.clientWidth / (built[0].offsetWidth || SHAPE_W[shape]))
      host.style.transform = `scale(${k})`
      let h = 0
      for (const p of built) h += p.offsetHeight + 20
      wrap.style.height = `${Math.ceil(h * k)}px`
    }
    const rebuild = () => {
      built = build(host, shape, split)
      setPages(built.length)
      setPx((px) => ({ ...px, [shape]: pixelSize(built) }))
      fit()
      setBuilding(false)
      const others = shapes.filter((s) => s !== shape)
      if (others.length) later(() => {
        const probe = wrap.appendChild(document.createElement('div'))
        probe.className = 'card-wrap share-probe'
        for (const s of others) {
          const m = pixelSize(build(probe, s, split))
          setPx((px) => ({ ...px, [s]: m }))
        }
        probe.remove()
      })
    }
    /* after the next paint, so the note is on screen before the work starts */
    const later = (f: () => void) => requestAnimationFrame(() => setTimeout(() => live && f(), 0))
    setBuilding(true)
    later(() => {
      rebuild()
      /* web fonts landing late change page heights — rebuild once they're in */
      if (document.fonts.status !== 'loaded') document.fonts.ready.then(() => live && rebuild())
    })
    const ro = new ResizeObserver(fit)
    ro.observe(wrap)
    return () => {
      live = false
      ro.disconnect()
    }
  }, [build, shape, shapes, split])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const run = async (mode: ExportMode) => {
    setBusy(true)
    setDone('')
    try {
      const res = await exportImages(mode, shape, split)
      if (res.ok) {
        const n = `${res.pages} image${res.pages > 1 ? 's' : ''}`
        setDone(
          res.method === 'share'
            ? 'Shared.'
            : res.method === 'photos'
              ? `Saved ${n} to ${androidApp ? 'your gallery, in Bookprint' : 'Photos'}.`
            : res.method === 'save'
              /* the system sheet did the saving, and where it put them is
                 whatever the user chose in it — so don't name a place */
              ? `Sent ${n} to the share sheet.`
              : `Saved ${n} — check your downloads.`
        )
      }
    } catch (e) {
      setDone((e as Error).message || 'That did not save. Try again.')
    } finally {
      setBusy(false)
    }
  }

  /* The store apps save straight to the photo library, so the button says where. */
  const saveLabel = storeApp
    ? `Save to ${androidApp ? 'gallery' : 'Photos'}`
    : pages > 1 ? `Save ${pages} images` : 'Save image'

  return (
    <div className="share-scrim" role="dialog" aria-modal="true" aria-label={`Share ${heading}`}
      onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="share-sheet">
        <div className="share-sheet-top">
          <div className="ui-lbl">Share · {kind === 'video' && video ? video.heading : heading}</div>
          <button className="btn btn--ghost btn--sm" onClick={onClose}>Close</button>
        </div>

        {picker}

        {video && (
          <div className="size-pick share-kind">
            <button type="button" aria-pressed={kind === 'images'} onClick={() => setKind('images')}>
              <span className="size-pick-n">{pages > 1 ? 'Images' : 'Image'}</span>
              <span className="size-pick-px">{pages > 1 ? `${pages} PNGs` : 'This page, PNG'}</span>
            </button>
            <button type="button" aria-pressed={kind === 'video'} onClick={() => setKind('video')}>
              <span className="size-pick-n">Video</span>
              <span className="size-pick-px">All of it, MP4</span>
            </button>
          </div>
        )}

        {video && kind === 'video' && (
          <VideoPanel video={video} locked={!!locked} onUnlock={() => setUnlocking(true)} />
        )}

        <div hidden={kind === 'video'}>
        <div className={`share-preview-wrap${building ? ' is-building' : ''}`} ref={wrapRef} aria-busy={building}>
          <div className="card-wrap share-preview-scale" ref={hostRef} />
          {building && <p className="share-building" role="status">Laying out the card…</p>}
        </div>

        <div className="field" style={{ marginTop: 18 }}>
          <span className="ui-lbl">Size</span>
          {/* The name says which layout of the card is going out; the figure
              under it says how big the file is. With one shape there is
              nothing to choose, so the figure is simply stated. */}
          {shapes.length > 1 ? (
            <div className="size-pick">
              {shapes.map((s) => (
                <button key={s} type="button" aria-pressed={shape === s} onClick={() => onShape(s)}>
                  <span className="size-pick-n">{EXPORT_SHAPE_NAMES[s]}</span>
                  <span className="size-pick-px">{figure(px[s])}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="share-note size-one">{figure(px[shape])}</p>
          )}
        </div>

        {splits && (
          <div className="field" style={{ marginTop: 18 }}>
            <span className="ui-lbl">Images</span>
            <div className="size-pick">
              {[1, 2, 3].map((k) => (
                <button key={k} type="button" aria-pressed={parts === k} onClick={() => setParts(k)}>
                  <span className="size-pick-n">{k === 1 ? 'One image' : `${k} images`}</span>
                  <span className="size-pick-px">{k === 1 ? 'Everything on one' : 'Bigger covers'}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* On iOS a saved file goes through the system sheet, which is the only
            route to the camera roll — and it renames what it takes, so a
            filename here would be a promise this device does not keep. */}
        {!viaSheet && !storeApp && (
          <p className="share-note dl-name">
            Saves as <code>{fileName(baseName, 0, pages)}</code>
            {pages > 1 ? ` and ${pages - 1} more` : ''}
          </p>
        )}

        {locked ? (
          <div className="share-acts">
            <button className="btn" onClick={() => setUnlocking(true)}><LockIcon /> Unlock to share</button>
          </div>
        ) : <>
        <div className="share-acts">
          <button className="btn" onClick={() => run('share')} disabled={busy || building || !shareable}
            title={shareable ? undefined : 'This browser can’t pass files to other apps'}>
            Share
          </button>
          <button className="btn btn--ghost" onClick={() => run('download')} disabled={busy || building}>
            {saveLabel}
          </button>
          {printPdf && (
            <button className="btn btn--ghost" onClick={printPdf} disabled={busy}>
              Save as PDF
            </button>
          )}
        </div>
        {!shareable && (
          <p className="share-note">
            This browser can’t pass files to other apps. Save writes
            {pages > 1 ? ` the ${pages} images` : ' the image'} to this device instead.
          </p>
        )}
        {viaSheet && (
          <p className="share-note">
            Saving opens the iOS sheet — choose <b>Save {pages > 1 ? 'Images' : 'Image'}</b> in it.
          </p>
        )}
        </>}
        {done && <p className="share-note" role="status">{done}</p>}
        </div>
        {locked && (
          <p className="share-note">{locked}</p>
        )}
      </div>

      {busy && <div className="busy">Preparing images…</div>}
      {unlocking && <UnlockSheet onClose={() => setUnlocking(false)} />}
    </div>
  )
}

/* The video: made the moment it is asked for (it takes a while, so it starts
   at once and says how far along it is), then shown, then sent. */
function VideoPanel({ video, locked, onUnlock }: { video: VideoOption; locked: boolean; onUnlock: () => void }) {
  const [can, setCan] = useState<boolean | null>(null)
  const [p, setP] = useState(0)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const [shareable] = useState(canShareFiles)
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : ''), [blob])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  useEffect(() => {
    let live = true
    const stop = new AbortController()
    canMakeVideo().then((ok) => {
      if (!live) return
      setCan(ok)
      if (!ok) return
      video.make((x) => live && setP(x), stop.signal)
        .then((b) => live && setBlob(b))
        .catch((e: Error) => { if (live && e.name !== 'AbortError') setErr(e.message || 'The video did not finish.') })
    })
    return () => { live = false; stop.abort() }
  }, [video])

  const send = async (mode: ExportMode) => {
    if (!blob) return
    setBusy(true)
    setDone('')
    try {
      const r = await sendVideo(blob, video.name, mode)
      if (r.ok) setDone(r.method === 'share' ? 'Shared.' : r.method === 'save' ? 'Sent to the share sheet.' : 'Saved — check your downloads.')
    } catch (e) {
      setDone((e as Error).message || 'That did not save. Try again.')
    } finally {
      setBusy(false)
    }
  }

  if (can === false) return <p className="share-note">This browser can’t make videos. Images still work.</p>
  return (
    <div className="share-video">
      {url ? (
        <video className="share-video-v" src={url} controls playsInline autoPlay muted loop />
      ) : (
        <div className="share-video-make" role="status">
          <div className="share-video-bar"><i style={{ transform: `scaleX(${p})` }} /></div>
          <p className="share-note">{err || (can === null ? 'Checking this device…' : `Making your video… ${Math.round(p * 100)}%. Keep this open while it’s made.`)}</p>
        </div>
      )}
      {locked ? (
        <div className="share-acts">
          <button className="btn" onClick={onUnlock}><LockIcon /> Unlock to share</button>
        </div>
      ) : (
        <div className="share-acts">
          <button className="btn" onClick={() => send('share')} disabled={!blob || busy || !shareable}>Share</button>
          <button className="btn btn--ghost" onClick={() => send('download')} disabled={!blob || busy}>
            Save video
          </button>
        </div>
      )}
      {done && <p className="share-note" role="status">{done}</p>}
    </div>
  )
}
