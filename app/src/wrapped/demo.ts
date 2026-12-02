/* DEV FIXTURE — loaded only on the dev server, behind ?data=fun on /wrapped.
   Gives the demo shelf review text with some feeling in it, so every Press
   Award has something to find. In memory only; nothing is written to the db.
   Imported dynamically from inside an import.meta.env.DEV branch, like seed.ts. */

import type { Review } from '../types'

const BODIES: { body: string; rating?: number }[] = [
  { body: 'Every sentence is so beautiful I kept stopping to read them twice. The prose is lyrical and luminous without ever showing off, and the imagery of the house, the tides and the statues is gorgeous. A quiet, tender, exquisite little book.' },
  { body: 'I cried on the bus. Then I cried again at home, properly, the ugly sobbing kind. The grief in the last fifty pages is devastating, and the loss of that one character still aches. This book broke me and I am grateful.' },
  { body: 'I laughed out loud so many times my partner asked me to go read in another room. The banter is ridiculous, the narrator is deadpan and witty, and the funeral scene is the funniest thing I read all year. Hilarious, and somehow still kind.' },
  { body: 'The slow burn! The pining! The yearning across a crowded ballroom! I was smitten by chapter three and swooning by chapter ten. The chemistry is unreal and when they finally kiss I had to put the book down and walk around the flat.' },
  { body: 'That twist. I genuinely gasped and my jaw dropped. I did not see the reveal coming at all, and then there is a second betrayal right after it. Wild, unhinged, and the cliffhanger is cruel.' },
  { body: 'Honestly this was a slog. The middle dragged, the main character is insufferable, and the ending was so disappointing I was annoyed for days. Overrated, tedious, and I hate that I finished it.', rating: 1.75 },
  { body: 'OBSESSED!!! I read it in ONE sitting!! The ending!!! Everyone needs to read this RIGHT NOW!' },
  { body: 'Perfect. No notes.' },
  { body: 'It was fine. Some good moments, but mostly it just sat there.', rating: 2.25 },
  { body: 'A gentle, atmospheric book about a lighthouse keeper. Not much happens and that is the point; the writing is soft and precise and I liked spending a week inside it.' },
  { body: 'Smart, sad in places, funny in others. The structure is clever and the last chapter made me sit very still for a while.' },
  { body: 'A solid thriller with one decent twist. I guessed most of it but enjoyed the ride.' },
]

/* evenings and late nights, the way most reviews actually get written */
const HOURS = [22, 23, 21, 22, 0, 23, 20, 22, 9, 23, 22, 21]

export function funShelf(books: Review[], year: string): Review[] {
  let k = 0
  return books.map((b) => {
    if (!b.finished.startsWith(year)) return b
    const f = BODIES[k % BODIES.length]
    const at = new Date(`${b.finished}T00:00:00`)
    at.setHours(HOURS[k % HOURS.length], 10 + (k % 40))
    k++
    return { ...b, body: f.body, rating: f.rating ?? b.rating, createdAt: at.getTime(), source: undefined }
  })
}
