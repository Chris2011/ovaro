import { defineAsyncComponent } from 'vue';
import { API_VERSION, AppError, type Plugin } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';

export interface Language {
  code: string;
  /** Name in the language itself, so everyone finds their own. */
  label: string;
}

export const LANGUAGES: Language[] = [
  { code: 'en', label: 'English' },
  { code: 'de', label: 'Deutsch' },
];

let resetLocale: (() => void) | undefined;

/** First start: the browser's language if we have it, else English. */
function browserLanguage(): string {
  const preferred = (navigator.languages?.length ? navigator.languages : [navigator.language]).map((l) => l.slice(0, 2).toLowerCase());
  return preferred.find((code) => LANGUAGES.some((l) => l.code === code)) ?? 'en';
}

/**
 * The language choice. The core and every plugin bring their own translations; this plugin only offers the
 * languages, picks one (stored, or the browser's on first start) and shows the picker. Switched off,
 * Ovaro is English.
 */
export const languagesPlugin: Plugin = {
  manifest: {
    id: 'languages',
    name: 'languages.name',
    description: 'languages.description',
    version: '1.0.4',
    icon: 'globe',
    apiVersion: API_VERSION,
    builtin: true,
  },
  async activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    for (const id of ['change']) {
      ctx.help.registerFaq({ id: `languages.${id}`, question: `languages.faq.${id}.question`, answer: `languages.faq.${id}.answer` });
    }

    const apply = async (locale: string) => {
      if (!LANGUAGES.some((l) => l.code === locale)) {
        throw new AppError('languages.invalid', 'Unknown language', { locale: String(locale) });
      }
      ctx.i18n.setLocale(locale);
      await ctx.storage.set('locale', locale);
    };

    // at start only the language is set; it is stored when someone chooses one
    const stored = await ctx.storage.get('locale', browserLanguage());
    ctx.i18n.setLocale(LANGUAGES.some((l) => l.code === stored) ? stored : 'en');

    ctx.commands.register({
      id: 'languages.set',
      title: 'languages.set',
      palette: false,
      description: 'Sets the language of the app.',
      params: { type: 'object', properties: { locale: { type: 'string', description: 'Language, e.g. en or de' } }, required: ['locale'] },
      run: async (p: { locale: string }) => {
        await apply(p?.locale);
        ctx.ui.toast({ kind: 'info', text: 'languages.changed' });
      },
    });
    ctx.ui.registerSettingsSection({
      id: 'picker',
      order: 10,
      // Unlike routes, settings sections need defineAsyncComponent for lazy loading.
      component: defineAsyncComponent(() => import('./LanguageSetting.vue')),
      props: { ctx, languages: LANGUAGES },
    });
    resetLocale = () => ctx.i18n.setLocale('en');
  },
  deactivate() {
    // Back to the source language. The stored choice stays for the next activation.
    resetLocale?.();
    resetLocale = undefined;
  },
};
