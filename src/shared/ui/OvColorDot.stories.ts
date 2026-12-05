import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvColorDot from './OvColorDot.vue';

const meta = {
  title: 'UI/OvColorDot',
  component: OvColorDot,
  args: { color: 'blue', size: 'md' },
  render: (args) => ({ components: { OvColorDot }, setup: () => ({ args }), template: '<OvColorDot v-bind="args" />' }),
} satisfies Meta<typeof OvColorDot>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
