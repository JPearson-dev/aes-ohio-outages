// Light or dark: the system's choice, unless the viewer picks the other one.
// index.html applies a saved pick before the page first shows.
import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'

// The same as in index.html.
const STORAGE_KEY = 'aes-ohio-outages:theme'

const systemDark = window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

const systemTheme = (): Theme => (systemDark.matches ? 'dark' : 'light')
export const currentTheme = (): Theme => (document.documentElement.dataset.theme as Theme | undefined) ?? systemTheme()

// Picking what the system uses anyway goes back to following it.
export function switchTheme() {
  const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark'
  const followSystem = next === systemTheme()
  if (followSystem) delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = next
  try {
    if (followSystem) localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // Storage can be turned off. It still lasts until the page is closed.
  }
  listeners.forEach((listener) => listener())
}

// Returns a function that stops listening.
export function onThemeChange(listener: () => void): () => void {
  listeners.add(listener)
  systemDark.addEventListener('change', listener)
  return () => {
    listeners.delete(listener)
    systemDark.removeEventListener('change', listener)
  }
}

export function useTheme(): Theme {
  return useSyncExternalStore(onThemeChange, currentTheme)
}
