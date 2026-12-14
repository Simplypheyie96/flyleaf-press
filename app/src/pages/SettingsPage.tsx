import { useEffect, useRef, useState } from 'react'
import { GoodreadsSheet } from '../components/GoodreadsSheet'
import { backfillCovers, type Progress } from '../import/covers'
import { backfillTags, stopTagSweep, tagSweep, watchTagSweep } from '../import/tags'
import { FROM_YEAR } from '../import/goodreads'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import type { Settings, SkinChoice, ThemeChoice } from '../types'
import { Face, FacePicker } from '../components/Face'
import { Mark } from '../components/Mark'
import { Confirm } from '../components/Confirm'
import { ChoiceSheet } from '../components/ChoiceSheet'
import { printLibraryPdf } from '../share/export'
import { bury, deleteEverything, exportLibrary, mergeLibrary } from '../sync/backup'
import { SyncPanel } from '../components/SyncPanel'
import { clearAccount } from '../sync/sync'
import { useInstall, promptInstall, checkForUpdate } from '../pwa'
import { BRAND, shareFiles, storeApp } from '../native'
import { useUnlocked } from '../unlock'
import { UnlockSheet } from '../components/UnlockSheet'
import { Link } from 'react-router-dom'
import { wrapOpen } from '../wrapped/season'

const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
]

/* swatch colours mirror each skin's light tokens in index.css */
const SKINS: { id: SkinChoice; label: string; paper: string; ink: string }[] = [
  { id: 'paper', label: 'Paper', paper: '#F6F5F2', ink: '#141312' },
  { id: 'dawn', label: 'Dawn', paper: '#F9F2EE', ink: '#2B2238' },
  { id: 'herb', label: 'Herbarium', paper: '#F2F5EF', ink: '#1D2B21' },
  { id: 'orbit', label: 'Orbit', paper: '#F4F5F8', ink: '#16213D' },
  { id: 'frame', label: 'Frame', paper: '#F4F4F9', ink: '#232C7A' },
]

/* Settings — personalization and the housekeeping. PDF export lives HERE,
   as a toggle: sharing itself is always images. */
