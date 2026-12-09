import type { Services } from '@/app/services';
import { createMemoryBackend } from '@/backend/memoryBackend';
import { registerCornerItem } from '@/shell/cornerItems';
import DemoBadge from './DemoBadge.vue';
import { sampleWorkspace } from './sampleWorkspace';

/**
 * The demo build (`vite build --mode demo`) has no server: its data lives in memory and goes with the page. Locally
 * (`npm run dev`) the workspaces this browser kept from before the server come back instead of the sample – never on
 * the web.
 */
export async function demoBackend() {
  const backend = createMemoryBackend({ id: 'demo', email: 'mia@example.org', name: 'Mia Kraus' });
  const local = import.meta.env.DEV ? await import('@/backend/localData') : undefined;
  const kept = (await local?.keptWorkspaces().catch(() => [])) ?? [];
  for (const row of (await local?.keptLinks().catch(() => [])) ?? []) {
    await backend.pluginData.set(row.pluginId, row.key, row.value);
  }
  for (const ws of kept.length ? kept : [sampleWorkspace()]) {
    await backend.workspaces.create(ws);
  }
  return backend;
}

/** The demo on the web: says what it is in the corner. */
export async function startDemo(_services: Services): Promise<void> {
  registerCornerItem({ id: 'demo', component: DemoBadge, order: 0 });
}
