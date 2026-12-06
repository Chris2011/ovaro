import { describe, expect, it } from 'vitest';

/**
 * Every English source text has a German translation next to it, and no German key is left over.
 * Finds the files by pattern, so the test knows no plugin: `<dir>/en.json` pairs with `<dir>/de.json`.
 */
const files = import.meta.glob<Record<string, unknown>>(
  ['/src/shared/i18n/*.json', '/src/plugins/builtin/*/i18n/*.json', '/plugins/*/src/i18n/*.json'],
  {
    eager: true,
    import: 'default',
  },
);

const keys = (obj: object, prefix = ''): string[] =>
  Object.entries(obj).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));

const sources = Object.keys(files).filter((path) => path.endsWith('/en.json'));

describe('German translations', () => {
  it('finds the core and the plugins', () => {
    expect(sources).toContain('/src/shared/i18n/en.json');
    expect(sources.length).toBeGreaterThan(1);
  });

  for (const en of sources) {
    it(`${en}: same keys in de.json`, () => {
      const de = files[en.replace(/en\.json$/, 'de.json')];
      expect(de, `missing ${en.replace(/en\.json$/, 'de.json')}`).toBeDefined();
      const enKeys = new Set(keys(files[en]!));
      const deKeys = new Set(keys(de!));
      expect({ missing: [...enKeys].filter((k) => !deKeys.has(k)), extra: [...deKeys].filter((k) => !enKeys.has(k)) }).toEqual({
        missing: [],
        extra: [],
      });
    });
  }
});
