import { NavLink, Outlet, Link, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { BookOpen, Calculator, GraduationCap, Home, Settings as SettingsIcon, Users } from 'lucide-react'
import { LeafMark } from './LeafMark'

const NAV = [
  { to: '/', label: 'Dashboard', icon: Home, end: true },
  { to: '/tools', label: 'Tools', icon: Calculator, end: false },
  { to: '/news', label: 'News', icon: BookOpen, end: false },
  { to: '/ceu', label: 'CEU', icon: GraduationCap, end: false },
  { to: '/contacts', label: 'Contacts', icon: Users, end: false },
]

export function Layout() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="min-h-dvh">
      <header className="safe-top sticky top-0 z-20 bg-gradient-to-b from-wood-600 to-wood-700 text-wood-100 shadow-[0_2px_10px_rgba(92,67,47,0.25)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5" aria-label="New Leaf Nutrition home">
            <LeafMark className="h-9 w-9" />
            <span className="font-display text-xl font-semibold tracking-tight text-cream">New Leaf</span>
          </Link>
          <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `rounded-xl px-3.5 py-2 text-[15px] font-bold transition-colors ${isActive ? 'bg-cream/15 text-cream' : 'text-wood-100/85 hover:bg-cream/10 hover:text-cream'}`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <NavLink
            to="/settings"
            className={({ isActive }) => `ml-auto grid h-11 w-11 place-items-center rounded-xl ${isActive ? 'bg-cream/15 text-cream' : 'text-wood-100 hover:bg-cream/10'}`}
            aria-label="Settings"
          >
            <SettingsIcon size={22} />
          </NavLink>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-32 pt-6 sm:px-6 md:pb-16">
        <Outlet />
        <footer className="mt-12 border-t border-wood-100 pt-6 text-sm text-ink-soft">
          <p>
            <strong className="text-ink">Clinical decision support only.</strong> New Leaf Nutrition helps registered dietitians check their math. It does not replace
            clinical judgment, and results must be verified against your institution’s protocols and current product labels.
          </p>
          <p className="mt-2">Calculators run entirely on your device. No patient information is collected, saved or sent.</p>
        </footer>
      </main>

      <nav
        className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-wood-100 bg-paper/95 backdrop-blur md:hidden"
        aria-label="Main"
      >
        <div className="grid grid-cols-5">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) => `flex flex-col items-center gap-0.5 pb-2 pt-2.5 text-xs font-bold ${isActive ? 'text-sage-700' : 'text-ink-faint'}`}
            >
              {({ isActive }) => (
                <>
                  <span className={`grid h-8 w-14 place-items-center rounded-full ${isActive ? 'bg-sage-100' : ''}`}>
                    <n.icon size={21} />
                  </span>
                  {n.label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
