import { shallowRef } from 'vue';
import type { AppError } from '@/plugin-api';
import { toAiError } from '../http';
import { modelDetail, type HfDetail, type HfModel } from './hfSearch';

/** The one search result that is open, with its files and details loaded from Hugging Face. */
export function useHfDetail() {
  const openId = shallowRef<string>();
  const detail = shallowRef<HfDetail>();
  const loading = shallowRef(false);
  const error = shallowRef<AppError>();

  async function toggle(model: HfModel): Promise<void> {
    if (openId.value === model.id) {
      openId.value = undefined;
      return;
    }
    openId.value = model.id;
    detail.value = undefined;
    error.value = undefined;
    loading.value = true;
    try {
      const loaded = await modelDetail(model.id);
      // another one may have been opened meanwhile
      if (openId.value === model.id) {
        detail.value = loaded;
      }
    } catch (reason) {
      error.value = toAiError(reason);
    } finally {
      loading.value = false;
    }
  }
  return { openId, detail, loading, error, toggle, close: () => (openId.value = undefined) };
}
