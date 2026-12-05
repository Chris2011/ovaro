import type { Component } from 'vue';
import { toDisposable, type Disposable } from './events';

/** A component a plugin places into a spot of the app shell (settings page, header …). */
export interface UiContribution {
  id: string;
  component: Component;
  props?: Record<string, unknown>;
  order?: number;
  pluginId?: string;
}

/** Adds `item` to a reactive list; disposing removes it again. */
export function contribute<T>(list: T[], item: T): Disposable {
  list.push(item);
  return toDisposable(() => {
    const i = list.indexOf(item);
    if (i >= 0) {
      list.splice(i, 1);
    }
  });
}

/** Items in their display order (`order`, default 100). */
export const byOrder = <T extends { order?: number }>(items: readonly T[]): T[] =>
  [...items].sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
