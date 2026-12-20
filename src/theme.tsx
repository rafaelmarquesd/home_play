// Tema claro / escuro. "auto" segue o tema do celular.
import { useEffect, useState } from 'react'

export type ThemeChoice = 'light' | 'dark' | 'auto'
const KEY = 'homeplay-theme'
const media = window.matchMedia('(prefers-color-scheme: dark)')

export function getChoice(): ThemeChoice {
  return (localStorage.getItem(KEY) as ThemeChoice) || 'auto'
}

export function resolved(choice = getChoice()): 'light' | 'dark' {
  return choice === 'auto' ? (media.matches ? 'dark' : 'light') : choice
}

export function applyTheme(choice = getChoice()) {
  const t = resolved(choice)
  document.documentElement.dataset.theme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0d1524' : '#f5efe6')
}

const listeners = new Set<() => void>()
media.addEventListener('change', () => {
  applyTheme()
  listeners.forEach((l) => l())
})

export function setChoice(choice: ThemeChoice) {
  localStorage.setItem(KEY, choice)
  applyTheme(choice)
  listeners.forEach((l) => l())
}

export function useTheme() {
  const [, force] = useState(0)
  useEffect(() => {
    const l = () => force((n) => n + 1)
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }, [])
  const choice = getChoice()
  return {
    choice,
    theme: resolved(choice),
    set: setChoice,
    toggle: () => setChoice(resolved(choice) === 'dark' ? 'light' : 'dark'),
  }
}

export function ThemeButton() {
  const { theme, toggle } = useTheme()
  return (
    <button className="theme-fab" onClick={toggle} aria-label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}>
      {theme === 'dark' ? '☀️' : '🌙'}
    </button>
  )
}
