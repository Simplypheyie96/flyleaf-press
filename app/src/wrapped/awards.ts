import type { Review } from '../types'
import { paragraphs } from '../format'

/* THE PRESS AWARDS — the reviews themselves, read for what they feel like.

   There is no server and no model, so a review is judged by the words its
   reader actually wrote: each award has a word list, a review scores one point
   per word it uses from that list, and the quote printed under the award is
   the sentence that scored highest, with the words that won it marked. That
   is the whole rule, and the leaf says so — the reader can see exactly why a
   review won (CLAUDE.md: no hidden conditions).

   Every review wins at most once, so one long, emotional review cannot sweep
   the night; the strongest claim on each award is settled first. An award
   nobody earns (fewer than two hits) is simply not given. */

export type AwardId = 'pretty' | 'sad' | 'funny' | 'swoon' | 'shock' | 'rant' | 'loud' | 'brief' | 'hottake'

export interface Award {
  id: AwardId
  title: string
  /** the word on the die-cut sticker */
  sticker: string
  /** how it was judged, said on the leaf */
  rule: string
  b: Review
  /** quote as HTML, trigger words wrapped in <mark> */
  quote: string
  /** the words that won it, as written */
  by: string[]
  /** how many of them it won on (0 for the two prizes that are not word lists) */
  score: number
}

/* Whole words and phrases only, never open-ended prefixes: a stem like "cry"
   also catches "crystal", "comic" catches every graphic novel, and "plot"
   is in half of all reviews. Longest first, so "laughing" wins over "laugh".
   An apostrophe matches either the straight or the curly one. */
const W = (xs: string[]) =>
  new RegExp(
    `(?<![\\p{L}'’])(?:${[...xs].sort((a, b) => b.length - a.length)
      .map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]").replace(/ /g, '[\\s-]+'))
      .join('|')})(?![\\p{L}'’])`,
    'giu')

const LEX: Record<'pretty' | 'sad' | 'funny' | 'swoon' | 'shock' | 'rant', RegExp> = {
  pretty: W(['beautiful', 'beautifully', 'gorgeous', 'gorgeously', 'lyrical', 'lyrically', 'luminous', 'lush',
    'exquisite', 'exquisitely', 'stunning', 'stunningly', 'poetic', 'poetry', 'tender', 'tenderly', 'tenderness',
    'delicate', 'delicately', 'glowing', 'sublime', 'haunting', 'hauntingly', 'lovely', 'elegant', 'elegantly',
    'radiant', 'shimmering', 'prose', 'imagery', 'melodic', 'musical', 'graceful', 'gracefully', 'atmospheric',
    'vivid', 'vividly', 'dreamy', 'dreamlike', 'breathtaking', 'enchanting', 'evocative', 'sumptuous']),
  sad: W(['cried', 'cry', 'crying', 'cries', 'tears', 'teary', 'wept', 'weep', 'weeping', 'sob', 'sobbed', 'sobbing',
    'grief', 'grieve', 'grieving', 'grieved', 'heartbreak', 'heartbreaking', 'heartbreakingly', 'heartbroken',
    'devastating', 'devastated', 'devastation', 'gutted', 'gutting', 'ache', 'ached', 'aches', 'aching', 'achingly',
    'mourn', 'mourning', 'loss', 'lonely', 'loneliness', 'sad', 'sadness', 'saddest', 'sorrow', 'wrecked',
    'shattered', 'shattering', 'bleak', 'melancholy', 'melancholic', 'tragic', 'tragedy', 'bereft', 'broke me',
    'ruined me', 'broke my heart']),
  funny: W(['laughed', 'laugh', 'laughing', 'laughs', 'funny', 'funnier', 'funniest', 'hilarious', 'hilariously',
    'lol', 'lmao', 'haha', 'hahaha', 'snorted', 'cackled', 'cackling', 'giggled', 'giggling', 'joke', 'jokes',
    'absurd', 'ridiculous', 'witty', 'comedy', 'comedic', 'banter', 'chuckled', 'chuckle', 'deadpan', 'snarky',
    'humor', 'humour', 'humorous', 'silly', 'wry', 'wryly', 'sarcastic', 'sarcasm', 'out loud']),
  swoon: W(['swoon', 'swoony', 'swooned', 'swooning', 'romance', 'romantic', 'kiss', 'kissed', 'kissing', 'crush',
    'pining', 'pined', 'yearn', 'yearning', 'yearned', 'slow burn', 'chemistry', 'butterflies', 'smitten', 'flirt',
    'flirting', 'flirty', 'love story', 'longing', 'lovers', 'in love', 'heart eyes', 'fell in love']),
  shock: W(['twist', 'twists', 'twisty', 'gasp', 'gasped', 'shocked', 'shocking', 'jaw dropped', 'jaw dropping',
    "didn't see", 'did not see', 'stunned', 'wild', 'unhinged', 'mind blown', 'mind blowing', 'reveal', 'betrayal',
    'betrayed', 'cliffhanger', 'omg', 'wtf', 'unexpected', 'blindsided', 'floored', 'unpredictable']),
  rant: W(['hate', 'hated', 'hating', 'furious', 'annoyed', 'annoying', 'infuriating', 'infuriated', 'angry', 'rage',
    'frustrating', 'frustrated', 'ugh', 'worst', 'insufferable', 'boring', 'bored', 'slog', 'dnf', 'dnfed',
    'disappointing', 'disappointed', 'disappointment', 'overrated', 'tedious', 'cringe', 'cringey', 'cringy',
    'pointless', 'dragged', 'irritating', 'irritated']),
}

