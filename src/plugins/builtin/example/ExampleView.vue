<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { PluginContext } from '@/plugin-api';
import { OvButton, OvCard, OvPageHeader } from '@/shared/ui';

/** Plugin views get the plugin context as a prop (see `props: { ctx }` in index.ts), never app internals. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
</script>

<template>
  <section class="max-w-2xl">
    <OvPageHeader :title="t('example.title')" :subtitle="t('example.intro')" />
    <OvCard>
      <div>
        <OvButton variant="primary" data-testid="example-greet" @click="ctx.commands.execute('example.greet')">
          {{ t('example.button') }}
        </OvButton>
      </div>
    </OvCard>
  </section>
</template>
