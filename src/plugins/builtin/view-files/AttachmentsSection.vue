<script setup lang="ts">
import { useFileDialog } from '@vueuse/core';
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { AppError, isStoredFile, type PluginContext, type Task, type Workspace } from '@/plugin-api';
import { OvButton, OvIcon, OvIconButton, OvInput, OvProgress } from '@/shared/ui';
import AttachmentThumb from './AttachmentThumb.vue';
import ProofingDialog from './ProofingDialog.vue';
import { formatSize, isSafeUrl, kindOf } from './files';

/** Attachments block of the task pane: upload files or add links, open, download and remove them, add notes to images. */
const { ctx, task } = defineProps<{ ctx: PluginContext; task: Task }>();
const { t, locale } = useI18n();
const attachments = computed(() =>
  Object.values((ctx.workspace.get() as Workspace).attachments)
    .filter((a) => a.target.type === 'task' && a.target.id === task.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
);
const addingLink = shallowRef(false);
/** The image whose notes are open (proofing). */
const proofing = shallowRef<string>();
const proofed = computed(() => attachments.value.find((a) => a.id === proofing.value));
const link = shallowRef('');
const linkName = shallowRef('');
const files = ctx.services.get('files');
const hint = files.maxBytes ? t('view-files.addFile', { max: formatSize(files.maxBytes, locale.value) }) : undefined;
/** Files on their way to the server: name and share sent. */
const uploading = shallowRef<{ name: string; share: number }[]>([]);

async function add(params: Record<string, unknown>) {
  const result = await ctx.commands.execute('attachment.add', { taskId: task.id, ...params });
  if (!result.ok) {
    ctx.ui.toast({ kind: 'error', text: result.error.message });
  }
  return result.ok;
}

const { open: pickFiles, onChange } = useFileDialog({ multiple: true, reset: true });
onChange((picked) => void addFiles([...(picked ?? [])]));
async function addFiles(list: File[]) {
  const waiting = list.map((file) => ({ name: file.name, share: 0 }));
  uploading.value = [...uploading.value, ...waiting];
  for (const [i, file] of list.entries()) {
    const entry = waiting[i]!;
    try {
      const url = await files.upload(file, (share) => {
        entry.share = share;
        uploading.value = [...uploading.value];
      });
      await add({ name: file.name, mime: file.type, size: file.size, url });
    } catch (error) {
      ctx.ui.toast(
        error instanceof AppError
          ? { kind: 'error', text: `errors.${error.code}`, params: error.params }
          : { kind: 'error', text: 'errors.files.failed', params: { name: file.name } },
      );
    }
    uploading.value = uploading.value.filter((x) => x !== entry);
  }
}

async function addLink() {
  const url = /^[a-z][\w+.-]*:/i.test(link.value.trim()) ? link.value.trim() : `https://${link.value.trim()}`;
  if (await add({ url, name: linkName.value })) {
    link.value = '';
    linkName.value = '';
    addingLink.value = false;
  }
}
</script>

<template>
  <section :aria-label="t('view-files.attachments')" data-testid="task-attachments">
    <h3 class="mb-2 text-sm font-semibold">{{ t('view-files.attachments') }}</h3>
    <ul v-if="attachments.length" class="mb-2 flex flex-col gap-1">
      <li v-for="a in attachments" :key="a.id" class="group flex items-center gap-2 rounded-md p-1 hover:bg-base-200 max-sm:flex-wrap">
        <span class="size-9 shrink-0 overflow-hidden rounded-md"><AttachmentThumb :attachment="a" /></span>
        <!-- on a phone the name has its line, the buttons the next -->
        <span class="min-w-0 flex-1 max-sm:basis-[calc(100%-3.5rem)]">
          <span class="block truncate text-sm">{{ a.name }}</span>
          <span v-if="a.size" class="block text-xs opacity-60">{{ formatSize(a.size, locale) }}</span>
        </span>
        <OvButton
          v-if="a.url && isSafeUrl(a.url)"
          variant="ghost"
          size="xs"
          :href="a.url"
          :download="a.url.startsWith('data:') ? a.name : undefined"
          target="_blank"
          rel="noopener noreferrer"
          :aria-label="t('view-files.open', { name: a.name })"
        >
          <OvIcon :name="a.url.startsWith('data:') ? 'download' : 'external'" />
        </OvButton>
        <OvButton
          v-if="a.url && isStoredFile(a.url)"
          variant="ghost"
          size="xs"
          :href="a.url.startsWith('blob:') ? a.url : `${a.url}?download`"
          :download="a.name"
          :aria-label="t('view-files.download', { name: a.name })"
        >
          <OvIcon name="download" />
        </OvButton>
        <OvButton
          v-if="kindOf(a) === 'image' && a.url"
          variant="ghost"
          size="xs"
          :aria-label="t('view-files.proof', { name: a.name })"
          :data-testid="`proof-${a.id}`"
          @click="proofing = a.id"
        >
          <OvIcon name="comment" /><span v-if="a.annotations?.length" class="text-xs">{{ a.annotations.length }}</span>
        </OvButton>
        <OvIconButton
          size="xs"
          :label="t('view-files.remove', { name: a.name })"
          @click="ctx.commands.execute('attachment.remove', { id: a.id })"
        >
          <OvIcon name="delete" />
        </OvIconButton>
      </li>
    </ul>
    <ul v-if="uploading.length" class="mb-2 flex flex-col gap-2" data-testid="uploading">
      <li v-for="(u, i) in uploading" :key="i" class="px-1">
        <span class="flex gap-2 text-sm"
          ><span class="min-w-0 flex-1 truncate">{{ u.name }}</span
          ><span class="tabular-nums opacity-60">{{ Math.round(u.share * 100) }} %</span></span
        >
        <OvProgress :value="u.share" :max="1" :label="t('view-files.uploading', { name: u.name })" />
      </li>
    </ul>
    <ProofingDialog
      v-if="proofed"
      :open="!!proofed"
      :ctx="ctx"
      :attachment="proofed"
      @update:open="(v: boolean) => !v && (proofing = undefined)"
    />
    <form v-if="addingLink" class="flex flex-col gap-2" @submit.prevent="addLink">
      <OvInput v-model="link" type="url" size="sm" required :aria-label="t('view-files.link')" :placeholder="t('view-files.link')" />
      <OvInput v-model="linkName" size="sm" :aria-label="t('view-files.linkName')" :placeholder="t('view-files.linkName')" />
      <div class="flex justify-end gap-2">
        <OvButton size="sm" variant="ghost" @click="addingLink = false">{{ t('common.cancel') }}</OvButton>
        <OvButton size="sm" variant="primary" type="submit">{{ t('common.add') }}</OvButton>
      </div>
    </form>
    <div v-else class="flex flex-wrap items-center gap-2">
      <OvButton variant="ghost" size="sm" :title="hint" @click="pickFiles()"><OvIcon name="attach" />{{ t('view-files.attach') }}</OvButton>
      <OvButton variant="ghost" size="sm" @click="addingLink = true"><OvIcon name="link" />{{ t('view-files.addLink') }}</OvButton>
    </div>
  </section>
</template>
