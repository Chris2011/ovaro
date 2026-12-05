import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref, type ConcreteComponent } from 'vue';
import OvChoiceCard from './OvChoiceCard.vue';

const meta = {
  title: 'UI/OvChoiceCard',
  component: OvChoiceCard as unknown as ConcreteComponent,
  args: { name: 'mode', value: 'simple', title: 'Simple' },
  render: () => ({
    components: { OvChoiceCard },
    setup: () => ({ mode: ref('simple') }),
    template: `<div class="grid max-w-md gap-3">
      <OvChoiceCard v-model="mode" name="mode" value="simple" title="Simple" hint="Big buttons, no jargon." />
      <OvChoiceCard v-model="mode" name="mode" value="pro" title="Pro" hint="All tools and shortcuts." />
    </div>`,
  }),
} satisfies Meta; // Meta<typeof X> cannot take a generic component, so args are untyped here

export default meta;
export const Group: StoryObj = {};
