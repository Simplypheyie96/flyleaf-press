/* The interludes: the beat before each page of a Wrapped, on screen only.
   Never exported, so they can be touched: a guess to tap, a drumroll to hold,
   a bar to rip off. Each one is its own meme format and moves its own way
   (cards/interludes.css); what a touch does lives in wrapped/touch.ts.
   The copy writes itself from the year's own facts, and every "random" pick
   is a hash of those facts, never Math.random — the card rule. */

import { escapeHtml as e } from '../format'
import { handVars } from '../fonts'
import type { AwardId } from '../wrapped/awards'
import { MONTH_LONG, type LeafRef, type YearStats } from '../wrapped/stats'
import { AWARD_GROUND, GROUND, cov, lean, shell, sticker, type Reader } from './wrapped'

const n = (x: number) => x.toLocaleString('en-GB')
const plural = (k: number, one: string, many = one + 's') => `${n(k)} ${k === 1 ? one : many}`
const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) }
/* the right answer's slot among three, from the facts */
const shuffle = <T,>(right: T, wrong: [T, T], seed: string): { v: T; ok: boolean }[] => {
  const out = [{ v: wrong[0], ok: false }, { v: wrong[1], ok: false }]
  out.splice(hash(seed) % 3, 0, { v: right, ok: true })
  return out
}
const round = (x: number) => (x >= 2000 ? Math.round(x / 100) * 100 : x >= 200 ? Math.round(x / 10) * 10 : Math.round(x))

const HEART = 'M100 172C46 130 18 100 18 68 18 42 38 24 62 24c17 0 30 9 38 23 8-14 21-23 38-23 24 0 44 18 44 44 0 32-28 62-82 104Z'
const wrap = (kind: string, body: string, touch = '') =>
  `<div class="wi wi--${kind}"${touch ? ` data-touch="${touch}"` : ''}>${body}</div>`
const line = (t: string, cls = '') => `<div class="title wi-big ${cls}">${e(t)}</div>`
const sub = (t: string) => `<div class="lbl wi-sub">${e(t)}</div>`
/* a big line whose words land one at a time (motion.ts splits it) */
const beats = (t: string, s?: string) => wrap('beats', line(t) + (s ? sub(s) : ''))

/* ── formats ─────────────────────────────────────────────────── */

/** Loading… a progress bar that runs out of room. */
function loading(s: YearStats, who: Reader) {
  const B = s.books.length
  const punch = B >= 30 ? 'Okay, that’s a lot of books.' : B >= 10 ? 'Look at you.' : 'Every one counted.'
  return wrap('load', `
    <div class="lbl wi-load-k">${who.name ? `Loading ${e(who.name)}’s year` : 'Loading your year'}</div>
    <div class="wi-load-bar"><i></i><span class="wi-load-tag">Over capacity</span></div>
    <div class="wi-load-n"><b class="wi-count" data-to="${B}">${n(B)}</b> ${B === 1 ? 'book' : 'books'}</div>
    ${line(punch, 'wi-load-punch')}`)
}

/** Three answers, one right. Tap one; the page that follows is the answer. */
function quiz(q: string, opts: { v: string; ok: boolean }[], yes: string, no: string) {
  return wrap('quiz', `
    ${line(q, 'wi-q')}
    <div class="wi-opts">${opts.map((o) => `<button type="button" class="wi-opt" data-ok="${o.ok ? 1 : 0}">${e(o.v)}</button>`).join('')}</div>
    <div class="title wi-verdict" data-yes="${e(yes)}" data-no="${e(no)}"></div>`)
}

