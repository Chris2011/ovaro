import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvShortcut from './OvShortcut.vue';

const meta = {
  title: 'UI/OvShortcut',
  component: OvShortcut,
  render: () => ({ components: { OvShortcut }, template: '<OvShortcut>Ctrl+K</OvShortcut>' }),
} satisfies Meta<typeof OvShortcut>;

export default meta;
export const Default: StoryObj<typeof meta> = {};
