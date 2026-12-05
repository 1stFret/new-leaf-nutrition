import { Link } from 'react-router-dom'
import { Sprout } from 'lucide-react'

const COPY: Record<string, { title: string; text: string; bullets: string[] }> = {
  news: {
    title: 'News',
    text: 'Dietetics updates, fetched automatically when the app opens.',
    bullets: ['FDA food, formula and supplement recalls (openFDA)', 'New enteral, ALS and clinical nutrition research (PubMed)', 'Search, filters and bookmarks'],
  },
  ceu: {
    title: 'CEU Opportunities & Tracker',
    text: 'Find continuing education and keep your CPEU log in one place.',
    bullets: ['Curated CEU catalog with topic, cost and format filters', 'Personal CPEU log toward 75 credits per 5-year cycle', 'Ethics or health equity requirement tracking'],
  },
  contacts: {
    title: 'Contacts',
    text: 'A tidy directory for the people and places you work with.',
    bullets: ['My Contacts — private to you (reps, colleagues, pharmacies)', 'Shared Directory — vendor and resource contacts'],
  },
}

export default function ComingSoon({ section }: { section: keyof typeof COPY }) {
  const c = COPY[section]!
  return (
    <div className="mx-auto max-w-2xl py-6">
      <div className="rounded-2xl border border-wood-100 bg-paper p-8 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-sage-50 text-sage-600">
          <Sprout size={28} />
        </div>
        <span className="mt-4 inline-block rounded-full bg-wood-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-wood-600">Coming soon</span>
        <h1 className="mt-3 text-[30px] font-semibold">{c.title}</h1>
        <p className="mt-2 text-ink-soft">{c.text}</p>
        <ul className="mx-auto mt-5 max-w-md space-y-2 text-left text-[15px]">
          {c.bullets.map((b) => (
            <li key={b} className="flex gap-2.5">
              <span className="text-sage-600">✓</span>
              {b}
            </li>
          ))}
        </ul>
        <Link to="/tools" className="mt-7 inline-flex h-12 items-center rounded-xl bg-sage-600 px-5 font-bold text-white hover:bg-sage-700">
          Go to Tools
        </Link>
      </div>
    </div>
  )
}
