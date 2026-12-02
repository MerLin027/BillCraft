import { createContext, useContext } from 'react'

// The context object and its hook live apart from <AppProvider> so that
// AppContext.jsx exports only a component (keeps React Fast Refresh working).
export const AppContext = createContext()

export function useApp() {
  return useContext(AppContext)
}
