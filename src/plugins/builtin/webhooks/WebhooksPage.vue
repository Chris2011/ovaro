<script setup lang="ts">
import { computed, shallowRef, type ShallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext } from '@/plugin-api';
import { OvButton, OvChip, OvIcon, OvInput, OvPageHeader, OvToggle } from '@/shared/ui';
import { EVENTS, type Delivery, type Webhook } from './webhooks';

/** The webhooks of this workspace on this device: add one, turn it on or off, test it, see the latest calls. */
const { ctx, state } = defineProps<{ ctx: PluginContext; state: ShallowRef<{ hooks: Webhook[]; deliveries: Delivery[] }> }>();
const { t } = useI18n();
const error = shallowRef('');
const run = async (id: string, params: unknown) => {
  error.value = '';
  const r = await ctx.commands.execute(id, params);
  if (!r.ok) {
    error.value = r.error.message;
  }
  return r.ok;
};

const url = shallowRef('');
const all = shallowRef(false);
const chosen = shallowRef<string[]>(['task.created', 'task.completed']);
const secret = shallowRef('');
const toggleEvent = (event: string, on: boolean) => {
  chosen.value = on ? [...chosen.value, event] : chosen.value.filter((e) => e !== event);
};
/** A long random secret, so the receiver can tell the calls come from here. */
const generate = () => {
  secret.value = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
};
async function add() {
  if (await run('webhooks.add', { url: url.value, events: all.value ? ['*'] : chosen.value, secret: secret.value })) {
    url.value = '';
    secret.value = '';
  }
}

const eventsOf = (hook: Webhook) =>
  hook.events.includes('*') ? t('webhooks.allEvents') : hook.events.map((e) => t(`webhooks.event.${e}`)).join(', ');
const deliveries = computed(() =>
  state.value.deliveries.map((d) => ({
    ...d,
    url: state.value.hooks.find((h) => h.id === d.hookId)?.url ?? '',
    ok: !!d.status && d.status < 300,
  })),
);
const time = (iso: string) => new Date(iso).toLocaleTimeString();
</script>

<template>
  <section class="mx-auto max-w-3xl px-6 py-8 max-sm:px-4" data-testid="webhooks">
    <OvPageHeader :title="t('webhooks.name')" :subtitle="t('webhooks.intro')" />

    <section v-if="state.value.hooks.length" class="mb-6 rounded-box border border-base-300 p-4">
      <h2 class="mb-3 font-semibold">{{ t('webhooks.listTitle') }}</h2>
      <ul class="flex flex-col gap-3">
        <li v-for="hook in state.value.hooks" :key="hook.id" class="flex flex-wrap items-center gap-2 text-sm" data-testid="webhook">
          <span class="min-w-0 flex-1 basis-full truncate font-medium sm:basis-auto">{{ hook.url }}</span>
          <OvChip v-if="hook.secret" color="cool-gray">{{ t('webhooks.signed') }}</OvChip>
          <OvToggle
            :model-value="hook.active"
            :label="t('webhooks.active')"
            @update:model-value="(v: boolean) => run('webhooks.setActive', { id: hook.id, active: v })"
          />
          <OvButton size="xs" data-testid="webhook-test" @click="run('webhooks.test', { id: hook.id })"
            ><OvIcon name="send" />{{ t('webhooks.test') }}</OvButton
          >
          <OvButton size="xs" variant="ghost" @click="run('webhooks.remove', { id: hook.id })">{{ t('webhooks.remove') }}</OvButton>
          <p class="w-full text-xs opacity-70">{{ eventsOf(hook) }}</p>
        </li>
      </ul>
    </section>

    <section class="mb-6 rounded-box border border-base-300 p-4">
      <h2 class="mb-1 font-semibold">{{ t('webhooks.addTitle') }}</h2>
      <p class="mb-3 text-sm opacity-70">{{ t('webhooks.addHint') }}</p>
      <form class="flex flex-col gap-3" @submit.prevent="add">
        <OvInput
          v-model="url"
          type="url"
          :aria-label="t('webhooks.url')"
          :placeholder="t('webhooks.urlPlaceholder')"
          data-testid="webhook-url"
        />
        <div>
          <h3 class="mb-2 text-sm font-semibold">{{ t('webhooks.events') }}</h3>
          <OvToggle v-model="all" :label="t('webhooks.allEvents')" class="mb-2" />
          <div v-if="!all" class="grid gap-2 sm:grid-cols-2">
            <OvToggle
              v-for="e in EVENTS"
              :key="e"
              :model-value="chosen.includes(e)"
              :label="t(`webhooks.event.${e}`)"
              @update:model-value="(v: boolean) => toggleEvent(e, v)"
            />
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <OvInput
            v-model="secret"
            autocomplete="off"
            class="min-w-0 flex-1 basis-64"
            :aria-label="t('webhooks.secret')"
            :placeholder="t('webhooks.secret')"
            data-testid="webhook-secret"
          />
          <OvButton @click="generate">{{ t('webhooks.generate') }}</OvButton>
        </div>
        <p class="text-xs opacity-70">{{ t('webhooks.secretHint') }}</p>
        <div>
          <OvButton variant="primary" :disabled="!url.trim()" data-testid="webhook-add" @click="add">{{ t('webhooks.add') }}</OvButton>
        </div>
        <p v-if="error" class="text-sm text-error">{{ error }}</p>
      </form>
    </section>

    <section class="rounded-box border border-base-300 p-4">
      <h2 class="mb-3 font-semibold">{{ t('webhooks.logTitle') }}</h2>
      <p v-if="!deliveries.length" class="text-sm opacity-70">{{ t('webhooks.logEmpty') }}</p>
      <ul v-else class="flex flex-col gap-1 text-sm" data-testid="webhook-log">
        <li v-for="(d, i) in deliveries" :key="i" class="flex flex-wrap items-center gap-2">
          <span class="text-xs tabular-nums opacity-60">{{ time(d.at) }}</span>
          <OvChip :color="d.ok ? 'green' : 'red'">{{ d.status ?? t('webhooks.failed') }}</OvChip>
          <span class="font-medium">{{ d.event }}</span>
          <span class="min-w-0 flex-1 truncate text-xs opacity-70">{{ d.url }}</span>
          <p v-if="d.error" class="w-full text-xs text-error">{{ t('webhooks.notArrived', { error: d.error }) }}</p>
        </li>
      </ul>
    </section>
    <p class="mt-4 flex items-start gap-1.5 text-xs opacity-70">
      <OvIcon name="shield" class="mt-0.5 shrink-0" />{{ t('webhooks.privacy') }}
    </p>
  </section>
</template>
