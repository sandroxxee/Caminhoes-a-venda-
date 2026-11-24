import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getThemeToggleMeta,
  resolveInitialTheme,
  toggleThemeMode,
} from './themeMode';

test('resolveInitialTheme defaults to light (Fundo Branco) when unset or unrecognized', () => {
  assert.equal(resolveInitialTheme(null), 'light');
  assert.equal(resolveInitialTheme(undefined), 'light');
  assert.equal(resolveInitialTheme(''), 'light');
  assert.equal(resolveInitialTheme('light'), 'light');
  assert.equal(resolveInitialTheme('dark'), 'dark');
});

test('toggleThemeMode flips cleanly between light and dark', () => {
  assert.equal(toggleThemeMode('light'), 'dark');
  assert.equal(toggleThemeMode('dark'), 'light');
});

test('getThemeToggleMeta returns clear labels for both themes', () => {
  const lightMeta = getThemeToggleMeta('light');
  assert.equal(lightMeta.currentLabel, 'Fundo Branco');
  assert.equal(lightMeta.nextLabel, 'Navy Escuro');

  const darkMeta = getThemeToggleMeta('dark');
  assert.equal(darkMeta.currentLabel, 'Navy Escuro');
  assert.equal(darkMeta.nextLabel, 'Fundo Branco');
});
