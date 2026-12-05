import { shallowRef } from 'vue';

/** The parts of the Web Speech API Ovi uses (a fake in tests). */
export interface Speech {
  getVoices(): SpeechSynthesisVoice[];
  speak(utterance: SpeechSynthesisUtterance): void;
  cancel(): void;
  addEventListener(type: 'voiceschanged', listener: () => void): void;
  removeEventListener(type: 'voiceschanged', listener: () => void): void;
}

/**
 * A voice for `locale` that runs on this device: never a network voice (Chrome's "Google" voices send the text to a
 * server). The exact language first ("de-DE" for "de-DE"), then any of it ("de-AT"), the device's default first.
 */
export function pickVoice(voices: readonly SpeechSynthesisVoice[], locale: string): SpeechSynthesisVoice | undefined {
  // some systems write "en_GB"
  const tag = (lang: string) => lang.toLowerCase().replace('_', '-');
  const wanted = tag(locale);
  const language = wanted.split('-')[0]!;
  const local = voices.filter((v) => v.localService && tag(v.lang).split('-')[0] === language);
  const rank = (v: SpeechSynthesisVoice) => (tag(v.lang) === wanted ? 0 : 2) + (v.default ? 0 : 1);
  return [...local].sort((a, b) => rank(a) - rank(b))[0];
}

/**
 * Ovi's voice: speaks a text with a local voice of the app's language and tells each word as it begins (for the lip
 * sync). Speaking again stops what he said before. `available` is false without a local voice for the language.
 */
export function createVoice(locale: () => string, speech: Speech | undefined = globalThis.speechSynthesis) {
  const voices = shallowRef<SpeechSynthesisVoice[]>(speech?.getVoices() ?? []);
  // the list often comes a moment after the page loads
  const refresh = () => (voices.value = speech?.getVoices() ?? []);
  speech?.addEventListener('voiceschanged', refresh);
  const speaking = shallowRef(false);
  const voice = () => pickVoice(voices.value, locale());
  return {
    /** A local voice for the app's language exists (reactive). */
    available: () => !!speech && !!voice(),
    /** Speaking right now (reactive). */
    speaking,
    speak(text: string, onWord: () => void = () => undefined): void {
      const chosen = voice();
      if (!speech || !chosen || !text.trim()) {
        return;
      }
      speech.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = chosen;
      utterance.lang = chosen.lang;
      utterance.onstart = () => (speaking.value = true);
      utterance.onboundary = (event) => event.name === 'word' && onWord();
      utterance.onend = utterance.onerror = () => (speaking.value = false);
      speech.speak(utterance);
    },
    stop(): void {
      speech?.cancel();
      speaking.value = false;
    },
    dispose(): void {
      speech?.cancel();
      speech?.removeEventListener('voiceschanged', refresh);
    },
  };
}
export type Voice = ReturnType<typeof createVoice>;
