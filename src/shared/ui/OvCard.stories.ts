import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvCard from './OvCard.vue';

const meta = {
  title: 'UI/OvCard',
  component: OvCard,
  argTypes: { as: { control: 'select', options: ['div', 'li', 'section', 'article'] } },
  args: { as: 'div' },
  render: (args) => ({
    components: { OvCard },
    setup: () => ({ args }),
    template: '<OvCard v-bind="args"><p class="p-4">Card content</p></OvCard>',
  }),
} satisfies Meta<typeof OvCard>;

export default meta;
export const Default: StoryObj<typeof meta> = {};
