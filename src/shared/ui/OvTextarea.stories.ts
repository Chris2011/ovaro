import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import OvTextarea from './OvTextarea.vue';

const meta = {
  title: 'UI/OvTextarea',
  component: OvTextarea,
  args: { rows: 2, modelValue: '' },
  render: (args) => ({
    components: { OvTextarea },
    setup: () => ({ args, text: ref('') }),
    template: '<OvTextarea v-bind="args" v-model="text" placeholder="Ask something…" aria-label="Message" />',
  }),
} satisfies Meta<typeof OvTextarea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
/** Taller, for longer texts. */
export const Tall: Story = { args: { rows: 5 } };