const TITLES: Record<AwardId, [string, string, string]> = {
  pretty: ['Prettiest review', 'Pretty', 'The most words for how lovely it was.'],
  sad: ['Saddest review', 'Sob', 'The most words for crying, grief and aching.'],
  funny: ['Funniest review', 'Ha ha', 'The most words for laughing out loud.'],
  swoon: ['Most swoony review', 'Swoon', 'The most words for pining and kissing.'],
  shock: ['Most shocked review', 'Gasp', 'The most words for twists and jaw drops.'],
  rant: ['Best rant', 'Rant', 'The most words for being thoroughly annoyed.'],
  loud: ['Loudest review', 'Loud!', 'The most exclamation marks and capitals.'],
  brief: ['Said it shortest', 'Brief', 'The fewest words, and still a review.'],
  hottake: ['The one that didn’t land', 'Meh', 'Your lowest rating of the year.'],
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const sentences = (body: string) =>
  paragraphs(body).flatMap((p) => p.split(/(?<=[.!?…])\s+(?=[A-Z“"'(])/)).map((s) => s.trim()).filter(Boolean)
const count = (re: RegExp, s: string) => (s.match(re) ?? []).length
/* exclamation marks, and shouted words of four letters or more — three would
   count every TBR, DNF and BBC as shouting */
const SHOUT = /\b[A-Z]{4,}\b/g
const loudness = (s: string) => count(/!/g, s) + count(SHOUT, s) * 1.5
const wordsOf = (s: string) => s.split(/\s+/).filter(Boolean).length

/* The sentence that best carries the award, trimmed to about 30 words around
   its first trigger, with every trigger marked. */
function pull(body: string, re: RegExp | null, score: (s: string) => number): { quote: string; by: string[] } {
  const all = sentences(body)
  if (!all.length) return { quote: '', by: [] }
  let best = all[0]
  let top = -1
  for (const s of all) {
    const k = score(s)
    if (k > top || (k === top && s.length < best.length)) { best = s; top = k }
  }
  let words = best.split(/\s+/)
  let pre = '', post = ''
  if (words.length > 32) {
    const first = re ? Math.max(0, words.findIndex((w) => { re.lastIndex = 0; return re.test(w) })) : 0
    const from = Math.max(0, Math.min(first - 8, words.length - 28))
    if (from > 0) pre = '…'
    if (from + 28 < words.length) post = '…'
    words = words.slice(from, from + 28)
  }
  const text = pre + words.join(' ') + post
  const by: string[] = []
  const quote = re
    ? esc(text).replace(re, (m) => { by.push(m.toLowerCase()); return `<mark>${m}</mark>` })
    : esc(text)
  return { quote, by: [...new Set(by)].slice(0, 4) }
}

/* the first n words, with an ellipsis when there were more */
const clip = (body: string, n: number) => {
  const w = body.trim().split(/\s+/)
  return w.slice(0, n).join(' ') + (w.length > n ? '…' : '')
}

export function pressAwards(books: Review[]): Award[] {
  const withText = books.filter((b) => b.body.trim())
  if (withText.length < 2) return []
  type Claim = { id: AwardId; b: Review; score: number }
  const claims: Claim[] = []
  for (const b of withText) {
    for (const id of Object.keys(LEX) as (keyof typeof LEX)[]) {
      let score = count(LEX[id], b.body)
      if (id === 'rant' && score > 0 && b.rating <= 2.5) score += 2
      if (score >= 2) claims.push({ id, b, score })
    }
    const loud = loudness(b.body)
    if (loud >= 4) claims.push({ id: 'loud', b, score: loud })
  }
  /* strongest claim first; each award and each review is settled once */
  claims.sort((x, y) => y.score - x.score)
  const won = new Map<AwardId, Review>()
  const used = new Set<Review>()
  const scores = new Map<AwardId, number>()
  for (const c of claims) {
    if (won.has(c.id) || used.has(c.b)) continue
    won.set(c.id, c.b)
    scores.set(c.id, c.score)
    used.add(c.b)
  }
  /* two that are not word lists: the shortest review and the lowest rating */
  if (withText.length >= 3) {
    const brief = [...withText].filter((b) => !used.has(b)).sort((a, b) => wordsOf(a.body) - wordsOf(b.body))[0]
    if (brief && wordsOf(brief.body) <= 60) { won.set('brief', brief); used.add(brief) }
    const low = [...withText].filter((b) => !used.has(b) && b.rating > 0 && b.rating <= 2.5).sort((a, b) => a.rating - b.rating)[0]
    if (low) { won.set('hottake', low); used.add(low) }
  }

  const ORDER: AwardId[] = ['pretty', 'sad', 'funny', 'swoon', 'shock', 'rant', 'loud', 'brief', 'hottake']
  return ORDER.filter((id) => won.has(id)).map((id) => {
    const b = won.get(id)!
    const re = id in LEX ? LEX[id as keyof typeof LEX] : id === 'hottake' ? LEX.rant : null
    const q = id === 'loud'
      ? pull(b.body, /![!?]*|\b[A-Z]{4,}\b/g, loudness)
      : id === 'brief'
        ? { quote: esc(clip(b.body, 40)), by: [`${wordsOf(b.body)} words`] }
        : pull(b.body, re, (s) => (re ? count(re, s) : 0))
    const [title, sticker, rule] = TITLES[id]
    return { id, title, sticker, rule, b, quote: q.quote, by: id === 'hottake' ? [`${b.rating} stars`, ...q.by.slice(0, 2)] : q.by, score: scores.get(id) ?? 0 }
  })
}

/* ── Your words ─────────────────────────────────────────────── */

const STOP = new Set(`the and that this with was for but not you are have had has his her she him they them their there
then than what when where which who whom why how all any can could would should will just like into from about
over more most much very some such been being were its it's also only even still really because while these those
other each every both again once here out off down onto upon our your yours mine myself itself book books read
reading story novel author chapter chapters page pages character characters thing things something anything nothing
time way made make makes making felt feel feels lot bit did does doing done get got going goes went know knew think
thought though through after before first last well back long little many one two three may might must never ever
said says say see seen own same too i'm don't didn't isn't wasn't can't won't it’s i’m don’t didn’t isn’t wasn’t`.split(/\s+/))

export interface WordsOfYear {
  top: { w: string; n: number }[]
  bangs: number
}

export function wordsOfYear(books: Review[]): WordsOfYear | undefined {
  const names = new Set(books.flatMap((b) => `${b.title} ${b.author} ${b.series ?? ''}`.toLowerCase().split(/[^a-z'’]+/)))
  const m = new Map<string, number>()
  let bangs = 0
  for (const b of books) {
    bangs += count(/!/g, b.body)
    for (const raw of b.body.toLowerCase().split(/[^a-z'’]+/)) {
      const w = raw.replace(/^['’]+|['’]+$/g, '')
      if (w.length < 4 || STOP.has(w) || names.has(w)) continue
      m.set(w, (m.get(w) ?? 0) + 1)
    }
  }
  const top = [...m].map(([w, n]) => ({ w, n })).filter((x) => x.n > 1).sort((a, b) => b.n - a.n).slice(0, 12)
  return top.length >= 3 ? { top, bangs } : undefined
}

/* ── When you write ─────────────────────────────────────────── */

/* The hour a review was first saved. Goodreads rows count everywhere else in a
   Wrapped, but not here: its export carries the day a book was read and never
   the time a review was written, so an imported row's timestamp is the moment
   of the import. The leaf says how many reviews it was drawn from. Rows older
   than the app (seed fixtures carry tiny numbers) are left out too. */
export function writingHours(books: Review[]): { hours: number[]; peak: number; n: number } | undefined {
  const hours = Array.from({ length: 24 }, () => 0)
  let n = 0
  for (const b of books) {
    if (b.source === 'goodreads' || b.createdAt < 1.6e12) continue
    hours[new Date(b.createdAt).getHours()]++
    n++
  }
  if (n < 4) return undefined
  const max = Math.max(...hours)
  return { hours, peak: hours.indexOf(max), n }
}
