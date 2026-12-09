import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import OvCheckbox from './OvCheckbox.vue';

const meta = {
  title: 'UI/OvCheckbox',
  component: OvCheckbox,
  args: { label: "Don't ask again", modelValue: false },
  render: (args) => ({
    components: { OvCheckbox },
    setup: () => ({ args, on: ref(false) }),
    template: '<OvCheckbox v-bind="args" v-model="on" /><p class="mt-2 text-sm">Value: {{ on }}</p>',
  }),
} satisfies Meta<typeof OvCheckbox>;

export default meta;
export const Default: StoryObj<typeof meta> = {};
