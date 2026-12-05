import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref, type ConcreteComponent } from 'vue';
import OvSelect from './OvSelect.vue';

const meta = {
  title: 'UI/OvSelect',
  component: OvSelect as unknown as ConcreteComponent,
  argTypes: { size: { control: 'select', options: ['sm', 'md'] } },
  args: {
    label: 'Language',
    size: 'md',
    options: [
      { value: 'en', label: 'English' },
      { value: 'de', label: 'Deutsch' },
    ],
  },
  render: (args) => ({
    components: { OvSelect },
    setup: () => ({ args, lang: ref('en') }),
    template: '<OvSelect v-bind="args" v-model="lang" /><p class="mt-2 text-sm">Value: {{ lang }}</p>',
  }),
} satisfies Meta; // Meta<typeof X> cannot take a generic component, so args are untyped here

export default meta;
export const Default: StoryObj = {};
