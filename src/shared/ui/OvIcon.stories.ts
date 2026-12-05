import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvIcon from './OvIcon.vue';

const meta = {
  title: 'UI/OvIcon',
  component: OvIcon,
  args: { name: 'board', size: 24 },
  render: (args) => ({ components: { OvIcon }, setup: () => ({ args }), template: '<OvIcon v-bind="args" />' }),
} satisfies Meta<typeof OvIcon>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
