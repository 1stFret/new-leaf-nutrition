import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, GraduationCap, Sprout } from 'lucide-react'
import { TOOLS } from '../tools/registry'
import { useSettings } from '../state/settings'
import { ToolCard } from './ToolsPage'

function greeting(): string {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

export default function Dashboard() {
  const { settings } = useSettings()
  const pinned = TOOLS.filter((t) => settings.pinnedTools.includes(t.id))

  return (
    <div className="space-y-8">
      <div className="rounded-2xl border border-sage-200 bg-gradient-to-br from-sage-50 to-paper p-6 sm:p-8">
        <div className="flex items-center gap-2 text-sage-700">
          <Sprout size={20} />
          <span className="text-sm font-bold uppercase tracking-wide">New Leaf Nutrition</span>
        </div>
        <h1 className="mt-2 text-[32px] font-semibold leading-tight sm:text-[38px]">{greeting()}.</h1>
        <p className="mt-2 max-w-xl text-ink-soft">Calm, careful math for clinical nutrition. Pick a pinned tool below or browse them all.</p>
        <Link to="/tools" className="mt-5 inline-flex h-12 items-center rounded-xl bg-sage-600 px-5 font-bold text-white hover:bg-sage-700">
          Browse all tools
        </Link>
      </div>

      <section>
        <h2 className="mb-3 text-[22px] font-semibold text-wood-700">Pinned tools</h2>
        {pinned.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pinned.map((t) => (
              <ToolCard key={t.id} tool={t} />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-wood-200 p-6 text-ink-soft">
            No pinned tools yet. Tap the star on any tool to keep it here.
          </p>
        )}
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <Link to="/ceu" className="rounded-2xl border border-wood-100 bg-paper p-5 hover:border-sage-300">
          <div className="flex items-center gap-2 text-sage-700">
            <GraduationCap size={22} />
          </div>
          <h3 className="mt-3 text-lg font-semibold">CEU log</h3>
          <p className="mt-1 text-[15px] text-ink-soft">See your hours toward your 5-year cycle, including the ethics or health equity requirement, and add new CEUs.</p>
          <span className="mt-3 inline-block font-bold text-sage-700">Open →</span>
        </Link>
        <ComingSoonTile icon={<BookOpen size={22} />} title="Latest news" text="FDA food and formula recalls and new clinical nutrition research from PubMed." />
      </section>
    </div>
  )
}

function ComingSoonTile({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="rounded-2xl border border-wood-100 bg-paper p-5">
      <div className="flex items-center gap-2 text-wood-500">
        {icon}
        <span className="rounded-full bg-wood-100 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-wood-600">Coming soon</span>
      </div>
      <h3 className="mt-3 text-lg font-semibold">{title}</h3>
      <p className="mt-1 text-[15px] text-ink-soft">{text}</p>
    </div>
  )
}
