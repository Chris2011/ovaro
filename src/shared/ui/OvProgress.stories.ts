import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvProgress from './OvProgress.vue';

const meta = {
  title: 'UI/OvProgress',
  component: OvProgress,
  args: { value: 2, max: 5, label: 'Exercise 2 of 5' },
  decorators: [() => ({ template: '<div class="max-w-sm"><story /></div>' })],
} satisfies Meta<typeof OvProgress>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Started: Story = {};
export const Done: Story = { args: { value: 5, label: 'Exercise 5 of 5' } };
