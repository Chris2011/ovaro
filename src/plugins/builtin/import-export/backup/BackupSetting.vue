<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { PluginContext } from '@/plugin-api';
import { OvButton, OvIcon } from '@/shared/ui';

/** Settings: download the workspace as a `.ovaro` file, or open one as a new workspace. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();

async function run(id: string, formatId: string) {
  const result = await ctx.commands.execute(id, { formatId });
  if (!result.ok) {
    ctx.ui.toast({ kind: 'error', text: result.error.message });
  }
}
</script>

<template>
  <section class="flex flex-col gap-2 py-2">
    <h2 class="text-base font-semibold">{{ t('format-ovaro.title') }}</h2>
    <p class="text-sm opacity-70">{{ t('format-ovaro.hint') }}</p>
    <div class="flex flex-wrap gap-2">
      <OvButton size="sm" data-testid="backup-download" @click="run('data.export', 'ovaro')"
        ><OvIcon name="download" />{{ t('format-ovaro.download') }}</OvButton
      >
      <OvButton size="sm" data-testid="backup-restore" @click="run('data.import', 'ovaro')"
        ><OvIcon name="upload" />{{ t('format-ovaro.restore') }}</OvButton
      >
    </div>
  </section>
</template>
