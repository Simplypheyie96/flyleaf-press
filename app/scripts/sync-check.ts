/* The guard that keeps sync from quietly leaving a kind of row behind again.

   Hopefuls shipped in their own table and never synced, because nothing
   forced the question. This runs before every build, so a deploy cannot go out
   with a table, a field, an edit or a deletion that does not survive the trip
   between two devices. It drives the real export and merge against an
   in-memory IndexedDB — two devices are played by wiping between them. */

import 'fake-indexeddb/auto'
import { SETTINGS_DEFAULTS, db } from '../src/db'
import { NOT_ROWS, SYNCED, deleteEverything, dropHopeful, exportForCloud, exportLibrary, fingerprint, hopefulPrint, mergeLibrary } from '../src/sync/backup'
import type { Hopeful, Review } from '../src/types'

type Synced = (typeof SYNCED)[number]

/* One full row per synced table, every optional field filled, so a field the
   export or merge drops shows up as a difference. A new table fails below
   until it has one here. */
const FIXTURES: Record<Synced, () => Record<string, unknown>> = {
  reviews: (): Review => ({
    no: 1, title: 'Piranesi', author: 'Susanna Clarke', series: 'S', seriesNo: '1',
    started: '2026-01-01', finished: '2026-01-09', formats: ['Physical'], rating: 4.5,
    cover: 'data:image/png;base64,AAAA', covers: ['https://x/c.jpg'], isbn: '9781635575637',
    pages: 272, tags: ['fantasy'], body: 'A house of tides.', plates: [{ image: 'data:image/jpeg;base64,AQID', caption: 'Tide' }], style: 'archive',
    hand: 'shantell' as Review['hand'], source: 'goodreads', createdAt: 1000, editedAt: 2000,
  }),
  hopefuls: (): Hopeful => ({
    month: '2026-10', title: 'Circe', author: 'Madeline Miller', series: 'S', isbn: '9780316556347',
    cover: 'data:image/png;base64,AAAA', covers: ['https://x/c.jpg'], pages: 393, startedAt: 1500, createdAt: 1000, editedAt: 2000,
  }),
}

const failures: string[] = []
const fail = (msg: string) => failures.push(msg)
const strip = ({ id: _i, no: _n, ...rest }: Record<string, unknown>) => rest
const wipe = () => Promise.all(db.tables.map((t) => t.clear()))
const asText = async () => JSON.stringify(await exportLibrary())

/* 1. Every table is accounted for. */
const known = new Set<string>([...SYNCED, ...NOT_ROWS])
for (const t of db.tables) {
  if (!known.has(t.name)) {
    fail(`Table "${t.name}" is not synced. Add it to SYNCED in src/sync/backup.ts, export and merge it there, and give it a fixture in scripts/sync-check.ts — or list it in NOT_ROWS with the reason it stays on one device.`)
  }
}
for (const name of SYNCED) {
  const schema = db.table(name).schema
  for (const index of ['createdAt', 'editedAt']) {
    if (!schema.indexes.some((i) => i.name === index)) {
      fail(`Table "${name}" needs an index on ${index}: sync uses it to notice changes.`)
    }
  }
}

/* 2. Every row, with every field, arrives on the other device. */
await wipe()
for (const name of SYNCED) await db.table(name).add(FIXTURES[name]())
const phone = await asText()
await wipe()
await mergeLibrary(phone)
for (const name of SYNCED) {
  const rows = await db.table(name).toArray()
  if (rows.length !== 1) {
    fail(`"${name}" did not arrive on the other device (${rows.length} rows after merge).`)
    continue
  }
  const want = strip(FIXTURES[name]())
  const got = strip(rows[0])
  for (const key of Object.keys(want)) {
    if (JSON.stringify(got[key]) !== JSON.stringify(want[key])) fail(`"${name}.${key}" was lost on the way across.`)
  }
}

/* 3. Merging twice adds nothing. */
await mergeLibrary(phone)
for (const name of SYNCED) {
  const n = await db.table(name).count()
  if (n !== 1) fail(`Merging "${name}" twice made ${n} rows — the merge is not idempotent.`)
}

/* 4. A newer edit wins on the other device. */
await wipe()
await mergeLibrary(phone)
await db.reviews.toCollection().modify({ body: 'edited', editedAt: 9000 })
await db.hopefuls.toCollection().modify({ cover: 'data:edited', editedAt: 9000 })
const edited = await asText()
await wipe()
await mergeLibrary(phone)
await mergeLibrary(edited)
if ((await db.reviews.toArray())[0]?.body !== 'edited') fail('An edited review did not reach the other device.')
if ((await db.hopefuls.toArray())[0]?.cover !== 'data:edited') fail('An edited hopeful did not reach the other device.')

/* 4b. A cleared field is an edit too. JSON drops an undefined key on the way,
   so the newer copy arrives WITHOUT the field: Stop reading (startedAt), a
   removed start date or series must clear on the other device, not survive
   from its older copy. Clears through Dexie the way the app does. The review's
   local number must stay. */
