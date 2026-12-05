import { useEventListener } from '@vueuse/core';
import type { Disposable } from '@/shared/events';
import { toDisposable } from '@/shared/events';
import type { CommandRegistry } from './registry';

export interface KeyChord {
  key: string;
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  meta: boolean;
  /** Tab held down as a modifier (`Tab+Q`), like the reference app's Tab shortcuts. */
  tab: boolean;
}

export const isMac = (): boolean => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '');

const KEY_ALIASES: Record<string, string> = { esc: 'escape', space: ' ', plus: '+', del: 'delete' };

/** Parses `Mod+Shift+P`. `Mod` is Meta on macOS, Ctrl elsewhere. */
export function parseKeybinding(binding: string, mac = isMac()): KeyChord {
  const chord: KeyChord = { key: '', ctrl: false, shift: false, alt: false, meta: false, tab: false };
  for (const raw of binding.split('+').map((p) => p.trim().toLowerCase())) {
    if (raw === 'mod') {
      chord[mac ? 'meta' : 'ctrl'] = true;
    } else if (raw === 'ctrl' || raw === 'control') {
      chord.ctrl = true;
    } else if (raw === 'shift') {
      chord.shift = true;
    } else if (raw === 'alt' || raw === 'option') {
      chord.alt = true;
    } else if (raw === 'meta' || raw === 'cmd') {
      chord.meta = true;
    } else if (raw === 'tab' && binding.trim().toLowerCase() !== 'tab') {
      chord.tab = true;
    } else {
      chord.key = KEY_ALIASES[raw] ?? raw;
    }
  }
  return chord;
}

type KeyLike = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey'>;

export function matches(event: KeyLike, chord: KeyChord, tabHeld = false): boolean {
  return (
    chord.tab === tabHeld &&
    event.key.toLowerCase() === chord.key &&
    event.ctrlKey === chord.ctrl &&
    event.shiftKey === chord.shift &&
    event.altKey === chord.alt &&
    event.metaKey === chord.meta
  );
}

export function formatKeybinding(binding: string, mac = isMac()): string {
  const c = parseKeybinding(binding, mac);
  const key = c.key === ' ' ? 'Space' : c.key.length === 1 ? c.key.toUpperCase() : c.key[0]!.toUpperCase() + c.key.slice(1);
  if (mac) {
    return `${c.tab ? 'Tab+' : ''}${c.ctrl ? '⌃' : ''}${c.alt ? '⌥' : ''}${c.shift ? '⇧' : ''}${c.meta ? '⌘' : ''}${key}`;
  }
  return [c.tab && 'Tab', c.ctrl && 'Ctrl', c.alt && 'Alt', c.shift && 'Shift', c.meta && 'Win', key].filter(Boolean).join('+');
}

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/** Runs the matching command on keydown. Plain keys are ignored while typing in a text field. */
export function installKeybindings(commands: CommandRegistry, target: Window = window): Disposable {
  // Tab as a modifier: held while another key goes down (Tab+Q). Tab alone keeps moving the focus.
  let tabHeld = false;
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Tab') {
      tabHeld = !isTyping(event.target) || tabHeld;
      return;
    }
    for (const spec of commands.list()) {
      const bindings = spec.keybinding ? [spec.keybinding].flat() : [];
      for (const binding of bindings) {
        const chord = parseKeybinding(binding);
        if (!matches(event, chord, tabHeld)) {
          continue;
        }
        if (isTyping(event.target) && !chord.ctrl && !chord.meta && !chord.tab) {
          continue;
        }
        if (!commands.isEnabled(spec.id)) {
          continue;
        }
        event.preventDefault();
        void commands.execute(spec.id);
        return;
      }
    }
  };
  const stopKey = useEventListener(target, 'keydown', onKey);
  const stopUp = useEventListener(target, 'keyup', (event: KeyboardEvent) => {
    if (event.key === 'Tab') {
      tabHeld = false;
    }
  });
  const stopBlur = useEventListener(target, 'blur', () => (tabHeld = false));
  return toDisposable(() => {
    stopKey();
    stopUp();
    stopBlur();
  });
}
