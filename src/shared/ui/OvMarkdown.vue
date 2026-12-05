<script setup lang="ts">
import { computed } from 'vue';
import { renderMarkdown } from './markdown';

/** Shows Markdown text safely (HTML in the text is escaped first, see markdown.ts). */
const { text } = defineProps<{ text: string }>();
const html = computed(() => renderMarkdown(text));
</script>

<template>
  <!-- renderMarkdown escapes all HTML of the input before it adds its own tags -->
  <div class="ov-prose" v-html="html" />
</template>
