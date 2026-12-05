import type { StorybookConfig } from '@storybook/vue3-vite';

// Stories live next to their component: the UI library and the task widgets (with a small workspace, storyApp.ts); the project's vite.config.ts (Vue, Tailwind, `@` alias) is reused.
const config: StorybookConfig = {
  stories: ['../src/shared/ui/**/*.stories.ts', '../src/task/**/*.stories.ts'],
  framework: '@storybook/vue3-vite',
};

export default config;
