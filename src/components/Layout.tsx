import { NavLink, Outlet } from 'react-router-dom';
import { BarChart3, Database, Euro, LayoutDashboard, Settings, Target, Utensils } from 'lucide-react';
import { Suspense } from 'react';
import { Spinner } from './ui';

export const NAV = [
  { to: '/', label: 'Dashboard', short: 'Home', icon: LayoutDashboard },
  { to: '/tracker', label: 'Food Tracker', short: 'Food', icon: Utensils },
  { to: '/expenses', label: 'Expenses', short: 'Spend', icon: Euro },
  { to: '/foods', label: 'Food Database', short: 'Foods', icon: Database },
  { to: '/goals', label: 'Goals', short: 'Goals', icon: Target },
  { to: '/history', label: 'History', short: 'History', icon: BarChart3 },
  { to: '/settings', label: 'Settings', short: 'More', icon: Settings },
];

function Logo() {
  return (
    <div className="flex items-center gap-2 px-3 py-2">
      <span className="grid h-7 w-7 place-items-center rounded-full bg-accent-700 dark:bg-accent-600">
        <span className="h-3.5 w-3.5 rounded-full border-2 border-white" />
      </span>
      <span className="text-lg font-semibold tracking-tight">Plate</span>
    </div>
  );
}

export function Layout() {
  return (
    <div className="min-h-dvh md:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900 md:flex">
        <Logo />
        <nav className="mt-4 flex flex-col gap-0.5" aria-label="Main">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-white'
                }`
              }
            >
              <Icon className="h-[18px] w-[18px]" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
        <p className="muted mt-auto px-3 pb-1 text-xs">Made by Shashi Awari</p>
      </aside>

      <main className="mx-auto w-full max-w-5xl px-4 pb-28 pt-5 sm:px-6 md:pb-10 md:pt-8">
        <Suspense fallback={<Spinner />}>
          <Outlet />
        </Suspense>
      </main>

      {/* Mobile bottom navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95 md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Main"
      >
        <div className="grid grid-cols-7">
          {NAV.map(({ to, short, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium ${
                  isActive ? 'text-accent-700 dark:text-accent-500' : 'text-zinc-500 dark:text-zinc-400'
                }`
              }
            >
              <Icon className="h-5 w-5" aria-hidden />
              {short}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
