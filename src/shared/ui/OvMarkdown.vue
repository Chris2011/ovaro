<script setup lang="ts">
import { computed, inject } from 'vue';
import { routerKey } from 'vue-router';
import { renderMarkdown } from './markdown';

/**
 * Shows Markdown text safely (HTML in the text is escaped first, see markdown.ts). Links into the app (a task `?task=`,
 * a project, a page …) open inside it, without loading the page again.
 */
const { text } = defineProps<{ text: string }>();
const html = computed(() => renderMarkdown(text));
const router = inject(routerKey, undefined);

function onClick(e: MouseEvent) {
  const link = (e.target as Element | null)?.closest('a');
  const href = link?.getAttribute('href');
  if (!router || !href || !/^[/?]/.test(href) || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
    return;
  }
  e.preventDefault();
  const url = new URL(href, location.href);
  void router.push(url.pathname + url.search + url.hash);
}
</script>

<template>
  <!-- renderMarkdown escapes all HTML of the input before it adds its own tags -->
  <div class="ov-prose" @click="onClick" v-html="html" />
</template>
