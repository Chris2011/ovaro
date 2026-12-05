import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvDock from './OvDock.vue';

const meta = {
  title: 'UI/OvDock',
  component: OvDock,
  args: {
    label: 'Main navigation',
    items: [
      { to: '/', label: 'Home', icon: '🏠' },
      { to: '/plugins', label: 'Plugins', icon: '🧩' },
      { to: '/settings', label: 'Settings', icon: '⚙️' },
    ],
  },
} satisfies Meta<typeof OvDock>;

export default meta;
export const Default: StoryObj<typeof meta> = {};
