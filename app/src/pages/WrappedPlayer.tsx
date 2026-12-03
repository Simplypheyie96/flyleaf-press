import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { countUp, prepare } from '../wrapped/motion'
import { attachTouch } from '../wrapped/touch'

/* The Wrapped player: full screen, and the page is the control. It follows the
   finger 1:1 while it is down (gestures rule: no easing while tracking), then
   a spring seeded with the release speed finishes the move, and a moving page
   can be caught again. Tap the right of the screen for the next page, the left
   third for the one before, swipe down to close. One number, `pos`, places
   every page on screen, so a drag, a tap and a reveal are the same motion.

   Screens alternate: an interlude (cards/interludes.ts), then its page. From
   an interlude to its own page the interlude flies at you and the page
   settles in behind it; every other step slides. */

const W = 688
const H = 1248
const TOP = 64
const BOT = 104

export interface Screen { html: string; leaf: number; int: boolean }

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** A leaf at a fixed scale. `held` keeps its build at the first frame until
    it is the page on screen; `live` lets it move at all. */
export function Leaf({ html, k, live, held }: { html: string; k: number; live?: boolean; held?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  /* the same object every render, so React never rewrites the leaf (and
     wipes what prepare() and countUp() did to it) */
  const inner = useMemo(() => ({ __html: html }), [html])
  useLayoutEffect(() => { if (live && ref.current) prepare(ref.current) }, [live, html])
  const counted = useRef(false)
  useLayoutEffect(() => {
    if (live && !held && !counted.current && ref.current) { counted.current = true; countUp(ref.current) }
  }, [live, held])
  return (
    <div ref={ref} className={`wa-slot${live ? ' wa-live' : ''}${held ? ' wa-hold' : ''}`} style={{ width: W * k, height: H * k }}>
      <div className="card-wrap wa-scale" style={{ transform: `scale(${k})` }} dangerouslySetInnerHTML={inner} />
    </div>
  )
}

/** A still leaf scaled to whatever box it sits in, for the dev review sheet. */
export function FitLeaf({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [k, setK] = useState(0.25)
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const fit = () => setK(Math.min(box.clientWidth / W, box.clientHeight / H))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(box)
    return () => ro.disconnect()
  }, [])
  return <div ref={ref} className="wa-fitbox"><Leaf html={html} k={k} /></div>
}

