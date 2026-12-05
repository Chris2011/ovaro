<script setup lang="ts">
import { useTemplateRef, watch } from 'vue';

/**
 * Modal on the native <dialog>: the browser handles focus trapping, Escape and the top layer.
 * `open` is two-way; closing by Escape or backdrop click sets it to false.
 */
const open = defineModel<boolean>('open', { required: true });
const { label, closeLabel } = defineProps<{ label: string; closeLabel: string }>();

const dialog = useTemplateRef<HTMLDialogElement>('dialog');

function sync(isOpen: boolean) {
  const el = dialog.value;
  if (!el) {
    return;
  }
  if (isOpen && !el.open) {
    el.showModal();
  } else if (!isOpen && el.open) {
    el.close();
  }
}

// Also runs once the <dialog> is mounted, so an initially open dialog shows.
watch([open, dialog], ([isOpen]) => sync(isOpen), { flush: 'post', immediate: true });
</script>

<template>
  <dialog ref="dialog" class="modal modal-top sm:modal-middle" :aria-label="label" @close="open = false">
    <div class="modal-box mx-auto w-full max-w-xl p-0">
      <slot />
    </div>
    <form method="dialog" class="modal-backdrop">
      <button>{{ closeLabel }}</button>
    </form>
  </dialog>
</template>
