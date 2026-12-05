<script setup lang="ts">
import { dismissToast, toasts } from './toasts';
import ToastItem from './ToastItem.vue';
</script>

<template>
  <!-- Above the mobile dock on phones. -->
  <div class="toast toast-center toast-bottom z-[60] mb-16 sm:mb-0" aria-live="polite">
    <TransitionGroup
      enter-from-class="translate-y-3 opacity-0"
      enter-active-class="transition duration-200"
      leave-to-class="opacity-0"
      leave-active-class="transition duration-150"
    >
      <ToastItem v-for="toast in toasts" :key="toast.id" :toast="toast" @dismiss="dismissToast" />
    </TransitionGroup>
  </div>
</template>
