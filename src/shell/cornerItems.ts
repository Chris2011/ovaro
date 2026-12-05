import { shallowReactive } from 'vue';
import { contribute, type UiContribution } from '@/shared/contributions';
import type { Disposable } from '@/shared/events';

/**
 * Something small from a plugin in the bottom-right corner, above the page on every page (above the dock on phones),
 * e.g. the guide. Keep it small: it must never cover controls for long.
 */
export type CornerItem = UiContribution;

export const cornerItems = shallowReactive<CornerItem[]>([]);

export const registerCornerItem = (item: CornerItem): Disposable => contribute(cornerItems, item);
