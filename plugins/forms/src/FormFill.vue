<script setup lang="ts">
import { computed, reactive, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import type { FormQuestion, PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvEmpty, OvIcon, OvInput, OvMarkdown, OvSelect, OvTextarea, OvToggle, bgOf } from '@/shared/ui';
import { missingRequired, optionsOf, visibleQuestions, type Answers } from './submission';

/**
 * The form to fill in, on its own page (full width, centred): questions appear as branching allows, required ones
 * are checked, and submitting creates the task. Then a thank-you with "Submit another".
 */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const route = useRoute();
const ws = computed(() => ctx.workspace.get() as Workspace);
const form = computed(() => ws.value.forms[String(route.params.id)]);
const project = computed(() => (form.value ? ws.value.projects[form.value.projectId] : undefined));

const answers = reactive<Answers>({});
const missing = shallowRef<string[]>([]);
const done = shallowRef(false);
const busy = shallowRef(false);
const error = shallowRef('');
const notAttached = shallowRef('');
const questions = computed(() => (form.value ? visibleQuestions(form.value, answers) : []));

const text = (q: FormQuestion) => String(answers[q.id] ?? '');
const scalar = (q: FormQuestion) => (Array.isArray(answers[q.id]) ? '' : ((answers[q.id] as string | number | undefined) ?? ''));
const chosen = (q: FormQuestion) => (Array.isArray(answers[q.id]) ? (answers[q.id] as string[]) : []);
const toggle = (q: FormQuestion, option: string, on: boolean) =>
  (answers[q.id] = on ? [...chosen(q), option] : chosen(q).filter((x) => x !== option));
const selectOptions = (q: FormQuestion) => [
  { value: '', label: t('forms.choose') },
  ...optionsOf(ws.value, q).map((o) => ({ value: o, label: o })),
];
/** The files chosen per question: their names are the answer, the files get attached to the task. */
const chosenFiles = new Map<string, File[]>();
function files(q: FormQuestion, e: Event) {
  const list = [...((e.target as HTMLInputElement).files ?? [])];
  chosenFiles.set(q.id, list);
  answers[q.id] = list.map((f) => f.name);
}
/** Attaches the chosen files to the task the form made; returns the names of those that did not work. */
async function attach(taskId: string): Promise<string[]> {
  const failed: string[] = [];
  for (const file of questions.value.flatMap((q) => chosenFiles.get(q.id) ?? [])) {
    try {
      const url = await ctx.services.get('files').upload(file);
      const r = await ctx.commands.execute('attachment.add', { taskId, name: file.name, mime: file.type, size: file.size, url });
      if (!r.ok) {
        failed.push(file.name);
      }
    } catch {
      failed.push(file.name);
    }
  }
  return failed;
}

async function submit() {
  if (!form.value) {
    return;
  }
  missing.value = missingRequired(form.value, answers);
  if (missing.value.length) {
    return;
  }
  busy.value = true;
  error.value = '';
  const r = await ctx.commands.execute<string>('form.submit', { id: form.value.id, answers: { ...answers } });
  const failed = r.ok ? await attach(r.value) : [];
  busy.value = false;
  if (r.ok) {
    notAttached.value = failed.join(', ');
    done.value = true;
  } else {
    error.value = r.error.message;
  }
}
function again() {
  Object.keys(answers).forEach((k) => delete answers[k]);
  chosenFiles.clear();
  missing.value = [];
  done.value = false;
}
</script>

<template>
  <div class="min-h-full bg-base-200 px-4 py-10" data-testid="form-fill">
    <div class="mx-auto w-full max-w-2xl overflow-hidden rounded-box border border-base-300 bg-base-100 shadow-sm">
      <div class="h-2" :class="bgOf(project?.color)" aria-hidden="true" />
      <OvEmpty v-if="!form" icon="form" :title="t('forms.notFound')" />
      <OvEmpty v-else-if="!form.open" icon="lock" :title="form.name" :text="t('forms.closedText')" />
      <div v-else-if="done" class="flex flex-col items-center gap-3 px-6 py-14 text-center" data-testid="form-thanks">
        <OvIcon name="check-circle" :size="40" class="text-success" />
        <h1 class="font-display text-2xl font-semibold">{{ t('forms.thanks') }}</h1>
        <p class="opacity-70">{{ t('forms.thanksText') }}</p>
        <p v-if="notAttached" class="text-sm text-error" role="alert">{{ t('forms.notAttached', { names: notAttached }) }}</p>
        <OvButton variant="primary" data-testid="form-again" @click="again">{{ t('forms.submitAnother') }}</OvButton>
      </div>
      <form v-else class="flex flex-col gap-5 px-6 py-8 sm:px-10" novalidate @submit.prevent="submit">
        <header>
          <h1 class="font-display text-3xl font-semibold">{{ form.name }}</h1>
          <OvMarkdown v-if="form.description" class="mt-2 opacity-80" :text="form.description" />
        </header>
        <div v-for="q in questions" :key="q.id" class="flex flex-col gap-1.5" :data-question="q.id">
          <label :for="`q-${q.id}`" class="font-medium">
            {{ q.label || t('forms.untitledQuestion') }}<span v-if="q.required" class="text-error" aria-hidden="true"> *</span>
          </label>
          <p v-if="q.help" class="text-sm opacity-60">{{ q.help }}</p>
          <OvTextarea
            v-if="q.kind === 'description' || q.kind === 'long-text'"
            :id="`q-${q.id}`"
            :model-value="text(q)"
            :rows="4"
            autogrow
            :aria-required="q.required"
            @update:model-value="(v) => (answers[q.id] = v)"
          />
          <OvSelect
            v-else-if="q.kind === 'single-select'"
            :id="`q-${q.id}`"
            class="w-full"
            :model-value="text(q)"
            :options="selectOptions(q)"
            :label="q.label"
            @update:model-value="(v) => (answers[q.id] = v)"
          />
          <div v-else-if="q.kind === 'multi-select'" :id="`q-${q.id}`" class="flex flex-col gap-1.5" role="group" :aria-label="q.label">
            <OvToggle
              v-for="o in optionsOf(ws, q)"
              :key="o"
              :model-value="chosen(q).includes(o)"
              :label="o"
              @update:model-value="(on) => toggle(q, o, on)"
            />
          </div>
          <OvInput v-else-if="q.kind === 'attachment'" :id="`q-${q.id}`" type="file" multiple @change="(e: Event) => files(q, e)" />
          <OvInput
            v-else
            :id="`q-${q.id}`"
            :type="q.kind === 'date' ? 'date' : q.kind === 'number' ? 'number' : q.kind === 'email' ? 'email' : 'text'"
            :model-value="scalar(q)"
            :aria-required="q.required"
            @update:model-value="(v) => (answers[q.id] = v as string | number)"
          />
          <p v-if="missing.includes(q.id)" class="text-sm text-error" role="alert">{{ t('forms.requiredMissing') }}</p>
        </div>
        <p v-if="error" class="text-sm text-error" role="alert">{{ error }}</p>
        <OvButton variant="primary" type="submit" class="self-start" :disabled="busy" data-testid="form-submit">{{
          t('forms.submit')
        }}</OvButton>
      </form>
    </div>
    <p class="mt-4 text-center text-xs opacity-50">{{ project?.name }}</p>
  </div>
</template>
