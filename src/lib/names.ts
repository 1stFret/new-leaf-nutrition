// Pure helpers for the first-name prompt and the dashboard greeting.

export function cleanFirstName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ')
}

export type NameCheck = { ok: true; value: string } | { ok: false; message: string }

/** Letters plus spaces, hyphens, apostrophes and periods. No digits or "@", so an email or ID can't end up here. */
export function validateFirstName(raw: string): NameCheck {
  const name = cleanFirstName(raw)
  if (name.length < 1) return { ok: false, message: 'Please enter a first name.' }
  if (name.length > 40) return { ok: false, message: 'Please keep it to 40 characters or fewer.' }
  if (!/^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u.test(name)) return { ok: false, message: 'Please use letters only.' }
  return { ok: true, value: name }
}

export function timeOfDayGreeting(now: Date): string {
  const h = now.getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

/** "Good morning, Taylor." or just "Good morning." when there is no name yet. */
export function greetingLine(name: string | null | undefined, now: Date): string {
  const hello = timeOfDayGreeting(now)
  const n = name ? cleanFirstName(name) : ''
  return n ? `${hello}, ${n}.` : `${hello}.`
}
