import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvCheck from './OvCheck.vue';

const meta = {
  title: 'UI/OvCheck',
  component: OvCheck,
  args: { label: 'Mark complete', shape: 'task', modelValue: false },
  render: (args) => ({ components: { OvCheck }, setup: () => ({ args }), template: '<OvCheck v-bind="args" />' }),
} satisfies Meta<typeof OvCheck>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
