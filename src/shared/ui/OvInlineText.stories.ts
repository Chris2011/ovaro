import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvInlineText from './OvInlineText.vue';

const meta = {
  title: 'UI/OvInlineText',
  component: OvInlineText,
  args: { value: 'Write page copy', label: 'Task name', size: 'lg' },
  render: (args) => ({ components: { OvInlineText }, setup: () => ({ args }), template: '<OvInlineText v-bind="args" />' }),
} satisfies Meta<typeof OvInlineText>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