await wipe()
await mergeLibrary(phone)
await db.hopefuls.toCollection().modify((h: Hopeful) => { delete h.startedAt; h.editedAt = 9000 })
await db.reviews.toCollection().modify((r: Review) => { delete r.started; delete r.series; r.editedAt = 9000 })
const cleared = await asText()
await wipe()
await mergeLibrary(phone)
const noBefore = (await db.reviews.toArray())[0]?.no
await mergeLibrary(cleared)
{
  const h = (await db.hopefuls.toArray())[0]
  const r = (await db.reviews.toArray())[0]
  if (h?.startedAt !== undefined) fail('Stop reading on one device left the book in Reading now on the other.')
  if (r?.started !== undefined || r?.series !== undefined) fail('A field cleared on a review came back from the other device.')
  if (r?.no !== noBefore || r?.no == null) fail('Merging a newer review changed or dropped its local number.')
  if (h?.title !== 'Circe' || r?.title !== 'Piranesi') fail('Clearing a field took the rest of the row with it.')
}

/* 4c. Deleted, then written again: the other device still holds the old copy.
   The newer copy beats the headstone, so it must arrive — and must not be
   deleted by the same merge that brought it (the headstone pass once read
   the row as it was before the update). Both tables. */
await wipe()
await mergeLibrary(phone)
const rewritten = JSON.parse(phone) as { reviews: Review[]; hopefuls: Hopeful[]; graves: { key: string; at: number }[] }
rewritten.reviews = rewritten.reviews.map((r) => ({ ...r, body: 'written again', editedAt: 9000 }))
rewritten.hopefuls = rewritten.hopefuls.map((h) => ({ ...h, startedAt: 8500, editedAt: 9000 }))
{
  const [r] = await db.reviews.toArray()
  const [h] = await db.hopefuls.toArray()
  rewritten.graves = [{ key: fingerprint(r), at: 5000 }, { key: hopefulPrint(h), at: 5000 }]
}
const back = await mergeLibrary(JSON.stringify(rewritten))
{
  const rs = await db.reviews.toArray()
  const hs = await db.hopefuls.toArray()
  if (rs.length !== 1 || rs[0].body !== 'written again') fail(`A review deleted and written again was lost on the other device (${rs.length} rows, removed ${back.removed}).`)
  if (hs.length !== 1 || hs[0].startedAt !== 8500) fail(`A hopeful removed and added again was lost on the other device (${hs.length} rows).`)
}

/* 4d. The same row twice in one file (a device that already held a duplicate)
   lands once, and the newer of the two wins. */
await wipe()
{
  const twice = JSON.parse(phone) as { reviews: Review[]; hopefuls: Hopeful[] }
  twice.reviews = [twice.reviews[0], { ...twice.reviews[0], body: 'later', editedAt: 9000 }]
  twice.hopefuls = [twice.hopefuls[0], { ...twice.hopefuls[0], pages: 999, editedAt: 9000 }]
  await mergeLibrary(JSON.stringify(twice))
  const rs = await db.reviews.toArray()
  const hs = await db.hopefuls.toArray()
  if (rs.length !== 1 || rs[0].body !== 'later') fail(`A review listed twice in one file landed as ${rs.length} rows, or the older copy won.`)
  if (hs.length !== 1 || hs[0].pages !== 999) fail(`A hopeful listed twice in one file landed as ${hs.length} rows, or the older copy won.`)
}

/* 4e. A newer copy from an old or hand-made file that lacks a required field
   (body, formats, plates) clears optional fields it no longer carries, but never
   leaves a review with no body or no formats. */
await wipe()
await mergeLibrary(phone)
{
  const thin = JSON.parse(phone) as { reviews: Record<string, unknown>[] }
  const { body: _b, formats: _f, plates: _p, series: _s, ...rest } = thin.reviews[0]
  thin.reviews = [{ ...rest, editedAt: 9000 }]
  await mergeLibrary(JSON.stringify(thin))
  const [r] = await db.reviews.toArray()
  if (!r?.body || !Array.isArray(r.formats) || !Array.isArray(r.plates)) fail('A newer copy missing required fields left a review with no body, formats or plates.')
  if (r?.series !== undefined) fail('A newer copy that dropped an optional field (series) did not clear it.')
}

/* 4f. A newer copy that merely lacks a cover (its download failed on that
   device) keeps this device's cover and cover list: only fields the app lets a
   reader clear on purpose travel as clears. Both tables. */
await wipe()
await mergeLibrary(phone)
{
  const bare = JSON.parse(phone) as { reviews: Record<string, unknown>[]; hopefuls: Record<string, unknown>[] }
  bare.reviews = bare.reviews.map(({ cover: _c, covers: _l, isbn: _i, ...r }) => ({ ...r, editedAt: 9000 }))
  bare.hopefuls = bare.hopefuls.map(({ cover: _c, covers: _l, isbn: _i, ...h }) => ({ ...h, editedAt: 9000 }))
  await mergeLibrary(JSON.stringify(bare))
  const [r] = await db.reviews.toArray()
  const [h] = await db.hopefuls.toArray()
  if (!r?.cover || !r.covers?.length || !r.isbn) fail('A newer review copy with no cover wiped the cover, cover list or ISBN here.')
  if (!h?.cover || !h.covers?.length || !h.isbn) fail('A newer hopeful copy with no cover wiped the cover, cover list or ISBN here.')
  if (r?.editedAt !== 9000) fail('The newer review copy did not win.')
}

