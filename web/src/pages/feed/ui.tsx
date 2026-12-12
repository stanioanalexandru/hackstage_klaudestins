import { useEffect, useRef, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import './theme.css'

// Drawn SVG icons in the text colour. No emoji in the app.
type IconName =
  | 'flame' | 'pin' | 'sound-off' | 'bolt' | 'ticket' | 'home' | 'eye'
  | 'check' | 'burst' | 'wave' | 'arrow-up-right' | 'arrow-left' | 'upload'
  | 'play' | 'plus' | 'podium' | 'film' | 'shield' | 'logout'
  | 'close' | 'eye-off' | 'sound-on' | 'download'

const PATHS: Record<IconName, ReactNode> = {
  flame: <path d="M12 2.5c.8 3.2 4.8 5.3 4.8 10a4.8 4.8 0 0 1-9.6 0c0-2 .9-3.4 2-4.5.1 1.8 1 2.8 2 2.8-.2-3 .2-5.6.8-8.3z" />,
  pin: <path d="M12 16v6M8.5 3h7l-1 6.2 3.5 3.8H6l3.5-3.8z" />,
  'sound-off': <path d="M11 5 6.5 9H3v6h3.5L11 19zM16 9.5l5 5M21 9.5l-5 5" />,
  bolt: <path d="M13 2.5 4.5 13.5h6.5l-1 8 8.5-11h-6.5z" />,
  ticket: <path d="M3 7.5h18V10a2 2 0 0 0 0 4v2.5H3V14a2 2 0 0 0 0-4zM14 7.5v2M14 11v2M14 14.5v2" />,
  home: <path d="M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5" />,
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7" />,
  burst: <path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5M5.3 5.3l3.5 3.5M15.2 15.2l3.5 3.5M5.3 18.7l3.5-3.5M15.2 8.8l3.5-3.5" />,
  wave: <path d="M2.5 12c2.4-4.5 4.8-4.5 7.2 0s4.8 4.5 7.2 0c1.4-2.6 3-3.4 4.6-2.4" />,
  'arrow-up-right': <path d="M7 17 17 7M8.5 7H17v8.5" />,
  'arrow-left': <path d="M19 12H5M11 6l-6 6 6 6" />,
  upload: <path d="M12 15.5V4M7 9l5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />,
  play: <path d="M7.5 4.8v14.4a.8.8 0 0 0 1.2.7l11.4-7.2a.8.8 0 0 0 0-1.4L8.7 4.1a.8.8 0 0 0-1.2.7z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  podium: <path d="M9 20V9.5h6V20M3.5 20v-6h5.5M15 20v-8h5.5v8M2.5 20h19M12 3.5v3" />,
  film: <path d="M4 4.5h16v15H4zM8 4.5v15M16 4.5v15M4 9h4M4 15h4M16 9h4M16 15h4" />,
  shield: <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6zM8.8 12l2.2 2.2 4.4-4.4" />,
  logout: <path d="M14 4.5h4.5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H14M10 16l4-4-4-4M14 12H3.5" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  'eye-off': <path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-2.6 3.3M6.6 6.6C4 8.2 2.5 12 2.5 12S6 18.5 12 18.5c1.7 0 3.2-.5 4.4-1.2" />,
  'sound-on': <path d="M11 5 6.5 9H3v6h3.5L11 19zM15.5 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />,
  download: <path d="M12 4v11.5M7 11l5 5 5-5M4 20h16" />,
}

export function Icon({ name, size = 18, filled = false, className }: { name: IconName; size?: number; filled?: boolean; className?: string }) {
  return (
    <svg
      className={`pl-icon ${className ?? ''}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {PATHS[name]}
    </svg>
  )
}

// Backdrop: night sky with stars and the planet (Nibiru) rising on the horizon, lit on its rim.
export function Backdrop() {
  return (
    <div className="pl-bg" aria-hidden>
      <span className="pl-stars" />
      <span className="pl-orbit" />
      <span className="pl-planet" />
    </div>
  )
}

// Short confirmation at the top of the screen. Disappears by itself after `ms` (default 4 s).
export function Toast({ children, onDone, ms = 4000 }: { children: ReactNode; onDone: () => void; ms?: number }) {
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    const t = setTimeout(() => done.current(), ms)
    return () => clearTimeout(t)
  }, [ms])
  return (
    <div className="pl-toast" role="status">
      <Icon name="flame" size={16} filled />
      {children}
    </div>
  )
}

// Bottom sheet dialog: scrim + glass panel. Escape and the scrim close it; focus moves into it.
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLElement>('input, button:not([data-close])')?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      back?.focus()
    }
  }, [onClose])
  return (
    <>
      <div className="pl-scrim" onClick={onClose} aria-hidden />
      <div ref={ref} className="pl pl-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <span className="pl-sheet-grip" aria-hidden />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>{title}</h2>
          <button type="button" className="pl-iconbtn" onClick={onClose} aria-label="Close" data-close>
            <Icon name="close" size={18} />
          </button>
        </div>
        {children}
      </div>
    </>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={`pl-logo ${className ?? ''}`}>
      PULSE<i className="pl-logo-dot" />
    </span>
  )
}

// Public app bottom bar (floating glass). Upload is the main action, so it sits in the middle, in magenta.
const TABS = [
  { to: '/', label: 'Feed', icon: 'play' as const },
  { to: '/urca', label: 'Upload', icon: 'plus' as const, primary: true },
  { to: '/clasament', label: 'Ranking', icon: 'podium' as const },
]

export function TabBar() {
  return (
    <nav className="pl pl-tabbar" aria-label="Navigation">
      <div className="pl-tabbar-in pl-glass">
        {TABS.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end
            className={({ isActive }) => `pl-tab${t.primary ? ' pl-tab-primary' : ''}${isActive ? ' is-on' : ''}`}
          >
            <span className="pl-tab-icon">
              <Icon name={t.icon} size={t.primary ? 20 : 22} filled={t.icon === 'play'} />
            </span>
            <span className="pl-tab-label">{t.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

// Crew side (/studio, /admin): same identity, but a work tool, not the festival app.
// Still planet backdrop, glass header with the two tools and sign out.
export function StaffShell({ children, onSignOut }: { children: ReactNode; onSignOut?: () => void }) {
  return (
    <div className="pl ps-shell">
      <Backdrop />
      <header className="pl-staffbar">
        <div className="pl-staffbar-in pl-glass">
          <Link to="/studio" className="pl-staff-brand">
            <Logo />
            <span className="pl-staff-badge">Crew</span>
          </Link>
          <nav className="pl-staff-tabs" aria-label="Tools">
            <NavLink to="/studio" className={({ isActive }) => `pl-staff-tab${isActive ? ' is-on' : ''}`}>
              <Icon name="film" size={16} /> Make ads
            </NavLink>
            <NavLink to="/admin/ads" className={({ isActive }) => `pl-staff-tab${isActive ? ' is-on' : ''}`}>
              <Icon name="upload" size={16} /> Upload footage
            </NavLink>
            <NavLink to="/admin" end className={({ isActive }) => `pl-staff-tab${isActive ? ' is-on' : ''}`}>
              <Icon name="shield" size={16} /> Moderation
            </NavLink>
            <Link to="/clasament?crew=1" className="pl-staff-tab">
              <Icon name="podium" size={16} /> Ad results
            </Link>
          </nav>
          <div className="pl-staff-actions">
            <a href="/" target="_blank" rel="noreferrer" className="pl-staff-link">
              Public app <Icon name="arrow-up-right" size={14} />
            </a>
            {onSignOut && (
              <button className="pl-staff-out" onClick={onSignOut} aria-label="Sign out">
                <Icon name="logout" size={16} />
                <span>Sign out</span>
              </button>
            )}
          </div>
        </div>
      </header>
      <div className="pl-staff-body">{children}</div>
    </div>
  )
}
