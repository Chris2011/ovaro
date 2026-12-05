import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { storyWorkspace } from '../../.storybook/storyApp';
import TagPicker from './TagPicker.vue';

/** The tags of a task – on a small sample workspace; commands only log. */
const meta = {
  title: 'Task/TagPicker',
  component: TagPicker,
  render: () => ({
    components: { TagPicker },
    setup: () => {
      const { task } = storyWorkspace();
      const log = (...args: unknown[]) => console.info('[story]', ...args);
      return { task, log };
    },
    template: '<TagPicker :task="task" />',
  }),
} satisfies Meta;

export default meta;
type Story = StoryObj;

export const Default: Story = {};
