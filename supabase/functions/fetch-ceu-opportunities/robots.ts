// Minimal robots.txt reader (RFC 9309 behaviour). Pure: no network, no Deno imports.
// We always honour it. If the file can't be read reliably, the caller treats that as "not allowed".

export interface RobotsRules {
  allow: string[]
  disallow: string[]
}

/** Rules that apply to `agentName`: the most specific matching group, else the `*` group. */
export function parseRobots(text: string, agentName: string): RobotsRules {
  const agent = agentName.toLowerCase()
  type Group = { agents: string[]; allow: string[]; disallow: string[] }
  const groups: Group[] = []
  let current: Group | null = null
  let lastWasAgent = false

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim()
    if (!line) continue
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line)
    if (!m) continue
    const field = m[1]!.toLowerCase()
    const value = m[2]!.trim()
    if (field === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], allow: [], disallow: [] }
        groups.push(current)
      }
      current.agents.push(value.toLowerCase())
      lastWasAgent = true
      continue
    }
    lastWasAgent = false
    if (!current) continue
    if (field === 'allow') current.allow.push(value)
    else if (field === 'disallow') current.disallow.push(value)
  }

  const specific = groups.filter((g) => g.agents.some((a) => a !== '*' && agent.includes(a)))
  const chosen = specific.length ? specific : groups.filter((g) => g.agents.includes('*'))
  return {
    allow: chosen.flatMap((g) => g.allow).filter((p) => p !== ''),
    disallow: chosen.flatMap((g) => g.disallow).filter((p) => p !== ''),
  }
}

function patternToRegExp(pattern: string): RegExp {
  const anchored = pattern.endsWith('$')
  const body = (anchored ? pattern.slice(0, -1) : pattern).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
  return new RegExp('^' + body + (anchored ? '$' : ''))
}

/** The longest matching rule wins; on a tie, Allow wins. No matching rule means allowed. */
export function isAllowed(rules: RobotsRules, pathAndQuery: string): boolean {
  let best = { len: -1, allow: true }
  for (const p of rules.disallow) if (patternToRegExp(p).test(pathAndQuery) && p.length > best.len) best = { len: p.length, allow: false }
  for (const p of rules.allow) if (patternToRegExp(p).test(pathAndQuery) && p.length >= best.len) best = { len: p.length, allow: true }
  return best.allow
}

/** What to do with a robots.txt response: 2xx → read it, 404/410 → no rules (allowed), anything else → don't fetch. */
export function robotsDecision(status: number, text: string, agentName: string, pathAndQuery: string): { allowed: boolean; reason: string } {
  if (status === 404 || status === 410) return { allowed: true, reason: 'no robots.txt' }
  if (status >= 200 && status < 300) {
    return isAllowed(parseRobots(text, agentName), pathAndQuery)
      ? { allowed: true, reason: 'robots.txt allows it' }
      : { allowed: false, reason: 'robots.txt disallows this page' }
  }
  return { allowed: false, reason: 'robots.txt could not be read' }
}
