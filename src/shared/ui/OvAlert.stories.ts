import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvAlert from './OvAlert.vue';

const meta = {
  title: 'UI/OvAlert',
  component: OvAlert,
  argTypes: { tone: { control: 'select', options: ['info', 'success', 'error', 'inverse'] } },
  args: { tone: 'info', icon: 'ℹ️' },
  render: (args) => ({
    components: { OvAlert },
    setup: () => ({ args }),
    template: '<OvAlert v-bind="args">Saved in this browser.</OvAlert>',
  }),
} satisfies Meta<typeof OvAlert>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Info: Story = {};
export const Success: Story = { args: { tone: 'success', icon: '✅' } };
export const Failure: Story = { args: { tone: 'error', icon: '⚠️' } };
export const Inverse: Story = { args: { tone: 'inverse', icon: '✓' } };
