import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvEmpty from './OvEmpty.vue';

const meta = {
  title: 'UI/OvEmpty',
  component: OvEmpty,
  args: { icon: 'inbox', title: 'All caught up', text: 'Nothing new in your inbox.' },
  render: (args) => ({ components: { OvEmpty }, setup: () => ({ args }), template: '<OvEmpty v-bind="args" />' }),
} satisfies Meta<typeof OvEmpty>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
