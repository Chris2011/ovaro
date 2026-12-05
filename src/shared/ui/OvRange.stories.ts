import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import OvRange from './OvRange.vue';

const meta = {
  title: 'UI/OvRange',
  component: OvRange,
  args: { min: 30, max: 250, step: 1, label: 'Tempo', modelValue: 100 },
  render: (args) => ({
    components: { OvRange },
    setup: () => ({ args, bpm: ref(100) }),
    template: '<OvRange v-bind="args" v-model="bpm" /><p class="mt-2 text-sm">Value: {{ bpm }}</p>',
  }),
} satisfies Meta<typeof OvRange>;

export default meta;
export const Default: StoryObj<typeof meta> = {};
