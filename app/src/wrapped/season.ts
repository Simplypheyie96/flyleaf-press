/* WHEN A WRAPPED IS ON HOME — decided by the device's own calendar, so it
   switches itself on and off in the store apps and offline, with no server.

   Goodreads posts "Year in Books is here" around 23 December (2025: a "get
   ready" post on 6 Dec, the page live around the 23rd). Ours opens a few
   days ahead, on 20 December, and keeps counting: a book finished on the
   31st joins the issue the moment it is reviewed, because a Wrapped is read
   off the shelf every time it is opened, never stored.

   It leaves Home after 15 January. From then on it is in Settings, for every
   year with a finished book, all year round. */

/** first day on Home: 20 December (month is 0-based) */
export const WRAP_OPENS = { month: 11, day: 20 }
/** last day on Home: 15 January, for the year just ended */
export const WRAP_CLOSES = { month: 0, day: 15 }

/** The year whose Wrapped belongs on Home today, or null outside the season. */
export function homeWrapYear(today: Date): number | null {
  const m = today.getMonth()
  const d = today.getDate()
  if (m === WRAP_OPENS.month && d >= WRAP_OPENS.day) return today.getFullYear()
  if (m === WRAP_CLOSES.month && d <= WRAP_CLOSES.day) return today.getFullYear() - 1
  return null
}
