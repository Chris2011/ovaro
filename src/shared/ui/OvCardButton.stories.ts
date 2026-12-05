import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvCardButton from './OvCardButton.vue';

const meta = {
  title: 'UI/OvCardButton',
  component: OvCardButton,
  args: {
    title: 'Tune instrument',
    icon: '🎸',
    description: 'Play a note – the app says if it is too high or too low.',
    meta: 'Coming soon · Phase 1',
    accent: 'var(--color-primary)',
    muted: false,
  },
  decorators: [() => ({ template: '<div class="max-w-xs"><story /></div>' })],
} satisfies Meta<typeof OvCardButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Button: Story = {};
export const Muted: Story = { args: { muted: true } };
/** With `to` the card is a router link. */
export const Link: Story = { args: { to: '/glossary', meta: '' } };
