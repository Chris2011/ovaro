import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { shallowRef } from 'vue';
import OvResizeHandle from './OvResizeHandle.vue';

const meta: Meta<typeof OvResizeHandle> = { title: 'UI/OvResizeHandle', component: OvResizeHandle };
export default meta;

export const Column: StoryObj<typeof OvResizeHandle> = {
  render: () => ({
    components: { OvResizeHandle },
    setup: () => ({ width: shallowRef(240) }),
    template: `<div class="relative h-64 border-r border-base-300 bg-base-200 p-3" :style="{ width: width + 'px' }">
      {{ width }} px
      <OvResizeHandle v-model="width" :min="200" :max="480" :initial="240" label="Resize column" />
    </div>`,
  }),
};
