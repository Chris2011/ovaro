import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvBadge from './OvBadge.vue';

const meta = {
  title: 'UI/OvBadge',
  component: OvBadge,
  argTypes: { tone: { control: 'select', options: ['neutral', 'success', 'error', 'primary'] } },
  args: { tone: 'neutral' },
  render: (args) => ({ components: { OvBadge }, setup: () => ({ args }), template: '<OvBadge v-bind="args">active</OvBadge>' }),
} satisfies Meta<typeof OvBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Neutral: Story = {};
export const Success: Story = { args: { tone: 'success' } };
export const Failure: Story = { args: { tone: 'error' } };
export const Primary: Story = { args: { tone: 'primary' } };
