import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { storyWorkspace } from '../../.storybook/storyApp';
import FieldEditor from './FieldEditor.vue';

/** Edits one custom field of a task – on a small sample workspace; commands only log. */
const meta = {
  title: 'Task/FieldEditor',
  component: FieldEditor,
  render: () => ({
    components: { FieldEditor },
    setup: () => {
      const { task, field } = storyWorkspace();
      const log = (...args: unknown[]) => console.info('[story]', ...args);
      return { task, field, log };
    },
    template: '<FieldEditor :task="task" :field="field" />',
  }),
} satisfies Meta;

export default meta;
type Story = StoryObj;

export const Default: Story = {};
