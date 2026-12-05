<script setup lang="ts">
import { onClickOutside, onKeyStroke } from '@vueuse/core';
import { computed, shallowRef, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { HelpDoc, PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvIcon, OvIconButton, OvInput } from '@/shared/ui';
import type { Guide } from './guide';
import OviConfetti from './OviConfetti.vue';
import OviFigure from './OviFigure.vue';
import { dailyBrief, pageTip, tipOfDay } from './suggest';

/**
 * Ovi in the corner. A suggestion of his shows as a small bubble next to him ("It looks like …" – Yes / Not now /
 * Don't show again). A click opens his menu: what this page is for (and its tour), the daily brief, a keyboard tip,
 * "Ask Ovi" (the help search; the AI assistant when it is set up) and his settings.
 */
const { ctx, guide } = defineProps<{ ctx: PluginContext; guide: Guide }>();
const { t } = useI18n();
const root = useTemplateRef<HTMLElement>('root');
const open = shallowRef(false);
const view = shallowRef<'menu' | 'brief' | 'ask'>('menu');
const question = shallowRef('');
const answers = shallowRef<HelpDoc[]>([]);
const ws = computed(() => ctx.workspace.get() as Workspace);
const brief = computed(() => dailyBrief(ws.value));
const tip = computed(() => pageTip(ctx.ui.page().path));
const canAi = computed(() => !!ctx.commands.list().find((c) => c.id === 'ai-assistant.ask')?.enabled);
const hasTour = computed(() => ctx.commands.list().some((c) => c.id === 'tours.startPage' && c.enabled));
const suggestion = computed(() => (open.value ? undefined : guide.pending.value));
const actionAvailable = computed(
  () => !!suggestion.value?.action && ctx.commands.list().some((c) => c.id === suggestion.value!.action!.command),
);
const mood = computed(() => (open.value ? 'talking' : guide.mood.value));

watch(
  () => ctx.ui.page().path,
  () => setTimeout(guide.check, 600),
  { immediate: true },
);
onClickOutside(root, () => (open.value = false));
onKeyStroke('Escape', () => (open.value = false));

function toggle() {
  open.value = !open.value;
  view.value = 'menu';
  if (open.value && guide.speaks.value) {
    guide.voice.speak(t(tip.value ? `guide.tips.${tip.value}` : 'guide.hello'));
  } else {
    guide.voice.stop();
  }
}
async function accept() {
  const s = suggestion.value;
  if (!s?.action) {
    return;
  }
  guide.dismiss(s);
  await ctx.commands.execute(s.action.command, s.action.params);
  guide.react('happy');
}
async function run(command: string, params?: unknown) {
  open.value = false;
  await ctx.commands.execute(command, params);
}
function ask() {
  answers.value = question.value.trim() ? ctx.help.search(question.value, 4) : [];
}
async function askAi() {
  const q = question.value;
  open.value = false;
  await ctx.commands.execute('ai-assistant.ask', { question: q });
}
</script>

<template>
  <div ref="root" class="relative flex flex-col items-end" data-testid="ovi">
    <!-- his own suggestion -->
    <div
      v-if="suggestion"
      role="status"
      class="mb-2 w-72 rounded-box border border-base-300 bg-base-100 p-3 text-sm shadow-xl"
      data-testid="ovi-suggestion"
    >
      <p class="mb-2">{{ t(`guide.suggest.${suggestion.text}`, suggestion.params ?? {}) }}</p>
      <div class="flex flex-wrap gap-1">
        <OvButton v-if="actionAvailable" size="xs" variant="primary" data-testid="ovi-accept" @click="accept">{{
          t(suggestion.action!.label)
        }}</OvButton>
        <OvButton size="xs" variant="ghost" @click="guide.dismiss(suggestion)">{{ t('guide.notNow') }}</OvButton>
        <OvButton size="xs" variant="ghost" class="opacity-60" @click="guide.dismiss(suggestion, true)">{{ t('guide.never') }}</OvButton>
      </div>
    </div>

    <!-- his menu -->
    <div
      v-if="open"
      role="dialog"
      :aria-label="t('guide.name')"
      class="mb-2 w-80 rounded-box border border-base-300 bg-base-100 p-3 text-sm shadow-xl"
      data-testid="ovi-bubble"
    >
      <div class="mb-2 flex items-center gap-2">
        <OvIconButton v-if="view !== 'menu'" size="xs" :label="t('guide.back')" @click="view = 'menu'"><OvIcon name="back" /></OvIconButton>
        <p class="flex-1 font-display text-base">{{ t('guide.name') }}</p>
        <OvIconButton size="xs" :label="t('guide.close')" @click="open = false"><OvIcon name="close" /></OvIconButton>
      </div>

      <template v-if="view === 'menu'">
        <p class="mb-3">
          {{
            guide.lastError.value ? t('guide.errorHelp', { error: guide.lastError.value }) : t(tip ? `guide.tips.${tip}` : 'guide.hello')
          }}
        </p>
        <div class="flex flex-col gap-1">
          <OvButton
            v-if="hasTour"
            variant="bare"
            class="flex items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-base-200"
            @click="run('tours.startPage')"
            ><OvIcon name="play" />{{ t('guide.showPage') }}</OvButton
          >
          <OvButton
            variant="bare"
            class="flex items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-base-200"
            data-testid="ovi-brief"
            @click="view = 'brief'"
          >
            <OvIcon name="sun" />{{ t('guide.brief') }}
            <span
              v-if="brief.overdue.length + brief.today.length"
              class="ml-auto rounded-full bg-primary px-1.5 text-xs text-primary-content"
              >{{ brief.overdue.length + brief.today.length }}</span
            >
          </OvButton>
          <OvButton
            variant="bare"
            class="flex items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-base-200"
            data-testid="ovi-ask"
            @click="view = 'ask'"
            ><OvIcon name="help" />{{ t('guide.ask') }}</OvButton
          >
          <OvButton
            variant="bare"
            class="flex items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-base-200"
            @click="run('app.commands')"
            ><OvIcon name="keyboard" />{{ t('guide.allCommands') }}</OvButton
          >
          <OvButton
            variant="bare"
            class="flex items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-base-200"
            @click="run('task.quickAdd')"
            ><OvIcon name="add" />{{ t('guide.quickAdd') }}</OvButton
          >
        </div>
        <p class="mt-3 rounded-md bg-base-200 px-2 py-1.5 text-xs">
          <OvIcon name="keyboard" :size="12" class="mr-1 inline" />{{ t(`guide.keys.${tipOfDay()}`) }}
        </p>
      </template>

      <template v-else-if="view === 'brief'">
        <p class="mb-2">
          {{ t('guide.briefIntro', { overdue: brief.overdue.length, today: brief.today.length, soon: brief.soon.length }) }}
        </p>
        <template v-for="key in ['overdue', 'today', 'soon', 'waiting', 'approvals'] as const" :key="key">
          <div v-if="brief[key].length" class="mb-2">
            <p class="text-xs font-semibold uppercase opacity-60">{{ t(`guide.briefGroups.${key}`) }}</p>
            <OvButton
              v-for="task in brief[key].slice(0, 5)"
              :key="task.id"
              variant="bare"
              class="block w-full truncate rounded px-1 py-0.5 text-left hover:bg-base-200"
              @click="(ctx.ui.openTask(task.id), (open = false))"
              >{{ task.name }}</OvButton
            >
          </div>
        </template>
        <p v-if="!brief.overdue.length && !brief.today.length && !brief.soon.length" class="opacity-70">{{ t('guide.briefEmpty') }}</p>
      </template>

      <template v-else>
        <form class="flex gap-1" @submit.prevent="ask">
          <OvInput
            v-model="question"
            size="sm"
            autofocus
            :placeholder="t('guide.askPlaceholder')"
            :aria-label="t('guide.ask')"
            data-testid="ovi-question"
          />
          <OvButton size="sm" variant="primary" :aria-label="t('guide.ask')" @click="ask"><OvIcon name="search" /></OvButton>
        </form>
        <ul class="mt-2 flex flex-col gap-2">
          <li v-for="a in answers" :key="a.id" class="rounded-md bg-base-200 p-2">
            <p class="font-medium">{{ a.title }}</p>
            <p class="text-xs opacity-80">{{ a.text }}</p>
            <OvButton v-if="a.kind === 'command'" size="xs" variant="ghost" class="mt-1" @click="run(a.id)">{{ t('guide.doIt') }}</OvButton>
          </li>
        </ul>
        <p v-if="question && !answers.length" class="mt-2 text-xs opacity-70">{{ t('guide.noAnswer') }}</p>
        <OvButton v-if="canAi && question.trim()" size="sm" class="mt-2 w-full" @click="askAi"
          ><OvIcon name="ai" />{{ t('guide.askAi') }}</OvButton
        >
      </template>
    </div>

    <OvButton
      variant="bare"
      class="relative rounded-full transition-transform hover:scale-105"
      :aria-label="t('guide.open')"
      :aria-expanded="open"
      data-testid="ovi-button"
      @click="toggle"
    >
      <OviFigure :mood="mood" :size="68" />
      <OviConfetti v-if="guide.cheers.value" :key="guide.cheers.value" />
      <span v-if="suggestion" class="absolute top-1 right-1 size-3 rounded-full bg-error ring-2 ring-base-100" aria-hidden="true" />
    </OvButton>
  </div>
</template>
