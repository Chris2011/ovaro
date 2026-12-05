import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Lint and format scripts take folders, never a shell glob: `*.ts` is expanded by bash (CI) but reaches the tool as a
 * pattern on Windows, where it narrowed the whole check to TypeScript – Markdown slipped through to CI.
 */
describe('tooling', () => {
  it('lint and format scripts name folders, no globs', () => {
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'));
    for (const name of ['lint', 'lint:fix', 'format', 'format:check']) {
      expect(scripts[name], name).not.toMatch(/[*?]/);
    }
  });
});