/* 5. A deletion reaches the other device, and a stale copy cannot undo it.
   Goes through deleteEverything — the path Delete everything takes — so a synced
   table it forgets fails here, and so does a preference it leaves behind. */
await wipe()
await mergeLibrary(phone)
await deleteEverything()
const deleted = await asText()
await wipe()
await mergeLibrary(phone)
await mergeLibrary(deleted)
for (const name of SYNCED) {
  const n = await db.table(name).count()
  if (n !== 0) fail(`A "${name}" row deleted on one device survived on the other.`)
}
await db.settings.put({ ...SETTINGS_DEFAULTS, name: 'Reader', face: 'f1', onboarded: true, theme: 'dark' })
await deleteEverything()
if (JSON.stringify(await db.settings.get(1)) !== JSON.stringify(SETTINGS_DEFAULTS))
  fail('Delete everything left a setting, the name or the face behind.')

/* 6. The account copy carries covers and plates by reference, never inline,
   and they come back whole on the other device. Run through exportForCloud
   and a merge fed from the media it handed over — the same pair sync.ts uses
   with the Worker in between. */
await wipe()
for (const name of SYNCED) await db.table(name).add(FIXTURES[name]())
const cloud = await exportForCloud()
const doc = await cloud.blob.text()
if (doc.includes('data:image')) fail('An image went into the account copy inline instead of by reference — it would push the copy past what one sync carries.')
if (cloud.media.size !== 2) fail(`The account copy handed over ${cloud.media.size} images; expected 2 (the cover, shared by both rows, and the plate).`)
await wipe()
await mergeLibrary(doc, {
  media: async (hash) => {
    const blob = cloud.media.get(hash)
    if (!blob) throw new Error(`missing ${hash}`)
    return blob
  },
})
for (const name of SYNCED) {
  const row = (await db.table(name).toArray())[0] as (Review & Hopeful) | undefined
  const want = FIXTURES[name]() as Review & Hopeful
  if (row?.cover !== want.cover) fail(`A "${name}" cover did not come back whole through the account.`)
  if (name === 'reviews' && row?.plates?.[0]?.image !== want.plates[0].image) fail('A plate image did not come back whole through the account.')
}

/* 7. Covers download before anything is written. A reader who edits or deletes
   while they come down keeps that edit and that deletion: the merge must look
   at the rows as they are once the covers are in, not as they were when it
   started. */
await wipe()
for (const name of SYNCED) await db.table(name).add({ ...FIXTURES[name](), body: 'from the other device', editedAt: 9000 })
const later = await exportForCloud()
const laterDoc = await later.blob.text()
await wipe()
for (const name of SYNCED) await db.table(name).add(FIXTURES[name]())
let interrupted = false
await mergeLibrary(laterDoc, {
  media: async (hash) => {
    if (!interrupted) {
      interrupted = true
      await db.reviews.toCollection().modify({ body: 'edited here meanwhile', editedAt: Date.now() })
      await dropHopeful((await db.hopefuls.toArray())[0])
    }
    return later.media.get(hash)!
  },
})
if ((await db.reviews.toArray())[0]?.body !== 'edited here meanwhile') fail('An edit made while covers were downloading was overwritten by the merge.')
if ((await db.hopefuls.count()) !== 0) fail('A hopeful removed while covers were downloading came back.')

/* 8. A row this device held a newer copy of when the merge started, but lost
   while covers came down (removed without a headstone), is fetched and
   written in the same sync — not skipped until the other device writes again. */
await wipe()
{
  const other = FIXTURES.reviews() as Review
  await db.reviews.add({ ...other, title: 'Second Book', editedAt: 9000 })
  await db.reviews.add({ ...other, editedAt: 9000 })
  const remote = await exportForCloud()
  const remoteDoc = await remote.blob.text()
  await wipe()
  await db.reviews.add({ ...other, body: 'newer here', editedAt: 10000 })
  let once = false
  await mergeLibrary(remoteDoc, {
    media: async (hash) => {
      if (!once) {
        once = true
        await db.reviews.where('title').equals('Piranesi').delete()
      }
      return remote.media.get(hash)!
    },
  })
  const rows = await db.reviews.toArray()
  const piranesi = rows.find((r) => r.title === 'Piranesi')
  if (!piranesi) fail('A row lost locally while covers came down was skipped instead of fetched in the same sync.')
  else if (piranesi.cover !== other.cover) fail('A row fetched on the second pass came back without its cover.')
}

if (failures.length) {
  console.error(`Sync check failed:\n${failures.map((f) => `  • ${f}`).join('\n')}`)
  process.exit(1)
}
console.log(`Sync check passed: ${SYNCED.join(', ')} travel whole, edits, deletions and covers included.`)