export function SettingsPage({ settings }: { settings: Settings }) {
  const [msg, setMsg] = useState('')
  const [confirming, setConfirming] = useState<'demo' | 'clear' | 'goodreads' | null>(null)
  /* Export and Import both ask for a format first — the two do different
     things with it, so neither assumes JSON on the user's behalf */
  const [choosing, setChoosing] = useState<'export' | 'import' | null>(null)
  const [facesOpen, setFacesOpen] = useState(false)
  const install = useInstall()
  const [checking, setChecking] = useState(false)
  const [updateMsg, setUpdateMsg] = useState('')
  const unlocked = useUnlocked()
  const [unlocking, setUnlocking] = useState(false)
  const importRef = useRef<HTMLInputElement>(null)
  const grRef = useRef<HTMLInputElement>(null)
  const [grFile, setGrFile] = useState<File | null>(null)
  /* the cover sweep, runnable from here as well as from inside the Goodreads
     import — a sweep that got rate-limited or interrupted there had no way to
     be run again, which is how a shelf ends up with "so many books without
     covers" and no button anywhere to fix it */
  const [cov, setCov] = useState<Progress | null>(null)
  const [covMsg, setCovMsg] = useState('')
  const covAbort = useRef<AbortController | null>(null)
  const sweeping = cov !== null && cov.done < cov.total
  /* the tag sweep — the same shape, and deliberately not the same run: both
     spend the catalogues' allowance, so each refuses while the other is out */
  const [tgSweep, setTgSweep] = useState(tagSweep)
  useEffect(() => watchTagSweep(setTgSweep), [])
  const tg = tgSweep.progress
  const tgMsg = tgSweep.result
  const tagging = tg !== null
  /* Live, because the row below is allowed to refuse. A button that offers to
     delete a library which does not exist, warns about consequences that
     cannot happen, and then reports success, is indistinguishable from a
     broken button — which is precisely how it was read. */
  const count = useLiveQuery(() => db.reviews.count(), [], -1)
  const hopes = useLiveQuery(() => db.hopefuls.count(), [], -1)
  /* live for the same reason: the row below counts what it is about to look
     up, and refuses when there is nothing */
  const coverless = useLiveQuery(() => db.reviews.filter((r) => !r.cover).count(), [], -1)
  const untagged = useLiveQuery(() => db.reviews.filter((r) => !r.tags?.length).count(), [], -1)
  /* rows the Goodreads import ADDED — its undo works on exactly these, so the
     row below only exists while there is an import to remove */
  const grCount = useLiveQuery(() => db.reviews.filter((r) => r.source === 'goodreads').count(), [], 0)
  /* every year with a finished book, newest first, and how many — read off the
     finished index, so no review body is loaded to draw this list */
  const wrapYears = useLiveQuery(async () => {
    /* a year of only books you didn't finish has no Wrapped to open */
    const keys = (await db.reviews.toArray()).filter((r) => !r.dnf).map((r) => r.finished)
    const m = new Map<string, number>()
    /* past years, and this one from 20 December (src/wrapped/season.ts); a
       finish date past this year is a typo, not a year to look back on */
    const today = new Date()
    for (const k of keys) if (/^\d{4}/.test(k) && wrapOpen(Number(k.slice(0, 4)), today)) m.set(k.slice(0, 4), (m.get(k.slice(0, 4)) ?? 0) + 1)
    return [...m].sort((a, b) => b[0].localeCompare(a[0]))
  }, [], [] as [string, number][])
  const some = count > 0 || hopes > 0
  /* two forms, because "all 1 review" is not English: the plain count for the
     result line, and a phrase that reads on a button and in a question */
  const nReviews = `${count} review${count === 1 ? '' : 's'}`
  const allOfThem = count === 1 ? 'the one review' : `all ${count} reviews`
  /* Delete everything means everything: hopefuls go with the reviews, and
     the name, face and preferences after them */
  const nHopes = `${hopes} hopeful${hopes === 1 ? '' : 's'}`
  const both = (a: string, b: string) => [count > 0 && a, hopes > 0 && b].filter(Boolean).join(' and ')
  const everything = both(allOfThem, hopes === 1 ? 'the one hopeful' : `all ${hopes} hopefuls`)

  const put = (patch: Partial<Settings>) => db.settings.put({ ...settings, ...patch })

  /* Export and import go through the same document sync writes — one format
     and one merge, so a library restored from a downloaded file and one that
     arrives from another device cannot drift apart. */
  const exportJson = async () => {
    const data = await exportLibrary()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    if (storeApp) {
      const name = 'bookprint-library.json'
      if (await shareFiles([new File([blob], name, { type: 'application/json' })], name))
        setMsg(`Exported ${data.reviews.length} review${data.reviews.length === 1 ? '' : 's'}.`)
      return
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'flyleaf-press-library.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    setMsg(`Exported ${data.reviews.length} review${data.reviews.length === 1 ? '' : 's'}.`)
  }

  const importJson = async (file: File) => {
    try {
      const { added, updated, removed } = await mergeLibrary(await file.text())
      const parts = [
        `${added} added`,
        updated ? `${updated} updated` : '',
        removed ? `${removed} removed` : '',
      ].filter(Boolean)
      setMsg(`Imported — ${parts.join(', ')}.`)
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'That file could not be read.')
    }
  }

  const exportPdf = async () => {
    const rows = await db.reviews.toArray()
    printLibraryPdf(rows)
    setMsg(storeApp
      ? `Making a PDF of ${rows.length} review${rows.length === 1 ? '' : 's'} — the share sheet opens when it's ready.`
      : `${rows.length} review${rows.length === 1 ? '' : 's'} sent to the print dialog — choose “Save as PDF” there.`)
  }

  /* destructive actions confirm in-app — window.confirm() is unreliable in
     installed PWAs, where it can silently return false */
  /* Dev-only, and dynamically imported so the fixture is not in the production
     graph at all. A shipped app has real users; a button that replaces their
     shelf with a stranger's fourteen books has no business next to it. */
  const resetDemo = async () => {
    setConfirming(null)
    await db.reviews.clear()
    await db.hopefuls.clear()
    const { seedIfEmpty } = await import('../seed')
    await seedIfEmpty()
    setMsg('Demo library loaded.')
  }

  /* The worker updates on its own when the app is reopened, so this is not
     how updates arrive — it is how you find out whether one is waiting
     without closing the app and coming back. If one is, it claims the page
     and reloads within moments, which is why the "updating" branch says so
     rather than pretending the work is finished. */
  const runUpdateCheck = async () => {
    setChecking(true)
    setUpdateMsg('')
    const result = await checkForUpdate()
    setChecking(false)
    setUpdateMsg(
      result === 'updating' ? 'A newer version is downloading — the app will reload itself in a moment.'
      : result === 'current' ? `You’re on the latest build — ${__APP_VERSION__} · ${__APP_COMMIT__}.`
      : 'Updates need the installed app or a normal page load — this copy is running without a service worker.',
    )
  }

  const clearAll = async () => {
    setConfirming(null)
    const gone = both(nReviews, nHopes)
    /* headstones for all of them, so clearing here does not simply invite
       another device to put the whole shelf back on the next sync */
    await deleteEverything()
    /* say what was destroyed. "Library cleared." is true of clearing fourteen
       and of clearing nothing, so it could not tell those two apart either. */
    setMsg(gone ? `${gone} deleted. The shelf is empty.` : 'Reset. The app starts over.')
    /* Then the account copy and its covers. Signed out, there is none to
       clear; offline, the device is already empty and says so honestly. */
    try {
      await clearAccount()
    } catch {
      setMsg(`${gone ? `${gone} deleted here` : 'Reset here'}, but the copy in your Flyleaf account could not be removed. Try again when you’re online.`)
    }
  }

  /* Undo for the Goodreads import: removes the rows the import ADDED — marked
     `source: 'goodreads'` when they were built — and nothing else. Buried like
     any other delete, or the next sync would put them straight back. */
  const removeGoodreads = async () => {
    setConfirming(null)
    const rows = (await db.reviews.toArray()).filter((r) => r.source === 'goodreads')
    for (const r of rows) await bury(r)
    await db.reviews.bulkDelete(rows.map((r) => r.id as number))
    setMsg(`${rows.length} imported book${rows.length === 1 ? '' : 's'} removed.`)
  }

  const runCoverSweep = async () => {
    if (sweeping) {
      covAbort.current?.abort()
      return
    }
    setCovMsg('')
    covAbort.current = new AbortController()
    const done = await backfillCovers(setCov, covAbort.current.signal)
    setCov(null)
    const left = done.total - done.found
    setCovMsg(
      done.found === 0
        ? 'No covers found this time — the catalogues may be rate-limiting; try again in a few minutes.'
        : `${done.found} cover${done.found === 1 ? '' : 's'} found.` +
          (left > 0 ? ` ${left} still without one — run it again later to keep looking.` : ''),
    )
  }

  /* The run itself lives in the module, so this is only a press: start one, or
     stop the one that is out — including the quiet one the app starts on open. */
  const runTagSweep = () => (tagging ? stopTagSweep() : void backfillTags())

  return (
    <div className="page">
      <div className="page-inner">
        <header className="app-head">
          <h1>Settings</h1>
          {/* the caption slot is beside the title, not under it — a sentence
              does not fit there at 360px. Where the library lives is the About
              card's job, at the bottom of this very page. */}
          <span>Local-first</span>
        </header>

        <div className="panel">
          <div className="field">
            <label className="ui-lbl" htmlFor="set-name">Your name</label>
            <input id="set-name" type="text" defaultValue={settings.name}
              onBlur={(e) => put({ name: e.target.value.trim() })} />
          </div>
          {/* the face grid is the tallest thing on this page and gets picked
              once — it folds away to a single row showing the current face */}
          <div className="field">
            <button type="button" className="disclose" aria-expanded={facesOpen}
              onClick={() => setFacesOpen(!facesOpen)}>
              <span className="ui-lbl">Your face — optional</span>
              <span className="disclose-right">
                {!facesOpen && (settings.face
                  ? <Face seed={settings.face} size={26} />
                  : <span className="disclose-val">None</span>)}
                <span className="disclose-chev" aria-hidden="true">{facesOpen ? '▲' : '▼'}</span>
              </span>
            </button>
            {facesOpen && (
              <>
                <FacePicker value={settings.face} onPick={(face) => put({ face })} label="Your face" />
                {/* kept because CC BY 4.0 requires it, not to explain the
                    picker sitting directly above it */}
                <p className="field-hint">
                  Faces from the <em>Adventurer</em> set by Lisa Wischofsky (CC BY 4.0), via DiceBear.
                </p>
              </>
            )}
          </div>
          {/* No default-style pickers here. Fourteen swatches was the tallest
              thing on the page after the face picker, and it bought nothing: a
              style is picked on the review page and in its share sheet, and on
              the collage page above the card — where you can see what you are
              choosing. Setting one blind, on a page with no card on it, is the
              worse version of a decision the app already offers in the right
              place. `defaultStyle` / `defaultCollage` stay in Settings as the
              seed those pickers open on; they are simply no longer editable
              from here. */}
          <div className="field" style={{ marginBottom: 0 }}>
            <span className="ui-lbl">Appearance</span>
            <div className="seg" role="radiogroup" aria-label="Appearance">
              {THEMES.map((t) => (
                <button key={t.id} type="button" role="radio" aria-checked={settings.theme === t.id}
                  onClick={() => put({ theme: t.id })}>
                  {t.label}
                </button>
              ))}
            </div>
            <p className="field-hint">Cards stay paper-light in both themes.</p>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <span className="ui-lbl">Theme</span>
            <div className="skin-pick" role="radiogroup" aria-label="Theme">
              {SKINS.map((s) => (
                <button key={s.id} type="button" role="radio" aria-checked={settings.skin === s.id}
                  onClick={() => put({ skin: s.id })}>
                  <span className="skin-pick-sw" style={{ background: s.paper, color: s.ink }}>Aa</span>
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <SyncPanel />

        {/* The app itself — putting it on the home screen, and asking whether
            there is a newer one. Both are about this device rather than about
            the library, so they sit apart from the housekeeping below. */}
        {!storeApp && <div className="panel">
          <div className="set-row">
            <div className="set-row-txt">
              <div className="ui-lbl">Install the app</div>
              <p>
                {install.installed
                  ? 'Running from your home screen, with the whole library on this device.'
                  : install.canPrompt
                  ? 'Opens full screen, works offline, same library.'
                  : install.manualOnly
                  ? 'On iPhone and iPad: tap Share, then Add to Home Screen.'
                  : 'This browser hasn’t offered an install yet. In Chrome and Edge, look in the address bar or the ⋮ menu.'}
              </p>
            </div>
            {install.installed ? (
              <span className="set-row-note">Installed</span>
            ) : install.canPrompt ? (
              <button className="btn btn--ghost btn--sm" onClick={() => promptInstall()}>Install</button>
            ) : null}
          </div>
        </div>}

        {/* Wrapped, all year round. Home carries it only in season
            (src/wrapped/season.ts); this is where it lives the rest of the time. */}
        {wrapYears.length > 0 && (
          <div className="panel">
            {wrapYears.map(([y, k]) => (
              <div className="set-row" key={y}>
                <div className="set-row-txt">
                  <div className="ui-lbl">Wrapped {y}</div>
                  <p>Your year in reading, {k} book{k === 1 ? '' : 's'}.</p>
                </div>
                <Link className="btn btn--ghost btn--sm" to={`/wrapped/${y}?from=settings`}>Open</Link>
              </div>
            ))}
          </div>
        )}

        {storeApp && (
          <div className="panel">
            <div className="set-row">
              <div className="set-row-txt">
                <div className="ui-lbl">{unlocked ? 'Unlocked' : 'Unlock everything'}</div>
                <p>
                  {unlocked
                    ? 'Every style, collage, PDF and plate is yours. Tips are welcome, never expected.'
                    : 'Twenty card styles, monthly and yearly collages, sharing your Wrapped, PDF and image plates. Restore a purchase here too.'}
                </p>
              </div>
              <button className="btn btn--ghost btn--sm" onClick={() => setUnlocking(true)}>{unlocked ? 'Support' : 'Unlock'}</button>
            </div>
          </div>
        )}

        <div className="panel">
          <div className="set-row">
            <div className="set-row-txt">
              <div className="ui-lbl">PDF export</div>
              <p>Adds a Save as PDF button to each review's share sheet.</p>
            </div>
            <button className="toggle" role="switch" aria-checked={settings.pdfEnabled}
              aria-label="PDF export" onClick={() => unlocked ? put({ pdfEnabled: !settings.pdfEnabled }) : setUnlocking(true)} />
          </div>
          <div className="set-row">
            <div className="set-row-txt">
              <div className="ui-lbl">Export library</div>
              <p>Your whole shelf as one file — JSON to back up, PDF to read.</p>
            </div>
            <button className="btn btn--ghost btn--sm" onClick={() => setChoosing('export')}>Export</button>
          </div>
          {/* The import's undo. Shown only while there is an import to remove —
              unlike Delete everything, which is a permanent feature of the app,
              this row on a shelf that never imported would claim an import
              happened. It removes ONLY the rows the import added; books written
              here by hand, and shelf copies an import merely updated, stay. */}
          {grCount > 0 && (
            <div className="set-row">
              <div className="set-row-txt">
                <div className="ui-lbl">Remove the Goodreads import</div>
                <p>
                  Takes the {grCount === 1 ? 'one book' : `${grCount} books`} the
                  import added back off the shelf. Books you added yourself stay.
                </p>
              </div>
              <button className="btn btn--danger btn--sm" onClick={() => setConfirming('goodreads')}>
                Remove
              </button>
            </div>
          )}
          {/* ONE door in. A backup and a Goodreads export are different files,
              but "get reviews into the app" is one job, and two rows for it
              made people ask which one they wanted — the sheet behind this
              button is where that question is answered, file by file. */}
          <div className="set-row">
            <div className="set-row-txt">
              <div className="ui-lbl">Import library</div>
              <p>Adds reviews to what's already here — from a backup file or a Goodreads export.</p>
            </div>
            <button className="btn btn--ghost btn--sm" onClick={() => setChoosing('import')}>Import</button>
            <input ref={importRef} type="file" accept="application/json" hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) importJson(f)
                e.target.value = ''
              }} />
            <input ref={grRef} type="file" accept=".csv,text/csv" hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) setGrFile(f)
                e.target.value = ''
              }} />
          </div>
          {/* a paragraph of copy, so the button goes underneath — and the
              progress bar with it */}
          <div className="set-row set-row--stack">
            <div className="set-row-txt">
              <div className="ui-lbl">Find missing covers</div>
              <p>
                {coverless === -1 ? 'Counting the shelf\u2026'
                  : coverless === 0 ? 'Every book on the shelf has a cover.'
                  : `${coverless} book${coverless === 1 ? ' has' : 's have'} no cover. Looks each one up in the catalogues \u2014 slowly, so they don\u2019t turn us away. You can keep using the app meanwhile.`}
              </p>
              {cov && cov.total > 0 && (
                <>
                  <div className="gr-bar" role="progressbar" aria-valuenow={cov.done} aria-valuemin={0} aria-valuemax={cov.total}>
                    <span style={{ width: `${Math.round((cov.done / cov.total) * 100)}%` }} />
                  </div>
                  <p className="gr-now">
                    {cov.waiting ? 'Waiting out a rate limit to retry the skipped books\u2026' : cov.current ?? `${cov.done} of ${cov.total}`}
                  </p>
                </>
              )}
              {covMsg && <p role="status">{covMsg}</p>}
            </div>
            <button className="btn btn--ghost btn--sm" disabled={(coverless < 1 || tagging) && !sweeping}
              onClick={() => void runCoverSweep()}>
              {sweeping ? 'Stop' : 'Find covers'}
            </button>
          </div>
          <div className="set-row set-row--stack">
            <div className="set-row-txt">
              <div className="ui-lbl">Find missing tags</div>
              <p>
                {untagged === -1 ? 'Counting the shelf\u2026'
                  : untagged === 0 ? 'Every book on the shelf is tagged.'
                  : `${untagged} book${untagged === 1 ? ' has' : 's have'} no tags. Reads the catalogues\u2019 own subject words for each one \u2014 slowly, so they don\u2019t turn us away. Books added from now on are tagged as they are saved.`}
              </p>
              {tg && tg.total > 0 && (
                <>
                  <div className="gr-bar" role="progressbar" aria-valuenow={tg.done} aria-valuemin={0} aria-valuemax={tg.total}>
                    <span style={{ width: `${Math.round((tg.done / tg.total) * 100)}%` }} />
                  </div>
                  <p className="gr-now">
                    {tg.waiting ? 'Waiting out a rate limit to retry the skipped books\u2026' : tg.current ?? `${tg.done} of ${tg.total}`}
                  </p>
                </>
              )}
              {tgMsg && <p role="status">{tgMsg}</p>}
            </div>
            <button className="btn btn--ghost btn--sm" disabled={(untagged < 1 || sweeping) && !tagging}
              onClick={() => void runTagSweep()}>
              {tagging ? 'Stop' : 'Find tags'}
            </button>
          </div>
          {import.meta.env.DEV && (
            <div className="set-row">
              <div className="set-row-txt">
                <div className="ui-lbl">Load the demo library</div>
                <p>Three months of invented reading. Dev server only.</p>
              </div>
              <button className="btn btn--ghost btn--sm" onClick={() => setConfirming('demo')}>Load</button>
            </div>
          )}
          <div className="set-row">
            <div className="set-row-txt">
              <div className="ui-lbl">Delete everything</div>
              <p>
                {count === -1 || hopes === -1 ? 'Counting the shelf\u2026'
                  : some ? `Deletes ${everything}, covers and all, then your name, face and preferences. There is no cloud copy to recover from.`
                  : 'The shelf is already empty \u2014 this resets your name, face and preferences.'}
              </p>
            </div>
            {/* never hidden, and on an empty shelf it still resets the name,
                face and preferences: everything means everything */}
            <button className="btn btn--danger btn--sm" disabled={count === -1 || hopes === -1}
              onClick={() => setConfirming('clear')}>Delete</button>
          </div>
        </div>

        {msg && <p className="field-hint" role="status" style={{ marginTop: 14 }}>{msg}</p>}

        {/* Companion apps — Flyleaf Journal and the reader. Web only: the store
            build doesn't send people out to web apps. */}
        {!storeApp && <div className="panel">
          <div className="ui-lbl" style={{ marginBottom: 12 }}>Also from Flyleaf</div>
          <a
            href="https://flyleaf.cc/"
            target="_blank"
            rel="noopener noreferrer"
            className="set-row"
            style={{ textDecoration: 'none', color: 'inherit' }}
          >
            <div className="set-row-txt">
              <div className="ui-lbl">Flyleaf Journal ↗</div>
              <p>Your personal reading journal on your own device.</p>
            </div>
          </a>
          <a
            href="https://read.flyleaf.cc/"
            target="_blank"
            rel="noopener noreferrer"
            className="set-row"
            style={{ textDecoration: 'none', color: 'inherit' }}
          >
            <div className="set-row-txt">
              <div className="ui-lbl">Flyleaf eReader ↗</div>
              <p>Read your EPUB and PDF books in a clean, distraction-free reader.</p>
            </div>
          </a>
        </div>}

        {/* what this thing is, in the place people look when they want to know.
            The launch screen says the same in one line; this is the longer
            version, with the version stamp for bug reports. */}
        <div className="panel about">
          <div className="about-top">
            <Mark size={38} />
            <div>
              <div className="about-name">{BRAND}</div>
              <div className="ui-lbl">Long book reviews, printed</div>
            </div>
          </div>
          {/* The one place in the app where explaining is the job — everywhere
              else the control is its own explanation. Still two paragraphs
              rather than three: what it makes, and where it keeps it. */}
          <p>
            Most reading apps cut a review short or won't let you share it at all. This one shares
            yours whole, as a printed card, running onto another page at a paragraph when it needs
            to. Every month becomes a collage of what you finished.
          </p>
          <p>
            {storeApp
              ? 'Your library lives on this device, and the app counts nothing. Nothing leaves unless you send it: Export library writes the whole shelf to one file, and if you sign in to sync across devices, a copy is kept on Flyleaf’s servers at Cloudflare, private to your account, until you remove it.'
              : 'Your library lives on this device, in this browser, and the host counts page views and nothing else. Nothing leaves unless you send it: Export library writes the whole shelf to one file, and if you sign in to sync across devices, a copy is kept on Flyleaf’s servers at Cloudflare, private to your account, until you remove it.'}
          </p>
          <p>
            <a href="https://feyidesigns.com/apps/flyleaf-bookprint/privacy/" target="_blank" rel="noopener noreferrer">Privacy policy</a>
            {' · '}
            {storeApp && <><a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" target="_blank" rel="noopener noreferrer">Terms of Use</a>{' · '}</>}
            <a href="https://feyidesigns.com/apps/flyleaf-bookprint/" target="_blank" rel="noopener noreferrer">Support</a>
          </p>
          {/* the check sits beside the number it checks, at the very bottom
              of the page. "Local-first PWA" gave up the slot: the header and
              the paragraph above both already say it, and a control earns the
              space more than a third restatement does. */}
          <div className="about-foot">
            {/* the commit, not just the version: package.json is bumped by
                hand, so without it two different deploys both read 0.2.0 and
                there is no way to tell a stale installed app from a current
                one */}
            <span className="ui-lbl">Version {__APP_VERSION__} · {__APP_COMMIT__}</span>
            {/* the store updates the apps */}
            {!storeApp && (
              <button className="btn btn--ghost btn--sm" disabled={checking} onClick={runUpdateCheck}>
                {checking ? 'Checking…' : 'Check for updates'}
              </button>
            )}
          </div>
          {updateMsg && <p className="field-hint" role="status" style={{ marginTop: 12 }}>{updateMsg}</p>}
        </div>
      </div>

      {unlocking && <UnlockSheet onClose={() => setUnlocking(false)} />}
      {choosing === 'export' && (
        <ChoiceSheet
          title="Export as"
          choices={[
            { id: 'json', label: 'JSON · backup', detail: 'One file holding every review, covers included. This is the one that can be imported back.' },
            { id: 'pdf', label: 'PDF · document', detail: 'Every review as its printed card, oldest first, through the print dialog. To read and keep, not to import.' },
          ]}
          onPick={(id) => {
            setChoosing(null)
            if (id === 'json') exportJson()
            else if (!unlocked) setUnlocking(true)
            else exportPdf()
          }}
          onCancel={() => setChoosing(null)}
        />
      )}
      {choosing === 'import' && (
        <ChoiceSheet
          title="Import from"
          body="Imported reviews are added to the shelf — nothing already here is replaced without asking."
          choices={[
            { id: 'json', label: 'JSON · backup', detail: storeApp ? 'A file exported from Bookprint, or from Flyleaf Press on the web.' : 'A file exported from Flyleaf Press on this or another device.' },
            /* Goodreads has had no API since December 2020 — no new keys were
               issued, existing ones answer 403, and it sends no CORS headers,
               so even the RSS feed is unreadable from a browser. The export
               the site gives its own users is the only route in that doesn't
               need a server of ours. It is also the better route: no account,
               no consent screen, no quota, and it works offline. */
            { id: 'goodreads', label: 'Goodreads · CSV', detail: `Books you finished in ${FROM_YEAR} or later. In Goodreads, go to My Books, then Import and export, then Export Library.` },
            { id: 'pdf', label: 'PDF · document', detail: '', unavailable: 'A PDF holds pictures of the cards, not the reviews themselves — there is nothing in it to read back. Export JSON if you want to move a library.' },
          ]}
          onPick={(id) => {
            setChoosing(null)
            if (id === 'json') importRef.current?.click()
            if (id === 'goodreads') grRef.current?.click()
          }}
          onCancel={() => setChoosing(null)}
        />
      )}

      {import.meta.env.DEV && confirming === 'demo' && (
        <Confirm
          title="Load the demo library?"
          body="Everything on the shelf is replaced by the three seeded months. Your own reviews are deleted."
          action="Load demo"
          onConfirm={resetDemo}
          onCancel={() => setConfirming(null)}
        />
      )}
      {grFile && <GoodreadsSheet file={grFile} onClose={() => setGrFile(null)} />}
      {confirming === 'goodreads' && (
        <Confirm
          title={grCount === 1 ? 'Remove the imported book?' : `Remove all ${grCount} imported books?`}
          body="Ratings, covers and anything you've edited on them since go too, here and on every device that syncs. There is no undo."
          action={grCount === 1 ? 'Remove it' : `Remove ${grCount} books`}
          onConfirm={removeGoodreads}
          onCancel={() => setConfirming(null)}
        />
      )}
      {confirming === 'clear' && (
        <Confirm
          title={some ? `Delete ${everything}?` : 'Start over?'}
          body="Your name, face and preferences go too, and the copy in your Flyleaf account is cleared along with this device. The app starts over as new. There is no undo — export a backup first if in doubt."
          action={some ? 'Delete everything' : 'Start over'}
          onConfirm={clearAll}
          onCancel={() => setConfirming(null)}
        />
      )}
    </div>
  )
}
