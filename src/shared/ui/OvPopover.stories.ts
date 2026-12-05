import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvPopover from './OvPopover.vue';

const meta = {
  title: 'UI/OvPopover',
  component: OvPopover,
  args: { label: 'Picker', open: true },
  render: (args) => ({
    components: { OvPopover },
    setup: () => ({ args }),
    template:
      '<OvPopover v-bind="args"><template #trigger="{ toggle }"><span @click="toggle">Open</span></template><p class="p-3">Content</p></OvPopover>',
  }),
} satisfies Meta<typeof OvPopover>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
