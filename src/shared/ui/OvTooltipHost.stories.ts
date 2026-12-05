import type { Meta, StoryObj } from '@storybook/vue3-vite';
import OvIconButton from './OvIconButton.vue';
import OvTooltipHost from './OvTooltipHost.vue';

const meta: Meta<typeof OvTooltipHost> = { title: 'UI/OvTooltipHost', component: OvTooltipHost };
export default meta;

export const Default: StoryObj<typeof OvTooltipHost> = {
  render: () => ({
    components: { OvTooltipHost, OvIconButton },
    template: `<div class="p-12 flex gap-4"><OvTooltipHost /><OvIconButton label="Add a task">+</OvIconButton><span data-tip="Any element with data-tip">hover me</span></div>`,
  }),
};
