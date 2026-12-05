import { computed, shallowRef, type WritableComputedRef } from 'vue';
import { dates, persisted, type PluginContext, type Workspace } from '@/plugin-api';
import { suggest, type Suggestion } from './suggest';
import { createVoice, type Voice } from './voice';
import type { Mood } from './mood';

/** How much Ovi speaks up on his own: never, only for important things, or with tips too. */
export type Chattiness = 'quiet' | 'normal' | 'chatty';

export interface Guide {
  shown: WritableComputedRef<boolean>;
  chattiness: WritableComputedRef<Chattiness>;
  speaks: WritableComputedRef<boolean>;
  mood: Readonly<{ value: Mood }>;
  /** The suggestion Ovi raises his hand for (a small badge), if any. */
  pending: Readonly<{ value: Suggestion | undefined }>;
  /** Looks for something worth saying (called on page changes, events and a timer). */
  check(): void;
  /** The user answered a suggestion: done for today, or never again. */
  dismiss(suggestion: Suggestion, forever?: boolean): void;
  /** Shows a mood for a moment (e.g. happy when a task was completed). */
  react(mood: Mood, ms?: number): void;
  /** Counts the completed tasks he cheered for; each new number throws confetti. */
  cheers: Readonly<{ value: number }>;
  /** The last error text, while recent. */
  lastError: Readonly<{ value: string | undefined }>;
  voice: Voice;
}

const RECENT_MS = 10 * 60_000;
const SLEEP_MS = 3 * 60_000;

export function createGuide(ctx: PluginContext): Guide {
  const shown = persisted(ctx.storage, 'shown', true);
  const chattiness = persisted<Chattiness>(ctx.storage, 'chattiness', 'normal');
  const speaks = persisted(ctx.storage, 'speaks', false);
  /** suggestion ids → day dismissed ("forever" for never again) */
  const seen = persisted<Record<string, string>>(ctx.storage, 'seen', {});
  const mood = shallowRef<Mood>('waving');
  const pending = shallowRef<Suggestion>();
  const lastError = shallowRef<string>();
  const cheers = shallowRef(0);
  const created = shallowRef<{ id: string; at: number }[]>([]);
  let moodTimer: ReturnType<typeof setTimeout> | undefined;
  let lastActive = Date.now();

  const react = (m: Mood, ms = 2200) => {
    mood.value = m;
    clearTimeout(moodTimer);
    moodTimer = setTimeout(() => (mood.value = 'idle'), ms);
  };
  react('waving', 2500);

  const check = () => {
    if (chattiness.value === 'quiet') {
      pending.value = undefined;
      return;
    }
    const today = dates.today();
    const skip = new Set(
      Object.entries(seen.value)
        .filter(([, day]) => day === 'forever' || day === today)
        .map(([id]) => id),
    );
    const recentCreated = created.value.filter((c) => Date.now() - c.at < RECENT_MS).map((c) => c.id);
    const found = suggest({ ws: ctx.workspace.get() as Workspace, path: ctx.ui.page().path, recentCreated, skip });
    // "normal" keeps quiet about tips that are only nice to know
    pending.value = found && (chattiness.value === 'chatty' || !['sections', 'dateWord'].includes(found.text)) ? found : undefined;
    if (pending.value && mood.value === 'idle') {
      react('thinking', 1500);
    }
  };

  ctx.workspace.on((event) => {
    lastActive = Date.now();
    if (event.type === 'task.created') {
      created.value = [...created.value.filter((c) => Date.now() - c.at < RECENT_MS), { id: event.taskId, at: Date.now() }];
    }
    if (event.type === 'task.completed' && event.completed) {
      cheers.value++;
      react('cheering', 2400);
    }
    setTimeout(check, 400);
  });
  ctx.ui.onToast((toast) => {
    if (toast.kind === 'error') {
      lastError.value = ctx.i18n.t(toast.text, toast.params);
      react('thinking', 4000);
      setTimeout(() => (lastError.value = undefined), RECENT_MS);
    }
  });
  const timer = setInterval(() => {
    if (Date.now() - lastActive > SLEEP_MS && mood.value === 'idle') {
      mood.value = 'sleepy';
    }
    check();
  }, 30_000);
  window.addEventListener('pointerdown', () => {
    lastActive = Date.now();
    if (mood.value === 'sleepy') {
      mood.value = 'idle';
    }
  });

  const voice = createVoice(() => ctx.i18n.locale());
  return {
    shown: computed({ get: () => shown.value, set: (v) => (shown.value = v) }),
    chattiness: computed({ get: () => chattiness.value, set: (v) => (chattiness.value = v) }),
    speaks: computed({ get: () => speaks.value, set: (v) => (speaks.value = v) }),
    mood,
    pending,
    cheers,
    lastError,
    check,
    dismiss: (s, forever = false) => {
      seen.value = { ...seen.value, [forever ? s.text : s.id]: forever ? 'forever' : dates.today() };
      pending.value = undefined;
    },
    react,
    voice: Object.assign(voice, {
      dispose: () => {
        clearInterval(timer);
        voice.dispose();
      },
    }),
  };
}
