import { Navigate, useLocation } from 'react-router-dom'
import { useApp } from '../context/useApp'

// ─────────────────────────────────────────────────────────────────────────────
// ProtectedRoute
//
// Wraps any route that requires authentication.
//   - While the session is restoring from localStorage (authLoading=true),
//     renders nothing to prevent a redirect flash.
//   - If no user is found after restore, saves the intended path and redirects
//     to /login so the user can be sent back after logging in.
//   - If authenticated, renders the children.
// ─────────────────────────────────────────────────────────────────────────────

export default function ProtectedRoute({ children }) {
  const { user, authLoading } = useApp()
  const location = useLocation()

  // Still restoring session — show nothing (prevents flash redirect)
  if (authLoading) return null

  // Carry the requested page (including ?edit=…) to /login so the user lands back on it.
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />

  return children
}
