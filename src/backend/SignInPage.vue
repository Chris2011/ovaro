<script setup lang="ts">
import { onMounted, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import AppLogo from '@/shell/AppLogo.vue';
import { OvAlert, OvButton, OvInput } from '@/shared/ui';
import { devSignIn, signInOptions, signInUrl } from './serverBackend';

/**
 * The sign-in page in front of Ovaro (ADR-010): one button per provider the server offers (Google …). With
 * `offline` the server could not be reached. The e-mail form only shows when the server allows the development sign-in.
 */
const { offline = false } = defineProps<{ offline?: boolean }>();
const { t } = useI18n();
const providers = shallowRef<{ id: string; name: string }[]>([]);
const devLogin = shallowRef(false);
const email = shallowRef('');
const failed = shallowRef(false);
const error = new URLSearchParams(location.search).get('error');
const back = location.pathname.startsWith('/login') ? '/' : location.pathname + location.search;

onMounted(async () => {
  if (offline) {
    return;
  }
  const options = await signInOptions().catch(() => undefined);
  // my own Ovaro on this computer (`npm run dev:mine`): nothing to ask
  if (options?.devUser && (await devSignIn(options.devUser.email, options.devUser.name))) {
    location.assign(back);
    return;
  }
  providers.value = options?.providers ?? [];
  devLogin.value = options?.devLogin ?? false;
});

const reload = () => location.reload();

async function signInDev() {
  failed.value = !(await devSignIn(email.value, email.value.split('@')[0] ?? ''));
  if (!failed.value) {
    location.assign(back);
  }
}
</script>

<template>
  <main class="grid min-h-dvh place-items-center bg-base-200 p-4" data-testid="sign-in">
    <section class="w-full max-w-sm rounded-box bg-base-100 p-8 shadow-sm">
      <AppLogo wordmark />
      <h1 class="mt-6 text-xl font-semibold">{{ t('signIn.title') }}</h1>
      <p class="mt-1 text-sm text-base-content/70">{{ t('signIn.text') }}</p>
      <OvAlert v-if="offline" tone="error" class="mt-4">{{ t('signIn.offline') }}</OvAlert>
      <OvAlert v-else-if="error" tone="error" class="mt-4">{{ t(error === 'access' ? 'signIn.noAccess' : 'signIn.failed') }}</OvAlert>
      <div class="mt-6 flex flex-col gap-2">
        <OvButton v-for="p in providers" :key="p.id" :href="signInUrl(p.id, back)" variant="primary" block :data-testid="`sign-in-${p.id}`">
          {{ t('signIn.with', { provider: p.name }) }}
        </OvButton>
        <OvButton v-if="offline" variant="primary" block @click="reload">{{ t('signIn.retry') }}</OvButton>
      </div>
      <form v-if="devLogin" class="mt-6 flex flex-col gap-2 border-t border-base-200 pt-4" @submit.prevent="signInDev">
        <label class="text-sm font-medium" for="dev-email">{{ t('signIn.dev') }}</label>
        <OvInput id="dev-email" v-model="email" type="email" required autocomplete="email" data-testid="dev-email" />
        <OvButton type="submit" block data-testid="dev-sign-in">{{ t('signIn.devButton') }}</OvButton>
        <p v-if="failed" class="text-sm text-error">{{ t('signIn.failed') }}</p>
      </form>
      <p v-if="!offline && !providers.length && !devLogin" class="mt-6 text-sm text-base-content/70">{{ t('signIn.none') }}</p>
    </section>
  </main>
</template>
