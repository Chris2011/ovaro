import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvMarkdown from './OvMarkdown.vue';

const meta = {
  title: 'UI/OvMarkdown',
  component: OvMarkdown,
  args: { text: ['## Hello', '- **bold** and *italic*', '- [ ] open item', '', '@[Mara](user:1) see https://example.com'].join('\n') },
  render: (args) => ({ components: { OvMarkdown }, setup: () => ({ args }), template: '<OvMarkdown v-bind="args" />' }),
} satisfies Meta<typeof OvMarkdown>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