/** Three covers, one is the book of the year. */
function coverQuiz(s: YearStats) {
  const best = s.best!
  const others = s.books.filter((b) => b !== best && b.cover)
    .sort((a, b) => b.rating - a.rating || hash(a.title) - hash(b.title))
  if (!best.cover || others.length < 2) return null
  const opts = shuffle(best, [others[0], others[1]], best.title)
  return wrap('quiz wi--covers', `
    ${line('Which one was your book of the year?', 'wi-q')}
    <div class="wi-opts wi-opts--covers">${opts.map((o) =>
      `<button type="button" class="wi-opt wi-opt--cov" data-ok="${o.ok ? 1 : 0}" aria-label="${e(o.v.title)}">${cov(o.v)}</button>`).join('')}</div>
    <div class="title wi-verdict" data-yes="Obviously." data-no="Bold guess. Wrong, but bold."></div>`)
}

/** The ratings as a tier list: every cover thrown into its row. */
function tierList(s: YearStats) {
  const rated = s.books.filter((b) => b.rating > 0 && b.cover)
  if (rated.length < 4) return null
  const rows: [string, (r: number) => boolean][] = [
    ['S', (r) => r >= 5], ['A', (r) => r >= 4 && r < 5], ['B', (r) => r >= 3 && r < 4], ['C', (r) => r < 3]]
  let k = 0
  const html = rows.map(([t, f]) => {
    const inRow = rated.filter((b) => f(b.rating))
    const shown = inRow.slice(0, inRow.length > 6 ? 5 : 6)
    const cells = shown.map((b) => `<span class="wi-tier-c" style="--k:${k++};--lean:${lean(b.title, 24)}deg">${cov(b)}</span>`).join('')
    const more = inRow.length > shown.length ? `<span class="wi-tier-more">+${inRow.length - shown.length}</span>` : ''
    return `<div class="wi-tier-row"><span class="wi-tier-t wi-tier-t--${t}">${t}</span><div class="wi-tier-cells">${cells}${more}</div></div>`
  }).join('')
  return wrap('tier', `${line(`Your ${s.year} tier list`, 'wi-tier-h')}<div class="wi-tier">${html}</div>${sub('Only one of them won the year.')}`)
}

/** Lock-screen notifications, stacking up. */
function notifs(texts: string[]) {
  return wrap('notif', `
    <div class="wi-clock">23:47</div>
    <div class="wi-notifs">${texts.map((t, k) => `
      <div class="wi-notif" style="--k:${k}"><div class="wi-notif-h"><span class="wi-notif-app"></span><span>Bookprint</span><span>now</span></div>
        <div class="wi-notif-t">${e(t)}</div></div>`).join('')}</div>`)
}

/** A text thread, typed out one bubble at a time. */
function chat(msgs: [0 | 1, string][], who: string) {
  return wrap('chat', `
    <div class="wi-chat-h"><span class="wi-chat-av">${e(who[0])}</span><span>${e(who)}</span></div>
    <div class="wi-chat">${msgs.map(([me, t], k) =>
      `<div class="wi-msg wi-msg--${me ? 'me' : 'them'}${k === msgs.length - 1 ? ' wi-msg--last' : ''}" style="--k:${k}">${e(t)}</div>`).join('')}</div>`)
}

/** A shop receipt, printed line by line. */
function receipt(s: YearStats) {
  const { picked, read, waiting } = s.hopes
  const rows: [string, string][] = [['Picked', n(picked.length)], ['Read', n(read.length)], ['Still waiting', n(waiting.length)],
    waiting.length ? ['Guilt', 'Priceless'] : ['Smugness', '100%']]
  return wrap('receipt', `
    <div class="wi-slot"></div>
    <div class="wi-feed"><div class="wi-paper">
      <div class="wi-rc-h">THE TBR SHOP<br>${s.year}</div>
      ${rows.map(([k, v], i) => `<div class="wi-rc-row" style="--k:${i}"><span>${e(k)}</span><i></i><b>${e(v)}</b></div>`).join('')}
      <div class="wi-rc-f">NO REFUNDS ON GOOD INTENTIONS</div>
    </div></div>`)
}

