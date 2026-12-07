import { createApp } from 'vue';
import { i18n } from '@/shared/i18n/i18n';
import SignInPage from './SignInPage.vue';

/** Shows the sign-in page instead of the app (nobody signed in, or `offline`: the server cannot be reached). */
export function startSignIn(offline = false): void {
  createApp(SignInPage, { offline }).use(i18n).mount('#app');
}
