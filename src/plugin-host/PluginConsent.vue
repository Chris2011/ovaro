<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { OvButton, OvDialog, OvIcon } from '@/shared/ui';
import { pluginIcon, type PackageManifest } from './pluginPackage';

/**
 * Before a plugin is installed: what it says about itself (its manifest.json – read without running its code) and the
 * rights it asks for. A single .js file declares nothing ahead; then the dialog says so. Installing is the user's click.
 */
const open = defineModel<boolean>('open', { required: true });
const { source, declared } = defineProps<{ source: string; declared?: PackageManifest }>();
const emit = defineEmits<{ install: [] }>();
const { t } = useI18n();
</script>

<template>
  <OvDialog v-model:open="open" :label="t('plugins.install.consentTitle')" :close-label="t('common.cancel')" data-testid="plugin-consent">
    <div class="space-y-4 p-5 text-sm">
      <h2 class="flex items-center gap-2 font-display text-xl font-semibold">
        <OvIcon :name="pluginIcon(declared?.icon)" :size="24" class="text-primary" />{{
          declared ? t('plugins.install.consentName', { name: declared.name }) : t('plugins.install.consentTitle')
        }}
      </h2>
      <template v-if="declared">
        <p class="opacity-70">
          {{ declared.author ? t('plugins.install.versionBy', { version: declared.version, author: declared.author }) : declared.version }}
        </p>
        <p v-if="declared.description">{{ declared.description }}</p>
        <div>
          <h3 class="mb-1 font-semibold">{{ t('plugins.install.asksFor') }}</h3>
          <ul v-if="declared.permissions.length" class="list-inside list-disc" data-testid="plugin-permissions">
            <li v-for="p in declared.permissions" :key="p">{{ t(`plugins.permission.${p}`) }}</li>
          </ul>
          <p v-else data-testid="plugin-permissions">{{ t('plugins.install.noPermissions') }}</p>
        </div>
      </template>
      <p v-else class="flex items-start gap-1.5 text-warning">
        <OvIcon name="shield" class="mt-0.5 shrink-0" />{{ t('plugins.install.undeclared') }}
      </p>
      <p class="break-all opacity-70">{{ t('plugins.install.from', { source }) }}</p>
      <p class="flex items-start gap-1.5 text-warning">
        <OvIcon name="shield" class="mt-0.5 shrink-0" />{{ t('plugins.install.warning') }}
      </p>
      <div class="flex justify-end gap-2">
        <OvButton variant="ghost" @click="open = false">{{ t('common.cancel') }}</OvButton>
        <OvButton variant="primary" data-testid="plugin-consent-install" @click="(emit('install'), (open = false))">{{
          t('plugins.install.install')
        }}</OvButton>
      </div>
    </div>
  </OvDialog>
</template>
