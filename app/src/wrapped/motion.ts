/* How a leaf comes alive on screen. Only the player calls this, on a leaf
   already in the page; the export renders the same HTML and never touches it,
   so every shared image stays still and whole. The CSS lives in
   cards/wrapped.css under "on screen: motion". */

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Number each item that moves in a sequence (CSS reads --i), and split quotes
    into words so they can arrive one at a time. Safe to call once per leaf. */
export function prepare(root: HTMLElement) {
  const leaf = root.querySelector<HTMLElement>('.wa')
  if (!leaf || leaf.dataset.prepared) return
  leaf.dataset.prepared = '1'
  const number = (sel: string, at: (k: number, n: number) => number = (k) => k) => {
    const els = [...leaf.querySelectorAll<HTMLElement>(sel)]
    els.forEach((el, k) => el.style.setProperty('--i', String(at(k, els.length))))
  }
  number('.wa-spine', (k, n) => n - 1 - k)
  for (const sel of ['.wa-hist', '.wa-bar', '.wa-lane', '.wa-shelf > *', '.wa-hope', '.wa-awtile', '.wa-glance > div',
    '.wa-legend > div', '.wa-rows > div', '.wa-chip', '.wa-clock path', '.wa-fmt-bar > i', '.wa-rate .wa-stars svg']) number(sel)
  number('.wa-cloud > span', (k, n) => (k * 5) % n)
  number('.wi-set > span')
  const set = leaf.querySelector<HTMLElement>('.wi-set')
  if (set) set.parentElement!.style.setProperty('--lines', String(set.children.length))
  const wall = leaf.querySelector<HTMLElement>('.wa-wall')
  if (wall) {
    const cols = getComputedStyle(wall).gridTemplateColumns.split(' ').length || 1
    ;[...wall.children].forEach((el, k) => (el as HTMLElement).style.setProperty('--i', String(Math.floor(k / cols) + (k % cols))))
  }
  leaf.querySelectorAll<HTMLElement>('.wa-quote, .wi-big, .wi-frame-t').forEach((q) => {
    let w = 0
    const walk = (node: Node) => {
      for (const c of [...node.childNodes]) {
        if (c.nodeType === Node.TEXT_NODE) {
          const frag = document.createDocumentFragment()
          for (const part of (c.textContent ?? '').split(/(\s+)/)) {
            if (!part) continue
            if (/^\s+$/.test(part)) { frag.append(part); continue }
            const span = document.createElement('span')
            span.className = 'wa-w'
            span.style.setProperty('--i', String(w++))
            span.textContent = part
            frag.append(span)
          }
          c.replaceWith(frag)
        } else if (!(c as HTMLElement).classList?.contains('wa-qmark')) walk(c)
      }
    }
    walk(q)
    q.style.setProperty('--n', String(w))
    /* what follows the words (an attribution, a sub-line) waits for them */
    q.parentElement!.style.setProperty('--words', String(w))
    /* a highlight sweeps once its own words have landed */
    q.querySelectorAll<HTMLElement>('mark').forEach((m) => {
      const first = m.querySelector<HTMLElement>('.wa-w')
      if (first) m.style.setProperty('--i', first.style.getPropertyValue('--i'))
    })
  })
}

/** Count the big figures up from zero, ending on the exact printed value. */
export function countUp(root: HTMLElement) {
  if (reduced()) return
  const leaf = root.querySelector<HTMLElement>('.wa')
  if (!leaf) return
  const els = [...leaf.querySelectorAll<HTMLElement>('.wa-num, .wa-glance b, .wa-hist-n, .wa-bar-n, .wi-count')]
    .filter((el) => el.children.length === 0 && /^\d[\d,]*$/.test(el.textContent?.trim() ?? ''))
  els.forEach((el, k) => {
    const text = el.textContent!.trim()
    const to = Number(text.replace(/,/g, ''))
    if (to < 2) return
    const big = el.classList.contains('wa-num')
    const load = el.classList.contains('wi-count')
    /* the guide's count-up: 1.6s with a short hold first, then it lands */
    const delay = load ? 400 : big ? 300 : el.closest('.wa-glance') ? 600 + k * 110 : 500 + k * 40
    const dur = load ? 2000 : big ? 1600 : 800
    el.textContent = '0'
    const t0 = performance.now() + delay
    const tick = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - t0) / dur))
      const v = Math.round(to * (1 - Math.pow(1 - p, 3)))
      el.textContent = p >= 1 ? text : v.toLocaleString('en-GB')
      if (p < 1) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}
