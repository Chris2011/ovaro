import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvMenu from './OvMenu.vue';
import OvMenuItem from './OvMenuItem.vue';

const meta = {
  title: 'UI/OvMenu',
  component: OvMenu,
  subcomponents: { OvMenuItem },
  argTypes: { direction: { control: 'select', options: ['vertical', 'horizontal'] } },
  args: { direction: 'vertical' },
  render: (args) => ({
    components: { OvMenu, OvMenuItem },
    setup: () => ({ args }),
    template: `<OvMenu v-bind="args" class="w-60">
      <OvMenuItem to="/">Home (link)</OvMenuItem>
      <OvMenuItem active>Tuner (active)</OvMenuItem>
      <OvMenuItem>Metronome</OvMenuItem>
    </OvMenu>`,
  }),
} satisfies Meta<typeof OvMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Vertical: Story = {};
export const Horizontal: Story = { args: { direction: 'horizontal' } };
