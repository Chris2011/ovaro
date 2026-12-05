import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { storyWorkspace } from '../../.storybook/storyApp';
import AssigneePicker from './AssigneePicker.vue';

/** Picks a person – on a small sample workspace; commands only log. */
const meta = {
  title: 'Task/AssigneePicker',
  component: AssigneePicker,
  render: () => ({
    components: { AssigneePicker },
    setup: () => {
      const { ws } = storyWorkspace();
      const log = (...args: unknown[]) => console.info('[story]', ...args);
      return { ws, log };
    },
    template: '<AssigneePicker :assignee-id="ws.meId" @pick="log" />',
  }),
} satisfies Meta;

export default meta;
type Story = StoryObj;

export const Default: Story = {};
