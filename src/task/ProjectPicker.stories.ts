import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { storyWorkspace } from '../../.storybook/storyApp';
import { OvButton } from '@/shared/ui';
import ProjectPicker from './ProjectPicker.vue';

/** Picks a project – on a small sample workspace; commands only log. */
const meta = {
  title: 'Task/ProjectPicker',
  component: ProjectPicker,
  render: () => ({
    components: { ProjectPicker, OvButton },
    setup: () => {
      const { ws } = storyWorkspace();
      const log = (...args: unknown[]) => console.info('[story]', ...args);
      return { ws, log };
    },
    template:
      '<ProjectPicker label="Move to project" @pick="log"><template #trigger="{ toggle }"><OvButton size="sm" @click.stop="toggle">Move to project</OvButton></template></ProjectPicker>',
  }),
} satisfies Meta;

export default meta;
type Story = StoryObj;

export const Default: Story = {};
