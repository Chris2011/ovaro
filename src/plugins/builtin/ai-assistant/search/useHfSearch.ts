import { watchDebounced } from '@vueuse/core';
import { computed, shallowRef, watch } from 'vue';
import type { AppError } from '@/plugin-api';
import { toAiError } from '../http';
import { searchModels, type HfModel, type HfSort } from './hfSearch';

/** Models with more billions of parameters than this answer slowly without a graphics card. */
export const SMALL_LIMIT = 4;

/**
 * Searching Hugging Face: the query (searched 400 ms after typing stops), the sort order, "small only", the results
 * and their state. A newer search cancels the one before.
 */
export function useHfSearch() {
  const query = shallowRef('qwen');
  const smallOnly = shallowRef(true);
  const sort = shallowRef<HfSort>('downloads');
  const results = shallowRef<HfModel[]>([]);
  const loading = shallowRef(false);
  const error = shallowRef<AppError>();
  /** Unknown sizes stay – only names that clearly say more than 4B go. */
  const shown = computed(() =>
    smallOnly.value ? results.value.filter((model) => (model.active ?? model.params ?? 0) <= SMALL_LIMIT) : results.value,
  );

  let abort: AbortController | undefined;
  async function run(): Promise<void> {
    abort?.abort();
    const current = (abort = new AbortController());
    loading.value = true;
    error.value = undefined;
    try {
      results.value = await searchModels(query.value, sort.value, current.signal);
    } catch (reason) {
      if (!current.signal.aborted) {
        error.value = toAiError(reason);
      }
    } finally {
      if (abort === current) {
        loading.value = false;
      }
    }
  }
  watchDebounced(query, run, { debounce: 400 });
  watch(sort, run);

  return { query, smallOnly, sort, results, shown, loading, error, run };
}
