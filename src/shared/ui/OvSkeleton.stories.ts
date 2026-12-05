import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvSkeleton from './OvSkeleton.vue';
import OvSkeletonRows from './OvSkeletonRows.vue';

const meta = {
  title: 'UI/OvSkeleton',
  component: OvSkeleton,
  render: () => ({
    components: { OvSkeleton, OvSkeletonRows },
    template: `<div class="flex w-96 flex-col gap-4">
      <div class="flex items-center gap-2"><OvSkeleton circle class="size-8" /><OvSkeleton class="h-4 w-40" /></div>
      <OvSkeletonRows :rows="4" label="Loading tasks" />
    </div>`,
  }),
} satisfies Meta<typeof OvSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
