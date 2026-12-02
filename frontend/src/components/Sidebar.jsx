import { useRef, useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useApp } from '../context/useApp'

const NAV_ITEMS = [
  { label: 'Dashboard',         icon: 'dashboard',   path: '/dashboard' },
  { label: 'Clients',           icon: 'group',        path: '/clients' },
  { label: 'Contract Builder',  icon: 'gavel',        path: '/contract-builder' },
  { label: 'Invoice Generator', icon: 'receipt_long', path: '/invoice-generator' },
  { label: 'My Generations',    icon: 'history',      path: '/my-generations' },
]

const MOBILE_QUERY = '(max-width: 767px)'

// Below the md breakpoint the sidebar becomes an off-canvas drawer.
function useIsMobile() {
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches)
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY)
    const onChange = e => setIsMobile(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return isMobile
}

export default function Sidebar({ active }) {
  const navigate = useNavigate()
  const { user, logout, sidebarCollapsed, toggleSidebar } = useApp()
  const isMobile = useIsMobile()

  const displayFullName = user?.name  ?? 'Alex Morgan'
  const displayEmail    = user?.email ?? 'alex@billcraft.io'
  const avatarInitial   = displayFullName.trim().charAt(0).toUpperCase()

  const location = useLocation()
  const [menuOpen,   setMenuOpen]   = useState(false)
  const [drawerState, setDrawerOpen] = useState(false)
  const [navigating, setNavigating] = useState(false)
  const menuRef      = useRef(null)
  const menuBtnRef   = useRef(null)
  const openBtnRef   = useRef(null)
  const closeBtnRef  = useRef(null)

  // On mobile the drawer is always full width; the collapsed rail is desktop-only.
  const collapsed    = !isMobile && sidebarCollapsed
  const sidebarWidth = collapsed ? 60 : 260
  // The drawer only exists in the mobile layout; resizing to desktop hides it.
  const drawerOpen   = isMobile && drawerState
  const drawerHidden = isMobile && !drawerOpen

  // Pages offset their content with the --sidebar-w variable (see .app-main in index.css).
  useEffect(() => {
    document.documentElement.style.setProperty('--sidebar-w', `${sidebarCollapsed ? 60 : 260}px`)
  }, [sidebarCollapsed])

  useEffect(() => {
    const t = setTimeout(() => setNavigating(false), 50)
    return () => clearTimeout(t)
  }, [location.pathname])

  // The dropdown can't be open on the collapsed rail.
  const menuShown = menuOpen && !collapsed

  // Drawer: focus the close button on open, return focus to the opener on close.
  const wasOpen = useRef(false)
  useEffect(() => {
    if (drawerOpen) closeBtnRef.current?.focus()
    else if (wasOpen.current) openBtnRef.current?.focus()
    wasOpen.current = drawerOpen
  }, [drawerOpen])

  useEffect(() => {
    function handleOutsideClick(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false)
    }
    function handleKey(e) {
      if (e.key !== 'Escape') return
      if (menuShown) { setMenuOpen(false); menuBtnRef.current?.focus() }
      else if (drawerOpen) setDrawerOpen(false)
    }
    if (menuShown) document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleKey)
    }
  }, [menuShown, drawerOpen])

  function navTo(path) {
    setDrawerOpen(false)
    if (location.pathname === path) return
    setNavigating(true)
    setTimeout(() => navigate(path), 300)
  }

  function handleLogout() {
    setMenuOpen(false)
    setDrawerOpen(false)
    setNavigating(true)
    setTimeout(() => {
      navigate('/', { replace: true })
      setTimeout(() => logout(), 10)
    }, 300)
  }

  return (
    <>
    {/* Page-transition overlay */}
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        top: 0,
        left: isMobile ? 0 : sidebarWidth,
        right: 0,
        bottom: 0,
        background: '#0a0a0a',
        opacity: navigating ? 1 : 0,
        transition: 'opacity 300ms ease-in-out',
        pointerEvents: navigating ? 'all' : 'none',
        zIndex: 40,
      }}
    />

    {/* Mobile top bar with the drawer toggle */}
    {isMobile && (
      <header className="fixed top-0 left-0 right-0 h-14 z-30 flex items-center gap-2 px-2 bg-[#111111] border-b border-[#27272a]"
        style={{ paddingTop: 'env(safe-area-inset-top)', paddingLeft: 'max(0.5rem, env(safe-area-inset-left))' }}>
        <button
          ref={openBtnRef}
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={drawerOpen}
          aria-controls="app-sidebar"
          className="size-11 flex items-center justify-center rounded-lg text-[#22c55e] hover:bg-white/5"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[26px]">menu</span>
        </button>
        <span className="font-cursive text-xl text-[#22c55e] select-none">BillCraft</span>
      </header>
    )}

    {/* Mobile backdrop */}
    {isMobile && drawerOpen && (
      <div aria-hidden="true" className="fixed inset-0 z-40 bg-black/60" onClick={() => setDrawerOpen(false)} />
    )}

    <aside
      id="app-sidebar"
      aria-label="Main navigation"
      inert={drawerHidden ? true : undefined}
      style={{
        width: sidebarWidth,
        transform: drawerHidden ? 'translateX(-100%)' : 'none',
        transition: 'width 300ms ease-in-out, transform 250ms ease-out',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
      className="h-dvh bg-[#111111] border-r border-[#27272a] flex flex-col justify-between shrink-0 fixed left-0 top-0 z-50 overflow-hidden"
    >
      <div className="flex flex-col flex-grow">

        {/* Top: Brand (expanded) / Toggle button (always) */}
        <div className="h-20 flex items-center border-b border-[#27272a]/50 shrink-0"
          style={{ justifyContent: collapsed ? 'center' : 'space-between', padding: collapsed ? '0' : '0 16px 0 24px' }}
        >
          {/* Logo — only visible when expanded */}
          {!collapsed && (
            <div className="relative">
              <div className="absolute -inset-4 bg-[#22c55e]/10 rounded-full blur-xl opacity-30 pointer-events-none" />
              <p className="font-cursive text-2xl text-[#22c55e] tracking-wide relative z-10 drop-shadow-sm select-none">
                BillCraft
              </p>
            </div>
          )}

          {/* Toggle button: collapses the rail on desktop, closes the drawer on mobile */}
          <button
            ref={closeBtnRef}
            type="button"
            onClick={isMobile ? () => setDrawerOpen(false) : () => { setMenuOpen(false); toggleSidebar() }}
            aria-label={isMobile ? 'Close navigation menu' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={isMobile ? drawerOpen : !collapsed}
            aria-controls="app-sidebar"
            title={isMobile ? 'Close menu' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="size-11 flex items-center justify-center rounded-lg text-[#22c55e] hover:bg-white/5"
          >
            <span aria-hidden="true" className="material-symbols-outlined" style={{ fontSize: '24px' }}>
              {isMobile ? 'close' : collapsed ? 'menu' : 'menu_open'}
            </span>
          </button>
        </div>

        {/* Nav links */}
        <nav aria-label="Primary" className="flex flex-col gap-1 p-2 flex-grow" style={{ padding: collapsed ? '8px 0' : '16px' }}>
          {NAV_ITEMS.map(({ label, icon, path }) => {
            const isActive = location.pathname === path || path === '/' + active
            return (
              <button
                key={path}
                type="button"
                onClick={() => navTo(path)}
                title={collapsed ? label : undefined}
                aria-label={collapsed ? label : undefined}
                aria-current={isActive ? 'page' : undefined}
                className={collapsed
                  ? `flex items-center justify-center w-full min-h-11 rounded-lg transition-colors duration-300 ${isActive ? 'bg-[#22c55e]/15' : 'hover:bg-white/5'}`
                  : `flex items-center gap-3 px-3 min-h-11 rounded-lg transition-colors duration-200 ease-in-out w-full text-left ${
                    isActive
                      ? 'bg-[#22c55e]/15 text-[#22c55e]'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
              >
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined"
                  style={{
                    fontSize: '22px',
                    color: collapsed
                      ? isActive ? '#22c55e' : '#94a3b8'
                      : undefined,
                  }}
                >
                  {icon}
                </span>
                {!collapsed && (
                  <span className={`text-sm ${isActive ? 'font-semibold' : 'font-medium'}`}>{label}</span>
                )}
              </button>
            )
          })}
        </nav>
      </div>

      {/* User profile */}
      <div className="flex flex-col">
        <div className="p-4 border-t border-[#27272a]/50 bg-[#111111]"
          style={{ padding: collapsed ? '12px 0' : '16px' }}
        >
          <div className="relative" ref={menuRef}>

            {collapsed ? (
              /* Collapsed: avatar only, no action */
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <div className="size-9 rounded-full bg-[#22c55e]/20 border-2 border-[#22c55e]/40 flex items-center justify-center shrink-0" aria-hidden="true">
                  <span className="text-sm font-bold text-[#22c55e] select-none">{avatarInitial}</span>
                </div>
              </div>
            ) : (
              <>
                {/* Profile row (the ⋮ button is the control) */}
                <div className="flex items-center gap-3 p-2 rounded-lg">
                  <div className="size-9 rounded-full bg-[#22c55e]/20 border-2 border-[#22c55e]/40 flex items-center justify-center shrink-0" aria-hidden="true">
                    <span className="text-sm font-bold text-[#22c55e] select-none">{avatarInitial}</span>
                  </div>
                  <div className="flex flex-col overflow-hidden">
                    <p className="text-sm font-semibold text-white truncate">{displayFullName}</p>
                    <p className="text-xs text-slate-500 truncate">{displayEmail}</p>
                  </div>
                  <button
                    ref={menuBtnRef}
                    type="button"
                    onClick={() => setMenuOpen(v => !v)}
                    aria-label="Account menu"
                    aria-haspopup="menu"
                    aria-expanded={menuShown}
                    className="ml-auto size-11 flex items-center justify-center rounded-md text-slate-500 hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-lg">more_vert</span>
                  </button>
                </div>

                {/* Dropdown */}
                {menuShown && (
                  <div role="menu" aria-label="Account" className="absolute bottom-full left-0 mb-2 w-full bg-[#1a1a1a] border border-[#27272a] rounded-lg shadow-xl overflow-hidden z-50">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setMenuOpen(false); navTo('/profile') }}
                      className="flex items-center gap-2 w-full px-4 min-h-11 text-sm font-medium text-[#f5f5f5] hover:bg-white/5 transition-colors text-left"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-slate-400">manage_accounts</span>
                      Edit Profile
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="flex items-center gap-2 w-full px-4 min-h-11 text-sm font-medium text-[#ef4444] hover:bg-[#ef4444]/10 transition-colors text-left"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[18px]">logout</span>
                      Logout
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </aside>
    </>
  )
}