/** One full-screen page: its ground runs to the edges, the leaf sits inside. */
function Page({ s, k, held, onDone, onGround, slotRef }: {
  s: Screen; k: number; held: boolean; onDone: () => void
  onGround: (g: string, tx: string) => void; slotRef: (el: HTMLDivElement | null) => void
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  useLayoutEffect(() => {
    const wa = ref.current?.querySelector<HTMLElement>('.wa')
    if (!wa || !ref.current) return
    const cs = getComputedStyle(wa)
    const g = cs.backgroundColor
    /* the ground and its paper tooth run on past the leaf to the screen edge */
    ref.current.style.backgroundColor = g
    ref.current.style.backgroundImage = cs.backgroundImage
    onGround(g, cs.getPropertyValue('--tx').trim() || cs.color)
  }, [s.html, onGround])
  useEffect(() => {
    if (held || !s.int || !ref.current) return
    return attachTouch(ref.current, onDone)
  }, [held, s.int, onDone])
  return (
    <div className="wp-page" ref={(el) => { ref.current = el; slotRef(el) }} aria-hidden={held}>
      <Leaf html={s.html} k={k} live held={held} />
    </div>
  )
}

export function WrappedPlayer({ screens, leaves, onShare, onShareAll, onClose, paused, start = 0 }: {
  screens: Screen[]; leaves: number
  onShare: (leaf: number) => void; onShareAll: () => void; onClose: () => void; paused?: boolean
  /** dev only: open on this screen */
  start?: number
}) {
  const N = screens.length
  const first = Math.max(0, Math.min(N - 1, start))
  const [at, setAt] = useState(first)
  const [target, setTarget] = useState(first)
  const seen = useRef(new Set<number>([first]))
  const atRef = useRef(first)
  const targetRef = useRef(first)
  const pos = useRef(first)
  const raf = useRef(0)
  const stage = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const slots = useRef(new Map<number, HTMLDivElement>())
  const grounds = useRef(new Map<number, [string, string]>())

  /* how big a leaf can be between the bars, the same for every page */
  const [k, setK] = useState(0.5)
  useLayoutEffect(() => {
    const fit = () => {
      const el = stage.current
      if (!el) return
      const cs = getComputedStyle(el)
      const safe = (parseFloat(cs.getPropertyValue('--sat')) || 0) + (parseFloat(cs.getPropertyValue('--sab')) || 0)
      setK(Math.min((el.clientWidth - 24) / W, (el.clientHeight - TOP - BOT - safe) / H))
    }
    fit()
    const ro = new ResizeObserver(fit)
    if (stage.current) ro.observe(stage.current)
    return () => ro.disconnect()
  }, [])

  /* the interlude that opens onto its own page reveals it rather than sliding */
  const reveal = useCallback((a: number) => {
    const x = screens[a], y = screens[a + 1]
    return !!x && !!y && x.int && !y.int && x.leaf === y.leaf
  }, [screens])

  const place = useCallback(() => {
    const w = stage.current?.clientWidth ?? innerWidth
    const p = pos.current
    for (const [kk, el] of slots.current) {
      const d = kk - p
      let x = d * w, s = 1, o = 1, z = 2
      if (d >= 0 && d <= 1 && reveal(kk - 1)) { const q = 1 - d; x = 0; s = 0.9 + 0.1 * q; o = q; z = 1 }
      else if (d < 0 && d >= -1 && reveal(kk)) { const q = -d; x = 0; s = 1 + 0.6 * q; o = 1 - q; z = 3 }
      el.style.transform = `translate3d(${x.toFixed(2)}px,0,0) scale(${s.toFixed(4)})`
      el.style.opacity = String(Math.max(0, Math.min(1, o)))
      el.style.zIndex = String(z)
      el.style.visibility = Math.abs(d) >= 1.5 || o <= 0.001 ? 'hidden' : 'visible'
    }
  }, [reveal])
  useLayoutEffect(place)

  const commit = useCallback((to: number) => {
    if (atRef.current === to) return
    atRef.current = to
    seen.current.add(to)
    setAt(to)
  }, [])

  /* the release: a spring from wherever the page is, at whatever speed it had */
  const spring = useCallback((to: number, v0 = 0, bounce = false) => {
    targetRef.current = to
    setTarget(to)
    cancelAnimationFrame(raf.current)
    if (reduced()) { pos.current = to; place(); commit(to); return }
    let v = v0
    let last = performance.now()
    const K = 190, C = bounce ? 22 : 27.6
    const step = (now: number) => {
      /* real elapsed time, integrated in small steps, so a dropped frame
         lands the page where it should be instead of slowing it down */
      let dt = Math.min(0.5, (now - last) / 1000)
      last = now
      while (dt > 0) {
        const h = Math.min(dt, 1 / 240)
        v += (-K * (pos.current - to) - C * v) * h
        pos.current += v * h
        dt -= h
      }
      if (Math.abs(pos.current - to) < 0.12) commit(to)
      if (Math.abs(pos.current - to) < 0.0005 && Math.abs(v) < 0.002) { pos.current = to; place(); return }
      place()
      raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
  }, [commit, place])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const go = useCallback((dir: number) => {
    const from = targetRef.current
    const to = Math.max(0, Math.min(N - 1, from + dir))
    if (to === from) return
    /* a second tap while a page is still moving: that page counts as reached */
    if (from !== atRef.current) commit(from)
    spring(to)
  }, [N, commit, spring])
  const next = useCallback(() => go(1), [go])

  /* ── the finger ───────────────────────────────────────────── */
  const g = useRef<{ x: number; y: number; t: number; base: number; axis: '' | 'x' | 'y'; vx: number; vy: number; lx: number; ly: number; lt: number; tap: boolean } | null>(null)
  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 || paused) return
    const t = e.target as Element
    if (t.closest('.wp-bar, .wi-drum')) return
    cancelAnimationFrame(raf.current)
    g.current = { x: e.clientX, y: e.clientY, t: performance.now(), base: pos.current, axis: '', vx: 0, vy: 0, lx: e.clientX, ly: e.clientY, lt: performance.now(),
      tap: !t.closest('button, a, [data-touch]') }
  }
  const move = (e: React.PointerEvent) => {
    const s = g.current
    if (!s) return
    const dx = e.clientX - s.x, dy = e.clientY - s.y
    const now = performance.now()
    const dt = Math.max(1, now - s.lt)
    s.vx = 0.7 * ((e.clientX - s.lx) / dt) + 0.3 * s.vx
    s.vy = 0.7 * ((e.clientY - s.ly) / dt) + 0.3 * s.vy
    s.lx = e.clientX; s.ly = e.clientY; s.lt = now
    if (!s.axis) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) s.axis = 'x'
      else if (dy > 8 && dy > Math.abs(dx)) s.axis = 'y'
      else return
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    }
    if (s.axis === 'x') {
      const w = stage.current!.clientWidth
      let p = s.base - dx / w
      /* past the first or last page it gives a little, then stops */
      if (p < 0) p = p * 0.25
      if (p > N - 1) p = N - 1 + (p - (N - 1)) * 0.25
      pos.current = p
      place()
    } else if (root.current) {
      const y = Math.max(0, dy)
      root.current.style.transition = 'none'
      root.current.style.transform = `translate3d(0,${y}px,0) scale(${1 - y / 3000})`
    }
  }
  const up = (e: React.PointerEvent) => {
    const s = g.current
    g.current = null
    if (!s) return
    const dx = e.clientX - s.x, dy = e.clientY - s.y
    if (s.axis === 'x') {
      const w = stage.current!.clientWidth
      const d = pos.current - atRef.current
      const fling = Math.abs(s.vx) > 0.35
      let to = atRef.current + (fling ? -Math.sign(s.vx) : Math.abs(d) > 0.22 ? Math.sign(d) : 0)
      to = Math.max(0, Math.min(N - 1, to))
      spring(to, (-s.vx * 1000) / w, true)
    } else if (s.axis === 'y') {
      const el = root.current!
      if (dy > 120 || s.vy > 0.6) { el.style.transition = 'transform .28s cubic-bezier(.4,0,1,1), opacity .28s'; el.style.transform = 'translate3d(0,100%,0)'; el.style.opacity = '0'; window.setTimeout(onClose, 260) }
      else { el.style.transition = 'transform .3s cubic-bezier(.32,.72,0,1)'; el.style.transform = '' }
    } else if (s.tap && Math.abs(dx) < 8 && Math.abs(dy) < 8 && performance.now() - s.t < 500) {
      const w = stage.current!.clientWidth
      const left = e.clientX - stage.current!.getBoundingClientRect().left < w * 0.3
      go(left ? -1 : 1)
    } else if (pos.current !== targetRef.current) spring(targetRef.current)
  }

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (paused || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable], .wi-drum')) return
      if (e.key === 'ArrowRight') { e.preventDefault(); go(1) }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1) }
      else if (e.key === 'Escape') onClose()
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [go, onClose, paused])

  /* no page scroll behind the player */
  useEffect(() => {
    const o = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => { document.documentElement.style.overflow = o }
  }, [])

  /* the bars take the colours of the page on screen */
  const [tone, setTone] = useState<[string, string]>(['#141312', '#F3F3F3'])
  const show = useCallback((t: [string, string]) => setTone((o) => (o[0] === t[0] && o[1] === t[1] ? o : t)), [])
  /* one stable callback per page, so a page reads its ground once */
  const reporters = useRef(new Map<number, (g: string, tx: string) => void>())
  const ground = (kk: number) => {
    let f = reporters.current.get(kk)
    if (!f) {
      f = (gc: string, tx: string) => { grounds.current.set(kk, [gc, tx]); if (kk === atRef.current) show([gc, tx]) }
      reporters.current.set(kk, f)
    }
    return f
  }
  useEffect(() => { const t = grounds.current.get(at); if (t) show(t) }, [at, show])

  const mounted = new Set<number>()
  for (const c of [at, target]) for (let d = -1; d <= 1; d++) if (c + d >= 0 && c + d < N) mounted.add(c + d)
  const cur = screens[at]
  const last = at === N - 1

  return (
    <div className="wp" ref={root} style={{ '--wp-g': tone[0], '--wp-tx': tone[1] } as React.CSSProperties}
      role="dialog" aria-label="Your Wrapped">
      <div className="wp-stage" ref={stage} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {[...mounted].sort((a, b) => a - b).map((kk) => (
          <Page key={kk} s={screens[kk]} k={k} held={!seen.current.has(kk)}
            onDone={next} onGround={ground(kk)}
            slotRef={(el) => { if (el) slots.current.set(kk, el); else slots.current.delete(kk) }} />
        ))}
      </div>
      <div className="wp-bar wp-bar--top">
        <button type="button" className="wp-btn" onClick={onClose}>Close</button>
        <span className="wp-at">{cur.leaf + 1} / {leaves}</span>
      </div>
      <div className="wp-bar wp-bar--bot">
        <span className="wp-gap" />
        {!cur.int && (last
          ? <button type="button" className="wp-share" onClick={onShareAll}>Share all {leaves}</button>
          : <button type="button" className="wp-share" onClick={() => onShare(cur.leaf)}>Share</button>)}
        {last ? <span className="wp-gap" /> : <button type="button" className="wp-next" aria-label="Next" onClick={next}>→</button>}
      </div>
    </div>
  )
}
