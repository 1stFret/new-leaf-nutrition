// Builds the "you're approved" message the admin copies and sends to a new member.
// (Same first-name rule as the approve-request function.)

export function firstNameFromFull(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0] ?? ''
  if (first.length < 1 || first.length > 40) return ''
  return /^[\p{L}\p{M}][\p{L}\p{M}'.-]*$/u.test(first) ? first : ''
}

export function welcomeMessage(fullName: string, siteUrl: string): string {
  const first = firstNameFromFull(fullName)
  return [
    `Hi${first ? ` ${first}` : ''}, you’re approved for New Leaf Nutrition.`,
    '',
    `To sign in: open ${siteUrl}, type this email address, and tap “Send my code”. Then type the 6-digit code that arrives by email (check your spam folder the first time).`,
    '',
    'You’ll stay signed in on that device.',
  ].join('\n')
}
