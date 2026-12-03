/* What a touch does on a live interlude (cards/interludes.ts). Anything marked
   data-touch keeps its taps for itself; every other tap on the page belongs
   to the player and moves on. `done` moves on when a trick has played out
   (a guess answered, a drumroll held to the end). */

const HEART = 'M100 172C46 130 18 100 18 68 18 42 38 24 62 24c17 0 30 9 38 23 8-14 21-23 38-23 24 0 44 18 44 44 0 32-28 62-82 104Z'
const HOLD_MS = 1400

export function attachTouch(root: HTMLElement, done: () => void): () => void {
  const wi = root.querySelector<HTMLElement>('.wi')
  if (!wi) return () => {}
  const timers: number[] = []
  const later = (fn: () => void, ms: number) => { timers.push(window.setTimeout(fn, ms)) }
  const off: (() => void)[] = []
  const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement, type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
    el.addEventListener(type, fn)
    off.push(() => el.removeEventListener(type, fn))
  }
  /* something tossed into the page at x,y (in the leaf's own pixels) */
  let spawned = 0
  const toss = (html: string, cls: string, x: number, y: number) => {
    const el = document.createElement('span')
    el.className = cls
    el.innerHTML = html
    const k = spawned++
    el.style.cssText = `left:${x}px;top:${y}px;--r:${((k * 47) % 50) - 25}deg;--dx:${((k * 71) % 160) - 80}px`
    wi.append(el)
    el.addEventListener('animationend', () => el.remove(), { once: true })
  }
  const local = (e: PointerEvent | MouseEvent) => {
    const r = wi.getBoundingClientRect()
    const k = wi.offsetWidth / r.width
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }
  }

  /* a guess: the pick lights up, the right one shows, then the answer page */
  const opts = [...wi.querySelectorAll<HTMLButtonElement>('.wi-opt')]
  for (const b of opts) on(b, 'click', () => {
    if (wi.classList.contains('is-answered')) return
    wi.classList.add('is-answered')
    const ok = b.dataset.ok === '1'
    b.classList.add(ok ? 'is-right' : 'is-wrong')
    opts.find((o) => o.dataset.ok === '1')?.classList.add('is-answer')
    const v = wi.querySelector<HTMLElement>('.wi-verdict')
    if (v) v.textContent = (ok ? v.dataset.yes : v.dataset.no) ?? ''
    later(done, 1700)
  })

  /* the drumroll: hold, the ring fills (linear: it shows time), let go early and it drops */
  const drum = wi.querySelector<HTMLElement>('.wi-drum')
  if (drum) {
    let t = 0
    const start = (e: Event) => {
      if (drum.classList.contains('is-done')) return
      e.preventDefault()
      drum.classList.add('is-holding')
      t = window.setTimeout(() => {
        drum.classList.remove('is-holding')
        drum.classList.add('is-done')
        wi.classList.add('is-drummed')
        later(done, 1100)
      }, HOLD_MS)
    }
    const stop = () => { window.clearTimeout(t); drum.classList.remove('is-holding') }
    drum.tabIndex = 0
    drum.setAttribute('role', 'button')
    drum.setAttribute('aria-label', 'Hold for the drumroll')
    on(drum, 'pointerdown', start)
    on(drum, 'pointerup', stop)
    on(drum, 'pointercancel', stop)
    on(drum, 'pointerleave', stop)
    on(drum, 'contextmenu', (e) => e.preventDefault())
    on(drum, 'keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) start(e) })
    on(drum, 'keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') stop() })
    off.push(() => window.clearTimeout(t))
  }

  /* one-shot tricks: once played, the element gives its taps back to the player */
  const once = (sel: string, cls: string) => {
    for (const el of wi.querySelectorAll<HTMLElement>(sel)) on(el, 'click', () => {
      if (!el.dataset.touch) return
      el.classList.add(cls)
      delete el.dataset.touch
    })
  }
  once('[data-touch="straighten"]', 'is-straight')
  once('[data-touch="redact"]', 'is-off')

  /* the shout: every tap turns it down a notch, three and it says thank you */
  const loud = wi.querySelector<HTMLElement>('[data-touch="volume"]')
  if (loud) {
    let v = 0
    on(loud, 'click', () => {
      if (!loud.dataset.touch) return
      v++
      loud.style.setProperty('--v', String(v))
      loud.classList.remove('is-hush')
      void loud.offsetWidth
      loud.classList.add('is-hush')
      if (v >= 3) { delete loud.dataset.touch; wi.classList.add('is-quiet') }
    })
  }

  /* laughing and swooning: every tap throws more */
  const ha = wi.querySelector<HTMLElement>('[data-touch="ha"]')
  if (ha) on(ha, 'pointerdown', (e) => {
    const p = local(e)
    toss('HA', 'wi-ha', p.x, p.y)
    ha.classList.remove('is-hit'); void ha.offsetWidth; ha.classList.add('is-hit')
  })
  const hearts = wi.querySelector<HTMLElement>('[data-touch="hearts"]')
  if (hearts) on(hearts, 'pointerdown', (e) => {
    const p = local(e)
    for (let k = 0; k < 3; k++) toss(`<svg viewBox="0 0 200 200"><path d="${HEART}"/></svg>`, 'wi-heart', p.x + (k - 1) * 30, p.y)
  })

  return () => { off.forEach((f) => f()); timers.forEach((t) => window.clearTimeout(t)) }
}
