import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { storyWorkspace } from '../../.storybook/storyApp';
import DuePicker from './DuePicker.vue';

/** Start and due date with recurrence – on a small sample workspace; commands only log. */
const meta = {
  title: 'Task/DuePicker',
  component: DuePicker,
  render: () => ({
    components: { DuePicker },
    setup: () => {
      const { task } = storyWorkspace();
      const log = (...args: unknown[]) => console.info('[story]', ...args);
      return { task, log };
    },
    template: '<DuePicker :due="task.dueOn" @change="log" />',
  }),
} satisfies Meta;

export default meta;
type Story = StoryObj;

export const Default: Story = {};
