<script setup lang="ts">
import { computed } from 'vue';

/** One set-up instruction; the commands in it (`ollama pull …`, `litellm …`, `OLLAMA_ORIGINS="*"`) as code to copy. */
const { text } = defineProps<{ text: string }>();
const COMMAND = /(ollama [a-z]+ \S+|litellm [^\n]+|OLLAMA_ORIGINS="\*")/;
const parts = computed(() => text.split(COMMAND).map((part, index) => ({ part, code: index % 2 === 1 })));
</script>

<template>
  <li>
    <template v-for="(piece, index) in parts" :key="index">
      <code v-if="piece.code" class="rounded bg-base-200 px-1 font-mono text-xs">{{ piece.part }}</code>
      <template v-else>{{ piece.part }}</template>
    </template>
  </li>
</template>
