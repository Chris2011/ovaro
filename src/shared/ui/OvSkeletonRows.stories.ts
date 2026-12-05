import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvSkeletonRows from './OvSkeletonRows.vue';

const meta = {
  title: 'UI/OvSkeletonRows',
  component: OvSkeletonRows,
  args: { rows: 5, label: 'Loading tasks' },
  render: (args) => ({
    components: { OvSkeletonRows },
    setup: () => ({ args }),
    template: '<div class="w-96"><OvSkeletonRows v-bind="args" /></div>',
  }),
} satisfies Meta<typeof OvSkeletonRows>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
