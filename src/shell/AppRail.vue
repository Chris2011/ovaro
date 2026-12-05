<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { OvButton, OvIcon } from '@/shared/ui';
import AppLogo from './AppLogo.vue';
import ProfileMenu from './ProfileMenu.vue';
import { activeHub } from './shellCommands';
import { HUBS, type Hub } from './slots';

/** The dark rail on the left: logo, the six hubs, invite, help and the profile menu. */
const { t } = useI18n();
const { run } = useServices();

const ICONS: Record<Hub, string> = {
  work: 'check-circle',
  workflow: 'workflow',
  strategy: 'target',
  knowledge: 'book',
  people: 'users',
  more: 'more',
};
const hubs = computed(() => HUBS.map((hub) => ({ hub, icon: ICONS[hub], label: t(`hubs.${hub}`) })));
</script>

<template>
  <nav class="flex w-16 shrink-0 flex-col items-center gap-1 bg-rail py-3 text-rail-content ov-no-print" :aria-label="t('nav.hubs')">
    <AppLogo class="mb-3" />
    <OvButton
      v-for="item in hubs"
      :key="item.hub"
      variant="bare"
      :data-testid="`hub-${item.hub}`"
      :aria-current="activeHub === item.hub ? 'true' : undefined"
      class="flex w-14 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] transition-colors hover:bg-rail-active"
      :class="activeHub === item.hub ? 'bg-rail-active text-white' : ''"
      @click="run('nav.openHub', { hub: item.hub })"
    >
      <OvIcon :name="item.icon" :size="20" />
      <span>{{ item.label }}</span>
    </OvButton>
    <div class="mt-auto flex flex-col items-center gap-2">
      <OvButton
        variant="bare"
        class="grid size-9 place-items-center rounded-lg hover:bg-rail-active"
        :aria-label="t('people.invite')"
        :title="t('people.invite')"
        to="/people"
      >
        <OvIcon name="user-add" :size="18" />
      </OvButton>
      <OvButton
        variant="bare"
        class="grid size-9 place-items-center rounded-lg hover:bg-rail-active"
        :aria-label="t('help.open')"
        :title="t('help.open')"
        data-testid="open-help"
        @click="run('app.help')"
      >
        <OvIcon name="help" :size="18" />
      </OvButton>
      <ProfileMenu />
    </div>
  </nav>
</template>
