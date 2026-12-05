<script setup lang="ts">
import { computed } from 'vue';
import type { Attachment } from '@/plugin-api';
import { OvIcon } from '@/shared/ui';
import { isSafeUrl, kindOf } from './files';

/** A preview of an attachment: the image itself, else an icon for a document or a link. */
const { attachment } = defineProps<{ attachment: Attachment }>();
const kind = computed(() => kindOf(attachment));
const ICONS = { image: 'image', document: 'file', link: 'link' } as const;
</script>

<template>
  <img
    v-if="kind === 'image' && attachment.url && isSafeUrl(attachment.url)"
    :src="attachment.url"
    alt=""
    class="size-full object-cover"
    loading="lazy"
  />
  <span v-else class="grid size-full place-items-center bg-base-200 text-base-content/60"><OvIcon :name="ICONS[kind]" :size="22" /></span>
</template>
