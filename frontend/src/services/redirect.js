// Where to go after logging in or signing up: the protected page that sent the
// user to /login (carried in router state as `from`), otherwise the dashboard.
// Only same-app paths are accepted.
export function afterLoginPath(location) {
  const from = location?.state?.from
  const ok = typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') &&
    !/^\/(login|signup)\b/.test(from)
  return ok ? from : '/dashboard'
}
