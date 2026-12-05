<script setup lang="ts">
import { useClipboard } from '@vueuse/core';
import { useI18n } from 'vue-i18n';
import { OvAlert, OvBadge, OvButton, OvCard, OvPageHeader } from '@/shared/ui';
import type { ActivityLog } from './activity';

/**
 * The remote control panel: whether this tab receives the requests (and a button to make it so), the links to Swagger
 * UI and the OpenAPI description, an example call, the MCP set-up to copy, and every request this tab ran – newest first.
 */
const { activity, hello, connected } = defineProps<{ activity: ActivityLog; hello: () => void; connected: boolean }>();
const { t, locale } = useI18n();

const time = (at: number) => new Date(at).toLocaleTimeString(locale.value);
/** "curl/8.4.0" stays, a browser's long User-Agent is cut to its first word. */
const callerOf = (caller: string) => caller.split(' ')[0]!.slice(0, 40);
const STATES = {
  true: { tone: 'success', text: 'remote-api.page.receiving' },
  false: { tone: 'info', text: 'remote-api.page.notReceiving' },
} as const;
const RESULTS = { true: 'text-success', false: 'text-error' } as const;
/** How AI clients connect: over HTTP, or through the stdio bridge for clients without HTTP. */
const MCP_SETUPS = [
  { id: 'claude', label: 'Claude Code', code: `claude mcp add --transport http ovaro ${location.origin}/mcp` },
  {
    id: 'http',
    label: '.mcp.json (HTTP)',
    code: JSON.stringify({ mcpServers: { ovaro: { type: 'http', url: `${location.origin}/mcp` } } }, null, 2),
  },
  {
    id: 'stdio',
    label: '.mcp.json (stdio)',
    code: JSON.stringify(
      {
        mcpServers: {
          ovaro: { command: 'node', args: ['src/plugins/builtin/remote-api/server/mcpStdio.mjs'], env: { OVARO_URL: location.origin } },
        },
      },
      null,
      2,
    ),
  },
];
const { copy, copied, text: copiedText } = useClipboard({ legacy: true });
const example = `curl -X POST -H "Content-Type: application/json" -d '{"bpm":120}' ${location.origin}/api/commands/metronome-ui.setTempo`;
</script>

<template>
  <section class="mx-auto max-w-3xl space-y-6" data-testid="remote-panel">
    <OvPageHeader :title="t('remote-api.page.title')" :subtitle="t('remote-api.page.subtitle')" />
    <OvAlert v-if="!connected" tone="info">{{ t('remote-api.page.devOnly') }}</OvAlert>
    <template v-else>
      <OvAlert :tone="STATES[`${activity.receiving.value}`].tone" data-testid="remote-receiving">
        {{ t(STATES[`${activity.receiving.value}`].text) }}
        <template v-if="!activity.receiving.value" #actions>
          <OvButton size="sm" variant="primary" data-testid="remote-use-tab" @click="hello">{{ t('remote-api.page.useTab') }}</OvButton>
        </template>
      </OvAlert>

      <OvCard>
        <h2 class="font-display text-lg font-semibold">{{ t('remote-api.page.docs') }}</h2>
        <p class="text-sm opacity-70">{{ t('remote-api.page.docsText') }}</p>
        <div class="flex flex-wrap gap-2">
          <OvButton variant="primary" size="sm" href="/api/docs" target="_blank" data-testid="remote-swagger">Swagger UI</OvButton>
          <OvButton size="sm" href="/api/openapi.json" target="_blank">{{ t('remote-api.page.openApi') }}</OvButton>
        </div>
        <pre class="overflow-x-auto rounded-box bg-base-200 p-3 text-xs"><code>{{ example }}</code></pre>
      </OvCard>

      <OvCard data-testid="remote-mcp">
        <h2 class="font-display text-lg font-semibold">{{ t('remote-api.page.mcp') }}</h2>
        <p class="text-sm opacity-70">{{ t('remote-api.page.mcpText') }}</p>
        <div v-for="setup in MCP_SETUPS" :key="setup.id" class="space-y-1">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-semibold">{{ setup.label }}</h3>
            <OvButton size="sm" variant="ghost" class="min-w-24" :data-testid="`remote-mcp-copy-${setup.id}`" @click="copy(setup.code)">
              {{ copied && copiedText === setup.code ? t('remote-api.page.copied') : t('remote-api.page.copy') }}
            </OvButton>
          </div>
          <pre class="overflow-x-auto rounded-box bg-base-200 p-3 text-xs"><code>{{ setup.code }}</code></pre>
        </div>
      </OvCard>

      <OvCard>
        <h2 class="font-display text-lg font-semibold">{{ t('remote-api.page.activity') }}</h2>
        <p v-if="!activity.entries.length" class="text-sm opacity-70" data-testid="remote-activity-empty">
          {{ t('remote-api.page.noActivity') }}
        </p>
        <ul v-else class="divide-y divide-base-300" data-testid="remote-activity">
          <li
            v-for="entry in activity.entries"
            :key="entry.at + entry.command"
            class="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm"
          >
            <span class="w-20 tabular-nums opacity-70">{{ time(entry.at) }}</span>
            <code class="min-w-0 grow truncate">{{ entry.command }}</code>
            <OvBadge>{{ callerOf(entry.caller) }}</OvBadge>
            <span :class="RESULTS[`${entry.ok}`]">{{ entry.ok ? t('remote-api.page.ok') : entry.code }}</span>
            <span class="w-14 text-right tabular-nums opacity-70">{{ entry.ms }} ms</span>
          </li>
        </ul>
      </OvCard>
    </template>
  </section>
</template>
