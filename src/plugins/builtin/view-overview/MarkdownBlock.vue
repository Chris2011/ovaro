<script setup lang="ts">
import { shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvButton, OvIcon, OvIconButton, OvMarkdown, OvTextarea } from '@/shared/ui';

/** A titled Markdown text that is edited in place (Edit, then Save or Cancel). */
const { title, text, placeholder } = defineProps<{ title: string; text: string; placeholder: string }>();
const emit = defineEmits<{ save: [text: string] }>();
const { t } = useI18n();
const editing = shallowRef(false);
const draft = shallowRef('');

function edit() {
  draft.value = text;
  editing.value = true;
}
function save() {
  if (draft.value !== text) {
    emit('save', draft.value);
  }
  editing.value = false;
}
</script>

<template>
  <section :aria-label="title">
    <header class="mb-2 flex items-center gap-2">
      <h2 class="text-lg font-semibold">{{ title }}</h2>
      <OvIconButton v-if="!editing" size="xs" :label="t('common.edit')" @click="edit"><OvIcon name="edit" /></OvIconButton>
    </header>
    <template v-if="editing">
      <OvTextarea v-model="draft" :rows="6" autogrow :aria-label="title" :placeholder="placeholder" @keydown.esc="editing = false" />
      <div class="mt-2 flex justify-end gap-2">
        <OvButton size="sm" variant="ghost" @click="editing = false">{{ t('common.cancel') }}</OvButton>
        <OvButton size="sm" variant="primary" @click="save">{{ t('common.save') }}</OvButton>
      </div>
    </template>
    <OvMarkdown v-else-if="text.trim()" :text="text" class="text-sm" />
    <OvButton
      v-else
      variant="bare"
      class="w-full rounded-lg border border-dashed border-base-300 p-4 text-left text-sm opacity-60 hover:bg-base-200"
      @click="edit"
    >
      {{ placeholder }}
    </OvButton>
  </section>
</template>
