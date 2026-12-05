import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvIconButton from './OvIconButton.vue';

const meta = {
  title: 'UI/OvIconButton',
  component: OvIconButton,
  argTypes: { size: { control: 'select', options: ['xs', 'sm', 'md'] } },
  args: { label: 'Settings', size: 'md' },
  render: (args) => ({ components: { OvIconButton }, setup: () => ({ args }), template: '<OvIconButton v-bind="args">⚙️</OvIconButton>' }),
} satisfies Meta<typeof OvIconButton>;

export default meta;
export const Default: StoryObj<typeof meta> = {};
