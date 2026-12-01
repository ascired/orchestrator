export type ColorTheme = 'light' | 'dark'

const storageKey = 'ui-theme'

export function readStoredTheme(): ColorTheme {
  try {
    return localStorage.getItem(storageKey) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export function readAppliedTheme(): ColorTheme {
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'
}

export function applyTheme(next: ColorTheme) {
  document.documentElement.setAttribute('data-theme', next)
  try {
    localStorage.setItem(storageKey, next)
  } catch {
    // The document attribute still carries the choice when storage is blocked.
  }
}

export function applyStoredTheme(): ColorTheme {
  const theme = readStoredTheme()
  applyTheme(theme)
  return theme
}
