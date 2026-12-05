import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import OvButton from './OvButton.vue';
import OvDialog from './OvDialog.vue';

const meta = {
  title: 'UI/OvDialog',
  component: OvDialog,
  args: { label: 'Command palette', closeLabel: 'Close', open: false },
  render: (args) => ({
    components: { OvDialog, OvButton },
    setup: () => ({ args, open: ref(false) }),
    template: `<OvButton variant="primary" @click="open = true">Open dialog</OvButton>
      <OvDialog v-bind="args" v-model:open="open"><p class="p-6">Escape or a click outside closes it.</p></OvDialog>`,
  }),
} satisfies Meta<typeof OvDialog>;

export default meta;
export const Default: StoryObj<typeof meta> = {};
