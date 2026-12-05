import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Search, Star } from 'lucide-react'
import { TOOLS, TOOL_CATEGORIES, type ToolCategory, type ToolMeta } from '../tools/registry'
import { useSettings } from '../state/settings'

export function ToolCard({ tool }: { tool: ToolMeta }) {
  const { settings, togglePin } = useSettings()
  const pinned = settings.pinnedTools.includes(tool.id)
  return (
    <div className="group relative flex flex-col rounded-2xl border border-wood-100 bg-paper p-5 shadow-[0_1px_2px_rgba(92,67,47,0.06)] transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <span className="rounded-lg bg-sage-50 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-sage-700">{tool.category}</span>
        <button
          type="button"
          onClick={() => togglePin(tool.id)}
          aria-pressed={pinned}
          aria-label={pinned ? `Unpin ${tool.name}` : `Pin ${tool.name}`}
          className="relative z-10 -m-2 grid h-10 w-10 place-items-center rounded-xl text-wood-400 hover:bg-wood-100"
        >
          <Star size={20} className={pinned ? 'fill-wood-500 text-wood-500' : ''} />
        </button>
      </div>
      <h3 className="mt-3 text-xl font-semibold leading-snug">{tool.name}</h3>
      <p className="mt-1.5 flex-1 text-[15px] text-ink-soft">{tool.description}</p>
      <Link to={`/tools/${tool.id}`} className="mt-4 inline-flex items-center gap-1.5 font-bold text-sage-700 after:absolute after:inset-0 after:rounded-2xl group-hover:underline">
        Open <ArrowRight size={18} />
      </Link>
    </div>
  )
}

export default function ToolsPage() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<ToolCategory | 'All' | 'Pinned'>('All')
  const { settings } = useSettings()

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return TOOLS.filter((t) => {
      if (category === 'Pinned' && !settings.pinnedTools.includes(t.id)) return false
      if (category !== 'All' && category !== 'Pinned' && t.category !== category) return false
      if (!q) return true
      return [t.name, t.description, t.category, ...t.keywords].join(' ').toLowerCase().includes(q)
    })
  }, [query, category, settings.pinnedTools])

  const chips: (ToolCategory | 'All' | 'Pinned')[] = ['All', 'Pinned', ...TOOL_CATEGORIES]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[32px] font-semibold">Tools</h1>
        <p className="mt-1 text-ink-soft">Stateless calculators — nothing you enter is saved.</p>
      </div>
      <div className="space-y-3">
        <div className="relative">
          <Search size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools (e.g. flush, refeeding, thickener)"
            aria-label="Search tools"
            autoComplete="off"
            className="h-12 w-full rounded-xl border border-wood-200 bg-white pl-11 pr-4 text-[16px] placeholder:text-ink-faint focus:border-sage-400 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
          {chips.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              aria-pressed={category === c}
              className={`rounded-full border px-4 py-1.5 text-[15px] font-bold ${category === c ? 'border-sage-600 bg-sage-600 text-white' : 'border-wood-200 bg-paper text-ink-soft hover:bg-sage-50'}`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      {filtered.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((t) => (
            <ToolCard key={t.id} tool={t} />
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed border-wood-200 p-8 text-center text-ink-soft">
          {category === 'Pinned' ? 'No pinned tools yet — tap the star on any tool.' : 'No tools match that search.'}
        </p>
      )}
    </div>
  )
}
