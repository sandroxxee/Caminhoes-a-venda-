export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'cv_theme_mode';

/**
 * Resolves the active theme mode. Defaults to 'light' (Fundo Branco)
 * unless the user explicitly persisted 'dark' (Navy Escuro).
 */
export function resolveInitialTheme(stored?: string | null): ThemeMode {
  return stored === 'dark' ? 'dark' : 'light';
}

export function toggleThemeMode(current: ThemeMode): ThemeMode {
  return current === 'light' ? 'dark' : 'light';
}

export function getThemeToggleMeta(theme: ThemeMode): {
  currentLabel: string;
  nextLabel: string;
  ariaLabel: string;
} {
  if (theme === 'light') {
    return {
      currentLabel: 'Fundo Branco',
      nextLabel: 'Navy Escuro',
      ariaLabel: 'Alternar para tema Navy Escuro',
    };
  }
  return {
    currentLabel: 'Navy Escuro',
    nextLabel: 'Fundo Branco',
    ariaLabel: 'Alternar para tema Fundo Branco',
  };
}
