import { shallowReactive, type Component } from 'vue';
import { API_VERSION, type Disposable, type Plugin } from '@/plugin-api';
import HomeView from './HomeView.vue';
import de from './i18n/de.json';
import en from './i18n/en.json';

/** A widget on the Home page from any plugin (`ctx.services.get('home').registerWidget`). */
export interface HomeWidget {
  id: string;
  /** i18n key */
  title: string;
  component: Component;
  props?: Record<string, unknown>;
  order?: number;
  /** Full width or half (two per row on wide screens). */
  size?: 'full' | 'half';
}

export interface HomeService {
  registerWidget(widget: HomeWidget): Disposable;
}

declare module '@/plugin-api' {
  interface ServiceMap {
    home: HomeService;
  }
}

/**
 * Home (MASTERPLAN 7.13): greeting, this week's numbers and widgets – My tasks, Projects, People, Notepad from this
 * plugin, more (goals, status updates, the daily brief) from others through the `home` service.
 */
export const homePlugin: Plugin = {
  manifest: {
    id: 'home',
    name: 'home.name',
    description: 'home.description',
    version: '1.0.1',
    icon: 'home',
    apiVersion: API_VERSION,
    builtin: true,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const widgets = shallowReactive<HomeWidget[]>([]);
    const add = (widget: HomeWidget): Disposable => {
      widgets.push(widget);
      return { dispose: () => widgets.splice(widgets.indexOf(widget) >>> 0, 1) };
    };
    ctx.services.provide('home', { registerWidget: add }, { forPlugin: (_plugin, track) => ({ registerWidget: (w) => track(add(w)) }) });
    ctx.ui.registerRoute({ path: '/home', component: HomeView, props: { ctx, widgets }, meta: { hub: 'work' } });
    ctx.ui.registerNavItem({ id: 'home', hub: 'work', label: 'home.name', icon: 'home', to: '/home', order: 10 });
  },
};
