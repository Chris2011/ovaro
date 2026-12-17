import type { Services } from '@/app/services';
import { createMemoryBackend } from '@/backend/memoryBackend';
import { registerCornerItem } from '@/shell/cornerItems';
import DemoBadge from './DemoBadge.vue';
import { sampleWorkspace } from './sampleWorkspace';

/** The demo (`npm run dev`, and the one on the web) has no server: its data lives in memory and goes with the page. */
export async function demoBackend() {
  const backend = createMemoryBackend({ id: 'demo', email: 'mia@example.org', name: 'Mia Kraus' });
  await backend.workspaces.create(sampleWorkspace());
  return backend;
}

/** The demo on the web: says what it is in the corner. */
export async function startDemo(_services: Services): Promise<void> {
  registerCornerItem({ id: 'demo', component: DemoBadge, order: 0 });
}
