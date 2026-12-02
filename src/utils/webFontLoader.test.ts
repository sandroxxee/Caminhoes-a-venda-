import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ESSENTIAL_GOOGLE_FONTS_URL,
  EXTENDED_GOOGLE_FONTS_URL,
  injectFontStylesheet,
  initWebFontLoader,
} from './webFontLoader';

test('essential font URL only requests core 400/700 weights with display=swap', () => {
  assert.match(ESSENTIAL_GOOGLE_FONTS_URL, /display=swap/);
  assert.match(ESSENTIAL_GOOGLE_FONTS_URL, /Plus\+Jakarta\+Sans:wght@400;700/);
  assert.match(ESSENTIAL_GOOGLE_FONTS_URL, /Outfit:wght@700/);
  assert.equal(ESSENTIAL_GOOGLE_FONTS_URL.includes('JetBrains'), false);
  assert.equal(ESSENTIAL_GOOGLE_FONTS_URL.includes('900'), false);
  assert.match(EXTENDED_GOOGLE_FONTS_URL, /JetBrains\+Mono/);
  assert.match(EXTENDED_GOOGLE_FONTS_URL, /display=swap/);
});

test('injectFontStylesheet inserts non-blocking print stylesheet once and switches media on load', () => {
  const created: Array<{
    id: string;
    rel: string;
    href: string;
    media: string;
    onload?: () => void;
  }> = [];

  const fakeDoc = {
    getElementById: (id: string) => created.find((el) => el.id === id) ?? null,
    head: {
      querySelector: () => null,
      appendChild: (el: any) => created.push(el),
    },
    createElement: () => ({ id: '', rel: '', href: '', media: '' }),
  } as unknown as Document;

  let loadedCalls = 0;
  const first = injectFontStylesheet(ESSENTIAL_GOOGLE_FONTS_URL, 'cv-fonts-essential', fakeDoc, () => {
    loadedCalls += 1;
  });
  const second = injectFontStylesheet(ESSENTIAL_GOOGLE_FONTS_URL, 'cv-fonts-essential', fakeDoc);

  assert.equal(first, true);
  assert.equal(second, false);
  assert.equal(created.length, 1);
  assert.equal(created[0].rel, 'stylesheet');
  assert.equal(created[0].media, 'print');

  created[0].onload?.();
  assert.equal(created[0].media, 'all');
  assert.equal(loadedCalls, 1);
});

test('initWebFontLoader skips extended fonts when network is constrained', () => {
  const created: Array<{ id: string; href: string; media: string; onload?: () => void }> = [];
  const addedClasses: string[] = [];

  const fakeDoc = {
    documentElement: {
      classList: {
        add: (cls: string) => addedClasses.push(cls),
      },
    },
    getElementById: (id: string) => created.find((el) => el.id === id) ?? null,
    head: {
      querySelector: () => null,
      appendChild: (el: any) => created.push(el),
    },
    createElement: () => ({ id: '', rel: '', href: '', media: '' }),
  } as unknown as Document;

  const cleanup = initWebFontLoader({
    doc: fakeDoc,
    constrainedNetwork: true,
  });

  assert.equal(created.length, 1);
  assert.equal(created[0].id, 'cv-fonts-essential');
  created[0].onload?.();
  assert.deepEqual(addedClasses, ['fonts-essential-ready']);
  assert.equal(created.length, 1);
  cleanup();
});
