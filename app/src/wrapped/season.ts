/* WHEN A WRAPPED IS ON HOME — decided by the device's own calendar, so it
   switches itself on and off on the website, offline, with no server. The iOS
   app has no Home card at all (see homeWrapYear).

   Goodreads posts "Year in Books is here" around 23 December (2025: a "get
   ready" post on 6 Dec, the page live around the 23rd). Ours opens a few
   days ahead, on 20 December, and keeps counting: a book finished on the
   31st joins the issue the moment it is reviewed, because a Wrapped is read
   off the shelf every time it is opened, never stored.

   It leaves Home after 15 January. From then on it is in Settings, for every
   year with a finished book, all year round. A year's Wrapped is never shown
   anywhere before its own 20 December, so the reveal happens on Home.

   The launch: no Wrapped of any year is shown anywhere before 20 December
   2026, the day the feature itself is revealed. Until then the website ships
   the code but every way in stays shut, past years included. Store builds
   have no such date (see below). */

/** the day Wrapped is revealed at all, local midnight on the device */
export const WRAP_LAUNCH = new Date(2026, 11, 20)
/* Store builds have no launch date and no closed season in Settings: App Review
   (guideline 5.6) must be able to open everything the app ships and the Unlock
   sells, so there every year with a finished book, this one included, opens
   from Settings any day. The iOS build also has no seasonal Home card:
   homeWrapYear() returns null there (App Review 5.6, no date-gated content);
   Android keeps it, like the website. */
const STORE_BUILD = typeof __STORE__ === 'boolean' && __STORE__
/* The seasonal Home card is in the website and the Android app, and is cut out of
   the iOS build when it is made (App Review 5.6: no date-gated content). */
const HOME_CARD = typeof __HOME_WRAP__ === 'boolean' ? __HOME_WRAP__ : !STORE_BUILD
const launched = (today: Date) => STORE_BUILD || today.getTime() >= WRAP_LAUNCH.getTime()

/** first day on Home: 20 December (month is 0-based) */
export const WRAP_OPENS = { month: 11, day: 20 }
/** last day on Home: 15 January, for the year just ended */
export const WRAP_CLOSES = { month: 0, day: 15 }

/** The year whose Wrapped belongs on Home today, or null outside the season. */
export function homeWrapYear(today: Date): number | null {
  // iOS: no seasonal Home card, Wrapped is always in Settings › Wrapped, so nothing appears on a date.
  if (!HOME_CARD) return null
  if (!launched(today)) return null
  const m = today.getMonth()
  const d = today.getDate()
  if (m === WRAP_OPENS.month && d >= WRAP_OPENS.day) return today.getFullYear()
  if (m === WRAP_CLOSES.month && d <= WRAP_CLOSES.day) return today.getFullYear() - 1
  return null
}

/** Whether a year's Wrapped may be opened at all today: any past year, and the
    current one from 20 December. Settings lists only these, and /wrapped/:year
    sends anything else back to Home. */
export function wrapOpen(year: number, today: Date): boolean {
  if (!launched(today)) return false
  const y = today.getFullYear()
  if (STORE_BUILD) return year <= y
  return year < y || (year === y && today.getMonth() === WRAP_OPENS.month && today.getDate() >= WRAP_OPENS.day)
}
