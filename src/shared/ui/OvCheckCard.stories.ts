import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import OvCheckCard from './OvCheckCard.vue';

const meta = {
  title: 'UI/OvCheckCard',
  component: OvCheckCard,
  args: { modelValue: false, title: 'Guitar' },
  render: () => ({
    components: { OvCheckCard },
    setup: () => ({ guitar: ref(true), piano: ref(false) }),
    template: `<div class="grid max-w-md gap-3">
      <OvCheckCard v-model="guitar" title="Guitar" hint="Acoustic or electric." />
      <OvCheckCard v-model="piano" title="Piano" hint="Or a keyboard." />
    </div>`,
  }),
} satisfies Meta<typeof OvCheckCard>;

export default meta;
export const Group: StoryObj<typeof meta> = {};
