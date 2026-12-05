import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { storyWorkspace } from '../../.storybook/storyApp';
import ActivityFeed from './ActivityFeed.vue';

/** Comments and history of a task – on a small sample workspace; commands only log. */
const meta = {
  title: 'Task/ActivityFeed',
  component: ActivityFeed,
  render: () => ({
    components: { ActivityFeed },
    setup: () => {
      const { task } = storyWorkspace();
      const log = (...args: unknown[]) => console.info('[story]', ...args);
      return { task, log };
    },
    template: '<div class="w-96"><ActivityFeed :target="{ type: \'task\', id: task.id }" /></div>',
  }),
} satisfies Meta;

export default meta;
type Story = StoryObj;

export const Default: Story = {};
