<script setup lang="ts">
import { computed } from 'vue';
import { isStoredFile, type Attachment } from '@/plugin-api';
import { OvIcon } from '@/shared/ui';
import { isSafeUrl, kindOf } from './files';

/** A preview of an attachment: the image itself, the first picture of a video, else an icon. */
const { attachment } = defineProps<{ attachment: Attachment }>();
const kind = computed(() => kindOf(attachment));
const ICONS = { image: 'image', video: 'video', document: 'file', link: 'link' } as const;
</script>

<template>
  <img
    v-if="kind === 'image' && attachment.url && isSafeUrl(attachment.url)"
    :src="attachment.url"
    alt=""
    class="size-full object-cover"
    loading="lazy"
  />
  <video
    v-else-if="kind === 'video' && attachment.url && isStoredFile(attachment.url)"
    :src="`${attachment.url}#t=0.1`"
    class="size-full bg-neutral object-cover"
    preload="metadata"
    muted
    playsinline
    tabindex="-1"
    aria-hidden="true"
  />
  <span v-else class="grid size-full place-items-center bg-base-200 text-base-content/60"><OvIcon :name="ICONS[kind]" :size="22" /></span>
</template>
