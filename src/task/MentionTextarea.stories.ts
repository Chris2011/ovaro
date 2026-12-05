import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { storyWorkspace } from '../../.storybook/storyApp';
import MentionTextarea from './MentionTextarea.vue';

/** Text with mentions – on a small sample workspace; commands only log. */
const meta = {
  title: 'Task/MentionTextarea',
  component: MentionTextarea,
  render: () => ({
    components: { MentionTextarea },
    setup: () => {
      const { ws } = storyWorkspace();
      const log = (...args: unknown[]) => console.info('[story]', ...args);
      const text = ref('Thanks @Grace');
      return { ws, log, text };
    },
    template: '<div class="w-96"><MentionTextarea v-model="text" label="Comment" placeholder="Write a comment" /></div>',
  }),
} satisfies Meta;

export default meta;
type Story = StoryObj;

export const Default: Story = {};
