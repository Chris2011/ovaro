import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Outside src/shared/ui – also in the plugin packages of plugins/ – components use the Ov* library instead of raw controls or daisyUI component classes.
 * This guard keeps it that way (see docs/llm-wiki/ui-and-styling.md).
 */
const SRC = join(__dirname, '../../src');
const DAISY_CLASS = /class="[^"]*\b(btn|card|badge|kbd|menu|alert|radio|input|join|dock|modal|toggle|select|tabs?)(-[\w-]+)?\b/;
const RAW_ELEMENT = /<(button|input|kbd|select|textarea)\b/;

function vueFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return relative(SRC, path).split('\\').join('/') === 'shared/ui' ? [] : vueFiles(path);
    }
    return entry.name.endsWith('.vue') ? [path] : [];
  });
}

describe('UI library usage', () => {
  it('no raw controls or daisyUI classes outside src/shared/ui', () => {
    const offenders = [...vueFiles(SRC), ...vueFiles(join(SRC, '../plugins'))].flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .map((line, i) => ({ line, at: `${relative(SRC, file)}:${i + 1}` }))
        .filter(({ line }) => DAISY_CLASS.test(line) || RAW_ELEMENT.test(line))
        .map(({ at, line }) => `${at}  ${line.trim()}`),
    );
    expect(offenders).toEqual([]);
  });

  it('inside the library, each kind of control has one base component the others build on', () => {
    // daisyUI class (in class attributes or quoted strings) and HTML element → the only file that may use them.
    const BASES = [
      { cls: 'btn', element: null, file: 'OvButton.vue' },
      { cls: 'radio', element: null, file: 'OvRadio.vue' },
      { cls: 'input', element: null, file: 'OvInput.vue' },
      { cls: 'select', element: 'select', file: 'OvSelect.vue' },
      { cls: 'kbd', element: 'kbd', file: 'OvShortcut.vue' },
      { cls: 'toggle', element: null, file: 'OvToggle.vue' },
      { cls: 'range', element: null, file: 'OvRange.vue' },
    ];
    const INPUT_FILES = ['OvInput.vue']; // the only place with a raw <input>
    const BUTTON_FILES = ['OvButton.vue', 'OvDialog.vue']; // OvDialog: native submit button of its backdrop form
    const lib = join(SRC, 'shared/ui');
    const offenders = readdirSync(lib)
      .filter((f) => f.endsWith('.vue'))
      .flatMap((file) => {
        const text = readFileSync(join(lib, file), 'utf8');
        // class / :class attributes, plus quoted strings with a dash in scripts (variant maps like 'btn-primary');
        // plain words such as emit('select') are not classes.
        const classTokens = [...text.matchAll(/:?class="([^"]*)"|'([\w-]*-[\w-]*)'/g)]
          .map((m) => (m[1] ?? m[2])!.replace(/['{}:,?]/g, ' '))
          .join(' ')
          // Tailwind utilities that share a name with a daisyUI component class.
          .replace(/(^|\s)select-(none|text|all|auto)(?=\s|$)/g, ' ');
        const problems = BASES.filter((b) => b.file !== file)
          .filter((b) => new RegExp(`(^|\\s)${b.cls}(-[\\w-]+)?(\\s|$)`).test(classTokens) || (b.element && text.includes(`<${b.element}`)))
          .map((b) => `${file} uses "${b.cls}" – use ${b.file.replace('.vue', '')}`);
        if (!INPUT_FILES.includes(file) && text.includes('<input')) {
          problems.push(`${file} has a raw <input> – use OvInput`);
        }
        if (!BUTTON_FILES.includes(file) && text.includes('<button')) {
          problems.push(`${file} has a raw <button> – use OvButton (variant="bare" for a different look)`);
        }
        return problems;
      });
    expect(offenders).toEqual([]);
  });

  it('every library component has a Storybook story', () => {
    const lib = join(SRC, 'shared/ui');
    const files = readdirSync(lib);
    const SHOWN_ELSEWHERE = ['OvMenuItem.vue']; // in OvMenu.stories.ts
    const missing = files
      .filter((f) => f.endsWith('.vue') && !SHOWN_ELSEWHERE.includes(f))
      .filter((f) => !files.includes(f.replace('.vue', '.stories.ts')));
    expect(missing).toEqual([]);
  });
});