/** A starter pack: four squares that say who you were this year. */
function starterPack(s: YearStats, who: Reader) {
  const tiles: string[] = []
  const pic = (b: { title: string; cover?: string } | undefined, cap: string) =>
    b?.cover ? `<div class="wi-pk"><div class="wi-pk-img">${cov(b)}</div><div class="wi-pk-cap">${e(cap)}</div></div>` : ''
  const word = (big: string, cap: string) => `<div class="wi-pk wi-pk--w"><div class="title wi-pk-big">${e(big)}</div><div class="wi-pk-cap">${e(cap)}</div></div>`
  if (s.best) tiles.push(pic(s.best, 'the one'))
  if (s.longest && s.longest !== s.best) tiles.push(pic(s.longest, `${n(s.longest.pages!)} pages of commitment`))
  if (s.longestReview) tiles.push(word(n(s.longestReview.words), 'words, one review'))
  if (s.hours) tiles.push(word(`${String(s.hours.peak).padStart(2, '0')}:00`, 'prime reviewing hour'))
  if (s.topTag) tiles.push(word(`#${s.topTag.name}`, 'a personality'))
  tiles.push(word(n(s.books.length), s.books.length === 1 ? 'book' : 'books'))
  const four = tiles.filter(Boolean).slice(0, 4)
  return wrap('pack', `
    ${line(`${who.name ? `${who.name}’s` : 'Your'} ${s.year} starter pack`, 'wi-pack-h')}
    <div class="wi-pack">${four.map((t, k) => t.replace('class="wi-pk', `style="--k:${k};--lean:${lean(String(k) + s.year, 8)}deg" class="wi-pk`)).join('')}</div>
    ${sub('Last page. Try not to cry.')}`)
}

/* ── the award interludes: each award gets its own trick ─────── */

function awardBeat(id: AwardId, title: string): string {
  const goes = sub(`The award for “${title}” goes to…`)
  switch (id) {
    case 'pretty': return wrap('frame', `<div class="wi-frame" data-touch="straighten"><div class="title wi-frame-t">Some of your sentences deserved a frame.</div></div>${goes}`)
    case 'sad': return wrap('sad', `<div class="wi-rain" aria-hidden="true">${Array.from({ length: 16 }, (_, k) => `<i style="--k:${k};--x:${(k * 41) % 100}%"></i>`).join('')}</div>
      <div class="wi-sad-q" style="${handVars(undefined)}" data-hand="kalam">I’m <span>fine</span>. It’s <span>fine</span>.</div><div class="wi-by">— you, clearly not fine</div>${goes}`)
    case 'funny': return wrap('ha', `<div class="wi-set"><span>Me: it’s a serious book.</span><span>Also me, writing the review:</span></div>
      <div class="title wi-punch" data-touch="ha">cackling</div>${goes}`)
    case 'swoon': return wrap('swoon', `<div class="wi-ambient" aria-hidden="true">${Array.from({ length: 7 }, (_, k) =>
        `<svg style="--k:${k};--x:${8 + ((k * 37) % 84)}%" viewBox="0 0 200 200"><path d="${HEART}"/></svg>`).join('')}</div>
      <div class="title wi-big wi-swoon-t" data-touch="hearts">Someone was down bad this year.</div>${goes}`)
    case 'shock': return wrap('shock', `<div class="wi-set"><span>The book: *one twist*</span><span>You:</span></div><div class="title wi-punch wi-what">WHAT.</div>${goes}`)
    case 'rant': return wrap('rant', `<div class="title wi-big wi-redact">Our lawyers asked us to <button type="button" class="wi-bar" data-touch="redact">blur</button> this one. We <button type="button" class="wi-bar" data-touch="redact">didn’t</button>.</div>${goes}`)
    case 'loud': return wrap('loud', `<div class="title wi-loud" data-touch="volume">INDOOR VOICE, PLEASE.</div><div class="title wi-thanks">thank you.</div>${goes}`)
    case 'brief': return wrap('brief', `<div class="wi-type"><span>Short.</span> <span>Sharp.</span> <span>Iconic.</span></div>${goes}`)
    case 'hottake': return wrap('hot', `<div class="wi-steam" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="wi-hot-q" style="${handVars(undefined)}" data-hand="kalam">It’s not you, it’s the book.</div><div class="wi-by">— you, gently</div>${goes}`)
  }
}

/* ── which interlude comes before which page ─────────────────── */

function body(ref: LeafRef, s: YearStats, who: Reader): string | null {
  const B = s.books.length
  switch (ref.id) {
    case 'open': return loading(s, who)
    case 'pages': {
      const P = s.pages
      const lo = P < 300 ? Math.max(1, Math.round(P / 2)) : round(P * 0.55)
      const hi = P < 300 ? P * 2 : round(P * 1.7)
      return quiz('How many pages did you read this year?', shuffle(n(P), [n(lo), n(hi)], `${P}`), 'You knew. Of course you knew.', 'Not even close. Look.')
    }
    case 'best': return tierList(s) ?? (s.best ? coverQuiz(s) : null) ?? beats(B > 1 ? `${n(B)} books. One of them won.` : 'One book. And what a book.')
    case 'rhythm': {
      const m = s.busiest!
      return notifs([
        `You finished ${plural(m.n, 'book')} in ${MONTH_LONG[m.month]}.`,
        m.n >= 6 ? 'Are you okay?' : 'Nice. Keep going.',
        m.n >= 6 ? 'Have you seen the sun this month?' : 'Your reading streak misses you.',
      ])
    }
    case 'awards': return wrap('drum', `
      <div class="wi-drum" data-touch="hold">
        <svg class="wi-ring" viewBox="0 0 100 100" aria-hidden="true"><circle class="wi-ring-bg" cx="50" cy="50" r="46"/><circle class="wi-ring-fg" cx="50" cy="50" r="46" pathLength="1"/></svg>
        ${sticker('winner', 'Winner', 230, 'wi-drum-st')}
      </div>
      ${line('The judges have read every word you wrote.', 'wi-drum-t')}
      <div class="lbl wi-hold-l">Press and hold for the drumroll</div>`)
    case 'award': return awardBeat(ref.award!.id, ref.award!.title)
    case 'writer': {
      const w = n(s.words)
      return s.hours && s.hours.peak >= 21
        ? chat([[0, 'are you asleep?'], [1, 'no'], [0, `it’s ${s.hours.peak === 23 ? 'nearly midnight' : 'late'}??`], [1, 'writing a review'], [0, 'how long is it'], [1, `${w} words this year`]], 'Mum')
        : chat([[0, 'how was the book?'], [1, 'I have thoughts'], [0, 'how many thoughts'], [1, `${w} words of them`]], 'Bestie')
    }
    case 'people': {
      if (!s.topAuthor) return beats('One more in the series. Then another. Then another.')
      const others = [...new Set(s.books.map((b) => b.author))].filter((a) => a !== s.topAuthor!.name)
      if (others.length < 2) return beats(`Tell me you love ${s.topAuthor.name} without telling me.`)
      const pick = (k: number) => others[(hash(s.topAuthor!.name) + k * 7) % others.length]
      const b = pick(0), c = pick(1) === b ? others.find((x) => x !== b)! : pick(1)
      return quiz('Who did you read the most?', shuffle(s.topAuthor.name, [b, c], s.topAuthor.name), 'Not even a secret.', 'Really? Look again.')
    }
    case 'hopes': return receipt(s)
    case 'dnf': return null
    case 'close': return starterPack(s, who)
  }
}

export function renderInterlude(ref: LeafRef, s: YearStats, i: number, total: number, who: Reader): string | null {
  const html = body(ref, s, who)
  if (!html) return null
  const ground = ref.award ? AWARD_GROUND[ref.award.id] : GROUND[ref.id] || 'card--coal'
  return shell(`${ground} wa--interlude`, s, i, total, html)
}
