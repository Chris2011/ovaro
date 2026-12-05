import { shallowReactive } from 'vue';
import { contribute, type UiContribution } from '@/shared/contributions';
import type { Disposable } from '@/shared/events';

/** Settings page section from a plugin; the component renders its own heading (e.g. a fieldset legend). */
export type SettingsSection = UiContribution;

export const settingsSections = shallowReactive<SettingsSection[]>([]);

export const registerSettingsSection = (section: SettingsSection): Disposable => contribute(settingsSections, section);
