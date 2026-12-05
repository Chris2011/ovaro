import { createApp } from 'vue';
import { i18n } from '@/shared/i18n/i18n';
import AppSkeleton from './AppSkeleton.vue';

/** Shows the grey app frame at once, before the workspace and the plugins load; the returned function fades it out. */
export function showAppSkeleton(): () => void {
  const el = document.body.appendChild(document.createElement('div'));
  const app = createApp(AppSkeleton).use(i18n);
  app.mount(el);
  // fades out instead of vanishing; clicks already reach the app below
  return () => {
    el.style.cssText = 'transition: opacity 200ms ease-out; opacity: 0; pointer-events: none';
    setTimeout(() => {
      app.unmount();
      el.remove();
    }, 220);
  };
}
