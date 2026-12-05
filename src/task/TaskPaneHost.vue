<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import TaskPane from './TaskPane.vue';
import { paneFullscreen } from './taskPaneCommands';

/** The task pane on the right of every page, open while the URL has `?task=<id>`; full width with Tab+X. */
const route = useRoute();
const store = useWorkspaceStore();
const task = computed(() => {
  const id = route.query.task;
  return typeof id === 'string' ? store.ws.tasks[id] : undefined;
});
</script>

<template>
  <Transition
    enter-from-class="translate-x-6 opacity-0"
    enter-active-class="transition duration-200 ease-out"
    leave-active-class="transition duration-150 ease-in"
    leave-to-class="translate-x-6 opacity-0"
  >
    <aside
      v-if="task"
      class="z-20 flex flex-col border-l border-base-300 bg-base-100 shadow-xl"
      :class="
        paneFullscreen
          ? 'absolute inset-0'
          : 'absolute inset-y-0 right-0 w-full max-w-[640px] lg:relative lg:w-[560px] lg:shrink-0 xl:w-[640px]'
      "
    >
      <!-- another task fades in -->
      <TaskPane :key="task.id" :task="task" class="motion-safe:animate-[ov-fade-in_180ms_ease-out]" />
    </aside>
  </Transition>
</template>
