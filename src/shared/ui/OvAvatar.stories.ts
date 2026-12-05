import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvAvatar from './OvAvatar.vue';

const meta = {
  title: 'UI/OvAvatar',
  component: OvAvatar,
  args: { name: 'Mara Schulz', color: 'purple', size: 'md' },
  render: (args) => ({ components: { OvAvatar }, setup: () => ({ args }), template: '<OvAvatar v-bind="args" />' }),
} satisfies Meta<typeof OvAvatar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
