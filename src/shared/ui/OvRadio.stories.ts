import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref, type ConcreteComponent } from 'vue';
import OvRadio from './OvRadio.vue';

const meta = {
  title: 'UI/OvRadio',
  component: OvRadio as unknown as ConcreteComponent,
  argTypes: { size: { control: 'select', options: ['sm', 'md'] } },
  args: { size: 'sm', name: 'speed', value: 'slow' },
  render: (args) => ({
    components: { OvRadio },
    setup: () => ({ args, speed: ref('slow'), speeds: ['slow', 'normal', 'fast'] }),
    template: `<div class="flex gap-4">
      <label v-for="v in speeds" :key="v" class="flex items-center gap-2">
        <OvRadio v-model="speed" :name="args.name" :value="v" :size="args.size" /> {{ v }}
      </label>
    </div>`,
  }),
} satisfies Meta; // Meta<typeof X> cannot take a generic component, so args are untyped here

export default meta;
export const Group: StoryObj = {};
