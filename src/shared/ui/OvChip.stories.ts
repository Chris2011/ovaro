import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvChip from './OvChip.vue';

const meta = {
  title: 'UI/OvChip',
  component: OvChip,
  args: { color: 'green', removeLabel: 'Remove' },
  render: (args) => ({ components: { OvChip }, setup: () => ({ args }), template: '<OvChip v-bind="args">On track</OvChip>' }),
} satisfies Meta<typeof OvChip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
