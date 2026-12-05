import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvInfoTip from './OvInfoTip.vue';

const meta = {
  title: 'UI/OvInfoTip',
  component: OvInfoTip,
  args: { title: 'Capo', text: 'A clamp on the neck that raises all strings by the same amount.' },
  render: (args) => ({
    components: { OvInfoTip },
    setup: () => ({ args }),
    template: '<p class="pb-24">Put a <OvInfoTip v-bind="args" /> on fret 2.</p>',
  }),
} satisfies Meta<typeof OvInfoTip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
/** Without `text` only the word is shown. */
export const WithoutText: Story = { args: { text: '' } };
