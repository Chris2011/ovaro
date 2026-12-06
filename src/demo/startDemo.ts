import { useLocalStorage } from '@vueuse/core';
import type { Services } from '@/app/services';
import { registerCornerItem } from '@/shell/cornerItems';
import DemoBadge from './DemoBadge.vue';
import { sampleWorkspace } from './sampleWorkspace';

/** The demo build (`vite build --mode demo`) keeps its data apart from a real Ovaro on the same site. */
export const DEMO_DB = 'ovaro-demo';

/**
 * The demo on the web: says what it is in the corner and opens with the sample workspace on the first visit (the
 * empty workspace of the first start goes). Everything stays in this browser, like in Ovaro itself.
 */
export async function startDemo({ session }: Services): Promise<void> {
  registerCornerItem({ id: 'demo', component: DemoBadge, order: 0 });
  const seeded = useLocalStorage('ovaro-demo-seeded', false);
  if (seeded.value) {
    return;
  }
  const empty = session.store.ws.id;
  await session.importWorkspace(sampleWorkspace());
  await session.remove(empty);
  seeded.value = true;
}
