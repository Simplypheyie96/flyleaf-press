/* The rule that decides whether a hopeful has been read: it hides Start on a
   month's list, takes a book out of Reading now and counts in Wrapped. Runs
   before every build so a change to the match cannot quietly strand a book in
   Reading now or block a reread again. */

import 'fake-indexeddb/auto'
import { readFor, sameBook } from '../src/hopefuls'
import type { Hopeful } from '../src/types'

const failures: string[] = []
const at = (day: string) => new Date(`${day}T12:00:00`).getTime()
const book = (title: string, author: string, isbn?: string) => ({ title, author, isbn })
const hope = (o: Partial<Hopeful> = {}): Hopeful =>
  ({ id: 1, month: '2026-12', title: 'Savor the Moment', author: 'Nora Roberts, Angela Dawe', isbn: '9782290027660', createdAt: at('2026-12-10'), ...o }) as Hopeful
const review = (o: object = {}) => ({ title: 'Savor the Moment', author: 'Nora Roberts', isbn: '9782290027660', finished: '2026-12-12', ...o })

const cases: [string, boolean, boolean][] = [
  // the same book
  ['a catalogue padded the author with a narrator', sameBook(book('Savor the Moment', 'Nora Roberts, Angela Dawe'), book('Savor the Moment', 'Nora Roberts')), true],
  ['spacing and case differ', sameBook(book('Bad in Bed', 'Ali Hazelwood'), book('bad  in bed', 'ALI HAZELWOOD')), true],
  ['same ISBN, author typed differently', sameBook(book('Babel', 'R. F. Kuang', '9780063021426'), book('Babel', 'Rebecca Kuang', '9780063021426')), true],
  ['same author, another book', sameBook(book('Bed of Roses', 'Nora Roberts'), book('Vision in White', 'Nora Roberts')), false],
  ['same title, another author', sameBook(book('Home', 'Toni Morrison'), book('Home', 'Marilynne Robinson')), false],
  // read for THIS listing
  ['finished after it was listed', readFor(hope(), review()), true],
  ['finished earlier in the list month, before it was added', readFor(hope(), review({ finished: '2026-12-02' })), true],
  ['listed in November for December, finished in November', readFor(hope({ createdAt: at('2026-11-25') }), review({ finished: '2026-11-28' })), true],
  ['reread: the only review is from June', readFor(hope(), review({ finished: '2026-06-01' })), false],
  ['a review with no finish date', readFor(hope(), review({ finished: '' })), false],
  ['carried over from October, read in November', readFor(hope({ month: '2026-12', createdAt: at('2026-10-03') }), review({ finished: '2026-11-15' })), true],
  ['demo row with an order index for createdAt, old review', readFor(hope({ createdAt: 3 }), review({ finished: '2026-06-01' })), false],
  ['another book entirely', readFor(hope(), review({ title: 'Bed of Roses', isbn: '9781594133640' })), false],
  // a book in hand counts from the day it was started
  ['in hand: started on the 7th, finished on the 12th', readFor(hope({ startedAt: at('2026-12-07') }), review()), true],
  ['in hand: started and finished the same day', readFor(hope({ startedAt: at('2026-12-12') }), review({ finished: '2026-12-12' })), true],
  ['in hand: started in November for December, finished in December', readFor(hope({ createdAt: at('2026-11-29'), startedAt: at('2026-11-29') }), review({ finished: '2026-12-07' })), true],
  ['reread in the same month: reviewed on the 5th, started again on the 12th', readFor(hope({ startedAt: at('2026-12-12') }), review({ finished: '2026-12-05' })), false],
  ['in hand: logged after starting with an earlier finish date', readFor(hope({ startedAt: new Date('2026-12-22T10:00:00').getTime() }), review({ finished: '2026-12-21', createdAt: new Date('2026-12-22T18:00:00').getTime() })), true],
  ['restarted the same day: the review was written before the restart', readFor(hope({ startedAt: new Date('2026-12-22T12:00:00').getTime() }), review({ finished: '2026-12-22', createdAt: new Date('2026-12-22T09:00:00').getTime() })), false],
  ['in hand: a Goodreads import of an old read, imported after starting', readFor(hope({ startedAt: at('2026-12-07') }), review({ finished: '2026-06-01', source: 'goodreads', createdAt: at('2026-12-10') })), false],
  ['in hand: a Goodreads import finished after starting', readFor(hope({ startedAt: at('2026-12-07') }), review({ finished: '2026-12-09', source: 'goodreads', createdAt: at('2026-12-10') })), true],
  ['demo row with an order index for startedAt falls back to the list rule', readFor(hope({ createdAt: 3, startedAt: 4 }), review({ finished: '2026-12-02' })), true],
]
for (const [name, got, want] of cases) if (got !== want) failures.push(`${name}: got ${got}, want ${want}`)

if (failures.length) {
  console.error(`Hopefuls check failed:\n${failures.map((f) => `  • ${f}`).join('\n')}`)
  process.exit(1)
}
console.log(`Hopefuls check passed: ${cases.length} matching cases.`)
