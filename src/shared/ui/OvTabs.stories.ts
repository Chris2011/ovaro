import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvTabs from './OvTabs.vue';

const meta = {
  title: 'UI/OvTabs',
  render: () => ({
    components: { OvTabs },
    setup: () => ({
      tab: 'list',
      items: [
        { value: 'list', label: 'List', icon: 'list' },
        { value: 'board', label: 'Board', icon: 'board' },
      ],
    }),
    template: '<OvTabs v-model="tab" label="Views" :items="items" />',
  }),
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
