import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvPageHeader from './OvPageHeader.vue';

const meta = {
  title: 'UI/OvPageHeader',
  component: OvPageHeader,
  args: { title: 'What do you want to do today?', subtitle: 'Tap a tile. You cannot break anything.' },
} satisfies Meta<typeof OvPageHeader>;

export default meta;
export const Default: StoryObj<typeof meta> = {};
