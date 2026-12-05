<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { useServices } from '@/app/services';
import { formatKeybinding } from '@/commands/keybindings';
import { tr } from '@/shared/i18n/i18n';
import { OvButton, OvDialog, OvIconButton, OvShortcut } from '@/shared/ui';
import { guides, toursFor, type Tour } from '@/tours/tours';
import HelpSearch from './HelpSearch.vue';

/** Help ("?" or the help button): a question field over everything the help knows, this page's tour, the keyboard shortcuts. */
const { commands, helpOpen: open, tours, run } = useServices();
const { t } = useI18n();
const route = useRoute();

const pageTours = computed(() => toursFor(route.path));
const allGuides = computed(() => guides());
const shortcuts = computed(() =>
  commands
    .list()
    .filter((spec) => spec.keybinding)
    .map((spec) => ({ id: spec.id, title: tr(spec.title), keys: [spec.keybinding!].flat().map((k) => formatKeybinding(k)) })),
);

/** Commands features file under "help", e.g. a plugin's assistant – the dialog does not know them. */
const helpCommands = computed(() => commands.list().filter((spec) => spec.category === 'help'));

function runHelp(id: string): void {
  open.value = false;
  void run(id);
}

function startTour(tour: Tour): void {
  open.value = false;
  tours.start(tour);
}
</script>

<template>
  <OvDialog v-model:open="open" :label="t('help.title')" :close-label="t('nav.close')" data-testid="help">
    <div class="space-y-5 p-5">
      <header class="flex items-center justify-between gap-3">
        <h2 class="font-display text-xl font-semibold">{{ t('help.title') }}</h2>
        <OvIconButton size="sm" :label="t('nav.close')" @click="open = false">✕</OvIconButton>
      </header>

      <HelpSearch @done="open = false" />

      <section class="space-y-2">
        <h3 class="text-sm font-medium opacity-70">{{ t('help.tour') }}</h3>
        <div v-if="pageTours.length" class="flex flex-wrap gap-2">
          <OvButton v-for="tour in pageTours" :key="tour.id" variant="primary" size="sm" data-testid="help-tour" @click="startTour(tour)">
            {{ t('help.startTour') }}
          </OvButton>
        </div>
        <p v-else class="text-sm opacity-70">{{ t('help.noTour') }}</p>
      </section>

      <section v-if="allGuides.length" class="space-y-2">
        <h3 class="text-sm font-medium opacity-70">{{ t('help.guides') }}</h3>
        <div class="flex flex-wrap gap-2">
          <OvButton v-for="guide in allGuides" :key="guide.id" size="sm" :data-testid="`help-guide-${guide.id}`" @click="startTour(guide)">
            {{ tr(guide.title!) }}
          </OvButton>
        </div>
      </section>

      <section v-if="helpCommands.length" class="space-y-2">
        <h3 class="text-sm font-medium opacity-70">{{ t('help.more') }}</h3>
        <div class="flex flex-wrap gap-2">
          <OvButton v-for="c in helpCommands" :key="c.id" size="sm" :data-testid="`help-command-${c.id}`" @click="runHelp(c.id)">
            {{ tr(c.title) }}
          </OvButton>
        </div>
      </section>

      <section class="space-y-2">
        <h3 class="text-sm font-medium opacity-70">{{ t('help.shortcuts') }}</h3>
        <ul class="space-y-1 text-sm" data-testid="help-shortcuts">
          <li v-for="s in shortcuts" :key="s.id" class="flex items-center justify-between gap-3">
            <span>{{ s.title }}</span>
            <span class="flex gap-1"
              ><OvShortcut v-for="k in s.keys" :key="k">{{ k }}</OvShortcut></span
            >
          </li>
        </ul>
      </section>
    </div>
  </OvDialog>
</template>
