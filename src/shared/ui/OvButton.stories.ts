import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvButton from './OvButton.vue';

const meta = {
  title: 'UI/OvButton',
  component: OvButton,
  argTypes: {
    variant: { control: 'select', options: ['default', 'primary', 'success', 'ghost', 'outline', 'bare'] },
    size: { control: 'select', options: ['xs', 'sm', 'md', 'lg'] },
  },
  args: { variant: 'primary', size: 'md', block: false, square: false },
  render: (args) => ({ components: { OvButton }, setup: () => ({ args }), template: '<OvButton v-bind="args">Play</OvButton>' }),
} satisfies Meta<typeof OvButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = {};
export const Default: Story = { args: { variant: 'default' } };
export const Success: Story = { args: { variant: 'success' } };
/** A wrong answer. */
export const Error: Story = { args: { variant: 'error' } };
export const Ghost: Story = { args: { variant: 'ghost' } };
export const Outline: Story = { args: { variant: 'outline' } };
/** Element only, without the button look – the base for card, menu row and text link. */
export const Bare: Story = { args: { variant: 'bare' } };
/** With `to` it renders a router link that looks the same. */
export const Link: Story = { args: { to: '/settings' } };
/** Its own job runs: spinner, not clickable. */
export const Loading: Story = { args: { loading: true } };
export const Sizes: Story = {
  render: () => ({
    components: { OvButton },
    setup: () => ({ sizes: ['xs', 'sm', 'md', 'lg'] as const }),
    template: '<div class="flex items-center gap-2"><OvButton v-for="s in sizes" :key="s" :size="s">{{ s }}</OvButton></div>',
  }),
};
