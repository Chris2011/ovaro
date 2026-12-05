import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import OvToggle from './OvToggle.vue';

const meta = {
  title: 'UI/OvToggle',
  component: OvToggle,
  args: { label: 'Show scale', modelValue: true },
  render: (args) => ({
    components: { OvToggle },
    setup: () => ({ args, on: ref(true) }),
    template: '<OvToggle v-bind="args" v-model="on" /><p class="mt-2 text-sm">Value: {{ on }}</p>',
  }),
} satisfies Meta<typeof OvToggle>;

export default meta;
export const Default: StoryObj<typeof meta> = {};
/** Off and not to be switched, e.g. when the device lacks what it needs (say why next to it). */
export const Disabled: StoryObj<typeof meta> = { args: { disabled: true } };
