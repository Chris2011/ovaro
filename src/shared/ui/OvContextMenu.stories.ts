import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { shallowRef, useTemplateRef } from 'vue';
import OvContextMenu from './OvContextMenu.vue';
import OvMenu from './OvMenu.vue';
import OvMenuItem from './OvMenuItem.vue';

const meta: Meta<typeof OvContextMenu> = { title: 'UI/OvContextMenu', component: OvContextMenu };
export default meta;

export const RightClick: StoryObj<typeof OvContextMenu> = {
  render: () => ({
    components: { OvContextMenu, OvMenu, OvMenuItem },
    setup: () => ({ open: shallowRef(false), menu: useTemplateRef('menu') }),
    template: `<div class="rounded-box border border-dashed border-base-300 p-8" tabindex="0" @contextmenu="menu.show">
      Right-click here
      <OvContextMenu ref="menu" v-model:open="open" label="Actions" v-slot="{ close }">
        <OvMenu role="menu"><OvMenuItem @select="close()">Rename</OvMenuItem><OvMenuItem @select="close()">Delete</OvMenuItem></OvMenu>
      </OvContextMenu>
    </div>`,
  }),
};
